// DynamoDB access for the tasks domain. Every read is a Get, a BatchGet or a Query on an
// index from docs/api/access-patterns.md; there is no Scan here.
import { dbBatchGet, dbGet, dbPut, dbQuery, dbTransactWrite, dbUpdate } from '../shared/dynamo';
import { ACTIVE_TASK_STATUSES, TASK_STATUSES, TaskStatus, taskMemberIds } from './rules';

export { getUser, getUsers, listUsersWithRole } from '../shared/users';

const TASKS_TABLE = process.env.TASKS_TABLE!;
const TASK_ASSIGNMENTS_TABLE = process.env.TASK_ASSIGNMENTS_TABLE!;
const REPORTS_TABLE = process.env.REPORTS_TABLE!;
const NOTIFICATIONS_TABLE = process.env.NOTIFICATIONS_TABLE!;

export type Item = Record<string, any>;
type Key = Record<string, unknown>;

export interface Page {
  items: Item[];
  lastKey?: Key;
}

/** Where a walk across the status partitions stopped. */
export interface AllTasksCursor {
  statusIndex: number;
  lastKey?: Key;
}

// ── Tasks ───────────────────────────────────────────────────────────────────

export async function getTask(taskId: string): Promise<Item | undefined> {
  return dbGet({ TableName: TASKS_TABLE, Key: { taskId } });
}

function assignmentItem(task: Item, userId: string) {
  return {
    taskId: task.taskId,
    userId,
    role: userId === task.crewLeadId ? 'lead' : 'companion',
    scheduledAt: task.scheduledAt,
  };
}

type TransactItem = NonNullable<Parameters<typeof dbTransactWrite>[0]['TransactItems']>[number];

/**
 * Writes the task and one assignment item per crew member in one transaction, with any
 * extra items the caller needs to change at the same time (such as the report it serves).
 */
export async function createTask(task: Item, extraItems: TransactItem[] = []): Promise<void> {
  await dbTransactWrite({
    TransactItems: [
      {
        Put: {
          TableName: TASKS_TABLE,
          Item: task,
          ConditionExpression: 'attribute_not_exists(taskId)',
        },
      },
      ...taskMemberIds(task).map((userId) => ({
        Put: { TableName: TASK_ASSIGNMENTS_TABLE, Item: assignmentItem(task, userId) },
      })),
      ...extraItems,
    ],
  });
}

/**
 * Applies an admin edit and brings the assignment items in line with the new crew, in one
 * transaction. A new due date clears the reminder flag so the crew is reminded again.
 */
export async function updateTask(
  before: Item,
  updates: Record<string, unknown>,
  now: string,
): Promise<Item> {
  const names: Record<string, string> = {};
  const values: Record<string, unknown> = { ':now': now };
  const sets = Object.keys(updates).map((key) => {
    names[`#${key}`] = key;
    values[`:${key}`] = updates[key];
    return `#${key} = :${key}`;
  });
  sets.push('updatedAt = :now');

  const after: Item = { ...before, ...updates, updatedAt: now };
  const previous = new Set(taskMemberIds(before));
  const next = taskMemberIds(after);
  const scheduleMoved = 'scheduledAt' in updates || 'crewLeadId' in updates;

  await dbTransactWrite({
    TransactItems: [
      {
        Update: {
          TableName: TASKS_TABLE,
          Key: { taskId: before.taskId },
          UpdateExpression: `SET ${sets.join(', ')}${'dueAt' in updates ? ' REMOVE reminderSentAt' : ''}`,
          ExpressionAttributeNames: names,
          ExpressionAttributeValues: values,
          ConditionExpression: 'attribute_exists(taskId)',
        },
      },
      ...next
        .filter((userId) => scheduleMoved || !previous.has(userId))
        .map((userId) => ({
          Put: { TableName: TASK_ASSIGNMENTS_TABLE, Item: assignmentItem(after, userId) },
        })),
      ...[...previous]
        .filter((userId) => !next.includes(userId))
        .map((userId) => ({
          Delete: { TableName: TASK_ASSIGNMENTS_TABLE, Key: { taskId: before.taskId, userId } },
        })),
    ],
  });
  return after;
}

export async function deleteTask(task: Item): Promise<void> {
  await dbTransactWrite({
    TransactItems: [
      { Delete: { TableName: TASKS_TABLE, Key: { taskId: task.taskId } } },
      ...taskMemberIds(task).map((userId) => ({
        Delete: { TableName: TASK_ASSIGNMENTS_TABLE, Key: { taskId: task.taskId, userId } },
      })),
    ],
  });
}

/** Returns false, and changes nothing, when the task has left the status it had in `task`. */
export async function setTaskStatus(
  task: Item,
  status: TaskStatus,
  now: string,
  extra: Record<string, unknown> = {},
): Promise<boolean> {
  const names: Record<string, string> = { '#s': 'status' };
  const values: Record<string, unknown> = { ':s': status, ':now': now, ':before': task.status };
  const sets = ['#s = :s', 'updatedAt = :now'];
  if (status === 'completed') sets.push('completedAt = :now');
  for (const [key, value] of Object.entries(extra)) {
    names[`#${key}`] = key;
    values[`:${key}`] = value;
    sets.push(`#${key} = :${key}`);
  }
  try {
    await dbUpdate({
      TableName: TASKS_TABLE,
      Key: { taskId: task.taskId },
      UpdateExpression: `SET ${sets.join(', ')}`,
      ExpressionAttributeNames: names,
      ExpressionAttributeValues: values,
      ConditionExpression: '#s = :before',
    });
    return true;
  } catch (error) {
    if ((error as { name?: string }).name === 'ConditionalCheckFailedException') return false;
    throw error;
  }
}

/** T2: tasks in one status, on StatusIndex. */
export async function listTasksByStatus(
  status: string,
  limit: number,
  startKey?: Key,
): Promise<Page> {
  return dbQuery({
    TableName: TASKS_TABLE,
    IndexName: 'StatusIndex',
    KeyConditionExpression: '#s = :s',
    ExpressionAttributeNames: { '#s': 'status' },
    ExpressionAttributeValues: { ':s': status },
    Limit: limit,
    ...(startKey ? { ExclusiveStartKey: startKey } : {}),
  });
}

/**
 * T3: every task, by walking StatusIndex one status at a time. The cursor remembers the
 * status and the key where the page stopped, so `nextKey` works as before.
 */
export async function listAllTasks(
  limit: number,
  cursor: AllTasksCursor = { statusIndex: 0 },
): Promise<{ items: Item[]; next?: AllTasksCursor }> {
  const items: Item[] = [];
  let { statusIndex, lastKey } = cursor;
  while (statusIndex < TASK_STATUSES.length && items.length < limit) {
    const page = await listTasksByStatus(TASK_STATUSES[statusIndex], limit - items.length, lastKey);
    items.push(...page.items);
    if (page.lastKey) {
      lastKey = page.lastKey;
    } else {
      statusIndex += 1;
      lastKey = undefined;
    }
  }
  return {
    items,
    next: statusIndex < TASK_STATUSES.length ? { statusIndex, lastKey } : undefined,
  };
}

async function queryAll(params: Parameters<typeof dbQuery>[0]): Promise<Item[]> {
  const items: Item[] = [];
  let lastKey: Key | undefined;
  do {
    const page = await dbQuery({ ...params, ...(lastKey ? { ExclusiveStartKey: lastKey } : {}) });
    items.push(...page.items);
    lastKey = page.lastKey;
  } while (lastKey);
  return items;
}

/**
 * T4 and T5: tasks a crew member leads or accompanies. Assignment items cover tasks made
 * through this API; CrewIndex still covers tasks the automatic assignment creates, which
 * have a lead and no assignment items until reports moves onto the tasks service.
 */
export async function listTasksForMember(userId: string): Promise<Item[]> {
  const [led, assignments] = await Promise.all([
    queryAll({
      TableName: TASKS_TABLE,
      IndexName: 'CrewIndex',
      KeyConditionExpression: 'crewLeadId = :uid',
      ExpressionAttributeValues: { ':uid': userId },
    }),
    queryAll({
      TableName: TASK_ASSIGNMENTS_TABLE,
      IndexName: 'MemberIndex',
      KeyConditionExpression: 'userId = :uid',
      ExpressionAttributeValues: { ':uid': userId },
    }),
  ]);
  const ledIds = new Set(led.map((task) => task.taskId as string));
  const otherIds = [...new Set(assignments.map((a) => a.taskId as string))].filter(
    (taskId) => !ledIds.has(taskId),
  );
  const others = await dbBatchGet(
    TASKS_TABLE,
    otherIds.map((taskId) => ({ taskId })),
  );
  return [...led, ...others];
}

/** T6: active tasks by due date, on DueIndex, one query per active status. */
async function queryActiveByDue(
  keyCondition: string,
  values: Record<string, unknown>,
  filter: string,
): Promise<Item[]> {
  const pages = await Promise.all(
    ACTIVE_TASK_STATUSES.map((status) =>
      queryAll({
        TableName: TASKS_TABLE,
        IndexName: 'DueIndex',
        KeyConditionExpression: `#s = :s AND ${keyCondition}`,
        FilterExpression: filter,
        ExpressionAttributeNames: { '#s': 'status' },
        ExpressionAttributeValues: { ':s': status, ...values },
      }),
    ),
  );
  return pages.flat();
}

export function listTasksDueBetween(from: string, to: string): Promise<Item[]> {
  return queryActiveByDue(
    'dueAt BETWEEN :from AND :to',
    { ':from': from, ':to': to },
    'attribute_not_exists(reminderSentAt)',
  );
}

export async function markReminderSent(taskId: string, now: string): Promise<void> {
  await dbUpdate({
    TableName: TASKS_TABLE,
    Key: { taskId },
    UpdateExpression: 'SET reminderSentAt = :now',
    ExpressionAttributeValues: { ':now': now },
  });
}

// ── Reports that follow their task ─────────────────────────────────────────

export async function getReports(reportIds: string[]): Promise<(Item | undefined)[]> {
  return Promise.all(
    reportIds.map((reportId) => dbGet({ TableName: REPORTS_TABLE, Key: { reportId } })),
  );
}

/** Reports by ID, for many tasks at once; missing ones are left out. */
export async function getReportsById(reportIds: string[]): Promise<Map<string, Item>> {
  const unique = [...new Set(reportIds)];
  const found: Item[] = await dbBatchGet(
    REPORTS_TABLE,
    unique.map((reportId) => ({ reportId })),
  );
  return new Map(found.map((report) => [report.reportId as string, report]));
}

/** The reports grouped with one, read after it closed so none joins behind them. */
export async function getRepeats(siteId: string): Promise<Item[]> {
  const site = await dbGet({
    TableName: REPORTS_TABLE,
    Key: { reportId: siteId },
    ConsistentRead: true,
  });
  const found = await getReports([...((site?.repeatIds as Iterable<string>) ?? [])]);
  return found.filter((report): report is Item => !!report);
}

/** Fails its condition for a repeat, whose work is the task of the report it repeats. */
export async function assignReport(reportId: string, taskId: string, now: string): Promise<void> {
  await dbUpdate({
    TableName: REPORTS_TABLE,
    Key: { reportId },
    UpdateExpression:
      'SET #s = :s, assignedTaskId = :tid, assignedAt = :now, updatedAt = :now REMOVE startedAt',
    ExpressionAttributeNames: { '#s': 'status' },
    ExpressionAttributeValues: {
      ':s': 'assigned',
      ':tid': taskId,
      ':now': now,
      ':repeat': 'duplicate',
    },
    ConditionExpression: 'attribute_exists(reportId) AND #s <> :repeat',
  });
}

/** Only reports still waiting on this task move; a resolved report is never reopened. */
export async function startReport(reportId: string, taskId: string, now: string): Promise<void> {
  await dbUpdate({
    TableName: REPORTS_TABLE,
    Key: { reportId },
    UpdateExpression: 'SET #s = :inProgress, startedAt = :now, updatedAt = :now',
    ExpressionAttributeNames: { '#s': 'status' },
    ExpressionAttributeValues: {
      ':inProgress': 'in_progress',
      ':assigned': 'assigned',
      ':taskId': taskId,
      ':now': now,
    },
    ConditionExpression: '#s = :assigned AND assignedTaskId = :taskId',
  });
}

/** Remembers the lead a report was taken back from, so automatic assignment passes them over. */
const SKIP_CREW = 'skippedCrewIds = list_append(if_not_exists(skippedCrewIds, :noCrew), :skipped)';
const skippedCrewOf = (task: Item) => ({
  ':noCrew': [],
  ':skipped': task.crewLeadId ? [task.crewLeadId] : [],
});

/**
 * Used when a task is cancelled or deleted. Fails its condition, and changes nothing, for a
 * report that is already resolved or has moved to another task.
 */
export async function releaseReport(reportId: string, task: Item, now: string): Promise<void> {
  await dbUpdate({
    TableName: REPORTS_TABLE,
    Key: { reportId },
    UpdateExpression: `SET #s = :pending, updatedAt = :now, ${SKIP_CREW} REMOVE assignedTaskId, assignedAt, startedAt`,
    ExpressionAttributeNames: { '#s': 'status' },
    ExpressionAttributeValues: {
      ':pending': 'pending',
      ':resolved': 'resolved',
      ':taskId': task.taskId,
      ':now': now,
      ...skippedCrewOf(task),
    },
    ConditionExpression: '#s <> :resolved AND assignedTaskId = :taskId',
  });
}

export async function resolveReport(reportId: string, now: string): Promise<void> {
  await dbUpdate({
    TableName: REPORTS_TABLE,
    Key: { reportId },
    UpdateExpression: 'SET #s = :resolved, completedAt = :now, updatedAt = :now',
    ExpressionAttributeNames: { '#s': 'status' },
    ExpressionAttributeValues: { ':resolved': 'resolved', ':now': now },
    ConditionExpression: 'attribute_exists(reportId)',
  });
}

// ── Notifications ──────────────────────────────────────────────────────────

export interface InAppNotification {
  notificationId?: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  taskId?: string;
  reportId?: string;
}

export async function putNotification(notification: InAppNotification, now: string): Promise<void> {
  await dbPut({
    TableName: NOTIFICATIONS_TABLE,
    Item: {
      notificationId: notification.notificationId ?? crypto.randomUUID(),
      userId: notification.userId,
      type: notification.type,
      title: notification.title,
      body: notification.body,
      read: false,
      taskId: notification.taskId ?? null,
      reportId: notification.reportId ?? null,
      createdAt: now,
    },
  });
}

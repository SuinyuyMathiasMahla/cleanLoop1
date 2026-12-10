// DynamoDB access for the SLA watchdog. Overdue items come from index queries (StatusIndex
// on reports, DueIndex and StartIndex on tasks); there is no Scan here.
import { dbPut, dbQuery, dbTransactWrite, dbUpdate } from '../shared/dynamo';
import { notificationExpiresAt } from '../shared/retention';
import { listUsersWithRole, ROLE_SPELLINGS } from '../shared/users';
import { ACTIVE_TASK_STATUSES, NOT_STARTED_TASK_STATUSES } from './rules';

const REPORTS_TABLE = process.env.REPORTS_TABLE!;
const TASKS_TABLE = process.env.TASKS_TABLE!;
const NOTIFICATIONS_TABLE = process.env.NOTIFICATIONS_TABLE!;

type Item = Record<string, any>;
type Key = Record<string, unknown>;

const isConditionFailure = (error: unknown) =>
  (error as { name?: string }).name === 'ConditionalCheckFailedException';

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

/** Pending reports created at or before the cutoff and not escalated, oldest first. */
export function listPendingReportsBefore(cutoff: string): Promise<Item[]> {
  return queryAll({
    TableName: REPORTS_TABLE,
    IndexName: 'StatusIndex',
    KeyConditionExpression: '#s = :pending AND createdAt <= :cutoff',
    FilterExpression: 'attribute_not_exists(slaEscalatedAt)',
    ExpressionAttributeNames: { '#s': 'status' },
    ExpressionAttributeValues: { ':pending': 'pending', ':cutoff': cutoff },
  });
}

/** Active tasks due at or before now and not flagged, one DueIndex query per status. */
export async function listActiveTasksDueBefore(now: string): Promise<Item[]> {
  const pages = await Promise.all(
    ACTIVE_TASK_STATUSES.map((status) =>
      queryAll({
        TableName: TASKS_TABLE,
        IndexName: 'DueIndex',
        KeyConditionExpression: '#s = :s AND dueAt <= :now',
        FilterExpression:
          'attribute_not_exists(overdueAt) AND attribute_not_exists(overdueAlertSentAt)',
        ExpressionAttributeNames: { '#s': 'status' },
        ExpressionAttributeValues: { ':s': status, ':now': now },
      }),
    ),
  );
  return pages.flat();
}

/** Tasks not started whose start limit has passed, one StartIndex query per status. */
export async function listTasksNotStartedBy(now: string): Promise<Item[]> {
  const pages = await Promise.all(
    NOT_STARTED_TASK_STATUSES.map((status) =>
      queryAll({
        TableName: TASKS_TABLE,
        IndexName: 'StartIndex',
        KeyConditionExpression: '#s = :s AND startBy <= :now',
        FilterExpression: 'attribute_not_exists(startMissedAt)',
        ExpressionAttributeNames: { '#s': 'status' },
        ExpressionAttributeValues: { ':s': status, ':now': now },
      }),
    ),
  );
  return pages.flat();
}

/** Flags a missed start once; false when another run already did. */
export async function markTaskStartMissed(taskId: string, now: string): Promise<boolean> {
  try {
    await dbUpdate({
      TableName: TASKS_TABLE,
      Key: { taskId },
      UpdateExpression: 'SET startMissedAt = :now',
      ConditionExpression: 'attribute_exists(taskId) AND attribute_not_exists(startMissedAt)',
      ExpressionAttributeValues: { ':now': now },
    });
    return true;
  } catch (error) {
    if (isConditionFailure(error)) return false;
    throw error;
  }
}

/**
 * BR-007 reassignment, in one transaction: the task is cancelled and flagged, and its
 * report goes back to pending with the crew lead on its skip list, so automatic
 * assignment picks someone else. False when the task started or was handled meanwhile.
 */
export async function reassignTask(task: Item, now: string): Promise<boolean> {
  try {
    await dbTransactWrite({
      TransactItems: [
        {
          Update: {
            TableName: TASKS_TABLE,
            Key: { taskId: task.taskId },
            UpdateExpression:
              'SET #s = :cancelled, startMissedAt = :now, cancelReason = :reason, updatedAt = :now',
            ConditionExpression: '#s = :assigned AND attribute_not_exists(startMissedAt)',
            ExpressionAttributeNames: { '#s': 'status' },
            ExpressionAttributeValues: {
              ':cancelled': 'cancelled',
              ':assigned': 'assigned',
              ':reason': 'sla_start_missed',
              ':now': now,
            },
          },
        },
        {
          Update: {
            TableName: REPORTS_TABLE,
            Key: { reportId: task.reportIds[0] },
            UpdateExpression:
              'SET #s = :pending, updatedAt = :now, ' +
              'skippedCrewIds = list_append(if_not_exists(skippedCrewIds, :none), :crew) ' +
              'REMOVE assignedTaskId, assignedAt, startedAt, assignedCrewId, assignedCrewName, assignedDistanceKm',
            ConditionExpression: '#s = :assigned AND assignedTaskId = :taskId',
            ExpressionAttributeNames: { '#s': 'status' },
            ExpressionAttributeValues: {
              ':pending': 'pending',
              ':assigned': 'assigned',
              ':taskId': task.taskId,
              ':none': [],
              ':crew': [task.crewLeadId],
              ':now': now,
            },
          },
        },
      ],
    });
    return true;
  } catch (error) {
    if ((error as { name?: string }).name === 'TransactionCanceledException') return false;
    throw error;
  }
}

export async function listAdminIds(): Promise<string[]> {
  const admins = await listUsersWithRole(ROLE_SPELLINGS.admin);
  return admins.map((admin) => admin.userId as string).filter(Boolean);
}

/** Stores the alert unless one with this ID already exists. */
export async function putNotificationOnce(
  notificationId: string,
  notification: {
    userId: string;
    type: string;
    title: string;
    body: string;
    reportId?: string;
    taskId?: string;
  },
  now: string,
): Promise<void> {
  try {
    await dbPut({
      TableName: NOTIFICATIONS_TABLE,
      Item: {
        notificationId,
        ...notification,
        reportId: notification.reportId ?? null,
        taskId: notification.taskId ?? null,
        read: false,
        createdAt: now,
        expiresAt: notificationExpiresAt(now),
      },
      ConditionExpression: 'attribute_not_exists(notificationId)',
    });
  } catch (error) {
    if (!isConditionFailure(error)) throw error;
  }
}

/** Marks the report escalated; false when it was already, or is no longer pending. */
export async function markReportEscalated(reportId: string, now: string): Promise<boolean> {
  try {
    await dbUpdate({
      TableName: REPORTS_TABLE,
      Key: { reportId },
      UpdateExpression: 'SET slaEscalatedAt = :now',
      ConditionExpression: '#s = :pending AND attribute_not_exists(slaEscalatedAt)',
      ExpressionAttributeNames: { '#s': 'status' },
      ExpressionAttributeValues: { ':now': now, ':pending': 'pending' },
    });
    return true;
  } catch (error) {
    if (isConditionFailure(error)) return false;
    throw error;
  }
}

/**
 * Flags the task overdue (state-machines.md: a flag, not a state). Also sets
 * `overdueAlertSentAt`, which older code and the apps read.
 */
export async function markTaskOverdue(taskId: string, now: string): Promise<boolean> {
  try {
    await dbUpdate({
      TableName: TASKS_TABLE,
      Key: { taskId },
      UpdateExpression: 'SET overdueAt = :now, overdueAlertSentAt = :now',
      ConditionExpression: 'attribute_exists(taskId) AND attribute_not_exists(overdueAt)',
      ExpressionAttributeValues: { ':now': now },
    });
    return true;
  } catch (error) {
    if (isConditionFailure(error)) return false;
    throw error;
  }
}

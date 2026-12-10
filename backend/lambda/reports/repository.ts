// DynamoDB access for the reports domain. Every read is a Get or a Query on an index
// from docs/api/access-patterns.md; there is no Scan here.
import { dbDelete, dbGet, dbPut, dbQuery, dbUpdate } from '../shared/dynamo';
import { notificationExpiresAt } from '../shared/retention';
import { type Priority, startByFor } from '../shared/priority';
import { createTask } from '../tasks/repository';
import { FEED_PARTITION } from './rules';
import type { ProfileUpdate } from './rules';

export { getUser, listUsersWithRole, ROLE_SPELLINGS } from '../shared/users';

const REPORTS_TABLE = process.env.REPORTS_TABLE!;
const USERS_TABLE = process.env.USERS_TABLE!;
const TASKS_TABLE = process.env.TASKS_TABLE!;
const NOTIFICATIONS_TABLE = process.env.NOTIFICATIONS_TABLE!;

export type Item = Record<string, any>;
type Key = Record<string, unknown>;

export interface Page {
  items: Item[];
  lastKey?: Key;
}

// ── Reports ─────────────────────────────────────────────────────────────────

export async function getReport(reportId: string): Promise<Item | undefined> {
  return dbGet({ TableName: REPORTS_TABLE, Key: { reportId } });
}

/** Every report is stored with `feed`, so it appears in FeedIndex. */
export async function putReport(report: Item): Promise<void> {
  await dbPut({ TableName: REPORTS_TABLE, Item: { ...report, feed: FEED_PARTITION } });
}

export async function deleteReport(reportId: string): Promise<void> {
  await dbDelete({ TableName: REPORTS_TABLE, Key: { reportId } });
}

interface PageRequest {
  limit: number;
  startKey?: Key;
  newestFirst?: boolean;
}

async function queryIndex(
  indexName: string,
  keyName: string,
  keyValue: string,
  { limit, startKey, newestFirst = true }: PageRequest,
): Promise<Page> {
  return dbQuery({
    TableName: REPORTS_TABLE,
    IndexName: indexName,
    KeyConditionExpression: '#k = :k',
    ExpressionAttributeNames: { '#k': keyName },
    ExpressionAttributeValues: { ':k': keyValue },
    Limit: limit,
    ScanIndexForward: !newestFirst,
    ...(startKey ? { ExclusiveStartKey: startKey } : {}),
  });
}

/** R6 and R7: all reports, on FeedIndex. */
export function listAllReports(page: PageRequest): Promise<Page> {
  return queryIndex('FeedIndex', 'feed', FEED_PARTITION, page);
}

/** R3 and R4: reports in one status, on StatusIndex. */
export function listReportsByStatus(status: string, page: PageRequest): Promise<Page> {
  return queryIndex('StatusIndex', 'status', status, page);
}

/** R5: reports in one ward, on LocationIndex. */
export function listReportsByWard(ward: string, page: PageRequest): Promise<Page> {
  return queryIndex('LocationIndex', 'ward', ward, page);
}

/** R2: a citizen's reports, on SubmitterIndex. */
export function listReportsBySubmitter(userId: string, page: PageRequest): Promise<Page> {
  return queryIndex('SubmitterIndex', 'submittedBy', userId, page);
}

/** R9: the report with a tracking code, on TrackingIndex (keys only, so read it after). */
export async function getReportByCode(code: string): Promise<Item | undefined> {
  const page = await queryIndex('TrackingIndex', 'trackingCode', code, { limit: 1 });
  const reportId = page.items[0]?.reportId as string | undefined;
  return reportId ? getReport(reportId) : undefined;
}

/** For a deleted account: the reports stay for the council, without the person on them. */
export async function detachReportsOf(userId: string, now: string): Promise<number> {
  let detached = 0;
  let lastKey: Key | undefined;
  do {
    const page = await listReportsBySubmitter(userId, { limit: 100, startKey: lastKey });
    await Promise.all(
      page.items.map((report) =>
        dbUpdate({
          TableName: REPORTS_TABLE,
          Key: { reportId: report.reportId },
          UpdateExpression: 'SET submittedByName = :none, updatedAt = :now REMOVE submittedBy',
          ExpressionAttributeValues: { ':none': null, ':now': now },
        }),
      ),
    );
    detached += page.items.length;
    lastKey = page.lastKey;
  } while (lastKey);
  return detached;
}

export async function deleteNotificationsOf(userId: string): Promise<void> {
  let lastKey: Key | undefined;
  do {
    const page = await dbQuery({
      TableName: NOTIFICATIONS_TABLE,
      IndexName: 'UserIndex',
      KeyConditionExpression: 'userId = :u',
      ExpressionAttributeValues: { ':u': userId },
      Limit: 100,
      ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
    });
    await Promise.all(
      page.items.map((n) =>
        dbDelete({ TableName: NOTIFICATIONS_TABLE, Key: { notificationId: n.notificationId } }),
      ),
    );
    lastKey = page.lastKey;
  } while (lastKey);
}

export async function deleteUser(userId: string): Promise<void> {
  await dbDelete({ TableName: USERS_TABLE, Key: { userId } });
}

/** Pending reports, oldest first, for the sweep every minute. */
export async function forEachPendingReport(visit: (reports: Item[]) => Promise<void>) {
  let lastKey: Key | undefined;
  do {
    const page = await listReportsByStatus('pending', {
      limit: 100,
      startKey: lastKey,
      newestFirst: false,
    });
    await visit(page.items);
    lastKey = page.lastKey;
  } while (lastKey);
}

/** Admin override; returns the report as it was, or undefined when there is none. */
export async function setReportStatus(
  reportId: string,
  status: string,
  now: string,
): Promise<Item | undefined> {
  try {
    const result = await dbUpdate({
      TableName: REPORTS_TABLE,
      Key: { reportId },
      UpdateExpression: 'SET #s = :s, updatedAt = :now',
      ExpressionAttributeNames: { '#s': 'status' },
      ExpressionAttributeValues: { ':s': status, ':now': now },
      ConditionExpression: 'attribute_exists(reportId)',
      ReturnValues: 'ALL_OLD',
    });
    return result.Attributes;
  } catch (error) {
    if ((error as { name?: string }).name === 'ConditionalCheckFailedException') return undefined;
    throw error;
  }
}

/** Sets an admin's priority; returns the report as it was, or undefined if missing. */
export async function setReportPriority(
  reportId: string,
  priority: Priority,
  now: string,
): Promise<Item | undefined> {
  try {
    const result = await dbUpdate({
      TableName: REPORTS_TABLE,
      Key: { reportId },
      UpdateExpression: 'SET priority = :p, prioritySource = :src, updatedAt = :now',
      ExpressionAttributeValues: { ':p': priority, ':src': 'admin', ':now': now },
      ConditionExpression: 'attribute_exists(reportId)',
      ReturnValues: 'ALL_OLD',
    });
    return result.Attributes;
  } catch (error) {
    if ((error as { name?: string }).name === 'ConditionalCheckFailedException') return undefined;
    throw error;
  }
}

/**
 * Moves a not-yet-started task covering only this report to the new priority, with its
 * SLA start limit counted again from the task's creation. Other tasks are left alone.
 */
export async function setSoleTaskPriority(
  taskId: string,
  reportId: string,
  priority: Priority,
  now: string,
): Promise<void> {
  const task = await getTask(taskId);
  if (!task || task.status !== 'assigned') return;
  if (!Array.isArray(task.reportIds) || task.reportIds.length !== 1) return;
  if (task.reportIds[0] !== reportId || typeof task.createdAt !== 'string') return;
  try {
    await dbUpdate({
      TableName: TASKS_TABLE,
      Key: { taskId },
      UpdateExpression: 'SET priority = :p, startBy = :by, updatedAt = :now',
      ConditionExpression: '#s = :assigned',
      ExpressionAttributeNames: { '#s': 'status' },
      ExpressionAttributeValues: {
        ':p': priority,
        ':by': startByFor(task.createdAt, priority),
        ':now': now,
        ':assigned': 'assigned',
      },
    });
  } catch (error) {
    if ((error as { name?: string }).name !== 'ConditionalCheckFailedException') throw error;
  }
}

export async function setLike(reportId: string, userId: string, liked: boolean): Promise<void> {
  await dbUpdate({
    TableName: REPORTS_TABLE,
    Key: { reportId },
    UpdateExpression: liked ? 'ADD likedBy :users' : 'DELETE likedBy :users',
    ExpressionAttributeValues: { ':users': new Set([userId]) },
  });
}

export async function appendComment(reportId: string, comment: Item): Promise<void> {
  await dbUpdate({
    TableName: REPORTS_TABLE,
    Key: { reportId },
    UpdateExpression: 'SET comments = list_append(if_not_exists(comments, :empty), :comment)',
    ExpressionAttributeValues: { ':empty': [], ':comment': [comment] },
  });
}

/**
 * Records that admins were alerted about a report nobody could be assigned to. Returns
 * false when they were already alerted within the cooldown, so they are not alerted again.
 */
export async function markManualAlert(
  reportId: string,
  reason: string,
  now: string,
  cooldownSince: string,
): Promise<boolean> {
  try {
    await dbUpdate({
      TableName: REPORTS_TABLE,
      Key: { reportId },
      UpdateExpression:
        'SET manualAssignmentAlertedAt = :now, manualAssignmentAlertReason = :reason',
      ExpressionAttributeValues: { ':now': now, ':reason': reason, ':cooldown': cooldownSince },
      ConditionExpression:
        'attribute_exists(reportId) AND (attribute_not_exists(manualAssignmentAlertedAt) OR manualAssignmentAlertedAt < :cooldown)',
    });
    return true;
  } catch (error) {
    if ((error as { name?: string }).name === 'ConditionalCheckFailedException') return false;
    throw error;
  }
}

/**
 * Creates the automatic task and assigns the report to it in one transaction, so a
 * report that stopped being pending meanwhile gets no task at all.
 */
export async function assignReportToNewTask(
  task: Item,
  crew: { userId: string; name?: string },
  distanceKm: number,
): Promise<void> {
  await createTask(task, [
    {
      Update: {
        TableName: REPORTS_TABLE,
        Key: { reportId: task.reportIds[0] },
        UpdateExpression:
          'SET #s = :assigned, assignedTaskId = :taskId, assignedCrewId = :crewId, assignedCrewName = :crewName, ' +
          'assignedDistanceKm = :dist, assignedAt = :now, updatedAt = :now REMOVE manualAssignmentAlertedAt, manualAssignmentAlertReason',
        ExpressionAttributeNames: { '#s': 'status' },
        ExpressionAttributeValues: {
          ':pending': 'pending',
          ':assigned': 'assigned',
          ':taskId': task.taskId,
          ':crewId': crew.userId,
          ':crewName': crew.name ?? null,
          ':dist': distanceKm,
          ':now': task.createdAt,
        },
        ConditionExpression: 'attribute_exists(reportId) AND #s = :pending',
      },
    },
  ]);
}

// ── Related items ──────────────────────────────────────────────────────────

export async function getTask(taskId: string): Promise<Item | undefined> {
  return dbGet({ TableName: TASKS_TABLE, Key: { taskId } });
}

export async function cacheCrewLocation(userId: string, lat: number, lng: number, now: string) {
  await dbUpdate({
    TableName: USERS_TABLE,
    Key: { userId },
    UpdateExpression: 'SET locationLat = :lat, locationLng = :lng, updatedAt = :now',
    ExpressionAttributeValues: { ':lat': lat, ':lng': lng, ':now': now },
  });
}

/** Sets the home zone unless the person already has one. */
export async function setHomeZoneIfMissing(userId: string, zoneId: string, now: string) {
  try {
    await dbUpdate({
      TableName: USERS_TABLE,
      Key: { userId },
      UpdateExpression: 'SET zoneId = :zone, updatedAt = :now',
      ConditionExpression: 'attribute_exists(userId) AND attribute_not_exists(zoneId)',
      ExpressionAttributeValues: { ':zone': zoneId, ':now': now },
    });
  } catch (error) {
    if ((error as { name?: string }).name !== 'ConditionalCheckFailedException') throw error;
  }
}

export async function updateProfile(userId: string, update: ProfileUpdate) {
  const sets: string[] = [];
  const names: Record<string, string> = {};
  const values: Record<string, unknown> = {};
  if (update.language !== undefined) {
    sets.push('#lang = :lang');
    names['#lang'] = 'language';
    values[':lang'] = update.language;
  }
  if (update.alerts !== undefined) {
    sets.push('alerts = :alerts');
    values[':alerts'] = update.alerts;
  }
  if (update.name !== undefined) {
    sets.push('#n = :name');
    names['#n'] = 'name';
    values[':name'] = update.name;
  }
  if (update.phone !== undefined) {
    sets.push('phone = :phone');
    values[':phone'] = update.phone;
  }
  if (update.zoneId !== undefined) {
    sets.push('zoneId = :zone');
    values[':zone'] = update.zoneId;
  }
  await dbUpdate({
    TableName: USERS_TABLE,
    Key: { userId },
    UpdateExpression: `SET ${sets.join(', ')}`,
    ...(Object.keys(names).length ? { ExpressionAttributeNames: names } : {}),
    ExpressionAttributeValues: values,
  });
}

export async function putNotification(
  notification: {
    userId: string;
    type: string;
    title: string;
    body: string;
    taskId?: string;
    reportId?: string;
  },
  now: string,
): Promise<void> {
  await dbPut({
    TableName: NOTIFICATIONS_TABLE,
    Item: {
      notificationId: crypto.randomUUID(),
      ...notification,
      taskId: notification.taskId ?? null,
      reportId: notification.reportId ?? null,
      read: false,
      createdAt: now,
      expiresAt: notificationExpiresAt(now),
    },
  });
}

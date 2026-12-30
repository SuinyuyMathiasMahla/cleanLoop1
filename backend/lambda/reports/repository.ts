// DynamoDB access for the reports domain. Every read is a Get or a Query on an index
// from docs/api/access-patterns.md; there is no Scan here.
import { dbDelete, dbGet, dbPut, dbQuery, dbTransactWrite, dbUpdate } from '../shared/dynamo';
import { createTask } from '../tasks/repository';
import { FEED_PARTITION, OPEN_STATUSES, REPEAT_STATUS, repeatIdsOf } from './rules';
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

export async function getReport(reportId: string, latest = false): Promise<Item | undefined> {
  return dbGet({ TableName: REPORTS_TABLE, Key: { reportId }, ConsistentRead: latest });
}

/**
 * Stores a new report with `feed`, so it appears in FeedIndex. Returns false, and changes
 * nothing, when a report with this ID is already there.
 */
export async function putNewReport(report: Item): Promise<boolean> {
  try {
    await dbPut({
      TableName: REPORTS_TABLE,
      Item: { ...report, feed: FEED_PARTITION },
      ConditionExpression: 'attribute_not_exists(reportId)',
    });
    return true;
  } catch (error) {
    if ((error as { name?: string }).name === 'ConditionalCheckFailedException') return false;
    throw error;
  }
}

export async function deleteReport(reportId: string): Promise<void> {
  await dbDelete({ TableName: REPORTS_TABLE, Key: { reportId } });
}

// ── Repeat reports of one site ──────────────────────────────────────────────

export async function getReports(reportIds: string[]): Promise<Item[]> {
  const found = await Promise.all(reportIds.map((reportId) => getReport(reportId)));
  return found.filter((report): report is Item => !!report);
}

/** R8: open reports sent since a time, on StatusIndex, one query per open status. */
export async function listOpenReportsSince(since: string): Promise<Item[]> {
  const pages = await Promise.all(
    OPEN_STATUSES.map(async (status) => {
      const items: Item[] = [];
      let startKey: Key | undefined;
      do {
        const page = await listReportsByStatus(status, {
          limit: SEARCH_BATCH,
          startKey,
          from: since,
        });
        items.push(...page.items);
        startKey = page.lastKey;
      } while (startKey);
      return items;
    }),
  );
  return pages.flat();
}

const LINK_ATTEMPTS = 3;

/**
 * Stores a repeat and links it to its site in one transaction. It gets no `feed`, so the
 * lists show the site once. `closed` means the site was cleaned or removed meanwhile, and
 * `exists` that this repeat is already stored; both change nothing.
 */
export async function putRepeat(
  report: Item,
  siteId: string,
): Promise<'stored' | 'exists' | 'closed'> {
  for (let attempt = 1; ; attempt++) {
    try {
      await dbTransactWrite({
        TransactItems: [
          {
            Put: {
              TableName: REPORTS_TABLE,
              Item: { ...report, status: REPEAT_STATUS, parentReportId: siteId },
              ConditionExpression: 'attribute_not_exists(reportId)',
            },
          },
          {
            Update: {
              TableName: REPORTS_TABLE,
              Key: { reportId: siteId },
              UpdateExpression: 'ADD repeatIds :id, repeatCodes :code',
              ConditionExpression: '#s IN (:s0, :s1, :s2)',
              ExpressionAttributeNames: { '#s': 'status' },
              ExpressionAttributeValues: {
                ':id': new Set([report.reportId]),
                ':code': new Set([report.trackingCode]),
                ...Object.fromEntries(OPEN_STATUSES.map((status, i) => [`:s${i}`, status])),
              },
            },
          },
        ],
      });
      return 'stored';
    } catch (error) {
      const { name, CancellationReasons: reasons = [] } = error as {
        name?: string;
        CancellationReasons?: { Code?: string }[];
      };
      if (name !== 'TransactionCanceledException') throw error;
      if (reasons[0]?.Code === 'ConditionalCheckFailed') return 'exists';
      if (reasons[1]?.Code === 'ConditionalCheckFailed') return 'closed';
      // Two neighbours reporting the same site in the same instant
      if (attempt === LINK_ATTEMPTS) throw error;
    }
  }
}

// Reports from before tracking codes can be repeats too, once an admin merges them
const unlinkFromSite = (repeat: Item) => ({
  TableName: REPORTS_TABLE,
  Key: { reportId: repeat.parentReportId as string },
  UpdateExpression: `DELETE repeatIds :id${repeat.trackingCode ? ', repeatCodes :code' : ''}`,
  ConditionExpression: 'attribute_exists(reportId)',
  ExpressionAttributeValues: {
    ':id': new Set([repeat.reportId]),
    ...(repeat.trackingCode ? { ':code': new Set([repeat.trackingCode]) } : {}),
  },
});

/** One transaction holds 100 items: the repeats that move, the two reports and the task. */
export const MAX_REPEATS_TO_MOVE = 90;

/** What happens to the task of a report that joins another, before its crew has started. */
function taskWithout(task: Item, reportId: string, by: string, now: string) {
  const left = (task.reportIds as string[]).filter((id) => id !== reportId);
  const only = left.length === 0;
  return {
    TableName: TASKS_TABLE,
    Key: { taskId: task.taskId },
    UpdateExpression: only
      ? 'SET #s = :cancelled, cancelReason = :reason, cancelledAt = :now, cancelledBy = :by, updatedAt = :now'
      : 'SET reportIds = :left, updatedAt = :now',
    ConditionExpression: '#s = :before AND reportIds = :all',
    ExpressionAttributeNames: { '#s': 'status' },
    ExpressionAttributeValues: {
      ':before': task.status,
      ':all': task.reportIds,
      ':now': now,
      ...(only
        ? { ':cancelled': 'cancelled', ':reason': MERGED_REASON, ':by': by }
        : { ':left': left }),
    },
  };
}
const MERGED_REASON = 'The place was reported twice and is cleaned in another task';

/**
 * Turns an open report, with everything grouped under it, into repeats of `site`, and takes
 * it off its task. Returns false, and changes nothing, when any of them changed meanwhile.
 */
export async function mergeInto(
  site: Item,
  joining: Item,
  task: Item | undefined,
  by: string,
  now: string,
): Promise<boolean> {
  const repeatIds = repeatIdsOf(joining);
  const codes = [joining.trackingCode, ...(joining.repeatCodes ?? [])].filter(Boolean);
  try {
    await dbTransactWrite({
      TransactItems: [
        {
          Update: {
            TableName: REPORTS_TABLE,
            Key: { reportId: joining.reportId },
            UpdateExpression:
              'SET #s = :repeat, parentReportId = :site, mergedAt = :now, mergedBy = :by, ' +
              'updatedAt = :now REMOVE feed, repeatIds, repeatCodes, assignedTaskId, ' +
              'assignedCrewId, assignedCrewName, assignedDistanceKm, assignedAt, ' +
              'manualAssignmentAlertedAt, manualAssignmentAlertReason',
            ConditionExpression: `#s = :before AND ${
              repeatIds.length ? 'repeatIds = :moving' : 'attribute_not_exists(repeatIds)'
            }`,
            ExpressionAttributeNames: { '#s': 'status' },
            ExpressionAttributeValues: {
              ':repeat': REPEAT_STATUS,
              ':before': joining.status,
              ':site': site.reportId,
              ':by': by,
              ':now': now,
              ...(repeatIds.length ? { ':moving': new Set(repeatIds) } : {}),
            },
          },
        },
        {
          Update: {
            TableName: REPORTS_TABLE,
            Key: { reportId: site.reportId },
            UpdateExpression: `ADD repeatIds :ids${codes.length ? ', repeatCodes :codes' : ''}`,
            ConditionExpression: '#s = :before',
            ExpressionAttributeNames: { '#s': 'status' },
            ExpressionAttributeValues: {
              ':before': site.status,
              ':ids': new Set([joining.reportId, ...repeatIds]),
              ...(codes.length ? { ':codes': new Set(codes) } : {}),
            },
          },
        },
        ...repeatIds.map((reportId) => ({
          Update: {
            TableName: REPORTS_TABLE,
            Key: { reportId },
            UpdateExpression: 'SET parentReportId = :site, updatedAt = :now',
            ConditionExpression: 'parentReportId = :joining',
            ExpressionAttributeValues: {
              ':site': site.reportId,
              ':joining': joining.reportId,
              ':now': now,
            },
          },
        })),
        ...(task ? [{ Update: taskWithout(task, joining.reportId, by, now) }] : []),
      ],
    });
    return true;
  } catch (error) {
    if ((error as { name?: string }).name === 'TransactionCanceledException') return false;
    throw error;
  }
}

/**
 * Makes a repeat a report of its own, waiting for a crew. `slaEscalatedAt` is set for the
 * same reason as in reopenReport. Returns false when it is no longer a repeat of that site.
 */
export async function separateRepeat(repeat: Item, by: string, now: string): Promise<boolean> {
  try {
    await dbTransactWrite({
      TransactItems: [
        {
          Update: {
            TableName: REPORTS_TABLE,
            Key: { reportId: repeat.reportId },
            UpdateExpression:
              'SET #s = :pending, feed = :feed, separatedAt = :now, separatedBy = :by, ' +
              'slaEscalatedAt = :now, updatedAt = :now REMOVE parentReportId',
            ConditionExpression: '#s = :repeat AND parentReportId = :site',
            ExpressionAttributeNames: { '#s': 'status' },
            ExpressionAttributeValues: {
              ':pending': 'pending',
              ':repeat': REPEAT_STATUS,
              ':feed': FEED_PARTITION,
              ':site': repeat.parentReportId,
              ':by': by,
              ':now': now,
            },
          },
        },
        { Update: unlinkFromSite(repeat) },
      ],
    });
    return true;
  } catch (error) {
    if ((error as { name?: string }).name === 'TransactionCanceledException') return false;
    throw error;
  }
}

export async function deleteRepeat(repeat: Item): Promise<void> {
  await dbTransactWrite({
    TransactItems: [
      { Delete: { TableName: REPORTS_TABLE, Key: { reportId: repeat.reportId } } },
      { Update: unlinkFromSite(repeat) },
    ],
  });
}

interface PageRequest {
  limit: number;
  startKey?: Key;
  newestFirst?: boolean;
  /** ISO instants that `createdAt` must lie between, both included. */
  from?: string;
  to?: string;
}

async function queryIndex(
  indexName: string,
  keyName: string,
  keyValue: string,
  { limit, startKey, newestFirst = true, from, to }: PageRequest,
): Promise<Page> {
  return dbQuery({
    TableName: REPORTS_TABLE,
    IndexName: indexName,
    KeyConditionExpression: from || to ? '#k = :k AND createdAt BETWEEN :from AND :to' : '#k = :k',
    ExpressionAttributeNames: { '#k': keyName },
    ExpressionAttributeValues: {
      ':k': keyValue,
      ...(from || to ? { ':from': from ?? '0', ':to': to ?? '9' } : {}),
    },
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

/** Reports read per query, and at most per request, while looking for matches. */
const SEARCH_BATCH = 200;
const SEARCH_READ_LIMIT = 2000;

/**
 * R12: the reports `matches` accepts, newest first, from the narrowest index: StatusIndex
 * with a status, LocationIndex with a ward, else FeedIndex. One call reads at most
 * SEARCH_READ_LIMIT reports, so a page can hold fewer than `limit` and still have a lastKey.
 */
export async function findReports(
  by: { status?: string; ward?: string },
  matches: (report: Item) => boolean,
  { limit, startKey, from, to }: PageRequest,
): Promise<Page> {
  const [indexName, keyName, keyValue] = by.status
    ? ['StatusIndex', 'status', by.status]
    : by.ward
      ? ['LocationIndex', 'ward', by.ward]
      : ['FeedIndex', 'feed', FEED_PARTITION];
  const items: Item[] = [];
  let lastKey = startKey;
  for (let read = 0; read < SEARCH_READ_LIMIT; read += SEARCH_BATCH) {
    const page = await queryIndex(indexName, keyName, keyValue, {
      limit: SEARCH_BATCH,
      startKey: lastKey,
      from,
      to,
    });
    for (const [i, report] of page.items.entries()) {
      if (!matches(report)) continue;
      items.push(report);
      if (items.length < limit) continue;
      // Full in the middle of a batch: the next page starts after this report.
      const more = i < page.items.length - 1 || page.lastKey;
      const { reportId, createdAt } = report;
      return more ? { items, lastKey: { reportId, [keyName]: keyValue, createdAt } } : { items };
    }
    lastKey = page.lastKey;
    if (!lastKey) break;
  }
  return { items, lastKey };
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

/**
 * Puts a cleaned report back in the queue, free of its finished task. `slaEscalatedAt` is
 * set because the report is old: the watchdog would call it overdue before the next sweep
 * could assign it. Returns false, and changes nothing, when it is no longer resolved.
 */
export async function reopenReport(
  reportId: string,
  by: string,
  reason: string,
  now: string,
): Promise<boolean> {
  try {
    await dbUpdate({
      TableName: REPORTS_TABLE,
      Key: { reportId },
      UpdateExpression:
        'SET #s = :pending, reopenedAt = :now, reopenedBy = :by, reopenReason = :reason, ' +
        'slaEscalatedAt = :now, updatedAt = :now ' +
        'REMOVE assignedTaskId, assignedCrewId, assignedCrewName, assignedDistanceKm, ' +
        'assignedAt, startedAt, completedAt, manualAssignmentAlertedAt, manualAssignmentAlertReason',
      ExpressionAttributeNames: { '#s': 'status' },
      ExpressionAttributeValues: {
        ':pending': 'pending',
        ':resolved': 'resolved',
        ':by': by,
        ':reason': reason,
        ':now': now,
      },
      ConditionExpression: '#s = :resolved',
    });
    return true;
  } catch (error) {
    if ((error as { name?: string }).name === 'ConditionalCheckFailedException') return false;
    throw error;
  }
}

/**
 * Gives a report that named only its area the spot an admin put it on. Returns false when it
 * was placed or closed in the meantime.
 */
export async function placeReport(
  reportId: string,
  { lat, lng, ward }: { lat: number; lng: number; ward?: string },
  by: string,
  now: string,
): Promise<boolean> {
  try {
    await dbUpdate({
      TableName: REPORTS_TABLE,
      Key: { reportId },
      UpdateExpression:
        'SET lat = :lat, lng = :lng, locationPrecision = :exact, placedAt = :now, ' +
        `placedBy = :by, updatedAt = :now${ward ? ', ward = :ward' : ''} ` +
        'REMOVE manualAssignmentAlertedAt, manualAssignmentAlertReason',
      ConditionExpression: 'locationPrecision = :area AND NOT #s IN (:resolved, :repeat)',
      ExpressionAttributeNames: { '#s': 'status' },
      ExpressionAttributeValues: {
        ':lat': lat,
        ':lng': lng,
        ':exact': 'exact',
        ':area': 'area',
        ':resolved': 'resolved',
        ':repeat': REPEAT_STATUS,
        ':by': by,
        ':now': now,
        ...(ward ? { ':ward': ward } : {}),
      },
    });
    return true;
  } catch (error) {
    if ((error as { name?: string }).name === 'ConditionalCheckFailedException') return false;
    throw error;
  }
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
    },
  });
}

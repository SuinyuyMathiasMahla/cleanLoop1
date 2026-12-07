// DynamoDB access for notifications. A user's notifications come from UserIndex, and
// broadcasts find their recipients through RoleIndex; there is no Scan here.
import { dbDelete, dbGet, dbPut, dbQuery, dbUpdate } from '../shared/dynamo';
import { forEachUserWithRole, UserItem } from '../shared/users';
import type { Notification } from './rules';

const NOTIFICATIONS_TABLE = process.env.NOTIFICATIONS_TABLE!;
const USERS_TABLE = process.env.USERS_TABLE!;

type Key = Record<string, unknown>;

/** N1: one page of a user's notifications, newest first. */
export async function listForUser(
  userId: string,
  options: { limit: number; startKey?: Key; unreadOnly: boolean },
): Promise<{ items: Notification[]; lastKey?: Key }> {
  return dbQuery({
    TableName: NOTIFICATIONS_TABLE,
    IndexName: 'UserIndex',
    KeyConditionExpression: 'userId = :uid',
    ExpressionAttributeValues: {
      ':uid': userId,
      ...(options.unreadOnly ? { ':false': false } : {}),
    },
    ...(options.unreadOnly
      ? { FilterExpression: '#r = :false', ExpressionAttributeNames: { '#r': 'read' } }
      : {}),
    ScanIndexForward: false,
    Limit: options.limit,
    ...(options.startKey ? { ExclusiveStartKey: options.startKey } : {}),
  });
}

/** Every unread notification of a user, following all pages. */
export async function listUnreadIds(userId: string): Promise<string[]> {
  const ids: string[] = [];
  let lastKey: Key | undefined;
  do {
    const page = await dbQuery({
      TableName: NOTIFICATIONS_TABLE,
      IndexName: 'UserIndex',
      KeyConditionExpression: 'userId = :uid',
      FilterExpression: '#r = :false',
      ExpressionAttributeNames: { '#r': 'read' },
      ExpressionAttributeValues: { ':uid': userId, ':false': false },
      ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
    });
    ids.push(...page.items.map((n) => n.notificationId as string));
    lastKey = page.lastKey;
  } while (lastKey);
  return ids;
}

/** N2 */
export async function getNotification(notificationId: string): Promise<Notification | undefined> {
  return dbGet({ TableName: NOTIFICATIONS_TABLE, Key: { notificationId } });
}

export async function markRead(notificationId: string): Promise<void> {
  await dbUpdate({
    TableName: NOTIFICATIONS_TABLE,
    Key: { notificationId },
    UpdateExpression: 'SET #r = :true',
    ExpressionAttributeNames: { '#r': 'read' },
    ExpressionAttributeValues: { ':true': true },
  });
}

export async function deleteNotification(notificationId: string): Promise<void> {
  await dbDelete({ TableName: NOTIFICATIONS_TABLE, Key: { notificationId } });
}

export async function putNotification(item: Notification): Promise<void> {
  await dbPut({ TableName: NOTIFICATIONS_TABLE, Item: item });
}

/** U6: recipients of a broadcast, a page at a time, through RoleIndex. */
export function forEachRecipient(
  roles: readonly string[],
  visit: (users: UserItem[]) => Promise<void>,
): Promise<void> {
  return forEachUserWithRole(roles, visit);
}

export async function setPushToken(userId: string, token: string, now: string): Promise<void> {
  await dbUpdate({
    TableName: USERS_TABLE,
    Key: { userId },
    UpdateExpression: 'SET expoPushToken = :token, updatedAt = :now',
    ExpressionAttributeValues: { ':token': token, ':now': now },
    ConditionExpression: 'attribute_exists(userId)',
  });
}

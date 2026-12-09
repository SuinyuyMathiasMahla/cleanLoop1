// Reading user profiles from UsersTable, shared by the domains that need names, push
// tokens or everyone with a role. Lookups by role use RoleIndex, never a scan.
import { dbBatchGet, dbGet, dbQuery } from './dynamo';

const USERS_TABLE = process.env.USERS_TABLE!;

export type UserItem = Record<string, any>;

export { ROLE_SPELLINGS } from './roles';

export async function getUser(userId: string): Promise<UserItem | undefined> {
  return dbGet({ TableName: USERS_TABLE, Key: { userId } });
}

export async function getUsers(userIds: string[]): Promise<Map<string, UserItem>> {
  const users = await dbBatchGet(
    USERS_TABLE,
    [...new Set(userIds)].map((userId) => ({ userId })),
  );
  return new Map(users.map((user) => [user.userId as string, user as UserItem]));
}

/** Visits everyone with any of the given roles, a page of up to 100 at a time. */
export async function forEachUserWithRole(
  roles: readonly string[],
  visit: (users: UserItem[]) => Promise<void>,
): Promise<void> {
  for (const role of roles) {
    let lastKey: Record<string, unknown> | undefined;
    do {
      const page = await dbQuery({
        TableName: USERS_TABLE,
        IndexName: 'RoleIndex',
        KeyConditionExpression: '#r = :r',
        ExpressionAttributeNames: { '#r': 'role' },
        ExpressionAttributeValues: { ':r': role },
        Limit: 100,
        ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
      });
      if (page.items.length > 0) await visit(page.items);
      lastKey = page.lastKey;
    } while (lastKey);
  }
}

/** Visits everyone whose home zone is `zoneId`, through ZoneIndex, a page at a time. */
export async function forEachUserInZone(
  zoneId: string,
  visit: (users: UserItem[]) => Promise<void>,
): Promise<void> {
  let lastKey: Record<string, unknown> | undefined;
  do {
    const page = await dbQuery({
      TableName: USERS_TABLE,
      IndexName: 'ZoneIndex',
      KeyConditionExpression: 'zoneId = :z',
      ExpressionAttributeValues: { ':z': zoneId },
      Limit: 100,
      ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
    });
    if (page.items.length > 0) await visit(page.items);
    lastKey = page.lastKey;
  } while (lastKey);
}

export async function listUsersWithRole(roles: readonly string[]): Promise<UserItem[]> {
  const users: UserItem[] = [];
  await forEachUserWithRole(roles, async (page) => {
    users.push(...page);
  });
  return users;
}

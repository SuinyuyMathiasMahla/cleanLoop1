// Cognito access for crew accounts: the user directory beside the DynamoDB profiles.
import {
  AdminAddUserToGroupCommand,
  AdminCreateUserCommand,
  AdminDeleteUserCommand,
  AdminGetUserCommand,
  AdminSetUserPasswordCommand,
  CognitoIdentityProviderClient,
  CreateGroupCommand,
  GetGroupCommand,
  ListUsersInGroupCommand,
  UserType,
} from '@aws-sdk/client-cognito-identity-provider';
import { CREW_GROUP, DirectoryUser } from './rules';

const cognito = new CognitoIdentityProviderClient({});
const USER_POOL_ID = process.env.USER_POOL_ID!;

type Attribute = { Name?: string; Value?: string };

function attributesOf(attributes: Attribute[] | undefined): Record<string, string | undefined> {
  return Object.fromEntries((attributes ?? []).map((a) => [a.Name ?? '', a.Value]));
}

function toDirectoryUser(user: UserType): DirectoryUser {
  return {
    username: user.Username!,
    attributes: attributesOf(user.Attributes),
    enabled: !!user.Enabled,
    lastModified: user.UserLastModifiedDate?.toISOString(),
  };
}

export async function ensureCrewGroup(): Promise<void> {
  try {
    await cognito.send(new GetGroupCommand({ UserPoolId: USER_POOL_ID, GroupName: CREW_GROUP }));
  } catch (e) {
    if ((e as { name?: string }).name !== 'ResourceNotFoundException') throw e;
    await cognito.send(
      new CreateGroupCommand({
        UserPoolId: USER_POOL_ID,
        GroupName: CREW_GROUP,
        Description: 'Waste collection crew members',
      }),
    );
  }
}

/** Creates the account without sending Cognito's invitation; returns its username and sub. */
export async function createCrewUser(fields: {
  email: string;
  name: string;
  phone: string | null;
  temporaryPassword: string;
}): Promise<{ username: string; sub?: string }> {
  const result = await cognito.send(
    new AdminCreateUserCommand({
      UserPoolId: USER_POOL_ID,
      Username: fields.email,
      TemporaryPassword: fields.temporaryPassword,
      MessageAction: 'SUPPRESS',
      UserAttributes: [
        { Name: 'email', Value: fields.email },
        { Name: 'email_verified', Value: 'true' },
        { Name: 'name', Value: fields.name },
        ...(fields.phone ? [{ Name: 'phone_number', Value: fields.phone }] : []),
        { Name: 'custom:role', Value: 'crew' },
      ],
    }),
  );
  return {
    username: result.User!.Username!,
    sub: attributesOf(result.User?.Attributes).sub,
  };
}

export async function getDirectoryUser(username: string): Promise<DirectoryUser> {
  const user = await cognito.send(
    new AdminGetUserCommand({ UserPoolId: USER_POOL_ID, Username: username }),
  );
  return {
    username: user.Username!,
    attributes: attributesOf(user.UserAttributes),
    enabled: !!user.Enabled,
  };
}

export async function addToCrewGroup(username: string): Promise<void> {
  await cognito.send(
    new AdminAddUserToGroupCommand({
      UserPoolId: USER_POOL_ID,
      Username: username,
      GroupName: CREW_GROUP,
    }),
  );
}

/** Makes the admin's password permanent, so the crew member is not asked to change it. */
export async function setPermanentPassword(username: string, password: string): Promise<void> {
  await cognito.send(
    new AdminSetUserPasswordCommand({
      UserPoolId: USER_POOL_ID,
      Username: username,
      Password: password,
      Permanent: true,
    }),
  );
}

export async function deleteUser(username: string): Promise<void> {
  await cognito.send(new AdminDeleteUserCommand({ UserPoolId: USER_POOL_ID, Username: username }));
}

/** Every member of the CREW group, following Cognito's pages of 60. */
export async function listCrewUsers(): Promise<DirectoryUser[]> {
  const users: DirectoryUser[] = [];
  let nextToken: string | undefined;
  do {
    const page = await cognito.send(
      new ListUsersInGroupCommand({
        UserPoolId: USER_POOL_ID,
        GroupName: CREW_GROUP,
        ...(nextToken ? { NextToken: nextToken } : {}),
      }),
    );
    users.push(...(page.Users ?? []).map(toDirectoryUser));
    nextToken = page.NextToken;
  } while (nextToken);
  return users;
}

/** The username of the crew member with this sub, or the sub itself when none matches. */
export async function findUsernameBySub(userId: string): Promise<string> {
  const users = await listCrewUsers();
  return users.find((user) => user.attributes.sub === userId)?.username ?? userId;
}

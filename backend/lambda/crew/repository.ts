// DynamoDB access for crew profiles in UsersTable. Crew are listed through RoleIndex;
// there is no Scan here.
import { dbGet, dbPut, dbUpdate } from '../shared/dynamo';
import { listUsersWithRole, ROLE_SPELLINGS } from '../shared/users';
import type { Coordinates, Profile } from './rules';

const USERS_TABLE = process.env.USERS_TABLE!;

export async function getProfile(userId: string): Promise<Profile | undefined> {
  return dbGet({ TableName: USERS_TABLE, Key: { userId } });
}

export async function putProfile(profile: Profile): Promise<void> {
  await dbPut({ TableName: USERS_TABLE, Item: profile });
}

/** U4: every crew profile, in either spelling of the role. */
export function listCrewProfiles(): Promise<Profile[]> {
  return listUsersWithRole(ROLE_SPELLINGS.crew);
}

export async function setLocation(
  userId: string,
  location: string,
  coordinates: Coordinates,
  now: string,
): Promise<void> {
  await dbUpdate({
    TableName: USERS_TABLE,
    Key: { userId },
    UpdateExpression:
      'SET locationText = :location, locationLat = :lat, locationLng = :lng, updatedAt = :now',
    ExpressionAttributeValues: {
      ':location': location,
      ':lat': coordinates.lat,
      ':lng': coordinates.lng,
      ':now': now,
    },
  });
}

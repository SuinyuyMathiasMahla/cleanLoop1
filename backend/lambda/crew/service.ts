// Use cases for crew accounts: what each /crew endpoint does, in terms of the rules, the
// Cognito directory and the profile repository. Nothing here knows about HTTP events.
import { geocodeBueaLocation } from '../shared/geocoding';
import * as directory from './directory';
import * as repo from './repository';
import * as rules from './rules';

export class ServiceError extends Error {
  constructor(
    public readonly status: 400 | 403 | 404 | 409 | 500,
    message: string,
  ) {
    super(message);
  }
}

export interface Caller {
  userId: string;
  isAdmin: boolean;
}

const badRequest = (message: string) => new ServiceError(400, message);
const notFound = () => new ServiceError(404, 'Crew member not found');

function requireAdmin(caller: Caller | null) {
  if (!caller?.isAdmin) throw new ServiceError(403, 'Admin only');
}

const nameOf = (e: unknown) => (e as { name?: string }).name;
const messageOf = (e: unknown) => (e as { message?: string }).message ?? String(e);

/** Typed coordinates win; otherwise the location text is geocoded. */
async function coordinatesFor(location: string, typed?: rules.Coordinates) {
  if (typed) return typed;
  const found = await geocodeBueaLocation(location);
  if (!found) throw badRequest(rules.GEOCODING_UNAVAILABLE);
  return found;
}

async function usernameFor(userId: string, profile?: rules.Profile): Promise<string> {
  return profile?.cognitoUsername ?? (await directory.findUsernameBySub(userId));
}

// ── POST /crew ─────────────────────────────────────────────────────────────

export async function createCrew(caller: Caller | null, body: Record<string, any>) {
  requireAdmin(caller);
  const fields = rules.parseNewCrew(body);
  if ('error' in fields) throw badRequest(fields.error);

  await directory.ensureCrewGroup();
  // Before the account exists, so a failed lookup leaves nothing half made
  const coordinates = await coordinatesFor(fields.location, fields.coordinates);

  let account: { username: string; sub?: string };
  try {
    account = await directory.createCrewUser(fields);
  } catch (e) {
    if (nameOf(e) === 'UsernameExistsException') {
      throw new ServiceError(409, 'A user with that email already exists');
    }
    console.error('AdminCreateUser error:', e);
    throw new ServiceError(500, `Failed to create Cognito user: ${messageOf(e)}`);
  }

  const userId = account.sub ?? (await directory.getDirectoryUser(account.username)).attributes.sub;
  if (!userId) throw new ServiceError(500, 'Could not resolve the crew member Cognito subject');

  try {
    await directory.addToCrewGroup(account.username);
  } catch (e) {
    console.error('AdminAddUserToGroup error:', e);
    throw new ServiceError(500, `User created but failed to add to CREW group: ${messageOf(e)}`);
  }
  await directory
    .setPermanentPassword(account.username, fields.temporaryPassword)
    .catch((e) => console.error('AdminSetUserPassword error:', e));

  await repo.putProfile(
    rules.newCrewProfile(fields, userId, account.username, coordinates, new Date().toISOString()),
  );

  return {
    crew: {
      crewId: userId,
      cognitoUsername: account.username,
      name: fields.name,
      email: fields.email,
      phone: fields.phone,
      location: fields.location,
      locationLat: coordinates.lat,
      locationLng: coordinates.lng,
      status: 'active',
      activeTasks: 0,
      lastLogin: null,
    },
  };
}

// ── GET /crew ──────────────────────────────────────────────────────────────

/**
 * Cognito's CREW group is the list; DynamoDB profiles add the location. A member with no
 * matching profile gets one, so automatic assignment can find them.
 */
export async function listCrew(caller: Caller | null) {
  requireAdmin(caller);
  const users = await directory.listCrewUsers();
  const profiles = new Map<string, rules.Profile>();
  if (users.length > 0) {
    for (const profile of await repo.listCrewProfiles()) {
      profiles.set(profile.userId, profile);
      if (profile.cognitoUsername) profiles.set(profile.cognitoUsername, profile);
    }
  }

  const now = new Date().toISOString();
  const crew = await Promise.all(
    users.map(async (user) => {
      const userId = user.attributes.sub ?? profiles.get(user.username)?.userId ?? user.username;
      let profile = profiles.get(user.username) ?? profiles.get(userId);
      const repaired = rules.reconcileProfile(user, profile, now);
      if (repaired) {
        await repo.putProfile(repaired);
        profile = repaired;
      }
      return rules.crewView(user, profile ?? {}, userId);
    }),
  );
  return { crew, total: crew.length };
}

// ── GET /crew/{userId} ─────────────────────────────────────────────────────

export async function getCrewMember(caller: Caller | null, userId: string | undefined) {
  requireAdmin(caller);
  if (!userId) throw badRequest('userId required');
  const profile = (await repo.getProfile(userId)) ?? {};
  try {
    const user = await directory.getDirectoryUser(await usernameFor(userId, profile));
    return { crew: { ...rules.crewView(user, profile, userId), lastLogin: null } };
  } catch (e) {
    if (nameOf(e) === 'UserNotFoundException') throw notFound();
    throw e;
  }
}

// ── PATCH /crew/{userId} ───────────────────────────────────────────────────

export async function updateCrewLocation(
  caller: Caller | null,
  userId: string | undefined,
  body: Record<string, any>,
) {
  requireAdmin(caller);
  const update = rules.parseLocationUpdate(body);
  if (!userId || 'error' in update) {
    throw badRequest('error' in update ? update.error : 'userId and location are required');
  }
  const profile = await repo.getProfile(userId);
  if (!profile?.cognitoUsername) throw notFound();

  const coordinates = await coordinatesFor(update.location, update.coordinates);
  await repo.setLocation(userId, update.location, coordinates, new Date().toISOString());
  return {
    crewId: userId,
    location: update.location,
    locationLat: coordinates.lat,
    locationLng: coordinates.lng,
  };
}

// ── DELETE /crew/{userId} ──────────────────────────────────────────────────

export async function deleteCrew(caller: Caller | null, userId: string | undefined) {
  requireAdmin(caller);
  if (!userId) throw badRequest('userId required');
  try {
    await directory.deleteUser(await usernameFor(userId, await repo.getProfile(userId)));
  } catch (e) {
    if (nameOf(e) === 'UserNotFoundException') throw notFound();
    console.error('AdminDeleteUser error:', e);
    throw e;
  }
  return { userId, status: 'deleted' };
}

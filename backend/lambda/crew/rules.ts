// Pure business rules for crew profiles. Nothing here reads the clock, the network or a
// table, so every rule is unit tested in rules.test.ts. The nearest-crew choice used by
// automatic assignment lives in reports/rules.ts, next to the report it serves.

export const CREW_GROUP = 'CREW';

export const GEOCODING_UNAVAILABLE =
  'Google geocoding is unavailable. Enter latitude and longitude, or enable billing for the Google Geocoding API.';

/** Phone numbers are stored without spaces, dashes, brackets or dots. */
export function sanitisePhone(phone: string): string {
  return phone.replace(/[\s\-().]/g, '');
}

export interface Coordinates {
  lat: number;
  lng: number;
}

/**
 * Coordinates typed by the admin. Undefined when both are blank (so the location
 * text is geocoded instead); an error when either is given but not a valid position.
 */
export function parseCoordinates(
  latInput: unknown,
  lngInput: unknown,
): Coordinates | { error: string } | undefined {
  const isBlank = (value: unknown) => value === undefined || value === null || value === '';
  if (isBlank(latInput) && isBlank(lngInput)) return undefined;
  const lat = Number(latInput);
  const lng = Number(lngInput);
  if (
    isBlank(latInput) ||
    isBlank(lngInput) ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return { error: 'Latitude and longitude must both be valid coordinates.' };
  }
  return { lat, lng };
}

export interface NewCrewFields {
  name: string;
  email: string;
  phone: string | null;
  location: string;
  temporaryPassword: string;
  coordinates?: Coordinates;
}

/** Checks the body of `POST /crew`. */
export function parseNewCrew(body: Record<string, any>): NewCrewFields | { error: string } {
  const { name, email, temporaryPassword } = body;
  if (!name || !email || !temporaryPassword) {
    return { error: 'name, email, and temporaryPassword are required' };
  }
  const location = typeof body.location === 'string' ? body.location.trim() : '';
  if (!location) {
    return { error: 'A crew location in Buea is required for distance-based assignment' };
  }
  const coordinates = parseCoordinates(body.locationLat, body.locationLng);
  if (coordinates && 'error' in coordinates) return coordinates;
  return {
    name,
    email,
    phone: body.phone ? sanitisePhone(String(body.phone)) : null,
    location,
    temporaryPassword,
    ...(coordinates ? { coordinates } : {}),
  };
}

/** Checks the body of `PATCH /crew/{userId}`. */
export function parseLocationUpdate(
  body: Record<string, any>,
): { location: string; coordinates?: Coordinates } | { error: string } {
  const location = typeof body.location === 'string' ? body.location.trim() : '';
  if (!location) return { error: 'userId and location are required' };
  const coordinates = parseCoordinates(body.locationLat, body.locationLng);
  if (coordinates && 'error' in coordinates) return coordinates;
  return { location, ...(coordinates ? { coordinates } : {}) };
}

/** A Cognito user reduced to what the crew pages need. */
export interface DirectoryUser {
  username: string;
  attributes: Record<string, string | undefined>;
  enabled: boolean;
  lastModified?: string;
}

export type Profile = Record<string, any>;

/**
 * The profile a Cognito crew member should have. Returns null when the stored profile
 * already matches, so nothing is written; otherwise the merged profile to store.
 */
export function reconcileProfile(
  user: DirectoryUser,
  stored: Profile | undefined,
  now: string,
): Profile | null {
  const userId = user.attributes.sub ?? stored?.userId ?? user.username;
  const profile = stored ?? {};
  if (profile.userId === userId && profile.cognitoUsername === user.username) return null;
  return {
    ...profile,
    userId,
    cognitoSub: userId,
    cognitoUsername: user.username,
    role: 'CREW',
    name: profile.name ?? user.attributes.name ?? '',
    email: profile.email ?? user.attributes.email ?? '',
    phone: profile.phone ?? user.attributes.phone_number ?? null,
    status: user.enabled ? 'active' : 'inactive',
    createdAt: profile.createdAt ?? now,
    updatedAt: now,
  };
}

/** What `GET /crew` and `GET /crew/{userId}` return for one crew member. */
export function crewView(user: DirectoryUser, profile: Profile, crewId: string) {
  return {
    crewId,
    cognitoUsername: user.username,
    name: user.attributes.name ?? '',
    email: user.attributes.email ?? '',
    phone: user.attributes.phone_number ?? null,
    location: profile.locationText ?? null,
    locationLat: profile.locationLat ?? null,
    locationLng: profile.locationLng ?? null,
    status: user.enabled ? 'active' : 'inactive',
    lastLogin: user.lastModified ?? null,
    activeTasks: 0,
  };
}

/** The profile stored for a crew member an admin has just created. */
export function newCrewProfile(
  fields: NewCrewFields,
  userId: string,
  cognitoUsername: string,
  coordinates: Coordinates,
  now: string,
): Profile {
  return {
    userId,
    cognitoUsername,
    role: 'crew',
    name: fields.name,
    email: fields.email,
    phone: fields.phone,
    status: 'active',
    locationText: fields.location,
    locationLat: coordinates.lat,
    locationLng: coordinates.lng,
    createdAt: now,
    updatedAt: now,
  };
}

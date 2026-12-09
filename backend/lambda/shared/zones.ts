// Collection zones (ADR 0002, section 4): which zone a point is in, from the boundary file
// backend/config/zones.json. Pure: the file is bundled with each function, no I/O.
import zoneFile from '../../config/zones.json';
import { haversineKm, inPolygon, type Point, type Position, toPoint } from './geo';

export interface Zone {
  zoneId: string;
  name: string;
}

type Geometry =
  | { type: 'Point'; coordinates: Position }
  | { type: 'Polygon'; coordinates: Position[][] }
  | { type: 'MultiPolygon'; coordinates: Position[][][] };

export interface ZoneFeature {
  type: 'Feature';
  properties: Zone;
  geometry: Geometry;
}

export interface ZoneCollection {
  maxDistanceKm?: number;
  features: ZoneFeature[];
}

/** How far from a zone centre a point may be and still belong to it. */
export const DEFAULT_MAX_DISTANCE_KM = 3;

export const ZONES = zoneFile as unknown as ZoneCollection;

const zoneOf = (feature: ZoneFeature): Zone => ({
  zoneId: feature.properties.zoneId,
  name: feature.properties.name,
});

/**
 * The zone a point belongs to: the polygon that contains it, else the nearest zone centre
 * within the file's maxDistanceKm. Undefined for missing coordinates and for points
 * outside every zone (they get no area alerts).
 */
export function zoneAt(
  lat: unknown,
  lng: unknown,
  zones: ZoneCollection = ZONES,
): Zone | undefined {
  const point: Point | null = toPoint(lat, lng);
  if (!point) return undefined;

  for (const feature of zones.features) {
    const { geometry } = feature;
    if (geometry.type === 'Polygon' && inPolygon(point, geometry.coordinates)) {
      return zoneOf(feature);
    }
    if (
      geometry.type === 'MultiPolygon' &&
      geometry.coordinates.some((polygon) => inPolygon(point, polygon))
    ) {
      return zoneOf(feature);
    }
  }

  const maxKm = zones.maxDistanceKm ?? DEFAULT_MAX_DISTANCE_KM;
  let nearest: { feature: ZoneFeature; km: number } | undefined;
  for (const feature of zones.features) {
    if (feature.geometry.type !== 'Point') continue;
    const [lng0, lat0] = feature.geometry.coordinates;
    const km = haversineKm(point.lat, point.lng, lat0, lng0);
    if (km <= maxKm && (!nearest || km < nearest.km)) nearest = { feature, km };
  }
  return nearest ? zoneOf(nearest.feature) : undefined;
}

/** Every zone once, in file order, for pickers and the admin portal. */
export function listZones(zones: ZoneCollection = ZONES): Zone[] {
  const seen = new Set<string>();
  return zones.features.map(zoneOf).filter((zone) => {
    if (seen.has(zone.zoneId)) return false;
    seen.add(zone.zoneId);
    return true;
  });
}

export function isZoneId(value: unknown, zones: ZoneCollection = ZONES): value is string {
  return typeof value === 'string' && listZones(zones).some((zone) => zone.zoneId === value);
}

interface AlertCandidate {
  userId?: unknown;
  role?: unknown;
  alerts?: { community?: unknown } | null;
}

/**
 * Who hears about a report in a zone (FR-028): citizens of the zone who have not turned
 * community alerts off, and always the reporters named in `reporters` (their own report,
 * S12). The person who caused the alert is left out. Each person once.
 */
export function zoneAlertRecipients<T extends AlertCandidate>(
  zoneUsers: T[],
  reporters: T[],
  excludedUserId?: string,
): T[] {
  const chosen = new Map<string, T>();
  const add = (user: T) => {
    const userId = typeof user.userId === 'string' ? user.userId : '';
    if (!userId || userId === excludedUserId || chosen.has(userId)) return;
    chosen.set(userId, user);
  };
  reporters.forEach(add);
  zoneUsers
    .filter((user) => String(user.role).toUpperCase() === 'CITIZEN')
    .filter((user) => user.alerts?.community !== false)
    .forEach(add);
  return [...chosen.values()];
}

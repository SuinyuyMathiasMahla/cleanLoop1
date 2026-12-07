// Pure business rules for reports and profiles. Nothing here reads the clock, the network
// or a table, so every rule is unit tested in rules.test.ts.

/** The statuses reports have today. */
export const REPORT_STATUSES = ['pending', 'assigned', 'in_progress', 'resolved'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

/** Every report stores this in `feed`, so FeedIndex lists all reports newest first. */
export const FEED_PARTITION = 'REPORT';

export const MAX_COMMENT_LENGTH = 1000;
export const MAX_NAME_LENGTH = 80;
export const DEFAULT_MAX_ASSIGN_DISTANCE_KM = 25;
export const MANUAL_ALERT_COOLDOWN_MS = 24 * 60 * 60 * 1000;
export const AUTO_TASK_DURATION_MS = 2 * 24 * 60 * 60 * 1000;
export const GUEST_UPLOAD_PREFIX = 'guest-uploads/';

export function isReportStatus(value: unknown): value is ReportStatus {
  return typeof value === 'string' && (REPORT_STATUSES as readonly string[]).includes(value);
}

/**
 * The target report lifecycle from docs/api/state-machines.md, including the new-flow
 * states. `PATCH /reports/{id}/status` does not enforce it yet: that needs the team's
 * agreement (SCRUM-47).
 */
const TARGET_TRANSITIONS: Record<string, readonly string[]> = {
  awaiting_media: ['submitted', 'expired'],
  submitted: ['rejected', 'duplicate', 'pending'],
  pending: ['assigned'],
  assigned: ['in_progress', 'pending'],
  in_progress: ['resolved', 'pending'],
  resolved: ['pending'],
  rejected: [],
  duplicate: [],
  expired: [],
};

export function isTargetTransition(from: unknown, to: unknown): boolean {
  return (
    typeof from === 'string' &&
    typeof to === 'string' &&
    (TARGET_TRANSITIONS[from] ?? []).includes(to)
  );
}

/** Reopening a resolved report will need a reason, as cancelling a task does. */
export function needsReason(from: unknown, to: unknown): boolean {
  return from === 'resolved' && to === 'pending';
}

// ── New reports ────────────────────────────────────────────────────────────

/** The apps send `overflow_bin` and `illegal_dumping`; reports store the short names. */
export function normalizeType(raw: unknown): string {
  if (raw === 'overflow_bin') return 'overflow';
  if (raw === 'illegal_dumping') return 'dumping';
  return typeof raw === 'string' ? raw : '';
}

export interface NewReportFields {
  type: 'overflow' | 'dumping';
  lat: unknown;
  lng: unknown;
  ward?: string;
  address: string;
}

/** Checks the body of `POST /reports` and `/reports/guest`. */
export function parseNewReport(body: Record<string, any>): NewReportFields | { error: string } {
  const type = normalizeType(body.type ?? '');
  const lat = body.lat ?? body.latitude ?? null;
  const lng = body.lng ?? body.longitude ?? null;
  if (!type) return { error: 'type is required' };
  if (type !== 'overflow' && type !== 'dumping') {
    return { error: 'type must be overflow_bin or illegal_dumping' };
  }
  if (!body.address && !lat) return { error: 'address or location coordinates are required' };
  return {
    type,
    lat,
    lng,
    ward:
      body.ward ?? (lat && lng ? `${Number(lat).toFixed(4)},${Number(lng).toFixed(4)}` : undefined),
    address: body.address ?? `${lat},${lng}`,
  };
}

export function hasCoordinates(report: { lat?: unknown; lng?: unknown }): boolean {
  return (
    report.lat !== null &&
    report.lat !== undefined &&
    report.lng !== null &&
    report.lng !== undefined
  );
}

// ── Photos ─────────────────────────────────────────────────────────────────

/** Signed-in users upload under their own prefix; guests under a shared guest prefix. */
export function uploadPrefixFor(userId: string | null): string {
  return userId ? `reports/${userId}/` : GUEST_UPLOAD_PREFIX;
}

/** A reason the photo key cannot be attached by this uploader, or null when it can. */
export function checkPhotoKeyOwner(photoKey: unknown, userId: string | null): string | null {
  if (typeof photoKey !== 'string') return 'photoKey must be a string';
  if (!photoKey.startsWith(uploadPrefixFor(userId)) || photoKey.includes('..')) {
    return 'photoKey was not issued to this uploader';
  }
  return null;
}

// ── Automatic assignment ───────────────────────────────────────────────────

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** A profile's stored coordinates, or null when it has none that are numbers. */
export function storedCoordinates(profile: {
  locationLat?: unknown;
  locationLng?: unknown;
}): { lat: number; lng: number } | null {
  if (profile.locationLat == null || profile.locationLng == null) return null;
  const lat = Number(profile.locationLat);
  const lng = Number(profile.locationLng);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

export function isActiveCrew(profile: { status?: unknown }): boolean {
  return profile.status === 'active';
}

export interface CrewCandidate {
  userId: string;
  name?: string;
  lat: number;
  lng: number;
}

export type AssignmentChoice =
  | { kind: 'assign'; crew: CrewCandidate; distanceKm: number }
  | { kind: 'no_crew' }
  | { kind: 'too_far'; distanceKm: number };

/** The nearest crew member within the limit; ties go to the first in the list. */
export function chooseNearestCrew(
  point: { lat: number; lng: number },
  crew: CrewCandidate[],
  maximumDistanceKm: number,
): AssignmentChoice {
  let nearest: CrewCandidate | undefined;
  let nearestKm = Infinity;
  for (const member of crew) {
    const distance = haversineKm(point.lat, point.lng, member.lat, member.lng);
    if (distance < nearestKm) {
      nearest = member;
      nearestKm = distance;
    }
  }
  if (!nearest) return { kind: 'no_crew' };
  if (nearestKm > maximumDistanceKm) return { kind: 'too_far', distanceKm: nearestKm };
  return { kind: 'assign', crew: nearest, distanceKm: nearestKm };
}

export function maximumAssignDistanceKm(setting: string | undefined): number {
  const parsed = Number(setting);
  return setting && Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_ASSIGN_DISTANCE_KM;
}

/** The task automatic assignment creates for one report and its nearest crew member. */
export function autoTaskFor(
  report: { reportId: string; type?: unknown; description?: unknown },
  crewLeadId: string,
  taskId: string,
  now: Date,
) {
  const at = now.toISOString();
  return {
    taskId,
    title: `Clean ${report.type === 'overflow' ? 'overflowing bin' : 'illegal dumping'}`,
    description: typeof report.description === 'string' ? report.description : '',
    reportIds: [report.reportId],
    crewIds: [] as string[],
    crewLeadId,
    scheduledAt: at,
    dueAt: new Date(now.getTime() + AUTO_TASK_DURATION_MS).toISOString(),
    status: 'assigned',
    evidencePhotoKeys: [] as string[],
    createdBy: 'automatic-assignment',
    createdAt: at,
    updatedAt: at,
  };
}

/** Rounded to 100 m, as stored on the report. */
export function roundDistanceKm(distanceKm: number): number {
  return Math.round(distanceKm * 10) / 10;
}

export function manualAlertReason(distanceKm?: number): string {
  return distanceKm === undefined ? 'location_or_crew_unavailable' : 'nearest_crew_too_far';
}

export function manualAlertBody(
  report: { reportId: string; address?: unknown },
  distanceKm?: number,
): string {
  const distance =
    distanceKm === undefined
      ? 'No active crew member has a recorded location.'
      : `The closest crew member is ${distanceKm.toFixed(1)} km away.`;
  return `Report ${report.reportId} at ${report.address ?? 'an unknown location'} remains pending. ${distance}`;
}

export function typeLabel(type: unknown): string {
  return type === 'overflow' ? 'overflowing bin' : 'illegal dumping';
}

// ── Reading reports ────────────────────────────────────────────────────────

/** The fields anyone may see; no names, phone numbers or photo keys. */
export function publicFields(report: Record<string, unknown>) {
  const { reportId, type, status, ward, address, lat, lng, description, createdAt } = report;
  return { reportId, type, status, ward, address, lat, lng, description, createdAt };
}

/** `likedBy` is a DynamoDB string set, read back as a Set (or a list in old items). */
export function likeSummary(likedBy: unknown, viewerId?: string) {
  const ids = likedBy instanceof Set ? [...likedBy] : Array.isArray(likedBy) ? likedBy : [];
  return { likeCount: ids.length, likedByMe: !!viewerId && ids.includes(viewerId) };
}

export function displayName(
  author: { name?: unknown } | undefined | null,
  report: { submittedByName?: unknown; guestName?: unknown },
): string {
  return String(author?.name ?? report.submittedByName ?? report.guestName ?? 'Community member');
}

// ── Comments and profiles ──────────────────────────────────────────────────

export function normalizeComment(text: unknown): string | null {
  const body = typeof text === 'string' ? text.trim() : '';
  return body && body.length <= MAX_COMMENT_LENGTH ? body : null;
}

export function parseProfileUpdate(
  body: Record<string, unknown>,
): { name?: string; phone?: string } | { error: string } {
  const update: { name?: string; phone?: string } = {};
  if (typeof body.name === 'string') {
    const name = body.name.trim();
    if (!name || name.length > MAX_NAME_LENGTH) {
      return { error: `name must be 1-${MAX_NAME_LENGTH} characters` };
    }
    update.name = name;
  }
  if (typeof body.phone === 'string') {
    const phone = body.phone.trim();
    if (!/^\+?[\d\s\-()]{8,20}$/.test(phone)) return { error: 'phone is not valid' };
    update.phone = phone;
  }
  if (update.name === undefined && update.phone === undefined)
    return { error: 'Nothing to update' };
  return update;
}

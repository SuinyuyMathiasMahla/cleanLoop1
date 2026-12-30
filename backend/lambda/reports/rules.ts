// Pure business rules for reports and profiles. Nothing here reads the clock, the network
// or a table, so every rule is unit tested in rules.test.ts.

import { createHash } from 'node:crypto';
import {
  defaultPriorityFor,
  isPriority,
  Priority,
  priorityWithDuplicates,
} from '../shared/priority';

/** The statuses reports have today. */
export const REPORT_STATUSES = ['pending', 'assigned', 'in_progress', 'resolved'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

/** What the person who sent a report gets back, now or when they send it again. */
const CREATED_FIELDS = [
  'reportId',
  'trackingCode',
  'type',
  'status',
  'ward',
  'address',
  'lat',
  'lng',
  'photoKey',
  'photoKeys',
  'description',
  'submittedBy',
  'submittedByName',
  'guestName',
  'guestPhone',
  'assignedTaskId',
  'createdAt',
  'updatedAt',
] as const;

/** `site` is the report a repeat was linked to; its progress is the repeat's progress. */
export function createdView(
  report: Record<string, unknown>,
  site?: Record<string, unknown>,
): Record<string, unknown> {
  const shown = site ? withSiteProgress(report, site) : report;
  return {
    ...Object.fromEntries(CREATED_FIELDS.map((field) => [field, shown[field]])),
    photoKeys: photoKeysOf(shown),
    siteId: report.parentReportId ?? null,
  };
}

/**
 * The ID for a report sent with a client key: the same sender and key always give the same
 * ID, so sending twice stores one report. Hashed with the sender, so one person's key never
 * leads to another's report.
 */
export function reportIdForKey(clientKey: string, userId: string | null): string {
  const hex = createHash('sha256')
    .update(`${userId ?? 'guest'}:${clientKey}`)
    .digest('hex');
  // Shaped as a version 8 UUID, the version for IDs made from the caller's own data
  const variant = ((parseInt(hex[16], 16) & 3) | 8).toString(16);
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `8${hex.slice(13, 16)}`,
    variant + hex.slice(17, 20),
    hex.slice(20, 32),
  ].join('-');
}

/** Every report stores this in `feed`, so FeedIndex lists all reports newest first. */
export const FEED_PARTITION = 'REPORT';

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
 * states. Nearly every step follows from the report's task; see checkReopen for the one
 * an admin takes directly.
 */
const TARGET_TRANSITIONS: Record<string, readonly string[]> = {
  awaiting_media: ['submitted', 'expired'],
  submitted: ['rejected', 'duplicate', 'pending'],
  pending: ['assigned', 'duplicate'],
  assigned: ['in_progress', 'pending', 'duplicate'],
  in_progress: ['resolved', 'pending'],
  resolved: ['pending'],
  rejected: [],
  duplicate: ['pending'],
  expired: [],
};

export function isTargetTransition(from: unknown, to: unknown): boolean {
  return (
    typeof from === 'string' &&
    typeof to === 'string' &&
    (TARGET_TRANSITIONS[from] ?? []).includes(to)
  );
}

export const MAX_REOPEN_REASON_LENGTH = 500;

/**
 * An admin may only reopen a cleaned report, and must say why. Every other status follows
 * the report's task, so setting one here would leave the two telling different stories.
 */
export function checkReopen(
  from: unknown,
  to: ReportStatus,
  rawReason: unknown,
): { reason: string } | { status: 400 | 409; message: string } {
  if (from !== 'resolved' || to !== 'pending') {
    return {
      status: 409,
      message: 'Only a cleaned report can be reopened. Every other step follows its task',
    };
  }
  const reason = typeof rawReason === 'string' ? rawReason.trim().replace(/\s+/g, ' ') : '';
  if (!reason) return { status: 400, message: 'A reason is required to reopen a report' };
  if (reason.length > MAX_REOPEN_REASON_LENGTH) {
    return {
      status: 400,
      message: `The reason must be ${MAX_REOPEN_REASON_LENGTH} characters or fewer`,
    };
  }
  return { reason };
}

// ── Repeat reports of one site ─────────────────────────────────────────────
//
// A report of the same type as an open one, within `radiusMetres` of it and sent within
// `windowHours` of it, is a repeat: it keeps its own record with status `duplicate` and
// `parentReportId`, gets no task, and shows the progress of the report it repeats. The
// limits live in backend/config/grouping.json.

export const OPEN_STATUSES = ['pending', 'assigned', 'in_progress'] as const;
export const REPEAT_STATUS = 'duplicate';

export interface GroupingLimits {
  radiusMetres: number;
  windowHours: number;
}

const positive = (setting: string | undefined, fallback: number) => {
  const value = Number(setting);
  return setting && Number.isFinite(value) && value > 0 ? value : fallback;
};

export function groupingLimits(radius: string | undefined, hours: string | undefined) {
  return { radiusMetres: positive(radius, 50), windowHours: positive(hours, 72) };
}

export const mergeRadiusMetres = (setting: string | undefined) => positive(setting, 250);

/** The earliest time an open report may have been sent and still take repeats. */
export function groupingSince(now: Date, { windowHours }: GroupingLimits): string {
  return new Date(now.getTime() - windowHours * 60 * 60 * 1000).toISOString();
}

type SiteReport = Record<string, any>;

const isOpen = (report: SiteReport): boolean =>
  (OPEN_STATUSES as readonly unknown[]).includes(report.status);

const metresBetween = (a: SiteReport, b: SiteReport): number =>
  haversineKm(Number(a.lat), Number(a.lng), Number(b.lat), Number(b.lng)) * 1000;

const isOlder = (a: SiteReport, b: SiteReport): boolean =>
  a.createdAt === b.createdAt ? a.reportId < b.reportId : a.createdAt < b.createdAt;

/** The nearest open report this one repeats, the oldest on a tie, or undefined for a new site. */
export function findSite(
  report: { type: unknown; lat?: unknown; lng?: unknown; locationPrecision?: unknown },
  candidates: SiteReport[],
  now: Date,
  limits: GroupingLimits,
): SiteReport | undefined {
  if (!hasCoordinates(report) || isAreaOnly(report)) return undefined;
  const since = groupingSince(now, limits);
  return candidates
    .filter(
      (site) =>
        site.type === report.type &&
        isOpen(site) &&
        typeof site.createdAt === 'string' &&
        site.createdAt >= since &&
        hasCoordinates(site) &&
        !isAreaOnly(site),
    )
    .map((site) => ({ site, metres: metresBetween(report, site) }))
    .filter(({ metres }) => metres <= limits.radiusMetres)
    .sort((a, b) => a.metres - b.metres || (a.site.createdAt < b.site.createdAt ? -1 : 1))[0]?.site;
}

/**
 * The older report a new one should have joined. Two people reporting a place in the same
 * instant can each miss the other, because the index they are looked up in is a moment
 * behind; this is asked again before a crew is sent. The oldest wins, so every late report
 * picks the same one. One an admin separated or reopened stays on its own.
 */
export function findOlderSite(
  report: SiteReport,
  candidates: SiteReport[],
  now: Date,
  limits: GroupingLimits,
): SiteReport | undefined {
  if (report.separatedAt || report.reopenedAt) return undefined;
  return candidates
    .filter((site) => isOlder(site, report))
    .sort((a, b) => (isOlder(a, b) ? -1 : 1))
    .find((site) => findSite(report as { type: unknown }, [site], now, limits));
}

/** Other open reports an admin may merge with this one, nearest first, of any type or age. */
export function mergeCandidates(
  report: SiteReport,
  open: SiteReport[],
  radiusMetres: number,
  limit = 5,
): { report: SiteReport; metres: number }[] {
  if (!isOpen(report) || !hasCoordinates(report) || isAreaOnly(report)) return [];
  return open
    .filter(
      (other) => other.reportId !== report.reportId && hasCoordinates(other) && !isAreaOnly(other),
    )
    .map((other) => ({ report: other, metres: Math.round(metresBetween(report, other)) }))
    .filter(({ metres }) => metres <= radiusMetres)
    .sort((a, b) => a.metres - b.metres)
    .slice(0, limit);
}

/**
 * Which of two reports stays when an admin merges them: the one whose crew is further
 * along, else the older. Undefined when it cannot be done: one is closed or already
 * grouped, or a crew is at work on both.
 */
export function planMerge(
  a: SiteReport,
  b: SiteReport,
): { site: SiteReport; joining: SiteReport } | undefined {
  if (a.reportId === b.reportId || !isOpen(a) || !isOpen(b)) return undefined;
  const step = (report: SiteReport) => (OPEN_STATUSES as readonly unknown[]).indexOf(report.status);
  const aStays = step(a) === step(b) ? isOlder(a, b) : step(a) > step(b);
  const [site, joining] = aStays ? [a, b] : [b, a];
  return joining.status === 'in_progress' ? undefined : { site, joining };
}

/**
 * BR-004: the category default, or the priority set on the report, one level higher once
 * three more people reported the site. Worked out when read, so it falls back when a
 * report is separated.
 */
export function sitePriority(site: SiteReport): { priority: Priority; priorityRaised: boolean } {
  const base = isPriority(site.priority) ? site.priority : defaultPriorityFor(site.type);
  const priority = priorityWithDuplicates(base, repeatIdsOf(site).length);
  return { priority, priorityRaised: priority !== base };
}

export const isRepeat = (report: { status?: unknown }): boolean => report.status === REPEAT_STATUS;

/** The IDs of the reports that repeat this one; stored as a DynamoDB string set. */
export function repeatIdsOf(report: { repeatIds?: unknown }): string[] {
  return report.repeatIds ? [...(report.repeatIds as Iterable<string>)] : [];
}

const PROGRESS_FIELDS = [
  'status',
  'assignedTaskId',
  'assignedCrewName',
  'assignedAt',
  'startedAt',
  'completedAt',
  'updatedAt',
  'repeatIds',
] as const;

/** A repeat as people see it: its own words and photo, and the progress of its site. */
export function withSiteProgress(report: SiteReport, site: SiteReport): SiteReport {
  return {
    ...report,
    ...Object.fromEntries(PROGRESS_FIELDS.map((field) => [field, site[field]])),
  };
}

// ── Finding reports ────────────────────────────────────────────────────────

export interface ReportFilter {
  type?: string;
  ward?: string;
  search?: string;
}

/** Lower case without accents, so "Depot" finds "Dépôt". */
const searchable = (value: unknown): string =>
  typeof value === 'string'
    ? value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
    : '';

/**
 * Whether a report fits every filter given. `search` looks in the place, the ward and
 * both codes staff see: the tracking code and the end of the report ID, with or without #.
 * Repeats never match: the report they repeat stands for them, and is found by their codes.
 */
export function matchesFilter(report: Record<string, any>, filter: ReportFilter): boolean {
  if (isRepeat(report)) return false;
  if (filter.type && report.type !== normalizeType(filter.type)) return false;
  if (filter.ward && report.ward !== filter.ward) return false;
  const wanted = searchable(filter.search).trim().replace(/^#/, '');
  if (!wanted) return true;
  return [
    report.address,
    report.ward,
    report.trackingCode,
    report.reportId,
    ...(report.repeatCodes ?? []),
  ].some((value) => searchable(value).includes(wanted));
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
    // A ward is a place name. Coordinates sent as a ward are dropped; the service looks the
    // ward up from the coordinates instead (see wardFromGeocode).
    ward: cleanWard(body.ward),
    address: body.address ?? `${lat},${lng}`,
  };
}

export interface HowPlaced {
  locationSource?: 'gps' | 'manual';
  locationPrecision?: 'exact' | 'area';
}

/**
 * How the place was set: found by the phone, a pin put on the map, or only an area picked by
 * name, whose centre is then the position. Nothing for app versions that do not say.
 */
export function parseHowPlaced(body: HowPlaced, point: Point): HowPlaced | { error: string } {
  if (body.locationPrecision === 'area') {
    if (!hasCoordinates(point)) return { error: 'an area needs the coordinates of its centre' };
    return { locationSource: 'manual', locationPrecision: 'area' };
  }
  if (!body.locationSource || !hasCoordinates(point)) return {};
  return { locationSource: body.locationSource, locationPrecision: 'exact' };
}

/**
 * Whether only the area is known. The position is then the middle of the area, too rough to
 * compare with other reports or to send a crew to, until an admin puts it on the map.
 */
export const isAreaOnly = (report: { locationPrecision?: unknown }): boolean =>
  report.locationPrecision === 'area';

/** The spot an admin gives a report, or undefined when it is not on the map. */
export function parsePoint(body: Point): { lat: number; lng: number } | undefined {
  if (!hasCoordinates(body) || body.lat === '' || body.lng === '') return undefined;
  const lat = Number(body.lat);
  const lng = Number(body.lng);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : undefined;
}

interface Point {
  lat?: unknown;
  lng?: unknown;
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

export const maxReportPhotos = (setting: string | undefined) => positive(setting, 4);

/** A report's photos, first one first. Reports made before several were allowed have one. */
export function photoKeysOf(report: Record<string, unknown>): string[] {
  if (Array.isArray(report.photoKeys) && report.photoKeys.length) return report.photoKeys;
  return typeof report.photoKey === 'string' && report.photoKey ? [report.photoKey] : [];
}

/** The photos sent with a new report, each once, or the reason they cannot be attached. */
export function parsePhotoKeys(
  body: Record<string, unknown>,
  userId: string | null,
  max: number,
): { keys: string[] } | { error: string } {
  const keys = [...new Set(photoKeysOf(body))];
  if (keys.length > max) return { error: `A report can have ${max} photos at most` };
  for (const key of keys) {
    const error = checkPhotoKeyOwner(key, userId);
    if (error) return { error };
  }
  return { keys };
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

/** Candidates minus the crews this report was already taken back from. */
export function withoutSkippedCrew<T extends { userId: string }>(
  candidates: T[],
  skippedCrewIds: unknown,
): T[] {
  const skipped = new Set(Array.isArray(skippedCrewIds) ? skippedCrewIds : []);
  return candidates.filter((candidate) => !skipped.has(candidate.userId));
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

/** What the chosen crew member is told, in both app languages. */
export function autoAssignmentText(report: { address?: unknown }, dueAt: string) {
  const day = (locale: string) => new Date(dueAt).toLocaleDateString(locale, { timeZone: 'UTC' });
  return {
    title: 'New task assigned',
    body: `You have been assigned to a report near ${report.address ?? 'your area'}. It is due ${day('en-GB')}.`,
    fr: {
      title: 'Nouvelle tâche',
      body: `Un signalement près de ${report.address ?? 'votre zone'} vous a été attribué. À terminer avant le ${day('fr-FR')}.`,
    },
  };
}

/** Rounded to 100 m, as stored on the report. */
export function roundDistanceKm(distanceKm: number): number {
  return Math.round(distanceKm * 10) / 10;
}

export function manualAlertReason(distanceKm?: number, areaOnly = false): string {
  if (areaOnly) return 'only_area_known';
  return distanceKm === undefined ? 'location_or_crew_unavailable' : 'nearest_crew_too_far';
}

export function manualAlertBody(
  report: {
    reportId: string;
    address?: unknown;
    skippedCrewIds?: unknown;
    locationPrecision?: unknown;
  },
  distanceKm?: number,
): string {
  if (isAreaOnly(report)) {
    return `Report ${report.reportId} at ${report.address} gives only an area. Place it on the map and a crew is sent.`;
  }
  const wasTakenBack = Array.isArray(report.skippedCrewIds) && report.skippedCrewIds.length > 0;
  const distance =
    distanceKm === undefined
      ? wasTakenBack
        ? 'Its task was cancelled or removed, and no other active crew member has a recorded location.'
        : 'No active crew member has a recorded location.'
      : `The closest crew member is ${distanceKm.toFixed(1)} km away.`;
  return `Report ${report.reportId} at ${report.address ?? 'an unknown location'} remains pending. ${distance}`;
}

export function typeLabel(type: unknown, language: Language = 'en'): string {
  if (language === 'fr') return type === 'overflow' ? 'poubelle qui déborde' : 'dépôt sauvage';
  return type === 'overflow' ? 'overflowing bin' : 'illegal dumping';
}

// ── Reading reports ────────────────────────────────────────────────────────

/** Who is reading a report; both left out for guests. */
export interface Viewer {
  userId?: string;
  isStaff?: boolean;
}

/** Staff, and the citizen who sent the report, see its exact position and who sent it. */
export function seesReporterDetails(
  report: { submittedBy?: unknown },
  viewer: Viewer = {},
): boolean {
  return !!viewer.isStaff || (!!viewer.userId && report.submittedBy === viewer.userId);
}

/** Three decimals is about 100 m: enough to follow a report, too coarse to name a house. */
export function roundCoordinate(value: unknown): unknown {
  if (value === null || value === undefined || value === '') return value;
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number * 1000) / 1000 : value;
}

/** An address that is only a pair of coordinates is rounded like the position itself. */
export function roundAddress(address: unknown): unknown {
  if (typeof address !== 'string' || !COORDINATES.test(address)) return address;
  return address.split(',').map(roundCoordinate).join(',');
}

/** The fields anyone may see; no names, phone numbers or photo keys. */
export function publicFields(report: Record<string, unknown>, exactPosition = false) {
  const { reportId, type, status, description, createdAt } = report;
  const { address, lat, lng } = exactPosition
    ? report
    : {
        address: roundAddress(report.address),
        lat: roundCoordinate(report.lat),
        lng: roundCoordinate(report.lng),
      };
  const trackingCode = typeof report.trackingCode === 'string' ? report.trackingCode : null;
  return {
    reportId,
    trackingCode,
    type,
    status,
    ward: cleanWard(report.ward) ?? null,
    address,
    lat,
    lng,
    locationPrecision: isAreaOnly(report) ? 'area' : 'exact',
    description,
    createdAt,
    siteId: report.parentReportId ?? null,
    siteReports: 1 + repeatIdsOf(report).length,
  };
}

// ── Wards ──────────────────────────────────────────────────────────────────

const COORDINATES = /^\s*-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?\s*$/;

/** A ward name, or undefined for blanks and for coordinates stored as a ward by older apps. */
export function cleanWard(ward: unknown): string | undefined {
  if (typeof ward !== 'string') return undefined;
  const name = ward.trim();
  return name && !COORDINATES.test(name) ? name : undefined;
}

/**
 * The ward from a Google reverse-geocoding result: the most local named area it has,
 * in this order. Plus codes and street numbers are not wards.
 */
const WARD_TYPES = ['neighborhood', 'sublocality_level_1', 'sublocality', 'locality'] as const;

export function wardFromGeocode(
  components: { long_name?: unknown; types?: unknown }[] | undefined,
): string | undefined {
  for (const type of WARD_TYPES) {
    const match = components?.find(
      (c) => Array.isArray(c.types) && (c.types as unknown[]).includes(type),
    );
    const name = cleanWard(match?.long_name);
    if (name) return name;
  }
  return undefined;
}

// ── Short report codes ─────────────────────────────────────────────────────

/** No 0/O, 1/I/L or 5/S, so a code read aloud or off a cheap screen is typed right. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRTUVWXYZ2346789';
export const CODE_LENGTH = 6;
const CODE_PATTERN = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);

/** A code from random bytes (crypto.getRandomValues in the service, fixed bytes in tests). */
export function reportCode(bytes: Uint8Array): string {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return code;
}

/** What a person typed, as a code: case, spaces, dashes and a leading "CL" are ignored. */
export function normalizeCode(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const code = input
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/^CL(?=.{6}$)/, '');
  return CODE_PATTERN.test(code) ? code : null;
}

// ── Steps and crew, for the report tracker ─────────────────────────────────

export interface ReportSteps {
  reported: string | null;
  assigned: string | null;
  onSite: string | null;
  cleaned: string | null;
}

/**
 * When the report reached each step. Reports store assignedAt and startedAt from this
 * change on; older ones fall back to their task's times. A step the report has not
 * reached, or whose time is unknown, is null.
 */
export function reportSteps(
  report: Record<string, unknown>,
  task?: Record<string, unknown>,
): ReportSteps {
  const at = (v: unknown) => (typeof v === 'string' && v ? v : null);
  const status = report.status;
  const reached = (step: 'assigned' | 'in_progress' | 'resolved') => {
    const order = ['pending', 'assigned', 'in_progress', 'resolved'];
    return order.indexOf(String(status)) >= order.indexOf(step);
  };
  return {
    reported: at(report.createdAt),
    assigned: reached('assigned') ? (at(report.assignedAt) ?? at(task?.createdAt)) : null,
    onSite: reached('in_progress') ? (at(report.startedAt) ?? at(task?.startedAt)) : null,
    cleaned: reached('resolved') ? (at(report.completedAt) ?? at(task?.completedAt)) : null,
  };
}

/** The first name of the crew lead, so a citizen knows who is coming without a full name. */
export function crewFirstName(name: unknown): string | null {
  if (typeof name !== 'string') return null;
  const first = name.trim().split(/\s+/)[0];
  return first || null;
}

export function displayName(
  author: { name?: unknown } | undefined | null,
  report: { submittedByName?: unknown; guestName?: unknown },
): string {
  return String(author?.name ?? report.submittedByName ?? report.guestName ?? 'Community member');
}

// ── Profiles ───────────────────────────────────────────────────────────────────

export const LANGUAGES = ['en', 'fr'] as const;
export type Language = (typeof LANGUAGES)[number];

/**
 * The alerts a person can turn off; missing means on. community: new reports and
 * cleanups in the city, for citizens. tasks: push messages about the crew's own tasks
 * (they still appear in the app's alert list).
 */
export const ALERT_KINDS = ['community', 'tasks'] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];
export type AlertPrefs = Record<AlertKind, boolean>;

export function alertPrefs(saved: unknown): AlertPrefs {
  const s = (saved && typeof saved === 'object' ? saved : {}) as Record<string, unknown>;
  return Object.fromEntries(ALERT_KINDS.map((k) => [k, s[k] !== false])) as AlertPrefs;
}

export function languageOf(saved: unknown): Language {
  return saved === 'fr' ? 'fr' : 'en';
}

export interface ProfileUpdate {
  name?: string;
  phone?: string;
  language?: Language;
  alerts?: AlertPrefs;
}

export function parseProfileUpdate(
  body: Record<string, unknown>,
  current?: Record<string, unknown>,
): ProfileUpdate | { error: string } {
  const update: ProfileUpdate = {};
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
  if (body.language !== undefined) {
    if (!(LANGUAGES as readonly unknown[]).includes(body.language)) {
      return { error: `language must be one of: ${LANGUAGES.join(', ')}` };
    }
    update.language = body.language as Language;
  }
  if (body.alerts !== undefined) {
    const alerts = body.alerts;
    if (!alerts || typeof alerts !== 'object' || Array.isArray(alerts)) {
      return { error: 'alerts must be an object' };
    }
    const next = alertPrefs(current?.alerts);
    for (const [key, value] of Object.entries(alerts)) {
      if (!(ALERT_KINDS as readonly string[]).includes(key) || typeof value !== 'boolean') {
        return { error: `alerts takes true or false for: ${ALERT_KINDS.join(', ')}` };
      }
      next[key as AlertKind] = value;
    }
    update.alerts = next;
  }
  if (Object.keys(update).length === 0) return { error: 'Nothing to update' };
  return update;
}

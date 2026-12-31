// Preview server: a stand-in for the CleanLoop backend and Cognito, holding fictional
// data in memory. It follows docs/api/openapi.yaml so the apps run their real code
// against it. Nothing is sent to AWS, and restarting the server resets the data.
//
// Run through `node frontend/preview-server/start.mjs` (see README.md in this folder).

import http from 'node:http';
import { randomInt, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DEFAULT_SCENARIO, SCENARIOS } from './scenarios.mjs';

export const PORT = Number(process.env.PREVIEW_PORT ?? 4010);
const BASE = `http://127.0.0.1:${PORT}`;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const IMAGE_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX_ASSIGN_KM = 25;
// The same SLA file the backend deploys with (backend/config/sla.json)
const SLA = JSON.parse(
  readFileSync(new URL('../../backend/config/sla.json', import.meta.url), 'utf8'),
);
const SLA_SWEEP_MS = 60 * 1000;
// When a report joins an open one, from the file the backend deploys with
const GROUPING = JSON.parse(
  readFileSync(new URL('../../backend/config/grouping.json', import.meta.url), 'utf8'),
);
const MAX_REPORT_PHOTOS = JSON.parse(
  readFileSync(new URL('../../backend/config/photos.json', import.meta.url), 'utf8'),
).maxPerReport;
// The cities the backend serves, and a made-up one, so there is always a choice to make
const CITIES = ['../../backend/config/cities.json', './cities.json'].flatMap(
  (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8')).cities,
);

let dataMode = SCENARIOS[process.env.PREVIEW_DATA] ? process.env.PREVIEW_DATA : DEFAULT_SCENARIO;
let db = SCENARIOS[dataMode].build();

/**
 * Replaces the data with a named scenario from scenarios.mjs. Unknown names fall back to
 * the sample data, so a typo never leaves the stand-in half loaded.
 */
export function resetPreviewData(mode = dataMode) {
  dataMode = SCENARIOS[mode] ? mode : DEFAULT_SCENARIO;
  db = SCENARIOS[dataMode].build();
  // Scenarios about late work need the watchdog's alerts in place straight away
  if (SCENARIOS[dataMode].sweep) runSlaWatchdog();
  return dataMode;
}
const now = () => new Date().toISOString();

// ── HTTP helpers ──────────────────────────────────────────────────────────────
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Amz-Target,X-Amz-User-Agent',
  'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
};
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const fail = (status, message) => {
  throw new HttpError(status, message);
};
const send = (res, status, body, type = 'application/json') => {
  res.writeHead(status, { ...CORS, 'Content-Type': type });
  res.end(type === 'application/json' ? JSON.stringify(body) : body);
};
const readBody = (req) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
const json = (buf) => {
  try {
    return buf.length ? JSON.parse(buf.toString('utf8')) : {};
  } catch {
    fail(400, 'Body must be JSON');
  }
};

// ── Tokens: unsigned JWT-shaped strings the apps can decode ───────────────────
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function tokensFor(user) {
  const claims = {
    sub: user.userId,
    email: user.email,
    name: user.name,
    'custom:role': user.role,
    'cognito:groups': user.role === 'CITIZEN' ? [] : [user.role],
    token_use: 'id',
    iss: 'cleanloop-preview',
    exp: Math.floor(Date.now() / 1000) + 30 * 24 * 3600,
  };
  const id = `${b64({ alg: 'none', typ: 'JWT' })}.${b64(claims)}.preview`;
  return {
    IdToken: id,
    AccessToken: id,
    RefreshToken: `preview-refresh.${user.userId}`,
    ExpiresIn: 3600,
    TokenType: 'Bearer',
  };
}
function callerOf(req) {
  const token = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  try {
    const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    const user = db.users.find((u) => u.userId === claims.sub);
    return user ? { userId: user.userId, role: user.role, email: user.email } : null;
  } catch {
    return null;
  }
}
const isAdmin = (c) => c?.role === 'ADMIN';
const isCrew = (c) => c?.role === 'CREW';

// ── Cognito stand-in (only the actions the apps call) ─────────────────────────
const pendingSignUps = new Map();
function cognito(target, body) {
  const err = (type, message) => {
    const e = new HttpError(400, message);
    e.cognitoType = type;
    throw e;
  };
  const byEmail = (email) =>
    db.users.find((u) => u.email.toLowerCase() === String(email ?? '').toLowerCase());
  switch (target) {
    case 'InitiateAuth': {
      if (body.AuthFlow === 'REFRESH_TOKEN_AUTH') {
        const userId = String(body.AuthParameters?.REFRESH_TOKEN ?? '').split('.')[1];
        const user = db.users.find((u) => u.userId === userId);
        if (!user) err('NotAuthorizedException', 'Refresh token is not valid');
        const { RefreshToken: _refresh, ...rest } = tokensFor(user);
        return { AuthenticationResult: rest };
      }
      const user = byEmail(body.AuthParameters?.USERNAME);
      if (!user) err('UserNotFoundException', 'User does not exist.');
      if (!body.AuthParameters?.PASSWORD)
        err('NotAuthorizedException', 'Incorrect username or password.');
      return { AuthenticationResult: tokensFor(user) };
    }
    case 'SignUp': {
      if (byEmail(body.Username))
        err('UsernameExistsException', 'An account with the given email already exists.');
      const attrs = Object.fromEntries((body.UserAttributes ?? []).map((a) => [a.Name, a.Value]));
      pendingSignUps.set(body.Username.toLowerCase(), {
        userId: `u-${randomUUID().slice(0, 8)}`,
        email: body.Username,
        name: attrs.name ?? body.Username.split('@')[0],
        phone: attrs.phone_number ?? '',
        role: 'CITIZEN',
        status: 'active',
      });
      return { UserConfirmed: false, UserSub: randomUUID() };
    }
    case 'ConfirmSignUp': {
      const pending = pendingSignUps.get(String(body.Username).toLowerCase());
      if (!pending) err('UserNotFoundException', 'User does not exist.');
      if (body.ConfirmationCode !== '123456')
        err('CodeMismatchException', 'Preview mode: the code is 123456.');
      db.users.push(pending);
      pendingSignUps.delete(String(body.Username).toLowerCase());
      return {};
    }
    case 'ResendConfirmationCode':
    case 'ForgotPassword':
      return {
        CodeDeliveryDetails: { Destination: 'preview (code 123456)', DeliveryMedium: 'EMAIL' },
      };
    case 'ConfirmForgotPassword':
    case 'GlobalSignOut':
      return {};
    default:
      err('InvalidParameterException', `Preview mode does not support ${target}`);
  }
}

// ── Domain helpers, mirroring the Lambda handlers ─────────────────────────────
const findReport = (id) =>
  db.reports.find((r) => r.reportId === id) ?? fail(404, 'Report not found');
const findTask = (id) => db.tasks.find((t) => t.taskId === id) ?? fail(404, 'Task not found');
const userName = (id) => db.users.find((u) => u.userId === id)?.name;
const fileUrl = (key) => (key ? `${BASE}/__files/${key}` : null);

function notify(userId, type, title, body, extra = {}) {
  db.notifications.unshift({
    notificationId: `n-${randomUUID().slice(0, 8)}`,
    userId,
    type,
    title,
    body,
    taskId: extra.taskId ?? null,
    reportId: extra.reportId ?? null,
    read: false,
    createdAt: now(),
  });
}
const notifyRole = (role, ...args) =>
  db.users.filter((u) => u.role === role).forEach((u) => notify(u.userId, ...args));

/** Only the person who sent the report hears that it is resolved. */
const notifyResolved = (r, taskId) =>
  r.submittedBy &&
  notify(
    r.submittedBy,
    'report_resolved',
    'Report resolved',
    `The waste issue you reported at ${r.address} has been resolved.`,
    { reportId: r.reportId, taskId },
  );

// Same rules as backend/lambda/reports/rules.ts: cleanWard, reportSteps, crewFirstName,
// normalizeCode.
const COORDS = /^\s*-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?\s*$/;
const cleanWard = (w) => (typeof w === 'string' && w.trim() && !COORDS.test(w) ? w.trim() : null);
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRTUVWXYZ2346789';
const newCode = () =>
  Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
function normalizeCode(input) {
  if (typeof input !== 'string') return null;
  const code = input
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/^CL(?=.{6}$)/, '');
  return new RegExp(`^[${CODE_ALPHABET}]{6}$`).test(code) ? code : null;
}
const ORDER = ['pending', 'assigned', 'in_progress', 'resolved'];
function stepsOf(r, task) {
  const reached = (s) => ORDER.indexOf(r.status) >= ORDER.indexOf(s);
  return {
    reported: r.createdAt ?? null,
    assigned: reached('assigned') ? (r.assignedAt ?? task?.createdAt ?? null) : null,
    onSite: reached('in_progress') ? (r.startedAt ?? task?.startedAt ?? null) : null,
    cleaned: reached('resolved') ? (r.completedAt ?? task?.completedAt ?? null) : null,
  };
}
const firstName = (name) => (typeof name === 'string' && name.trim().split(/\s+/)[0]) || null;

// Same rules as backend/lambda/reports/rules.ts: seesReporterDetails, roundCoordinate,
// roundAddress. Only staff and the sender see the name and the exact position.
const roundCoordinate = (v) => {
  if (v === null || v === undefined || v === '' || !Number.isFinite(Number(v))) return v;
  return Math.round(Number(v) * 1000) / 1000;
};
const roundAddress = (a) =>
  typeof a === 'string' && COORDS.test(a) ? a.split(',').map(roundCoordinate).join(',') : a;

// Same rules as "Repeat reports of one site" in backend/lambda/reports/rules.ts.
const OPEN = ['pending', 'assigned', 'in_progress'];
const isRepeat = (r) => r.status === 'duplicate';
const siteOf = (r) =>
  isRepeat(r) ? db.reports.find((x) => x.reportId === r.parentReportId) : null;
const repeatsOf = (r) => db.reports.filter((x) => x.parentReportId === r.reportId);
const PROGRESS = [
  'status',
  'assignedTaskId',
  'assignedAt',
  'startedAt',
  'completedAt',
  'updatedAt',
];
const withProgress = (r, site) =>
  site ? { ...r, ...Object.fromEntries(PROGRESS.map((k) => [k, site[k]])) } : r;
function findSite({ type, lat, lng, locationPrecision }, candidates = db.reports) {
  if (lat == null || lng == null || locationPrecision === 'area') return undefined;
  const since = new Date(Date.now() - GROUPING.windowHours * 3600_000).toISOString();
  return candidates
    .filter((s) => s.type === type && OPEN.includes(s.status) && s.createdAt >= since && hasSpot(s))
    .map((site) => ({ site, metres: haversineKm(lat, lng, site.lat, site.lng) * 1000 }))
    .filter(({ metres }) => metres <= GROUPING.radiusMetres)
    .sort((a, b) => a.metres - b.metres || (a.site.createdAt < b.site.createdAt ? -1 : 1))[0]?.site;
}
/** Placed on the map, not only in an area. */
const hasSpot = (r) => r.lat != null && r.locationPrecision !== 'area';
/** sitePriority, with the rules of backend/lambda/shared/priority.ts. */
const PRIORITIES = ['urgent', 'high', 'medium', 'low'];
const REPEATS_PER_RAISE = 3;
function sitePriority(site) {
  const base = site.priority ?? (site.type === 'dumping' ? 'high' : 'medium');
  const raised = repeatsOf(site).length >= REPEATS_PER_RAISE && base !== 'urgent';
  const priority = raised ? PRIORITIES[PRIORITIES.indexOf(base) - 1] : base;
  return { priority, priorityRaised: raised };
}
function withPriority(task) {
  if (task.priority) return task;
  const ranks = db.reports
    .filter((r) => task.reportIds.includes(r.reportId))
    .map((r) => PRIORITIES.indexOf(sitePriority(r).priority));
  return { ...task, priority: ranks.length ? PRIORITIES[Math.min(...ranks)] : 'medium' };
}
const mostUrgentFirst = (a, b) =>
  PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority) ||
  a.createdAt.localeCompare(b.createdAt);

/** mergeCandidates: open reports close enough for an admin to merge with this one. */
function openNear(r, caller) {
  if (!OPEN.includes(r.status) || !hasSpot(r)) return [];
  return db.reports
    .filter((x) => x !== r && OPEN.includes(x.status) && hasSpot(x))
    .map((x) => ({ x, metres: Math.round(haversineKm(r.lat, r.lng, x.lat, x.lng) * 1000) }))
    .filter(({ metres }) => metres <= GROUPING.mergeRadiusMetres)
    .sort((a, b) => a.metres - b.metres)
    .slice(0, 5)
    .map(({ x, metres }) => ({ ...presentReport(x, caller), metres }));
}

/** planMerge and mergeInto: the one whose crew is further along stays, else the older. */
function mergeReports(a, b, caller) {
  const step = (r) => OPEN.indexOf(r.status);
  if (a === b || step(a) < 0 || step(b) < 0 || (step(a) === 2 && step(b) === 2))
    fail(409, 'Only two open reports can be merged, with a crew at one at most');
  const older = a.createdAt === b.createdAt ? a.reportId < b.reportId : a.createdAt < b.createdAt;
  const [site, joining] = (step(a) === step(b) ? older : step(a) > step(b)) ? [a, b] : [b, a];
  const task = db.tasks.find((t) => t.taskId === joining.assignedTaskId);
  if (task?.status === 'in_progress')
    fail(409, 'The report changed in the meantime. Refresh and try again');
  for (const r of [joining, ...repeatsOf(joining)]) r.parentReportId = site.reportId;
  Object.assign(joining, { status: 'duplicate', assignedTaskId: null, mergedAt: now() });
  Object.assign(joining, { mergedBy: caller.userId, updatedAt: now() });
  delete joining.assignedAt;
  if (task && ['assigned', 'scheduled'].includes(task.status)) {
    const left = task.reportIds.filter((id) => id !== joining.reportId);
    if (left.length) task.reportIds = left;
    else {
      Object.assign(task, { status: 'cancelled', cancelledAt: now(), cancelledBy: caller.userId });
      task.cancelReason = 'The place was reported twice and is cleaned in another task';
      new Set([task.crewLeadId, ...task.crewIds].filter(Boolean)).forEach((id) =>
        notify(
          id,
          'task_updated',
          'Task cancelled',
          `"${task.title}" is no longer needed: the place was reported twice and is cleaned in another task.`,
          { taskId: task.taskId, reportId: site.reportId },
        ),
      );
    }
    task.updatedAt = now();
  }
  return { reportId: joining.reportId, siteId: site.reportId, status: 'duplicate' };
}
const siteClosed = () => fail(409, 'That report is no longer open near you');

const photoKeysOf = (r) => (r.photoKeys?.length ? r.photoKeys : r.photoKey ? [r.photoKey] : []);

function presentReport(stored, caller) {
  const site = siteOf(stored);
  const r = withProgress(stored, site);
  const viewerId = caller?.userId;
  const showReporter =
    isAdmin(caller) || isCrew(caller) || (!!viewerId && r.submittedBy === viewerId);
  const task = r.assignedTaskId ? db.tasks.find((t) => t.taskId === r.assignedTaskId) : null;
  const own = photoKeysOf(r);
  const photoUrls = (own.length || !site ? own : photoKeysOf(site)).map(fileUrl);
  const { reportId, type, status, address, lat, lng, description, createdAt } = r;
  return {
    reportId,
    trackingCode: r.trackingCode ?? null,
    type,
    status,
    ward: cleanWard(r.ward),
    steps: stepsOf(r, task),
    crewName: status === 'pending' ? null : firstName(userName(task?.crewLeadId)),
    ...(isAdmin(caller) || isCrew(caller)
      ? {
          assignedCrewName: status === 'pending' ? null : (userName(task?.crewLeadId) ?? null),
          ...sitePriority(site ?? stored),
        }
      : {}),
    address: showReporter ? address : roundAddress(address),
    lat: showReporter ? lat : roundCoordinate(lat),
    lng: showReporter ? lng : roundCoordinate(lng),
    locationPrecision: r.locationPrecision === 'area' ? 'area' : 'exact',
    description,
    createdAt,
    updatedAt: r.updatedAt ?? createdAt,
    siteId: site?.reportId ?? null,
    siteReports: 1 + repeatsOf(site ?? stored).length,
    ...(showReporter
      ? {
          submitterName:
            userName(r.submittedBy) ?? r.submittedByName ?? r.guestName ?? 'Community member',
        }
      : {}),
    photoUrl: photoUrls[0] ?? null,
    photoUrls,
    evidencePhotoUrls: (task?.evidencePhotoKeys ?? []).map(fileUrl),
    completedAt: task?.completedAt ?? r.completedAt ?? null,
  };
}

// Offset-based paging with an opaque token, like DynamoDB's LastEvaluatedKey
function page(items, query, defaultLimit = 50) {
  const limit = Math.min(Math.max(Number(query.get('limit')) || defaultLimit, 1), 500);
  const start = query.get('lastKey')
    ? Number(Buffer.from(query.get('lastKey'), 'base64').toString())
    : 0;
  const slice = items.slice(start, start + limit);
  const next =
    start + limit < items.length ? Buffer.from(String(start + limit)).toString('base64') : null;
  return { slice, nextKey: next };
}
const newestFirst = (a, b) => (a.createdAt < b.createdAt ? 1 : -1);

function haversineKm(aLat, aLng, bLat, bLng) {
  const rad = (d) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(bLat - aLat) / 2) ** 2 +
    Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(rad(bLng - aLng) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function autoAssign(report) {
  const crew = db.users.filter(
    (u) =>
      u.role === 'CREW' &&
      u.status === 'active' &&
      u.locationLat != null &&
      !report.skippedCrewIds?.includes(u.userId),
  );
  const ranked = crew
    .map((c) => ({ c, km: haversineKm(report.lat, report.lng, c.locationLat, c.locationLng) }))
    .sort((a, b) => a.km - b.km);
  if (!hasSpot(report) || !ranked.length || ranked[0].km > MAX_ASSIGN_KM) {
    notifyRole(
      'ADMIN',
      'general',
      'Manual assignment required',
      report.locationPrecision === 'area'
        ? `Report ${report.reportId} at ${report.address} gives only an area. Place it on the map and a crew is sent.`
        : `Report ${report.reportId} at ${report.address} needs a crew.`,
      { reportId: report.reportId },
    );
    return;
  }
  const { c, km } = ranked[0];
  const task = {
    taskId: `t-${randomUUID().slice(0, 8)}`,
    title: `Clean ${report.type === 'overflow' ? 'overflowing bin' : 'illegal dumping'}`,
    description: report.address,
    reportIds: [report.reportId],
    crewLeadId: c.userId,
    crewIds: [],
    scheduledAt: now(),
    dueAt: new Date(Date.now() + 48 * 3600_000).toISOString(),
    status: 'assigned',
    notes: '',
    evidencePhotoKeys: [],
    createdBy: 'automatic-assignment',
    createdAt: now(),
    updatedAt: now(),
  };
  db.tasks.unshift(task);
  Object.assign(report, {
    status: 'assigned',
    assignedTaskId: task.taskId,
    assignedAt: now(),
    updatedAt: now(),
  });
  notify(
    c.userId,
    'task_assigned',
    'New task assigned',
    `You have been assigned to a report near ${report.address} (${km.toFixed(1)} km).`,
    { taskId: task.taskId, reportId: report.reportId },
  );
}

async function checkUpload(key, prefix) {
  if (typeof key !== 'string' || !key.startsWith(prefix) || key.includes('..')) {
    fail(400, 'photo key was not issued to this uploader');
  }
  const file = db.uploads.get(key);
  if (!file) fail(400, 'photo not found; upload it first');
  if (file.body.length > MAX_IMAGE_BYTES) fail(400, 'photo is larger than 10 MB');
  if (!IMAGE_TYPES[file.type]) fail(400, 'photo must be JPEG, PNG or WebP');
}

const uploadLink = (prefix, contentType) => {
  const ext = IMAGE_TYPES[contentType ?? 'image/jpeg'];
  if (!ext) fail(400, 'contentType must be image/jpeg, image/png or image/webp');
  const key = `${prefix}${randomUUID()}.${ext}`;
  return { url: `${BASE}/__files/${key}`, key };
};

// ── Routes ────────────────────────────────────────────────────────────────────
const routes = [];
const route = (method, pattern, fn) =>
  routes.push({ method, re: new RegExp(`^${pattern.replace(/\{(\w+)\}/g, '(?<$1>[^/]+)')}$`), fn });

const ALERT_KINDS = ['community', 'tasks'];
const profileOf = (u) => ({
  userId: u.userId,
  email: u.email,
  name: u.name,
  phone: u.phone,
  role: u.role,
  language: u.language === 'fr' ? 'fr' : 'en',
  alerts: Object.fromEntries(ALERT_KINDS.map((k) => [k, u.alerts?.[k] !== false])),
});
route('GET', '/profile', ({ caller }) => {
  if (!caller) fail(403, 'Forbidden');
  return profileOf(db.users.find((x) => x.userId === caller.userId));
});
route('PATCH', '/profile', ({ caller, body }) => {
  if (!caller) fail(403, 'Forbidden');
  const u = db.users.find((x) => x.userId === caller.userId);
  if (body.language !== undefined && !['en', 'fr'].includes(body.language))
    fail(400, 'language must be one of: en, fr');
  if (body.alerts !== undefined) {
    const a = body.alerts;
    if (!a || typeof a !== 'object' || Array.isArray(a)) fail(400, 'alerts must be an object');
    for (const [k, v] of Object.entries(a))
      if (!ALERT_KINDS.includes(k) || typeof v !== 'boolean')
        fail(400, `alerts takes true or false for: ${ALERT_KINDS.join(', ')}`);
    u.alerts = { ...profileOf(u).alerts, ...a };
  }
  if (typeof body.name === 'string') u.name = body.name.trim().slice(0, 80) || u.name;
  if (typeof body.phone === 'string') u.phone = body.phone.trim();
  if (body.language) u.language = body.language;
  return profileOf(u);
});
route('DELETE', '/profile', ({ caller }) => {
  if (!caller) fail(403, 'Forbidden');
  if (isAdmin(caller) || isCrew(caller)) fail(403, 'Staff accounts are removed by an admin');
  let reportsKept = 0;
  for (const r of db.reports) {
    if (r.submittedBy !== caller.userId) continue;
    delete r.submittedBy;
    r.submittedByName = null;
    reportsKept++;
  }
  db.notifications = db.notifications.filter((n) => n.userId !== caller.userId);
  db.users = db.users.filter((u) => u.userId !== caller.userId);
  return { deleted: true, reportsKept };
});

function createReport({ caller, body }) {
  const type = { overflow_bin: 'overflow', illegal_dumping: 'dumping' }[body.type] ?? body.type;
  if (!['overflow', 'dumping'].includes(type))
    fail(400, 'type must be overflow_bin or illegal_dumping');
  const lat = body.lat ?? body.latitude ?? null;
  const lng = body.lng ?? body.longitude ?? null;
  if (!body.address && lat == null) fail(400, 'address or location coordinates are required');
  const { locationSource, locationPrecision } = body;
  if (!['gps', 'manual', undefined].includes(locationSource))
    fail(400, 'Invalid body field "locationSource"');
  if (!['exact', 'area', undefined].includes(locationPrecision))
    fail(400, 'Invalid body field "locationPrecision"');
  if (locationPrecision === 'area' && lat == null)
    fail(400, 'an area needs the coordinates of its centre');
  const howPlaced =
    locationPrecision === 'area'
      ? { locationSource: 'manual', locationPrecision }
      : locationSource && lat != null
        ? { locationSource, locationPrecision: 'exact' }
        : {};
  return { caller, type, lat, lng, howPlaced };
}
function createdView(report) {
  const {
    sentKey: _key,
    skippedCrewIds: _skipped,
    parentReportId,
    ...stored
  } = withProgress(report, siteOf(report));
  return { ...stored, photoKeys: photoKeysOf(stored), siteId: parentReportId ?? null };
}
async function saveReport({ caller, body }) {
  const { type, lat, lng, howPlaced } = createReport({ caller, body });
  const placed = { type, lat, lng, ...howPlaced };
  if (body.clientKey !== undefined && !/^[\w-]{16,100}$/.test(body.clientKey))
    fail(400, 'Invalid body field "clientKey"');
  const sentKey = body.clientKey && `${caller?.userId ?? 'guest'}:${body.clientKey}`;
  const already = sentKey && db.reports.find((r) => r.sentKey === sentKey);
  if (already) return [201, { report: createdView(already) }];
  if (body.photoKeys !== undefined && !Array.isArray(body.photoKeys))
    fail(400, 'Invalid body field "photoKeys"');
  const photoKeys = [...new Set(photoKeysOf(body))];
  if (photoKeys.length > MAX_REPORT_PHOTOS)
    fail(400, `A report can have ${MAX_REPORT_PHOTOS} photos at most`);
  for (const key of photoKeys)
    await checkUpload(key, caller ? `reports/${caller.userId}/` : 'guest-uploads/');
  let site;
  if (body.sameAs) {
    const named = db.reports.find((r) => r.reportId === body.sameAs);
    site = named && findSite(placed, [siteOf(named) ?? named]);
    if (!site) siteClosed();
    const own = caller && [site, ...repeatsOf(site)].find((r) => r.submittedBy === caller.userId);
    if (own) return [201, { report: createdView(own) }];
  } else site = findSite(placed);
  const report = {
    reportId: `r-${randomUUID().slice(0, 8)}`,
    ...(sentKey ? { sentKey } : {}),
    type,
    status: 'pending',
    trackingCode: newCode(),
    // The real API names the ward from the coordinates with Google; here only a sent ward
    ...(cleanWard(body.ward) ? { ward: cleanWard(body.ward) } : {}),
    address: body.address ?? `${lat},${lng}`,
    lat,
    lng,
    ...howPlaced,
    photoKey: photoKeys[0] ?? null,
    photoKeys,
    description: body.description ?? '',
    ...(caller ? { submittedBy: caller.userId } : {}),
    submittedByName: caller ? userName(caller.userId) : null,
    guestName: caller ? null : (body.guestName ?? null),
    guestPhone: caller ? null : (body.guestPhone ?? null),
    assignedTaskId: null,
    createdAt: now(),
    updatedAt: now(),
  };
  db.reports.unshift(report);
  if (site) {
    Object.assign(report, { status: 'duplicate', parentReportId: site.reportId });
    if (site.ward) report.ward ??= site.ward;
  } else autoAssign(report);
  return [201, { report: createdView(report) }];
}
route('POST', '/reports', (ctx) => {
  if (!ctx.caller) fail(403, 'Forbidden');
  return saveReport(ctx);
});
route('POST', '/reports/guest', (ctx) => saveReport({ ...ctx, caller: null }));

// Same rule as cityAt in backend/lambda/reports/cities.ts
const cityAt = ({ lat, lng }) =>
  CITIES.map((city) => ({ city, km: haversineKm(lat, lng, city.latitude, city.longitude) }))
    .filter(({ city, km }) => km <= city.radiusKm)
    .sort((a, b) => a.km - b.km)[0]?.city;
route('GET', '/cities', () => ({ cities: CITIES }));

function listByStatus(query, caller) {
  const status = query.get('status');
  const city = query.get('city');
  if (city && !CITIES.some((c) => c.id === city)) fail(400, 'Unknown city');
  const items = db.reports
    .filter((r) => !isRepeat(r) && (!status || r.status === status))
    .filter((r) => !city || cityAt(r)?.id === city)
    .sort(newestFirst);
  const { slice, nextKey } = page(items, query);
  return { reports: slice.map((r) => presentReport(r, caller)), nextKey };
}
route('GET', '/reports', ({ caller, query }) => {
  if (!caller) fail(403, 'Forbidden');
  if (!isAdmin(caller) && !isCrew(caller)) return mine(caller, query);
  const items = db.reports.filter((r) => fitsFilters(r, query)).sort(newestFirst);
  const { slice, nextKey } = page(items, query);
  return { reports: slice.map((r) => presentReport(r, caller)), nextKey };
});

// Same rules as matchesFilter in backend/lambda/reports/rules.ts, plus status and dates.
const searchable = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
function fitsFilters(r, query) {
  const instant = (name) => {
    const value = query.get(name);
    if (!value) return undefined;
    if (!/^\d{4}-\d\d-\d\dT/.test(value) || Number.isNaN(Date.parse(value))) {
      fail(400, `Invalid query field "${name}": Invalid datetime`);
    }
    return new Date(value).toISOString();
  };
  const from = instant('dateFrom');
  const to = instant('dateTo');
  const type = query.get('type') === 'illegal_dumping' ? 'dumping' : query.get('type');
  const wanted = searchable(query.get('search')).trim().replace(/^#/, '');
  const codes = repeatsOf(r).map((x) => x.trackingCode);
  return (
    !isRepeat(r) &&
    (!query.get('status') || r.status === query.get('status')) &&
    (!query.get('ward') || r.ward === query.get('ward')) &&
    (!type || r.type === (type === 'overflow_bin' ? 'overflow' : type)) &&
    (!from || r.createdAt >= from) &&
    (!to || r.createdAt <= to) &&
    [r.address, r.ward, r.trackingCode, r.reportId, ...codes].some((v) =>
      searchable(v).includes(wanted),
    )
  );
}
route('GET', '/reports/public', ({ query }) => listByStatus(query));
route('GET', '/reports/public/authenticated', ({ caller, query }) => listByStatus(query, caller));
function mine(caller, query) {
  const items = db.reports.filter((r) => r.submittedBy === caller.userId).sort(newestFirst);
  const { slice, nextKey } = page(items, query, 20);
  return { reports: slice.map((r) => presentReport(r, caller)), nextKey };
}
route('GET', '/reports/mine', ({ caller, query }) => {
  if (!caller) fail(403, 'Authentication required');
  return mine(caller, query);
});
route('GET', '/reports/presigned-upload', ({ caller, query }) => {
  if (!caller) fail(403, 'Forbidden');
  return uploadLink(`reports/${caller.userId}/`, query.get('contentType'));
});
route('GET', '/reports/guest/presigned-upload', ({ query }) =>
  uploadLink('guest-uploads/', query.get('contentType')),
);
route('GET', '/reports/nearby', ({ query }) => {
  const type = { overflow_bin: 'overflow', illegal_dumping: 'dumping' }[query.get('type')];
  const [lat, lng] = [Number(query.get('lat')), Number(query.get('lng'))];
  if (!query.get('type') || !query.get('lat') || !query.get('lng') || !Number.isFinite(lat + lng))
    fail(400, 'type, lat and lng are required');
  const site = findSite({ type: type ?? query.get('type'), lat, lng });
  return { report: site ? presentReport(site) : null };
});
route('GET', '/reports/{reportId}', ({ caller, params }) => {
  const r = findReport(params.reportId);
  const report = presentReport(r, caller);
  if (!isAdmin(caller) && !isCrew(caller)) return { report };
  const repeats = repeatsOf(r).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
  return {
    report: {
      ...report,
      repeats: repeats.map((x) => presentReport(x, caller)),
      ...(isAdmin(caller) ? { nearby: openNear(r, caller) } : {}),
    },
  };
});
route('DELETE', '/reports/{reportId}', ({ caller, params }) => {
  if (!isAdmin(caller)) fail(403, 'Admin only');
  const r = findReport(params.reportId);
  const repeats = repeatsOf(r);
  db.reports = db.reports.filter((x) => x !== r && !repeats.includes(x));
  return {
    reportId: r.reportId,
    deleted: true,
    imageDeleted: photoKeysOf(r).length > 0,
    repeatsDeleted: repeats.length,
  };
});
route('GET', '/reports/{reportId}/status', ({ params }) => {
  const code = normalizeCode(decodeURIComponent(params.reportId));
  const r = code
    ? (db.reports.find((x) => x.trackingCode === code) ?? fail(404, 'Report not found'))
    : findReport(params.reportId);
  const view = presentReport(r);
  return {
    reportId: r.reportId,
    trackingCode: view.trackingCode,
    status: view.status,
    steps: view.steps,
    crewName: view.crewName,
    siteReports: view.siteReports,
    updatedAt: view.updatedAt,
  };
});
const tidyReason = (value) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '');

route('PATCH', '/reports/{reportId}', ({ caller, params, body }) => {
  if (!isAdmin(caller)) fail(403, 'Admin only');
  const [lat, lng] = [Number(body.lat ?? NaN), Number(body.lng ?? NaN)];
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) fail(400, 'lat and lng are required');
  const r = findReport(params.reportId);
  if (r.locationPrecision !== 'area') fail(409, 'This report already has its spot');
  if (!OPEN.includes(r.status))
    fail(409, 'The report changed in the meantime. Refresh and try again');
  Object.assign(r, { lat, lng, locationPrecision: 'exact', placedAt: now(), updatedAt: now() });
  r.placedBy = caller.userId;
  if (r.status === 'pending') {
    const older = db.reports.filter((x) => x !== r && x.createdAt <= r.createdAt);
    const site = findSite(r, older);
    if (site) Object.assign(r, { status: 'duplicate', parentReportId: site.reportId });
    else autoAssign(r);
  }
  return { reportId: r.reportId, lat, lng, locationPrecision: 'exact' };
});
route('PATCH', '/reports/{reportId}/status', ({ caller, params, body }) => {
  if (!isAdmin(caller)) fail(403, 'Admin only');
  if (body.status === 'duplicate') {
    if (!body.siteId) fail(400, 'siteId is required to merge');
    return mergeReports(findReport(params.reportId), findReport(body.siteId), caller);
  }
  const allowed = ['pending', 'assigned', 'in_progress', 'resolved'];
  if (!allowed.includes(body.status)) fail(400, `status must be one of: ${allowed.join(', ')}`);
  const r = findReport(params.reportId);
  if (r.status === body.status) return { reportId: r.reportId, status: r.status };
  if (isRepeat(r) && body.status === 'pending') {
    Object.assign(r, { status: 'pending', separatedAt: now(), separatedBy: caller.userId });
    Object.assign(r, { slaEscalatedAt: now(), updatedAt: now() });
    delete r.parentReportId;
    // The real API leaves this to its next sweep, within a minute
    autoAssign(r);
    return { reportId: r.reportId, status: 'pending' };
  }
  if (r.status !== 'resolved' || body.status !== 'pending')
    fail(409, 'Only a cleaned report can be reopened. Every other step follows its task');
  const reason = tidyReason(body.reason);
  if (!reason) fail(400, 'A reason is required to reopen a report');
  if (reason.length > 500) fail(400, 'The reason must be 500 characters or fewer');
  Object.assign(r, {
    status: 'pending',
    assignedTaskId: null,
    reopenedAt: now(),
    reopenedBy: caller.userId,
    reopenReason: reason,
    updatedAt: now(),
  });
  for (const field of ['assignedAt', 'startedAt', 'completedAt']) delete r[field];
  // The real API assigns it again on the next sweep, within a minute
  return { reportId: r.reportId, status: r.status };
});

// Tasks
const TASK_STEPS = {
  scheduled: ['assigned', 'in_progress', 'cancelled'],
  assigned: ['assigned', 'in_progress', 'completed', 'cancelled'],
  in_progress: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};
const onTask = (t, userId) => t.crewLeadId === userId || t.crewIds.includes(userId);
function setReports(task, from, to) {
  for (const r of db.reports) {
    if (!task.reportIds.includes(r.reportId) || r.assignedTaskId !== task.taskId) continue;
    if (!from.includes(r.status)) continue;
    r.status = to;
    r.updatedAt = now();
    if (to === 'in_progress') r.startedAt = now();
    if (to === 'pending') {
      r.assignedTaskId = null;
      delete r.assignedAt;
      delete r.startedAt;
      r.skippedCrewIds = [...(r.skippedCrewIds ?? []), task.crewLeadId];
    }
    if (to === 'resolved') r.completedAt = now();
  }
}
/** The real API hands a released report to another crew on its next sweep, within a minute. */
function releaseReports(task) {
  setReports(task, ['assigned', 'in_progress'], 'pending');
  db.reports
    .filter((r) => task.reportIds.includes(r.reportId) && r.status === 'pending')
    .forEach(autoAssign);
}
route('POST', '/tasks', ({ caller, body }) => {
  if (!isAdmin(caller)) fail(403, 'Admin only');
  if (!body.title || !body.scheduledAt) fail(400, 'title and scheduledAt are required');
  const scheduled = new Date(body.scheduledAt).getTime();
  const earliestDue = scheduled + 48 * 3600_000;
  const task = {
    taskId: `t-${randomUUID().slice(0, 8)}`,
    title: body.title,
    description: body.description ?? '',
    reportIds: body.reportIds ?? [],
    crewLeadId: body.crewLeadId ?? null,
    crewIds: body.crewIds ?? body.crewMemberIds ?? [],
    scheduledAt: body.scheduledAt,
    dueAt: new Date(Math.max(new Date(body.dueAt ?? 0).getTime(), earliestDue)).toISOString(),
    status: 'assigned',
    notes: body.notes ?? '',
    evidencePhotoKeys: [],
    createdBy: caller.userId,
    createdAt: now(),
    updatedAt: now(),
  };
  db.tasks.unshift(task);
  for (const r of db.reports) {
    if (!task.reportIds.includes(r.reportId) || isRepeat(r)) continue;
    Object.assign(r, {
      status: 'assigned',
      assignedTaskId: task.taskId,
      assignedAt: now(),
      updatedAt: now(),
    });
    delete r.startedAt;
  }
  [...new Set([task.crewLeadId, ...task.crewIds].filter(Boolean))].forEach((id) =>
    notify(id, 'task_assigned', 'New task assigned', `You have been assigned to "${task.title}".`, {
      taskId: task.taskId,
    }),
  );
  return [201, { task }];
});
route('GET', '/tasks', ({ caller, query }) => {
  if (isAdmin(caller)) {
    const status = query.get('status');
    const items = db.tasks.filter((t) => !status || t.status === status);
    const { slice, nextKey } = page(items, query, 500);
    // Like the Lambda handler, total is the size of this page, not of the whole table
    return { tasks: slice.map(withPriority), total: slice.length, nextKey };
  }
  if (isCrew(caller)) {
    const tasks = db.tasks
      .filter((t) => onTask(t, caller.userId))
      .map(withPriority)
      .sort(mostUrgentFirst);
    return { tasks, total: tasks.length };
  }
  fail(403, 'Only admin or crew can list tasks');
});
route('GET', '/tasks/{taskId}', ({ caller, params }) => {
  if (!caller) fail(403, 'Forbidden');
  const t = findTask(params.taskId);
  if (isCrew(caller) && !onTask(t, caller.userId)) fail(403, 'Not assigned to this task');
  const ids = [...new Set([...t.crewIds, ...(t.crewLeadId ? [t.crewLeadId] : [])])];
  const crewRoster = ids.map((id) => ({
    userId: id,
    name: userName(id) ?? 'Crew member',
    isLead: id === t.crewLeadId,
  }));
  const addresses = t.reportIds
    .map((id) => db.reports.find((r) => r.reportId === id)?.address)
    .filter(Boolean);
  return { task: { ...withPriority(t), crewRoster, addresses } };
});
route('PATCH', '/tasks/{taskId}', ({ caller, params, body }) => {
  if (!isAdmin(caller)) fail(403, 'Admin only');
  const t = findTask(params.taskId);
  const allowed = [
    'title',
    'description',
    'reportIds',
    'crewIds',
    'crewLeadId',
    'scheduledAt',
    'dueAt',
    'notes',
  ];
  const updated = allowed.filter((k) => k in body);
  if (!updated.length) fail(400, 'No updatable fields provided');
  updated.forEach((k) => (t[k] = body[k]));
  t.updatedAt = now();
  return { taskId: t.taskId, updated };
});
route('DELETE', '/tasks/{taskId}', ({ caller, params }) => {
  if (!isAdmin(caller)) fail(403, 'Admin only');
  const t = findTask(params.taskId);
  releaseReports(t);
  db.tasks = db.tasks.filter((x) => x !== t);
  return { taskId: t.taskId, deleted: true };
});
route('PATCH', '/tasks/{taskId}/status', async ({ caller, params, body }) => {
  if (!caller) fail(403, 'Forbidden');
  const t = findTask(params.taskId);
  const { status } = body;
  if (isAdmin(caller)) {
    if (!Object.hasOwn(TASK_STEPS, String(status))) fail(400, 'status is not valid');
  } else if (isCrew(caller)) {
    if (!['in_progress', 'completed'].includes(status))
      fail(400, 'crew can only set: in_progress, completed');
    if (!onTask(t, caller.userId)) fail(403, 'Not assigned to this task');
    if (status === 'completed' && caller.userId !== t.crewLeadId)
      fail(403, 'Only the crew head can complete the task and submit evidence');
  } else fail(403, 'Forbidden');

  const reason = tidyReason(body.reason);
  if (status === 'cancelled') {
    if (!reason) fail(400, 'A reason is required to cancel a task');
    if (reason.length > 500) fail(400, 'The reason must be 500 characters or fewer');
  }
  if (status === t.status) return { taskId: t.taskId, status };
  if (!TASK_STEPS[t.status].includes(status))
    fail(409, `A task that is ${t.status} cannot become ${status}`);
  if (status === 'cancelled') {
    Object.assign(t, { cancelReason: reason, cancelledAt: now(), cancelledBy: caller.userId });
  }

  if (status === 'completed') {
    const keys = Array.isArray(body.evidencePhotoKeys) ? body.evidencePhotoKeys : [];
    if (!keys.length) fail(400, 'At least one evidence photo is required to complete a task');
    for (const key of keys) await checkUpload(key, `evidence/${t.taskId}/`);
    const companions = t.crewIds.filter((id) => id !== t.crewLeadId);
    const marks = new Map((body.companionAttendance ?? []).map((a) => [a.userId, a.present]));
    if (companions.some((id) => !marks.has(id)))
      fail(400, 'Record attendance for every assigned companion');
    t.evidencePhotoKeys = keys;
    t.companionAttendance = companions.map((id) => ({
      userId: id,
      name: userName(id),
      present: marks.get(id),
      markedAt: now(),
    }));
  }
  t.status = status;
  t.updatedAt = now();
  if (status === 'in_progress') setReports(t, ['assigned'], 'in_progress');
  if (status === 'cancelled') releaseReports(t);
  if (status === 'completed') {
    t.completedAt = now();
    const open = db.reports.filter(
      (r) => t.reportIds.includes(r.reportId) && r.status !== 'resolved',
    );
    setReports(t, ['assigned', 'in_progress', 'pending'], 'resolved');
    // Each person once, about their own report
    for (const site of open.filter((r) => r.status === 'resolved')) {
      const told = new Set();
      for (const r of [site, ...repeatsOf(site)]) {
        if (!r.submittedBy || told.has(r.submittedBy)) continue;
        told.add(r.submittedBy);
        notifyResolved(r, t.taskId);
      }
    }
  }
  return { taskId: t.taskId, status };
});
route('GET', '/tasks/{taskId}/evidence-upload', ({ caller, params, query }) => {
  const t = findTask(params.taskId);
  if (['completed', 'cancelled'].includes(t.status))
    fail(403, 'Evidence can only be uploaded while the task is active');
  if (!isCrew(caller) || caller.userId !== t.crewLeadId)
    fail(403, 'Only the crew head can upload task evidence');
  return uploadLink(`evidence/${t.taskId}/`, query.get('contentType'));
});
route('GET', '/tasks/{taskId}/evidence-photos', ({ caller, params }) => {
  const t = findTask(params.taskId);
  if (isCrew(caller) && !onTask(t, caller.userId)) fail(403, 'Not assigned to this task');
  return { photos: t.evidencePhotoKeys.map((key) => ({ key, url: fileUrl(key) })) };
});
route('DELETE', '/tasks/{taskId}/evidence-photos', ({ caller, params, body }) => {
  const t = findTask(params.taskId);
  if (!isAdmin(caller) && caller?.userId !== t.crewLeadId)
    fail(403, 'Only the crew head can manage task evidence');
  t.evidencePhotoKeys = t.evidencePhotoKeys.filter((k) => k !== body.key);
  db.uploads.delete(body.key);
  return { taskId: t.taskId, key: body.key, deleted: true };
});

// Crew
const presentCrew = (u) => ({
  crewId: u.userId,
  cognitoUsername: u.email,
  name: u.name,
  email: u.email,
  phone: u.phone,
  location: u.locationText ?? null,
  locationLat: u.locationLat ?? null,
  locationLng: u.locationLng ?? null,
  status: u.status,
  lastLogin: null,
  activeTasks: db.tasks.filter(
    (t) => onTask(t, u.userId) && ['assigned', 'in_progress'].includes(t.status),
  ).length,
});
route('GET', '/crew', ({ caller }) => {
  if (!isAdmin(caller)) fail(403, 'Admin only');
  const crew = db.users.filter((u) => u.role === 'CREW').map(presentCrew);
  return { crew, total: crew.length };
});
route('POST', '/crew', ({ caller, body }) => {
  if (!isAdmin(caller)) fail(403, 'Admin only');
  if (!body.name || !body.email || !body.temporaryPassword)
    fail(400, 'name, email, and temporaryPassword are required');
  if (!body.location?.trim())
    fail(400, 'A crew location is required for distance-based assignment');
  const u = {
    userId: `u-${randomUUID().slice(0, 8)}`,
    email: body.email,
    name: body.name,
    phone: body.phone ?? '',
    role: 'CREW',
    status: 'active',
    locationText: body.location.trim(),
    locationLat: body.locationLat ?? 4.1527,
    locationLng: body.locationLng ?? 9.2906,
  };
  db.users.push(u);
  return [201, { crew: presentCrew(u) }];
});
const findCrew = (id) =>
  db.users.find((u) => u.userId === id && u.role === 'CREW') ?? fail(404, 'Crew member not found');
route('GET', '/crew/{userId}', ({ caller, params }) => {
  if (!isAdmin(caller)) fail(403, 'Admin only');
  return { crew: presentCrew(findCrew(params.userId)) };
});
route('PATCH', '/crew/{userId}', ({ caller, params, body }) => {
  if (!isAdmin(caller)) fail(403, 'Admin only');
  const u = findCrew(params.userId);
  if (!body.location?.trim()) fail(400, 'userId and location are required');
  Object.assign(u, {
    locationText: body.location.trim(),
    locationLat: body.locationLat ?? u.locationLat,
    locationLng: body.locationLng ?? u.locationLng,
  });
  return {
    crewId: u.userId,
    location: u.locationText,
    locationLat: u.locationLat,
    locationLng: u.locationLng,
  };
});
route('DELETE', '/crew/{userId}', ({ caller, params }) => {
  if (!isAdmin(caller)) fail(403, 'Admin only');
  findCrew(params.userId).status = 'inactive';
  return { userId: params.userId, status: 'deleted' };
});

// Notifications
const presentNote = (n) => ({ ...n, id: n.notificationId, sentAt: n.createdAt });
route('GET', '/notifications', ({ caller, query }) => {
  if (!caller) fail(403, 'Forbidden');
  const items = db.notifications
    .filter((n) => n.userId === caller.userId && (query.get('unreadOnly') !== 'true' || !n.read))
    .map(presentNote);
  const { slice, nextKey } = page(items, query);
  return { data: slice, notifications: slice, nextKey };
});
route('POST', '/notifications', ({ caller, body }) => {
  if (!isAdmin(caller)) fail(403, 'Admin only');
  if (!body.userId || !body.title || !body.message)
    fail(400, 'userId, title, and message are required');
  notify(body.userId, body.type ?? 'info', body.title, body.message);
  return [201, { notification: presentNote(db.notifications[0]) }];
});
route('POST', '/notifications/send', ({ caller, body }) => {
  if (!isAdmin(caller)) fail(403, 'Admin only');
  if (!body.title || !body.message) fail(400, 'title and message are required');
  const roles = { all_citizens: ['CITIZEN'], all_crew: ['CREW'] }[body.recipients] ?? [
    'CITIZEN',
    'CREW',
    'ADMIN',
  ];
  const users = db.users.filter((u) => roles.includes(u.role));
  users.forEach((u) => notify(u.userId, body.type ?? 'general', body.title, body.message));
  return { sent: users.length, message: `Notification sent to ${users.length} users` };
});
route('POST', '/notifications/read-all', ({ caller }) => {
  if (!caller) fail(403, 'Forbidden');
  const mineUnread = db.notifications.filter((n) => n.userId === caller.userId && !n.read);
  mineUnread.forEach((n) => (n.read = true));
  return { updated: mineUnread.length };
});
route('POST', '/notifications/register-push-token', ({ caller }) => {
  if (!caller) fail(403, 'Forbidden');
  return { registered: true };
});
const findNote = (caller, id) => {
  const n =
    db.notifications.find((x) => x.notificationId === id) ?? fail(404, 'Notification not found');
  if (n.userId !== caller?.userId && !isAdmin(caller)) fail(403, 'Not your notification');
  return n;
};
route('PATCH', '/notifications/{notificationId}/read', ({ caller, params }) => {
  findNote(caller, params.notificationId).read = true;
  return { notificationId: params.notificationId, read: true };
});
route('DELETE', '/notifications/{notificationId}', ({ caller, params }) => {
  const n = findNote(caller, params.notificationId);
  db.notifications = db.notifications.filter((x) => x !== n);
  return { notificationId: params.notificationId, deleted: true };
});

// ── Photos for the seed data ──────────────────────────────────────────────────
/** A sample photo from ./photos, or nothing when no file has that name. */
function seedPhoto(name) {
  try {
    return readFileSync(new URL(`./photos/${name}.jpg`, import.meta.url));
  } catch {
    return undefined;
  }
}

// ── SLA watchdog, mirroring backend/lambda/sla-watchdog ───────────────────────
const ACTIVE_TASK_STATUSES = ['assigned', 'scheduled', 'in_progress'];

/** Stores an alert under a fixed ID, once, as the Lambda does. */
function notifyOnce(notificationId, userId, type, title, body, extra = {}) {
  if (db.notifications.some((n) => n.notificationId === notificationId)) return;
  db.notifications.unshift({
    notificationId,
    userId,
    type,
    title,
    body,
    taskId: extra.taskId ?? null,
    reportId: extra.reportId ?? null,
    read: false,
    createdAt: now(),
  });
}

function waited(minutes) {
  if (minutes % 60 === 0) return `${minutes / 60} hour${minutes === 60 ? '' : 's'}`;
  return `${minutes} minute${minutes === 1 ? '' : 's'}`;
}

/** Escalates reports pending past their SLA and tasks past their due time, once each. */
export function runSlaWatchdog(at = new Date()) {
  const minutes = SLA.reportAssignmentMinutes;
  const cutoff = new Date(at.getTime() - minutes * 60 * 1000).toISOString();
  const nowIso = at.toISOString();
  const admins = db.users.filter((u) => u.role === 'ADMIN').map((u) => u.userId);
  let reportsEscalated = 0;
  let tasksEscalated = 0;

  for (const r of db.reports) {
    if (r.status !== 'pending' || r.slaEscalatedAt || !(r.createdAt <= cutoff)) continue;
    for (const userId of admins) {
      notifyOnce(
        `sla-report-${r.reportId}-${userId}`,
        userId,
        'report_overdue',
        'Report waiting too long',
        `Report ${r.reportId} at ${r.address ?? 'an unknown location'} has waited more than ${waited(minutes)} without a crew. Assign it by hand.`,
        { reportId: r.reportId },
      );
    }
    r.slaEscalatedAt = nowIso;
    reportsEscalated += 1;
  }

  for (const t of db.tasks) {
    if (!ACTIVE_TASK_STATUSES.includes(t.status) || t.overdueAt || t.overdueAlertSentAt) continue;
    if (!(t.dueAt <= nowIso)) continue;
    const recipients = [
      ...new Set([t.crewLeadId, ...(t.crewIds ?? []), ...admins].filter(Boolean)),
    ];
    for (const userId of recipients) {
      notifyOnce(
        `overdue-${t.taskId}-${userId}`,
        userId,
        'task_overdue',
        'Task overdue',
        `Task "${t.title}" passed its due time without being completed.`,
        { taskId: t.taskId },
      );
    }
    t.overdueAt = nowIso;
    t.overdueAlertSentAt = nowIso;
    tasksEscalated += 1;
  }
  return { reportsEscalated, tasksEscalated };
}

// ── Server ────────────────────────────────────────────────────────────────────
export function startPreviewServer() {
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, BASE);
      if (req.method === 'OPTIONS') return send(res, 204, '', 'text/plain');

      // Uploads and stored files (stand-in for S3 presigned URLs)
      if (url.pathname.startsWith('/__files/')) {
        const key = decodeURIComponent(url.pathname.slice('/__files/'.length));
        if (req.method === 'PUT') {
          db.uploads.set(key, { body: await readBody(req), type: req.headers['content-type'] });
          return send(res, 200, '', 'text/plain');
        }
        const seed = key.match(/^__seed\/([a-z-]+)\.jpg$/);
        const sample = seed && seedPhoto(seed[1]);
        if (sample) return send(res, 200, sample, 'image/jpeg');
        const file = db.uploads.get(key);
        return file ? send(res, 200, file.body, file.type) : send(res, 404, { error: 'Not found' });
      }
      if (url.pathname === '/__reset' && req.method === 'POST') {
        // POST /__reset?data=<scenario> loads a scenario from scenarios.mjs; with no
        // parameter it reloads the current one.
        const mode = resetPreviewData(url.searchParams.get('data') ?? dataMode);
        return send(res, 200, { reset: true, data: mode });
      }
      if (url.pathname === '/__scenarios') {
        const list = Object.entries(SCENARIOS).map(([name, s]) => ({
          name,
          description: s.description,
        }));
        return send(res, 200, { current: dataMode, scenarios: list });
      }
      if (url.pathname === '/__health') return send(res, 200, { ok: true, preview: true });
      // Runs the watchdog now instead of waiting for the next minute
      if (url.pathname === '/__sla-sweep' && req.method === 'POST') {
        return send(res, 200, runSlaWatchdog());
      }

      const body = ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)
        ? json(await readBody(req))
        : {};

      if (url.pathname === '/cognito/' || url.pathname === '/cognito') {
        const target = String(req.headers['x-amz-target'] ?? '')
          .split('.')
          .pop();
        try {
          return send(res, 200, cognito(target, body));
        } catch (e) {
          return send(res, e.status ?? 400, {
            __type: e.cognitoType ?? 'InternalErrorException',
            message: e.message,
          });
        }
      }

      const caller = callerOf(req);
      for (const r of routes) {
        if (r.method !== req.method) continue;
        const m = url.pathname.match(r.re);
        if (!m) continue;
        const out = await r.fn({ caller, body, query: url.searchParams, params: m.groups ?? {} });
        const [status, payload] = Array.isArray(out) ? out : [200, out];
        return send(res, status, payload);
      }
      send(res, 404, { error: 'Not found' });
    } catch (e) {
      if (!(e instanceof HttpError)) console.error(e);
      send(res, e.status ?? 500, { error: e.status ? e.message : 'Internal server error' });
    }
  });
  // A second launcher (admin portal and mobile started separately) shares the first
  // one's server, so both apps see the same data.
  server.on('error', (e) => {
    if (e.code === 'EADDRINUSE')
      console.log(`[preview] stand-in already running on ${BASE}; reusing it`);
    else throw e;
  });
  // Bind to this machine only
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`[preview] API and sign-in stand-in on ${BASE}`);
    // Every minute, as EventBridge runs the Lambda; unref so it never keeps Node alive
    setInterval(() => runSlaWatchdog(), SLA_SWEEP_MS).unref();
  });
  return server;
}

if (
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())
) {
  startPreviewServer();
}

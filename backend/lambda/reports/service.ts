// Use cases for reports and profiles: what each endpoint and the pending-report sweep do,
// in terms of the rules and the repository. Nothing here knows about HTTP events.
import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { EventBridgeClient, PutEventsCommand } from '@aws-sdk/client-eventbridge';
import {
  AdminDeleteUserCommand,
  CognitoIdentityProviderClient,
} from '@aws-sdk/client-cognito-identity-provider';
import { checkUploadedImage, getPresignedGetUrl, IMAGE_EXTENSIONS } from '../shared/s3';
import { sendTaskAssignmentEmail } from '../shared/emails';
import { notifyUsers } from '../shared/notifications';
import { geocodePlace, reverseGeocode } from '../shared/geocoding';
import { clampPageLimit, decodeCursor, encodeCursor } from '../shared/paging';
import * as repo from './repository';
import type { Item } from './repository';
import * as rules from './rules';
import { cityAt, servedCities } from './cities';
import { isClosedStatus, taskMemberIds } from '../tasks/rules';

const s3 = new S3Client({});
const eb = new EventBridgeClient({});
const cognito = new CognitoIdentityProviderClient({});
const USER_POOL_ID = process.env.USER_POOL_ID!;
const NOTIFICATIONS_TABLE = process.env.NOTIFICATIONS_TABLE!;
const MEDIA_BUCKET = process.env.MEDIA_BUCKET!;
const STAGE = process.env.STAGE ?? 'dev';

export class ServiceError extends Error {
  constructor(
    public readonly status: 400 | 403 | 404 | 409,
    message: string,
  ) {
    super(message);
  }
}

/** The caller as the reports domain sees it; null for guests. */
export interface Caller {
  userId: string;
  email: string;
  role: string;
  isStaff: boolean;
  isAdmin: boolean;
}

const badRequest = (message: string) => new ServiceError(400, message);
const forbidden = (message = 'Forbidden') => new ServiceError(403, message);
const notFound = () => new ServiceError(404, 'Report not found');

async function loadReport(reportId: string | undefined): Promise<Item> {
  if (!reportId) throw badRequest('reportId required');
  const report = await repo.getReport(reportId);
  if (!report) throw notFound();
  return report;
}

function startKeyFrom(lastKey: string | undefined) {
  const startKey = decodeCursor<Record<string, unknown>>(lastKey);
  if (lastKey && !startKey) throw badRequest('Invalid page token');
  return startKey;
}

// ── Notifications ──────────────────────────────────────────────────────────

async function alertAdminsForManualAssignment(report: Item, distanceKm?: number) {
  const now = new Date();
  const isFirstAlert = await repo.markManualAlert(
    report.reportId,
    rules.manualAlertReason(distanceKm, rules.isAreaOnly(report)),
    now.toISOString(),
    new Date(now.getTime() - rules.MANUAL_ALERT_COOLDOWN_MS).toISOString(),
  );
  if (!isFirstAlert) return;

  const admins = await repo.listUsersWithRole(repo.ROLE_SPELLINGS.admin);
  await Promise.allSettled(
    admins.map((admin) =>
      repo.putNotification(
        {
          userId: admin.userId,
          type: 'general',
          title: 'Manual assignment required',
          body: rules.manualAlertBody(report as { reportId: string }, distanceKm),
          reportId: report.reportId,
        },
        now.toISOString(),
      ),
    ),
  );
}

// ── Automatic assignment ───────────────────────────────────────────────────

/** Stored coordinates, or the geocoded location text, cached on the profile. */
async function crewCandidate(profile: Item): Promise<rules.CrewCandidate | null> {
  const stored = rules.storedCoordinates(profile);
  if (stored) return { userId: profile.userId, name: profile.name, ...stored };
  if (!profile.locationText) return null;

  const coordinates = await geocodePlace(profile.locationText);
  if (!coordinates) return null;
  await repo
    .cacheCrewLocation(profile.userId, coordinates.lat, coordinates.lng, new Date().toISOString())
    .catch((error) => console.warn('Could not cache geocoded crew location:', error));
  return { userId: profile.userId, name: profile.name, ...coordinates };
}

/** The same alerts as a task made by an admin: in the app, by push and by email. */
async function notifyAutoAssignment(
  crew: Item,
  task: ReturnType<typeof rules.autoTaskFor>,
  report: Item,
) {
  const recipient = {
    userId: crew.userId,
    // With task alerts off the message is still kept in the app, just not pushed.
    expoPushToken: crew.alerts?.tasks === false ? undefined : crew.expoPushToken,
    language: crew.language,
  };
  await Promise.all([
    notifyUsers(NOTIFICATIONS_TABLE, [recipient], {
      type: 'task_assigned',
      ...rules.autoAssignmentText(report, task.dueAt),
      taskId: task.taskId,
      reportId: report.reportId,
    }),
    crew.email ? sendTaskAssignmentEmail(crew.email, crew.name, task) : undefined,
  ]);
}

/** Best effort: a failure here never undoes the report. */
async function autoAssignReport(report: Item): Promise<void> {
  try {
    if (!rules.hasCoordinates(report) || rules.isAreaOnly(report)) {
      await alertAdminsForManualAssignment(report);
      return;
    }
    const point = { lat: Number(report.lat), lng: Number(report.lng) };
    const activeCrew = rules.withoutSkippedCrew(
      (await repo.listUsersWithRole(repo.ROLE_SPELLINGS.crew)).filter(
        rules.isActiveCrew,
      ) as (Item & { userId: string })[],
      report.skippedCrewIds,
    );
    const candidates = (await Promise.all(activeCrew.map(crewCandidate))).filter(
      (candidate): candidate is rules.CrewCandidate => candidate !== null,
    );
    const choice = rules.chooseNearestCrew(
      point,
      candidates,
      rules.maximumAssignDistanceKm(process.env.MAX_AUTO_ASSIGN_DISTANCE_KM),
    );

    if (choice.kind === 'no_crew') {
      console.log(`No geocoded crew available; report ${report.reportId} stays pending`);
      await alertAdminsForManualAssignment(report);
      return;
    }
    if (choice.kind === 'too_far') {
      console.log(
        `Nearest crew is ${choice.distanceKm.toFixed(1)} km away; report ${report.reportId} stays pending`,
      );
      await alertAdminsForManualAssignment(report, choice.distanceKm);
      return;
    }

    const task = rules.autoTaskFor(
      report as { reportId: string },
      choice.crew.userId,
      crypto.randomUUID(),
      new Date(),
    );
    await repo.assignReportToNewTask(task, choice.crew, rules.roundDistanceKm(choice.distanceKm));
    console.log(
      `Auto-assigned report ${report.reportId} to crew ${choice.crew.userId}, ${choice.distanceKm.toFixed(2)} km away`,
    );
    const crewProfile = activeCrew.find((profile) => profile.userId === choice.crew.userId);
    if (crewProfile) await notifyAutoAssignment(crewProfile, task, report);
  } catch (e) {
    const name = (e as { name?: string }).name;
    if (name === 'TransactionCanceledException') {
      console.log(`Report ${report.reportId} is no longer pending; no task created`);
      return;
    }
    console.error('Auto-assign error (non-fatal):', e);
  }
}

const JOIN_ATTEMPTS = 3;

/** Groups a new report with an older one it missed when it was sent (rules.findOlderSite). */
async function joinOlderSite(reportId: string): Promise<boolean> {
  for (let attempt = 0; attempt < JOIN_ATTEMPTS; attempt++) {
    const report = await repo.getReport(reportId, true);
    if (report?.status !== 'pending') return !!report;
    const now = new Date();
    const limits = groupingLimits();
    const open = await repo.listOpenReportsSince(rules.groupingSince(now, limits));
    const found = rules.findOlderSite(report, open, now, limits);
    if (!found) return false;
    // The index may be behind, so the older report is read again before anything is written
    const site = await repo.getReport(found.reportId, true);
    if (
      site &&
      rules.planMerge(site, report)?.site === site &&
      (await repo.mergeInto(site, report, undefined, 'automatic-grouping', now.toISOString()))
    ) {
      return true;
    }
  }
  return false;
}

/** Runs on ReportCreated, in its own invocation, so the sender never waits for it. */
export async function processCreatedReport(reportId: unknown): Promise<number> {
  const report = typeof reportId === 'string' ? await repo.getReport(reportId) : undefined;
  if (!report || report.status !== 'pending') return 0;
  const joined = await joinOlderSite(report.reportId).catch((error) => {
    console.error('Could not look for an older report of the place:', error);
    return false;
  });
  if (!joined) await autoAssignReport(report);
  return 1;
}

/** Runs every minute: reads pending reports, oldest first, and tries to assign each. */
export async function processPendingReports(): Promise<number> {
  let processed = 0;
  await repo.forEachPendingReport(async (reports) => {
    await Promise.allSettled(reports.map((report) => autoAssignReport(report)));
    processed += reports.length;
  });
  return processed;
}

// ── POST /reports and /reports/guest ───────────────────────────────────────

const groupingLimits = () =>
  rules.groupingLimits(process.env.GROUP_RADIUS_METRES, process.env.GROUP_WINDOW_HOURS);

/** The open report a new one repeats, if there is one. */
async function siteFor(fields: { type: string; lat?: unknown; lng?: unknown } & rules.HowPlaced) {
  if (!rules.hasCoordinates(fields) || rules.isAreaOnly(fields)) return undefined;
  const now = new Date();
  const limits = groupingLimits();
  const open = await repo.listOpenReportsSince(rules.groupingSince(now, limits));
  return rules.findSite(fields, open, now, limits);
}

/** The site a person said theirs is the same as, checked against the same limits. */
async function namedSite(reportId: string, fields: rules.NewReportFields) {
  let site = await repo.getReport(reportId, true);
  if (site?.parentReportId) site = await repo.getReport(site.parentReportId, true);
  const match = site && rules.findSite(fields, [site], new Date(), groupingLimits());
  if (!match) throw siteClosed();
  return match;
}

const siteClosed = () => new ServiceError(409, 'That report is no longer open near you');

/** What this person already sent about the site, so saying "me too" twice counts once. */
async function ownReportOf(site: Item, userId: string): Promise<Item | undefined> {
  if (site.submittedBy === userId) return site;
  const repeats = await repo.getReports(rules.repeatIdsOf(site));
  return repeats.find((repeat) => repeat.submittedBy === userId);
}

/** The report another one repeats, to read its progress from. */
const siteOf = async (report: Item): Promise<Item | undefined> =>
  rules.isRepeat(report) ? repo.getReport(report.parentReportId) : undefined;

/** GET /reports/nearby: the open report a new one here would be grouped with, or null. */
export async function findNearby(query: { type?: string; lat?: string; lng?: string }) {
  const type = rules.normalizeType(query.type);
  const lat = Number(query.lat);
  const lng = Number(query.lng);
  if (!type || !query.lat || !query.lng || !Number.isFinite(lat + lng)) {
    throw badRequest('type, lat and lng are required');
  }
  const site = await siteFor({ type, lat, lng });
  return { report: site ? (await enrichReports([site]))[0] : null };
}

/**
 * Stores a new report, or a repeat of an open one at the same place (rules.findSite), which
 * gets no task of its own. `sameAs` names the report the person agreed theirs repeats; they
 * may leave out the photo.
 */
export async function createReport(caller: Caller | null, body: Record<string, any>) {
  const fields = rules.parseNewReport(body);
  if ('error' in fields) throw badRequest(fields.error);
  const howPlaced = rules.parseHowPlaced(body, fields);
  if ('error' in howPlaced) throw badRequest(howPlaced.error);
  const placed = { ...fields, ...howPlaced };

  const userId = caller?.userId ?? null;
  const reportId = body.clientKey
    ? rules.reportIdForKey(body.clientKey, userId)
    : crypto.randomUUID();
  if (body.clientKey) {
    const already = await repo.getReport(reportId);
    if (already) return { report: rules.createdView(already, await siteOf(already)) };
  }
  const photos = rules.parsePhotoKeys(
    body,
    userId,
    rules.maxReportPhotos(process.env.MAX_REPORT_PHOTOS),
  );
  if ('error' in photos) throw badRequest(photos.error);
  const problems = await Promise.all(
    photos.keys.map((key) => checkUploadedImage(MEDIA_BUCKET, key)),
  );
  const problem = problems.find(Boolean);
  if (problem) throw badRequest(problem);
  const site = body.sameAs ? await namedSite(body.sameAs, placed) : await siteFor(placed);
  if (site && body.sameAs && userId) {
    const own = await ownReportOf(site, userId);
    if (own) return { report: rules.createdView(own, own === site ? undefined : site) };
  }
  const [submitter, ward, trackingCode] = await Promise.all([
    caller ? repo.getUser(caller.userId) : Promise.resolve(undefined),
    fields.ward ?? site?.ward ?? wardFor(fields.lat, fields.lng),
    freeCode(),
  ]);
  const now = new Date().toISOString();

  const report = {
    reportId,
    trackingCode,
    type: fields.type,
    status: 'pending',
    // Left out when unknown: LocationIndex keys on ward, and a null would break the write
    ward,
    address: fields.address,
    lat: fields.lat,
    lng: fields.lng,
    ...howPlaced,
    photoKey: photos.keys[0] ?? null,
    photoKeys: photos.keys,
    description: body.description ?? '',
    // Left out for guests: a null here would break the write, since SubmitterIndex keys on it
    submittedBy: caller?.userId,
    submittedByName: caller ? (submitter?.name ?? caller.email.split('@')[0]) : null,
    guestName: caller ? null : (body.guestName ?? null),
    guestPhone: caller ? null : (body.guestPhone ?? null),
    assignedTaskId: null,
    createdAt: now,
    updatedAt: now,
  };
  const linked = site ? await repo.putRepeat(report, site.reportId) : undefined;
  if (linked === 'stored') {
    return { report: rules.createdView({ ...report, parentReportId: site!.reportId }, site) };
  }
  // Cleaned in the meantime: what they see now is new waste, unless they only said "me too"
  if (linked === 'closed' && body.sameAs) throw siteClosed();
  if (linked === 'exists' || !(await repo.putNewReport(report))) {
    // The same report arrived twice at once and the other one was stored first
    const stored = await repo.getReport(reportId, true);
    if (!stored) throw notFound();
    return { report: rules.createdView(stored, await siteOf(stored)) };
  }

  await announceReport(report);
  return { report: rules.createdView(report) };
}

/**
 * Starts grouping and automatic assignment. Awaited: work left running after the response is
 * frozen with the function. The sweep every minute covers a lost event.
 */
async function announceReport({ reportId, ward, type }: Item) {
  await eb
    .send(
      new PutEventsCommand({
        Entries: [
          {
            Source: 'cleanloop.reports',
            DetailType: 'ReportCreated',
            Detail: JSON.stringify({ reportId, ward, type, status: 'pending' }),
            EventBusName: `cleanloop-events-${STAGE}`,
          },
        ],
      }),
    )
    .catch((e) => console.error('EventBridge error:', e));
}

// ── Listing and reading ────────────────────────────────────────────────────

const viewerOf = (caller: Caller | null): rules.Viewer => ({
  userId: caller?.userId,
  isStaff: caller?.isStaff,
});

async function enrichReports(reports: Item[], viewer: rules.Viewer = {}) {
  return Promise.all(
    reports.map(async (stored) => {
      const site = await siteOf(stored);
      const report = site ? rules.withSiteProgress(stored, site) : stored;
      // Someone who only said "me too" sees the photos of the report they joined
      const own = rules.photoKeysOf(report);
      const photoKeys = own.length || !site ? own : rules.photoKeysOf(site);
      const showReporter = rules.seesReporterDetails(report, viewer);
      const [author, task, photoUrls] = await Promise.all([
        showReporter && report.submittedBy
          ? repo.getUser(report.submittedBy)
          : Promise.resolve(undefined),
        report.assignedTaskId ? repo.getTask(report.assignedTaskId) : Promise.resolve(undefined),
        Promise.all(photoKeys.map((key) => getPresignedGetUrl(MEDIA_BUCKET, key))),
      ]);
      const evidencePhotoUrls = task?.evidencePhotoKeys
        ? await Promise.all(
            (task.evidencePhotoKeys as string[]).map((key) =>
              getPresignedGetUrl(MEDIA_BUCKET, key),
            ),
          )
        : [];
      const crewLead =
        report.status === 'pending'
          ? undefined
          : (report.assignedCrewName ??
            (task?.crewLeadId ? (await repo.getUser(task.crewLeadId))?.name : undefined));
      return {
        ...rules.publicFields(report, showReporter),
        steps: rules.reportSteps(report, task),
        crewName: rules.crewFirstName(crewLead),
        // Staff read the full name in the portal; everyone else gets the first name only.
        ...(viewer.isStaff
          ? { assignedCrewName: crewLead ?? null, ...rules.sitePriority(site ?? stored) }
          : {}),
        ...(showReporter ? { submitterName: rules.displayName(author, report) } : {}),
        photoUrl: photoUrls[0] ?? null,
        photoUrls,
        evidencePhotoUrls,
        completedAt: task?.completedAt ?? report.completedAt ?? null,
        updatedAt: report.updatedAt ?? report.createdAt,
      };
    }),
  );
}

async function pageOf(page: repo.Page, caller: Caller | null) {
  return {
    reports: await enrichReports(page.items, viewerOf(caller)),
    nextKey: encodeCursor(page.lastKey),
  };
}

interface ListQuery {
  status?: string;
  ward?: string;
  city?: string;
  type?: string;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  limit?: string;
  lastKey?: string;
}

/** Dates are stored as `toISOString` writes them, and compared as text. */
const instantOf = (value: string | undefined) =>
  value ? new Date(value).toISOString() : undefined;

/** GET /reports: staff see and search all reports; citizens their own; guests the public feed. */
export async function listReports(caller: Caller | null, query: ListQuery) {
  if (caller?.isStaff) {
    const page = {
      limit: clampPageLimit(query.limit, 50),
      startKey: startKeyFrom(query.lastKey),
      from: instantOf(query.dateFrom),
      to: instantOf(query.dateTo),
    };
    // Repeats stay in the ward index, so a ward list is matched too
    if (query.type || query.search || query.ward) {
      const found = await repo.findReports(
        query,
        (report) => rules.matchesFilter(report, query),
        page,
      );
      return pageOf(found, caller);
    }
    if (query.status) return pageOf(await repo.listReportsByStatus(query.status, page), caller);
    return pageOf(await repo.listAllReports(page), caller);
  }
  if (caller) return listMyReports(caller, { limit: query.limit ?? '50', lastKey: query.lastKey });
  return listPublicReports(null, query);
}

/** GET /reports/mine: the caller's reports, newest first. */
export async function listMyReports(caller: Caller | null, query: ListQuery) {
  if (!caller) throw forbidden('Authentication required');
  const page = await repo.listReportsBySubmitter(caller.userId, {
    limit: clampPageLimit(query.limit, 20, 100),
    startKey: startKeyFrom(query.lastKey),
  });
  return pageOf(page, caller);
}

/**
 * GET /reports/public: the community feed, newest first, by status or all of it, and of one
 * city. Cities are named by ID and never by a point and a distance, which would let anyone
 * work out the exact positions the feed rounds off.
 */
export async function listPublicReports(
  caller: Caller | null,
  query: ListQuery,
  cities = servedCities,
) {
  const page = { limit: clampPageLimit(query.limit, 50), startKey: startKeyFrom(query.lastKey) };
  const status = rules.isReportStatus(query.status) ? query.status : null;
  if (query.city && !cities.some((city) => city.id === query.city)) {
    throw badRequest('Unknown city');
  }
  // With a single city every report is its own, and the plain page is the cheaper read
  if (query.city && cities.length > 1) {
    const found = await repo.findReports(
      { status: status ?? undefined },
      (report) => cityAt(cities, report.lat, report.lng)?.id === query.city,
      page,
    );
    return pageOf(found, caller);
  }
  const result = status
    ? await repo.listReportsByStatus(status, page)
    : await repo.listAllReports(page);
  return pageOf(result, caller);
}

export async function getReport(caller: Caller | null, reportId: string | undefined) {
  const report = await loadReport(reportId);
  const viewer = viewerOf(caller);
  const [[enriched], repeats, nearby] = await Promise.all([
    enrichReports([report], viewer),
    caller?.isStaff ? repo.getReports(rules.repeatIdsOf(report)) : [],
    caller?.isAdmin ? openNear(report, viewer) : undefined,
  ]);
  if (!caller?.isStaff) return { report: enriched };
  repeats.sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
  return {
    report: {
      ...enriched,
      repeats: await enrichReports(repeats, viewer),
      ...(nearby ? { nearby } : {}),
    },
  };
}

/** What an admin may merge a report with. A closed report or a repeat has nothing. */
async function openNear(report: Item, viewer: rules.Viewer) {
  if (!(rules.OPEN_STATUSES as readonly unknown[]).includes(report.status)) return [];
  const found = rules.mergeCandidates(
    report,
    await repo.listOpenReportsSince('0'),
    rules.mergeRadiusMetres(process.env.MERGE_RADIUS_METRES),
  );
  const views = await enrichReports(
    found.map((candidate) => candidate.report),
    viewer,
  );
  return views.map((view, i) => ({ ...view, metres: found[i].metres }));
}

/**
 * Public, so guests can track a report by its ID or its short code. Returns no personal
 * details: the crew's first name and the step times only.
 */
export async function getReportStatus(idOrCode: string | undefined) {
  const code = rules.normalizeCode(idOrCode);
  const report = code
    ? await repo.getReportByCode(code).then((r) => r ?? Promise.reject(notFound()))
    : await loadReport(idOrCode);
  const [view] = await enrichReports([report]);
  return {
    reportId: report.reportId,
    trackingCode: view.trackingCode,
    status: view.status,
    steps: view.steps,
    crewName: view.crewName,
    siteReports: view.siteReports,
    updatedAt: view.updatedAt,
  };
}

// ── Changing reports ───────────────────────────────────────────────────────

async function deletePhotos(report: Item) {
  await Promise.all(
    rules
      .photoKeysOf(report)
      .map((Key) => s3.send(new DeleteObjectCommand({ Bucket: MEDIA_BUCKET, Key }))),
  );
}

/** Deleting a site deletes the reports grouped with it; the portal says so first. */
export async function deleteReport(caller: Caller | null, reportId: string | undefined) {
  if (!caller?.isAdmin) throw forbidden('Admin only');
  const report = await loadReport(reportId);
  const repeats = await repo.getReports(rules.repeatIdsOf(report));
  await Promise.all([report, ...repeats].map(deletePhotos));
  // The site goes last, so a failure half way can be tried again
  await Promise.all(repeats.map((repeat) => repo.deleteReport(repeat.reportId)));
  if (rules.isRepeat(report)) await repo.deleteRepeat(report);
  else await repo.deleteReport(report.reportId);
  return {
    reportId: report.reportId,
    deleted: true,
    imageDeleted: rules.photoKeysOf(report).length > 0,
    repeatsDeleted: repeats.length,
  };
}

/**
 * Merges two reports of one place. Either may be named first: rules.planMerge keeps the one
 * whose crew is further along, and the reply says which. The other one's task is cancelled.
 */
async function mergeReports(caller: Caller, reportId: string | undefined, siteId: unknown) {
  if (typeof siteId !== 'string' || !siteId) throw badRequest('siteId is required to merge');
  const [report, other] = await Promise.all([loadReport(reportId), loadReport(siteId)]);
  const plan = rules.planMerge(report, other);
  if (!plan) {
    throw new ServiceError(409, 'Only two open reports can be merged, with a crew at one at most');
  }
  const { site, joining } = plan;
  if (rules.repeatIdsOf(joining).length > repo.MAX_REPEATS_TO_MOVE) {
    throw new ServiceError(409, 'Too many reports are grouped there to move at once');
  }
  const assigned = joining.assignedTaskId ? await repo.getTask(joining.assignedTaskId) : undefined;
  // The crew may have started a moment before its report says so
  if (assigned?.status === 'in_progress') throw changedMeanwhile();
  const task = assigned && !isClosedStatus(assigned.status) ? assigned : undefined;
  const now = new Date().toISOString();
  if (!(await repo.mergeInto(site, joining, task, caller.userId, now))) throw changedMeanwhile();
  if (task?.reportIds?.length === 1) {
    await tellCrewOfMerge(task, site).catch((e) => console.error('Merge notice failed:', e));
  }
  return { reportId: joining.reportId, siteId: site.reportId, status: 'duplicate' };
}

async function tellCrewOfMerge(task: Item, site: Item) {
  const crew = await Promise.all(taskMemberIds(task).map((userId) => repo.getUser(userId)));
  await notifyUsers(
    NOTIFICATIONS_TABLE,
    crew
      .filter((user): user is NonNullable<typeof user> => !!user)
      .map((user) => ({
        userId: user.userId as string,
        expoPushToken:
          (user.alerts as Item | undefined)?.tasks === false
            ? undefined
            : (user.expoPushToken as string | undefined),
        language: user.language as string | undefined,
      })),
    {
      type: 'task_updated',
      title: 'Task cancelled',
      body: `"${task.title}" is no longer needed: the place was reported twice and is cleaned in another task.`,
      fr: {
        title: 'Tâche annulée',
        body: `« ${task.title} » n’est plus nécessaire : le lieu a été signalé deux fois et sera nettoyé dans une autre tâche.`,
      },
      taskId: task.taskId,
      reportId: site.reportId,
    },
  );
}

/** PATCH /reports/{reportId}: puts a report that gives only its area on the map (admin). */
export async function placeReport(
  caller: Caller | null,
  reportId: string | undefined,
  body: { lat?: unknown; lng?: unknown },
) {
  if (!caller?.isAdmin) throw forbidden('Admin only');
  const point = rules.parsePoint(body);
  if (!point) throw badRequest('lat and lng are required');
  const report = await loadReport(reportId);
  if (!rules.isAreaOnly(report)) throw new ServiceError(409, 'This report already has its spot');
  // The area's centre may lie in another ward than the spot
  const ward = (await wardFor(point.lat, point.lng)) ?? report.ward;
  const now = new Date().toISOString();
  if (!(await repo.placeReport(report.reportId, { ...point, ward }, caller.userId, now))) {
    throw changedMeanwhile();
  }
  if (report.status === 'pending') await announceReport({ ...report, ward });
  return { reportId, ...point, locationPrecision: 'exact' };
}

/**
 * Reopens a cleaned report, makes a repeat grouped by mistake a report of its own, or merges
 * a report with another of the same place (`duplicate` with a `siteId`).
 */
export async function setReportStatus(
  caller: Caller | null,
  reportId: string | undefined,
  { status, reason, siteId }: { status?: unknown; reason?: unknown; siteId?: unknown },
) {
  if (!caller?.isAdmin) throw forbidden('Admin only');
  if (status === rules.REPEAT_STATUS) return mergeReports(caller, reportId, siteId);
  if (!rules.isReportStatus(status)) {
    throw badRequest(`status must be one of: ${rules.REPORT_STATUSES.join(', ')}`);
  }
  const report = await loadReport(reportId);
  if (report.status === status) return { reportId, status };
  const now = new Date().toISOString();
  if (rules.isRepeat(report) && status === 'pending') {
    if (!(await repo.separateRepeat(report, caller.userId, now))) throw changedMeanwhile();
    return { reportId, status };
  }
  const reopening = rules.checkReopen(report.status, status, reason);
  if ('status' in reopening) throw new ServiceError(reopening.status, reopening.message);
  if (!(await repo.reopenReport(report.reportId, caller.userId, reopening.reason, now))) {
    throw changedMeanwhile();
  }
  return { reportId, status };
}

const changedMeanwhile = () =>
  new ServiceError(409, 'The report changed in the meantime. Refresh and try again');

// ── Photo uploads ──────────────────────────────────────────────────────────

/** The extension comes from the allowed content type, never from the client's filename. */
export async function getPresignedUpload(
  caller: Caller | null,
  isGuestRoute: boolean,
  contentType = 'image/jpeg',
) {
  if (!caller && !isGuestRoute) throw forbidden();
  const ext = IMAGE_EXTENSIONS[contentType];
  if (!ext) throw badRequest('contentType must be image/jpeg, image/png or image/webp');
  const key = `${rules.uploadPrefixFor(caller?.userId ?? null)}${crypto.randomUUID()}.${ext}`;
  const url = await getSignedUrl(
    s3,
    new PutObjectCommand({ Bucket: MEDIA_BUCKET, Key: key, ContentType: contentType }),
    { expiresIn: 300 },
  );
  return { url, key };
}

// ── GET and PATCH /profile ─────────────────────────────────────────────────

export async function getProfile(caller: Caller | null) {
  if (!caller) throw forbidden();
  const user = await repo.getUser(caller.userId);
  return {
    userId: caller.userId,
    email: user?.email ?? caller.email,
    name: user?.name ?? '',
    phone: user?.phone ?? '',
    role: caller.role,
    language: rules.languageOf(user?.language),
    alerts: rules.alertPrefs(user?.alerts),
  };
}

export async function updateProfile(caller: Caller | null, body: Record<string, unknown>) {
  if (!caller) throw forbidden();
  const update = rules.parseProfileUpdate(body, await repo.getUser(caller.userId));
  if ('error' in update) throw badRequest(update.error);
  await repo.updateProfile(caller.userId, update);
  return getProfile(caller);
}

/**
 * DELETE /profile: removes the sign-in, the profile and the person's notifications. Their
 * reports stay, since the council still has to clean them, but no longer name them.
 * Staff accounts are removed by an admin in the portal instead.
 */
export async function deleteAccount(caller: Caller | null) {
  if (!caller) throw forbidden();
  if (caller.isStaff) throw forbidden('Staff accounts are removed by an admin');
  const user = await repo.getUser(caller.userId);
  const username = (user?.email as string | undefined) ?? caller.email;
  try {
    await cognito.send(
      new AdminDeleteUserCommand({ UserPoolId: USER_POOL_ID, Username: username }),
    );
  } catch (e) {
    if ((e as { name?: string }).name !== 'UserNotFoundException') throw e;
  }
  const now = new Date().toISOString();
  const reportsKept = await repo.detachReportsOf(caller.userId, now);
  await repo.deleteNotificationsOf(caller.userId);
  await repo.deleteUser(caller.userId);
  return { deleted: true, reportsKept };
}

// ── Helpers for new reports ────────────────────────────────────────────────

/** The ward named by Google for the point, or undefined when it cannot say. */
async function wardFor(lat: unknown, lng: unknown): Promise<string | undefined> {
  const point = { lat: Number(lat), lng: Number(lng) };
  if (!rules.hasCoordinates({ lat, lng }) || !Number.isFinite(point.lat + point.lng)) {
    return undefined;
  }
  return rules.wardFromGeocode(await reverseGeocode(point.lat, point.lng));
}

/** A short code no other report has; a clash is about one in 600 million, so three tries. */
async function freeCode(): Promise<string> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const code = rules.reportCode(crypto.getRandomValues(new Uint8Array(rules.CODE_LENGTH)));
    if (!(await repo.getReportByCode(code))) return code;
  }
  throw new Error('Could not find a free report code');
}

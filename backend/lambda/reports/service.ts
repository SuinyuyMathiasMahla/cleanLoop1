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
import { notifyZone } from '../shared/notifications';
import { listZones, zoneAt } from '../shared/zones';
import { defaultPriorityFor, isPriority, PRIORITIES } from '../shared/priority';
import { geocodeBueaLocation, reverseGeocode } from '../shared/geocoding';
import { clampPageLimit, decodeCursor, encodeCursor } from '../shared/paging';
import * as repo from './repository';
import type { Item } from './repository';
import * as rules from './rules';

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
    rules.manualAlertReason(distanceKm),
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

function notifyArea(
  zoneId: string | undefined,
  details: Parameters<typeof notifyZone>[2],
  options?: Parameters<typeof notifyZone>[3],
) {
  return notifyZone(NOTIFICATIONS_TABLE, zoneId, details, options);
}

// ── Automatic assignment ───────────────────────────────────────────────────

/** Stored coordinates, or the geocoded location text, cached on the profile. */
async function crewCandidate(profile: Item): Promise<rules.CrewCandidate | null> {
  const stored = rules.storedCoordinates(profile);
  if (stored) return { userId: profile.userId, name: profile.name, ...stored };
  if (!profile.locationText) return null;

  const coordinates = await geocodeBueaLocation(profile.locationText);
  if (!coordinates) return null;
  await repo
    .cacheCrewLocation(profile.userId, coordinates.lat, coordinates.lng, new Date().toISOString())
    .catch((error) => console.warn('Could not cache geocoded crew location:', error));
  return { userId: profile.userId, name: profile.name, ...coordinates };
}

/** Best effort: a failure here never undoes the report. */
async function autoAssignReport(report: Item): Promise<void> {
  try {
    if (!rules.hasCoordinates(report)) {
      await alertAdminsForManualAssignment(report);
      return;
    }
    const point = { lat: Number(report.lat), lng: Number(report.lng) };
    const activeCrew = (await repo.listUsersWithRole(repo.ROLE_SPELLINGS.crew)).filter(
      rules.isActiveCrew,
    );
    // BR-007: crews that let this report's task pass its start limit are skipped
    const candidates = rules.withoutSkippedCrew(
      (await Promise.all(activeCrew.map(crewCandidate))).filter(
        (candidate): candidate is rules.CrewCandidate => candidate !== null,
      ),
      report.skippedCrewIds,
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
    await repo.putNotification(
      {
        userId: choice.crew.userId,
        type: 'task_assigned',
        title: 'New task assigned',
        body: `You have been assigned to a report near ${report.address ?? 'your area'}. It is due ${new Date(task.dueAt).toLocaleString()}.`,
        taskId: task.taskId,
        reportId: report.reportId,
      },
      task.createdAt,
    );
    // Crews get every assignment by email too (ADR 0002, section 2)
    const crewProfile = activeCrew.find((profile) => profile.userId === choice.crew.userId);
    if (crewProfile?.email) {
      await sendTaskAssignmentEmail(crewProfile.email, crewProfile.name, task);
    }
  } catch (e) {
    const name = (e as { name?: string }).name;
    if (name === 'TransactionCanceledException') {
      console.log(`Report ${report.reportId} is no longer pending; no task created`);
      return;
    }
    console.error('Auto-assign error (non-fatal):', e);
  }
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

export async function createReport(caller: Caller | null, body: Record<string, any>) {
  const fields = rules.parseNewReport(body);
  if ('error' in fields) throw badRequest(fields.error);

  const userId = caller?.userId ?? null;
  if (body.photoKey !== undefined && body.photoKey !== null) {
    const problem =
      rules.checkPhotoKeyOwner(body.photoKey, userId) ??
      (await checkUploadedImage(MEDIA_BUCKET, body.photoKey));
    if (problem) throw badRequest(problem);
  }
  const [submitter, ward, trackingCode] = await Promise.all([
    caller ? repo.getUser(caller.userId) : Promise.resolve(undefined),
    fields.ward ?? wardFor(fields.lat, fields.lng),
    freeCode(),
  ]);
  const now = new Date().toISOString();
  // The collection zone, from the boundary file (ADR 0002, section 4); none outside Buea
  const zoneId = zoneAt(fields.lat, fields.lng)?.zoneId;

  const report = {
    reportId: crypto.randomUUID(),
    trackingCode,
    type: fields.type,
    status: 'pending',
    zoneId,
    // BR-004: the category default until image analysis (S7) or an admin changes it
    priority: defaultPriorityFor(fields.type),
    prioritySource: 'category_default',
    // Left out when unknown: LocationIndex keys on ward, and a null would break the write
    ward,
    address: fields.address,
    lat: fields.lat,
    lng: fields.lng,
    photoKey: body.photoKey ?? null,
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
  await repo.putReport(report);

  // A citizen's first report in a zone makes it their home zone, for area alerts
  if (caller && zoneId && !submitter?.zoneId && !caller.isStaff) {
    await repo
      .setHomeZoneIfMissing(caller.userId, zoneId, now)
      .catch((error) => console.warn('Could not set the home zone:', error));
  }

  await notifyArea(
    report.zoneId,
    {
      type: 'report_new',
      title: 'New report in your area',
      body: `A ${rules.typeLabel(report.type)} issue was reported at ${report.address}.`,
      fr: {
        title: 'Nouveau signalement',
        body: `Un signalement (${rules.typeLabel(report.type, 'fr')}) a été fait à ${report.address}.`,
      },
      reportId: report.reportId,
    },
    { excludedUserId: caller?.userId },
  ).catch((error) => console.error('Area report notification error:', error));

  eb.send(
    new PutEventsCommand({
      Entries: [
        {
          Source: 'cleanloop.reports',
          DetailType: 'ReportCreated',
          Detail: JSON.stringify({
            reportId: report.reportId,
            ward: report.ward,
            type: report.type,
            status: 'pending',
          }),
          EventBusName: `cleanloop-events-${STAGE}`,
        },
      ],
    }),
  ).catch((e) => console.error('EventBridge error:', e));

  // Started without waiting; the sweep every minute retries anything it misses
  autoAssignReport(report).catch((e) => console.error('autoAssignReport error:', e));
  return { report };
}

// ── Listing and reading ────────────────────────────────────────────────────

async function enrichReports(reports: Item[], viewerId?: string) {
  return Promise.all(
    reports.map(async (report) => {
      const [author, task, photoUrl] = await Promise.all([
        report.submittedBy ? repo.getUser(report.submittedBy) : Promise.resolve(undefined),
        report.assignedTaskId ? repo.getTask(report.assignedTaskId) : Promise.resolve(undefined),
        report.photoKey ? getPresignedGetUrl(MEDIA_BUCKET, report.photoKey) : Promise.resolve(null),
      ]);
      const evidencePhotoUrls = task?.evidencePhotoKeys
        ? await Promise.all(
            (task.evidencePhotoKeys as string[]).map((key) =>
              getPresignedGetUrl(MEDIA_BUCKET, key),
            ),
          )
        : [];
      const crewName =
        report.status === 'pending'
          ? null
          : rules.crewFirstName(
              report.assignedCrewName ??
                (task?.crewLeadId ? (await repo.getUser(task.crewLeadId))?.name : undefined),
            );
      return {
        ...rules.publicFields(report),
        steps: rules.reportSteps(report, task),
        crewName,
        submitterName: rules.displayName(author, report),
        photoUrl,
        evidencePhotoUrls,
        completedAt: task?.completedAt ?? report.completedAt ?? null,
        ...rules.likeSummary(report.likedBy, viewerId),
        comments: report.comments ?? [],
      };
    }),
  );
}

async function pageOf(page: repo.Page, viewerId?: string) {
  return {
    reports: await enrichReports(page.items, viewerId),
    nextKey: encodeCursor(page.lastKey),
  };
}

interface ListQuery {
  status?: string;
  ward?: string;
  limit?: string;
  lastKey?: string;
}

/** GET /reports: staff see all reports; citizens their own; guests the public feed. */
export async function listReports(caller: Caller | null, query: ListQuery) {
  if (caller?.isStaff) {
    const page = { limit: clampPageLimit(query.limit, 50), startKey: startKeyFrom(query.lastKey) };
    if (query.status)
      return pageOf(await repo.listReportsByStatus(query.status, page), caller.userId);
    if (query.ward) return pageOf(await repo.listReportsByWard(query.ward, page), caller.userId);
    return pageOf(await repo.listAllReports(page), caller.userId);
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
  return pageOf(page, caller.userId);
}

/** GET /reports/public: the community feed, newest first, by status or all of it. */
export async function listPublicReports(caller: Caller | null, query: ListQuery) {
  const page = { limit: clampPageLimit(query.limit, 50), startKey: startKeyFrom(query.lastKey) };
  const status = rules.isReportStatus(query.status) ? query.status : null;
  const result = status
    ? await repo.listReportsByStatus(status, page)
    : await repo.listAllReports(page);
  return pageOf(result, caller?.userId);
}

export async function getReport(caller: Caller | null, reportId: string | undefined) {
  const report = await loadReport(reportId);
  const [enriched] = await enrichReports([report], caller?.userId);
  return { report: enriched };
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
    status: report.status,
    steps: view.steps,
    crewName: view.crewName,
    updatedAt: report.updatedAt ?? report.createdAt,
  };
}

// ── Changing reports ───────────────────────────────────────────────────────

export async function deleteReport(caller: Caller | null, reportId: string | undefined) {
  if (!caller?.isAdmin) throw forbidden('Admin only');
  const report = await loadReport(reportId);
  if (report.photoKey) {
    await s3.send(new DeleteObjectCommand({ Bucket: MEDIA_BUCKET, Key: report.photoKey }));
  }
  await repo.deleteReport(report.reportId);
  return { reportId: report.reportId, deleted: true, imageDeleted: !!report.photoKey };
}

export async function toggleLike(caller: Caller | null, reportId: string | undefined) {
  if (!caller) throw forbidden('Authentication required');
  const report = await loadReport(reportId);
  const { likeCount, likedByMe } = rules.likeSummary(report.likedBy, caller.userId);
  const liked = !likedByMe;
  await repo.setLike(report.reportId, caller.userId, liked);
  return { reportId: report.reportId, liked, likeCount: likeCount + (liked ? 1 : -1) };
}

export async function addComment(
  caller: Caller | null,
  reportId: string | undefined,
  text: unknown,
) {
  if (!caller) throw forbidden('Authentication required');
  const body = rules.normalizeComment(text);
  if (!reportId || !body) {
    throw badRequest(
      `reportId and a comment of 1-${rules.MAX_COMMENT_LENGTH} characters are required`,
    );
  }
  const report = await loadReport(reportId);
  const user = await repo.getUser(caller.userId);
  const comment = {
    commentId: crypto.randomUUID(),
    userId: caller.userId,
    name: user?.name ?? 'Community member',
    text: body,
    createdAt: new Date().toISOString(),
  };
  await repo.appendComment(report.reportId, comment);
  return { comment };
}

/** Admin override. Any status from any status until SCRUM-47 switches on the target rules. */
export async function setReportStatus(
  caller: Caller | null,
  reportId: string | undefined,
  status: unknown,
) {
  if (!caller?.isAdmin) throw forbidden('Admin only');
  if (!reportId) throw badRequest('reportId required');
  if (!rules.isReportStatus(status)) {
    throw badRequest(`status must be one of: ${rules.REPORT_STATUSES.join(', ')}`);
  }
  const before = await repo.setReportStatus(reportId, status, new Date().toISOString());
  if (!before) throw notFound();

  if (status === 'resolved' && before.status !== 'resolved') {
    await notifyArea(
      before.zoneId,
      {
        type: 'report_resolved',
        title: 'Report resolved',
        body: `The waste issue reported at ${before.address ?? 'the reported location'} has been resolved.`,
        fr: {
          title: 'Signalement réglé',
          body: `Le problème de déchets signalé à ${before.address ?? "l'endroit indiqué"} a été réglé.`,
        },
        reportId,
      },
      { reporterIds: [before.submittedBy] },
    ).catch((error) => console.error('Area report-resolution notification error:', error));
  }
  return { reportId, status };
}

/**
 * PATCH /reports/{reportId}/priority: an admin sets the priority (BR-004). A task made for
 * this report alone that has not started yet follows it, with a new SLA start limit
 * counted from the task's creation (BR-007).
 */
export async function setReportPriority(
  caller: Caller | null,
  reportId: string | undefined,
  priority: unknown,
) {
  if (!caller?.isAdmin) throw forbidden('Admin only');
  if (!reportId) throw badRequest('reportId required');
  if (!isPriority(priority)) {
    throw badRequest(`priority must be one of: ${PRIORITIES.join(', ')}`);
  }
  const now = new Date().toISOString();
  const before = await repo.setReportPriority(reportId, priority, now);
  if (!before) throw notFound();

  if (typeof before.assignedTaskId === 'string') {
    await repo
      .setSoleTaskPriority(before.assignedTaskId, reportId, priority, now)
      .catch((error) => console.error('Could not move the task priority:', error));
  }
  return { reportId, priority };
}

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
    zoneId: typeof user?.zoneId === 'string' ? user.zoneId : null,
  };
}

/** GET /zones: the collection zones, for the zone picker and the admin portal. Public. */
export function getZones() {
  return { zones: listZones() };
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

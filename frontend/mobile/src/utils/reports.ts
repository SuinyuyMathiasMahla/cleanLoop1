import type { ReportSteps } from '@/services/api';
import type { Dict } from '@/i18n/en';
import { dayLabel, formatTime } from '@/i18n';

// Report helpers shared by the citizen, guest and crew screens. Every figure shown on a
// screen comes from these rules, so the thresholds live in one place.

export interface AnyReport {
  reportId?: string;
  id?: string;
  status?: string;
  type?: string;
  address?: string;
  ward?: string | null;
  trackingCode?: string | null;
  steps?: ReportSteps;
  crewName?: string | null;
  description?: string;
  createdAt?: string;
  updatedAt?: string;
  completedAt?: string | null;
  photoUrl?: string;
  photoUrls?: string[];
  evidencePhotoUrls?: string[];
  lat?: number | string | null;
  lng?: number | string | null;
  siteId?: string | null;
  siteReports?: number;
}

export const reportIdOf = (r: AnyReport) => String(r.reportId ?? r.id ?? '');

/** The person's own report of a site, when they already sent one. */
export const ownReportOf = <T extends AnyReport>(mine: T[], site: AnyReport): T | undefined =>
  mine.find((r) => reportIdOf(r) === reportIdOf(site) || r.siteId === reportIdOf(site));

export const isCleaned = (r: AnyReport) => r.status === 'resolved';

const time = (iso?: string | null) => (iso ? new Date(iso).getTime() : 0);

export function newestFirst<T extends AnyReport>(list: T[]): T[] {
  return [...list].sort(
    (a, b) => time(b.updatedAt ?? b.createdAt) - time(a.updatedAt ?? a.createdAt),
  );
}

const COORDS = /^\s*-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?\s*$/;

/** The report's ward name, or nothing when the field holds coordinates instead. */
export function wardOf(r: AnyReport): string | undefined {
  const w = typeof r.ward === 'string' ? r.ward.trim() : '';
  return w && !COORDS.test(w) ? w : undefined;
}

/** The status as a sentence, naming the crew lead once the API gives a name. */
export function statusSentence(tr: Dict, status: string, crewName?: string | null): string {
  if (crewName && status === 'assigned') return tr.status.crewComing(crewName);
  if (crewName && status === 'in_progress') return tr.status.crewHere(crewName);
  return tr.status.sentence[status] ?? status;
}

const STEP_ORDER = ['pending', 'assigned', 'in_progress', 'resolved'];

/**
 * The four steps with their times, as text: the time, "not yet" for a step still ahead,
 * or "time not recorded" for a step passed before the API kept times.
 */
export function stepRows(tr: Dict, steps: ReportSteps, status: string) {
  const at = STEP_ORDER.indexOf(status);
  const rows = [
    { key: 'reported', label: tr.detail.sent, time: steps.reported },
    { key: 'assigned', label: tr.detail.crewAssigned, time: steps.assigned },
    { key: 'onSite', label: tr.detail.onSite, time: steps.onSite },
    { key: 'cleaned', label: tr.detail.cleaned, time: steps.cleaned },
  ];
  return rows.map((row, i) => ({
    key: row.key,
    label: row.label,
    reached: i <= at,
    value: row.time
      ? `${dayLabel(tr, row.time)} ${formatTime(tr, row.time)}`
      : i <= at
        ? tr.detail.noTime
        : tr.detail.notYet,
  }));
}

/** The ward a citizen reports in most; used to say "near you" without location tracking. */
export function homeWard(mine: AnyReport[]): string | undefined {
  const counts = new Map<string, number>();
  mine.forEach((r) => {
    const w = wardOf(r);
    if (w) counts.set(w, (counts.get(w) ?? 0) + 1);
  });
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}

export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Cleanups finished in the last seven days, in one ward when it is known. */
export function cleanedThisWeek(all: AnyReport[], ward?: string, now = Date.now()): AnyReport[] {
  return all.filter(
    (r) =>
      isCleaned(r) &&
      now - time((r.completedAt as string | undefined) ?? r.updatedAt) <= WEEK_MS &&
      (!ward || wardOf(r) === ward),
  );
}

/** Home follows a report until it is cleaned, and for a week after, so good news is seen. */
export function followedReports<T extends AnyReport>(mine: T[], now = Date.now()): T[] {
  return [
    ...newestFirst(mine.filter((r) => !isCleaned(r))),
    ...newestFirst(cleanedThisWeek(mine, undefined, now) as T[]),
  ];
}

export type FeedFilter = 'all' | 'near' | 'moving' | 'cleaned';

/** The neighbourhood feed: newest first, without the reports Home already follows above. */
export function feedReports<T extends AnyReport>(
  all: T[],
  filter: FeedFilter,
  { ward, followed }: { ward?: string; followed: AnyReport[] },
): T[] {
  const above = new Set(followed.filter((r) => !isCleaned(r)).map(reportIdOf));
  return newestFirst(
    all.filter((r) => {
      if (above.has(reportIdOf(r))) return false;
      if (filter === 'near') return !!ward && wardOf(r) === ward;
      if (filter === 'moving') return !isCleaned(r);
      return filter === 'all' || isCleaned(r);
    }),
  );
}

/** Every photo the person sent; an API without `photoUrls` gives the one it has. */
export const reportPhotos = (r: AnyReport): string[] =>
  r.photoUrls?.length ? r.photoUrls : r.photoUrl ? [r.photoUrl] : [];

/** The crew's photo of the clean site, when there is one. */
export const afterPhoto = (r: AnyReport) => (r.evidencePhotoUrls ?? []).find(Boolean);

/** The month a citizen first reported, or undefined with no history. */
export function firstReportDate(mine: AnyReport[]): string | undefined {
  const dates = mine
    .map((r) => r.createdAt)
    .filter((d): d is string => !!d)
    .sort();
  return dates[0];
}

// ---------- The Reports library ----------

export type LibraryFilter = 'all' | 'moving' | 'cleaned';
export type LibrarySort = 'updated' | 'newest' | 'oldest' | 'place';

/** Lower case without accents, so "ecole" finds "École". */
const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Reports matching the filter and every typed word (place, ward, note or code), in order. */
export function libraryReports<T extends AnyReport>(
  list: T[],
  { filter, sort, query }: { filter: LibraryFilter; sort: LibrarySort; query: string },
): T[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  const found = list.filter((r) => {
    if (filter === 'moving' && isCleaned(r)) return false;
    if (filter === 'cleaned' && !isCleaned(r)) return false;
    const text = plain(
      [r.address, wardOf(r), r.description, r.trackingCode].filter(Boolean).join(' '),
    );
    return words.every((w) => text.includes(w));
  });
  if (sort === 'updated') return newestFirst(found);
  if (sort === 'place')
    return [...found].sort((a, b) => (a.address ?? '').localeCompare(b.address ?? ''));
  const way = sort === 'newest' ? -1 : 1;
  return [...found].sort((a, b) => way * (time(a.createdAt) - time(b.createdAt)));
}

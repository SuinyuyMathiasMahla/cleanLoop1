// Your impact, on Profile. Plain rules with no imports, tested in tests/sanity.

export interface CleanedLike {
  status?: string;
  createdAt?: string;
  completedAt?: string | null;
}

/** Below this many cleaned reports a usual time says nothing, so none is shown. */
export const TYPICAL_FROM = 3;

/** The middle time from report to cleaned, in milliseconds, or undefined with too few. */
export function typicalCleanMs(mine: CleanedLike[]): number | undefined {
  const spans = mine
    .filter((r) => r.status === 'resolved' && r.createdAt && r.completedAt)
    .map((r) => Date.parse(r.completedAt!) - Date.parse(r.createdAt!))
    .filter((ms) => ms > 0)
    .sort((a, b) => a - b);
  if (spans.length < TYPICAL_FROM) return undefined;
  const mid = Math.floor(spans.length / 2);
  return spans.length % 2 ? spans[mid] : (spans[mid - 1] + spans[mid]) / 2;
}

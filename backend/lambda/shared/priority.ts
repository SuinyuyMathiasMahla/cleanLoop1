// Report and task priority (BR-004) and the SLA start limits that follow from it (BR-007).
// Pure: nothing here reads the clock, the network or a table.

/** Most urgent first; the order is the sort order for crews and admins. */
export const PRIORITIES = ['urgent', 'high', 'medium', 'low'] as const;
export type Priority = (typeof PRIORITIES)[number];

/** How long a task may wait to be started, by priority (BR-007). */
export const SLA_START_HOURS: Record<Priority, number> = {
  urgent: 2,
  high: 8,
  medium: 24,
  low: 72,
};

/**
 * The category default (FR-011 fallback, BR-AI-002): illegal dumping is usually a large
 * pile in a public space (High); an overflowing bin is usually residential (Medium).
 * Image analysis (S7) and admins can move it up or down.
 */
export const CATEGORY_DEFAULT_PRIORITY: Record<string, Priority> = {
  dumping: 'high',
  overflow: 'medium',
};
export const FALLBACK_PRIORITY: Priority = 'medium';

/** Duplicates that raise their parent report by one level (BR-004). */
export const DUPLICATES_PER_RAISE = 3;

export function isPriority(value: unknown): value is Priority {
  return typeof value === 'string' && (PRIORITIES as readonly string[]).includes(value);
}

/** A stored priority, or the fallback for older items that have none. */
export function priorityOf(value: unknown): Priority {
  return isPriority(value) ? value : FALLBACK_PRIORITY;
}

export function defaultPriorityFor(reportType: unknown): Priority {
  return (
    (typeof reportType === 'string' && CATEGORY_DEFAULT_PRIORITY[reportType]) || FALLBACK_PRIORITY
  );
}

/** One level up, never past Urgent. */
export function raisePriority(priority: Priority): Priority {
  return PRIORITIES[Math.max(0, PRIORITIES.indexOf(priority) - 1)];
}

/**
 * The priority after duplicates are linked (BR-004): three duplicates raise the parent by
 * one level, once. More duplicates do not keep raising it.
 */
export function priorityWithDuplicates(base: Priority, duplicateCount: number): Priority {
  return duplicateCount >= DUPLICATES_PER_RAISE ? raisePriority(base) : base;
}

/** The most urgent of several, for a task that covers more than one report. */
export function highestPriority(priorities: unknown[]): Priority {
  const known = priorities.filter(isPriority);
  if (known.length === 0) return FALLBACK_PRIORITY;
  return known.reduce((best, p) => (PRIORITIES.indexOf(p) < PRIORITIES.indexOf(best) ? p : best));
}

/** Sorts most urgent first, then oldest first (S9). */
export function byPriorityThenAge(
  a: { priority?: unknown; createdAt?: unknown },
  b: { priority?: unknown; createdAt?: unknown },
): number {
  const rank =
    PRIORITIES.indexOf(priorityOf(a.priority)) - PRIORITIES.indexOf(priorityOf(b.priority));
  if (rank !== 0) return rank;
  return String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? ''));
}

/** When a task must be started by: its start (or creation) plus the SLA hours. */
export function startByFor(from: string | Date, priority: Priority): string {
  const start = typeof from === 'string' ? new Date(from) : from;
  return new Date(start.getTime() + SLA_START_HOURS[priority] * 3600_000).toISOString();
}

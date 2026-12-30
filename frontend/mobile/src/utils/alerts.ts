// Alerts as conversations. Plain rules with no imports, tested in tests/sanity.

export interface AlertLike {
  notificationId?: string;
  id?: string;
  type: string;
  reportId?: string | null;
  taskId?: string | null;
  read: boolean;
  createdAt: string;
}

export interface AlertThread<T extends AlertLike> {
  key: string;
  kind: 'report' | 'task' | 'city' | 'other';
  /** The report or task it is about. */
  ref?: string;
  /** Newest first. */
  items: T[];
  unread: number;
}

export const alertId = (n: AlertLike) => String(n.notificationId ?? n.id ?? '');

/**
 * One thread per report for citizens and per task for crew, one for every message from the
 * city, and one each for anything else. Threads with something unread come first, then the
 * ones with the latest news.
 */
export function alertThreads<T extends AlertLike>(
  alerts: T[],
  by: 'report' | 'task',
): AlertThread<T>[] {
  const threads = new Map<string, AlertThread<T>>();
  const newest = [...alerts].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  for (const n of newest) {
    const ref = (by === 'report' ? n.reportId : n.taskId) ?? undefined;
    const kind = ref ? by : n.type === 'general' ? 'city' : 'other';
    const key = kind === 'city' ? kind : `${kind}:${ref ?? alertId(n)}`;
    const thread = threads.get(key) ?? { key, kind, ref, items: [], unread: 0 };
    thread.items.push(n);
    if (!n.read) thread.unread += 1;
    threads.set(key, thread);
  }
  // The map is already in order of latest news, and sorting keeps that order within each half
  return [...threads.values()].sort((a, b) => Number(b.unread > 0) - Number(a.unread > 0));
}

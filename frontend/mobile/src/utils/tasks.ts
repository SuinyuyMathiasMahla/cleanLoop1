export interface TaskLike {
  taskId?: string;
  id?: string;
  status?: string;
  scheduledAt?: string;
  dueAt?: string;
  completedAt?: string;
  updatedAt?: string;
  crewIds?: string[];
  crewMemberIds?: string[];
  crewLeadId?: string;
  reportIds?: string[];
  priority?: string;
}

/** Backend already scopes tasks to the caller; this is a client-side safety net. */
export function isMine<T extends TaskLike>(task: T, userId: string): boolean {
  const crew = task.crewIds ?? task.crewMemberIds ?? [];
  return crew.includes(userId) || task.crewLeadId === userId;
}

export function taskIdOf(task: TaskLike): string {
  return task.taskId ?? task.id ?? '';
}

export function isOpen(task: TaskLike): boolean {
  return task.status !== 'completed' && task.status !== 'cancelled';
}

export function isOverdue(task: TaskLike, now = new Date()): boolean {
  if (!isOpen(task) || !task.scheduledAt) return false;
  return new Date(task.dueAt ?? task.scheduledAt) < now;
}

/** Tasks that have not been started yet. */
export function isNotStarted(task: TaskLike): boolean {
  return task.status === 'assigned' || task.status === 'pending' || task.status === 'scheduled';
}

/** Below this many finished tasks a share says nothing, so none is shown. */
export const RATE_FROM = 3;

/** Share of completed tasks that were finished on or before their due date. */
export function onTimeRate(tasks: TaskLike[]): number | null {
  const done = tasks.filter((t) => t.status === 'completed' && t.dueAt);
  if (done.length < RATE_FROM) return null;
  const onTime = done.filter(
    (t) => new Date(t.completedAt ?? t.updatedAt ?? 0) <= new Date(t.dueAt!),
  );
  return Math.round((onTime.length / done.length) * 100);
}

const PRIORITIES = ['urgent', 'high', 'medium', 'low'];
const rank = (task: TaskLike) => {
  const at = PRIORITIES.indexOf(task.priority ?? 'medium');
  return at < 0 ? PRIORITIES.indexOf('medium') : at;
};

/** The task under way first, then open work by urgency and plan, then finished work. */
export function sortBySchedule<T extends TaskLike>(tasks: T[]): T[] {
  return [...tasks].sort((a, b) => {
    if (a.status === 'in_progress' && b.status !== 'in_progress') return -1;
    if (b.status === 'in_progress' && a.status !== 'in_progress') return 1;
    if (isOpen(a) !== isOpen(b)) return isOpen(a) ? -1 : 1;
    if (isOpen(a) && rank(a) !== rank(b)) return rank(a) - rank(b);
    return new Date(a.scheduledAt ?? 0).getTime() - new Date(b.scheduledAt ?? 0).getTime();
  });
}

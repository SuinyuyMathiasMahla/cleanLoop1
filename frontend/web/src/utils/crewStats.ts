// Monthly crew work, shared by the Board and Crew statistics so both show the same numbers.
//
// Rules:
// - A person counts on a task if they are its lead or one of its crew (crewIds or the
//   older crewMemberIds).
// - "Assigned" counts tasks created (or, failing that, scheduled) in the month.
// - "Completed" counts tasks with status `completed` whose completion time (completedAt,
//   or updatedAt for older tasks) falls in the month.
// - "On time" is a completed task finished at or before its due time.
// - The on-time rate is on time / completed. With no completed task the rate is null,
//   and the page says "no tasks yet" rather than showing 0%.

export interface TaskLike {
  status: string;
  crewIds?: string[];
  crewMemberIds?: string[];
  crewLeadId?: string;
  reportIds?: string[];
  createdAt?: string;
  scheduledAt?: string;
  completedAt?: string;
  updatedAt?: string;
  dueAt?: string;
}

export interface CrewLike {
  crewId: string;
  name: string;
  email?: string;
  status?: string;
}

export interface CrewRow<C extends CrewLike = CrewLike> {
  member: C;
  assigned: number;
  completed: number;
  reportsResolved: number;
  onTime: number;
  rate: number | null;
}

const date = (v?: string) => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

export const monthKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

export function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split('-').map(Number);
  return monthKey(new Date(y, m - 1 + delta, 1));
}

export const assigneesOf = (t: TaskLike) =>
  new Set(
    [...(t.crewIds ?? []), ...(t.crewMemberIds ?? []), t.crewLeadId].filter(Boolean) as string[],
  );

export const startedAt = (t: TaskLike) => date(t.createdAt ?? t.scheduledAt);
export const finishedAt = (t: TaskLike) => date(t.completedAt ?? t.updatedAt);

const inMonth = (d: Date | null, month: string) => !!d && monthKey(d) === month;

export function crewRows<C extends CrewLike>(
  crew: C[],
  tasks: TaskLike[],
  month: string,
): CrewRow<C>[] {
  return crew
    .map((member) => {
      const mine = tasks.filter((t) => assigneesOf(t).has(member.crewId));
      const assigned = mine.filter((t) => inMonth(startedAt(t), month));
      const completed = mine.filter(
        (t) => t.status === 'completed' && inMonth(finishedAt(t), month),
      );
      const onTime = completed.filter((t) => {
        const done = finishedAt(t);
        const due = date(t.dueAt);
        return !!done && !!due && done.getTime() <= due.getTime();
      });
      return {
        member,
        assigned: assigned.length,
        completed: completed.length,
        reportsResolved: completed.reduce((n, t) => n + (t.reportIds?.length ?? 0), 0),
        onTime: onTime.length,
        rate: completed.length ? Math.round((onTime.length / completed.length) * 100) : null,
      };
    })
    .sort((a, b) => b.completed - a.completed || a.member.name.localeCompare(b.member.name));
}

export interface CrewMonth {
  crewId: string;
  name: string;
  completed: number;
  rate: number | null;
}

/** This month's completed work per crew member, most first. */
export function crewMonth(crew: CrewLike[], tasks: TaskLike[], now: Date): CrewMonth[] {
  return crewRows(crew, tasks, monthKey(now)).map((r) => ({
    crewId: r.member.crewId,
    name: r.member.name,
    completed: r.completed,
    rate: r.rate,
  }));
}

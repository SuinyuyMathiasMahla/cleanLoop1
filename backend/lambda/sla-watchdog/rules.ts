// Pure rules for the SLA watchdog. Nothing here reads the clock, the network or a table,
// so every rule is unit tested in rules.test.ts.

/** Used when the setting is missing or not a positive number. */
export const DEFAULT_REPORT_ASSIGNMENT_MINUTES = 60;

/** Tasks still waiting on the crew. `scheduled` is legacy. */
export const ACTIVE_TASK_STATUSES = ['assigned', 'scheduled', 'in_progress'] as const;

/**
 * How long a report may stay pending before admins are told. The value comes from
 * backend/config/sla.json through SLA_REPORT_ASSIGNMENT_MINUTES until S14 (SCRUM-30)
 * lets admins change it.
 */
export function reportAssignmentMinutes(setting: string | undefined): number {
  const minutes = Number(setting);
  return setting && Number.isFinite(minutes) && minutes > 0
    ? minutes
    : DEFAULT_REPORT_ASSIGNMENT_MINUTES;
}

/** Reports created at or before this time have run out of time to be assigned. */
export function reportCutoff(now: Date, minutes: number): string {
  return new Date(now.getTime() - minutes * 60 * 1000).toISOString();
}

type Item = Record<string, unknown>;

/** Pending past its SLA and not escalated yet. */
export function isReportPastSla(report: Item, now: Date, minutes: number): boolean {
  return (
    report.status === 'pending' &&
    !report.slaEscalatedAt &&
    typeof report.createdAt === 'string' &&
    report.createdAt <= reportCutoff(now, minutes)
  );
}

/**
 * Active, past its due time, and not flagged yet. Tasks the old 30-minute job already
 * alerted about (`overdueAlertSentAt`) are not alerted again.
 */
export function isTaskOverdue(task: Item, now: Date): boolean {
  return (
    (ACTIVE_TASK_STATUSES as readonly unknown[]).includes(task.status) &&
    !task.overdueAt &&
    !task.overdueAlertSentAt &&
    typeof task.dueAt === 'string' &&
    task.dueAt <= now.toISOString()
  );
}

/**
 * The same ID for the same alert to the same person, so a retry after a failure or a
 * second watchdog run never stores the alert twice.
 */
export function escalationId(kind: 'report' | 'task', itemId: string, userId: string): string {
  return kind === 'report' ? `sla-report-${itemId}-${userId}` : `overdue-${itemId}-${userId}`;
}

function waited(minutes: number): string {
  if (minutes % 60 === 0) {
    const hours = minutes / 60;
    return `${hours} hour${hours === 1 ? '' : 's'}`;
  }
  return `${minutes} minute${minutes === 1 ? '' : 's'}`;
}

export function reportEscalation(report: Item, minutes: number) {
  return {
    type: 'report_overdue',
    title: 'Report waiting too long',
    body:
      `Report ${report.reportId} at ${report.address ?? 'an unknown location'} has waited ` +
      `more than ${waited(minutes)} without a crew. Assign it by hand.`,
  };
}

export function taskEscalation(task: Item) {
  return {
    type: 'task_overdue',
    title: 'Task overdue',
    body: `Task "${task.title}" passed its due time without being completed.`,
  };
}

/** Everyone working on a task, lead first, each once. */
export function crewMemberIds(task: { crewLeadId?: unknown; crewIds?: unknown }): string[] {
  const crew = Array.isArray(task.crewIds) ? (task.crewIds as string[]) : [];
  const lead = typeof task.crewLeadId === 'string' && task.crewLeadId ? [task.crewLeadId] : [];
  return [...new Set([...lead, ...crew])];
}

/** Everyone on a task, lead first, plus every admin, each once. */
export function taskRecipients(
  task: { crewLeadId?: unknown; crewIds?: unknown },
  adminIds: string[],
): string[] {
  return [...new Set([...crewMemberIds(task), ...adminIds])];
}

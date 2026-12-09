// The SLA watchdog's one use case: escalate every report and task past its SLA, once.
import { sendTaskOverdueEmail } from '../shared/emails';
import { getUsers } from '../shared/users';
import * as repo from './repository';
import * as rules from './rules';

export interface WatchdogResult {
  reportsEscalated: number;
  tasksEscalated: number;
}

/**
 * Alerts first, with fixed IDs, then marks the item. If a run fails between the two, the
 * next run sends the same alerts again, which the fixed IDs turn into no-ops, and then
 * marks the item. So each item is escalated exactly once.
 */
export async function runWatchdog(
  now: Date,
  slaSetting: string | undefined,
): Promise<WatchdogResult> {
  const minutes = rules.reportAssignmentMinutes(slaSetting);
  const at = now.toISOString();

  const [reports, tasks] = await Promise.all([
    repo.listPendingReportsBefore(rules.reportCutoff(now, minutes)),
    repo.listActiveTasksDueBefore(at),
  ]);
  const overdueReports = reports.filter((report) => rules.isReportPastSla(report, now, minutes));
  const overdueTasks = tasks.filter((task) => rules.isTaskOverdue(task, now));
  if (overdueReports.length === 0 && overdueTasks.length === 0) {
    return { reportsEscalated: 0, tasksEscalated: 0 };
  }

  const adminIds = await repo.listAdminIds();
  let reportsEscalated = 0;
  let tasksEscalated = 0;

  for (const report of overdueReports) {
    try {
      const message = rules.reportEscalation(report, minutes);
      await Promise.all(
        adminIds.map((userId) =>
          repo.putNotificationOnce(
            rules.escalationId('report', report.reportId, userId),
            { userId, ...message, reportId: report.reportId },
            at,
          ),
        ),
      );
      if (await repo.markReportEscalated(report.reportId, at)) reportsEscalated += 1;
    } catch (error) {
      console.error(`Could not escalate report ${report.reportId}; the next run retries:`, error);
    }
  }

  for (const task of overdueTasks) {
    try {
      const message = rules.taskEscalation(task);
      await Promise.all(
        rules
          .taskRecipients(task, adminIds)
          .map((userId) =>
            repo.putNotificationOnce(
              rules.escalationId('task', task.taskId, userId),
              { userId, ...message, taskId: task.taskId },
              at,
            ),
          ),
      );
      if (await repo.markTaskOverdue(task.taskId, at)) {
        tasksEscalated += 1;
        await emailCrewOverdue(task);
      }
    } catch (error) {
      console.error(`Could not escalate task ${task.taskId}; the next run retries:`, error);
    }
  }

  return { reportsEscalated, tasksEscalated };
}

/**
 * Crews also get the overdue alert by email (ADR 0002, section 2). Sent only by the run
 * that marks the task, so a retry never sends it twice. Best effort.
 */
async function emailCrewOverdue(task: Parameters<typeof rules.taskEscalation>[0]) {
  try {
    const users = await getUsers(rules.crewMemberIds(task));
    await Promise.all(
      [...users.values()]
        .filter((user) => !!user.email)
        .map((user) => sendTaskOverdueEmail(user.email, user.name, task)),
    );
  } catch (error) {
    console.error(`Could not email the crew of overdue task ${task.taskId}:`, error);
  }
}

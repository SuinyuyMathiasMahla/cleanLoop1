// Scheduled every minute by EventBridge: escalates reports and tasks past their SLA.
// The work lives in service.ts.
import { ScheduledEvent } from 'aws-lambda';
import { runWatchdog, WatchdogResult } from './service';

export async function handler(_event: ScheduledEvent): Promise<WatchdogResult> {
  const result = await runWatchdog(new Date(), process.env.SLA_REPORT_ASSIGNMENT_MINUTES);
  if (result.reportsEscalated || result.tasksEscalated || result.startsMissed) {
    console.log(
      `Escalated ${result.reportsEscalated} reports and ${result.tasksEscalated} tasks past their SLA; ` +
        `${result.startsMissed} tasks missed their start limit, ${result.tasksReassigned} reassigned`,
    );
  }
  return result;
}

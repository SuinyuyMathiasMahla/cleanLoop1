// Scheduled every 30 minutes: 24-hour due reminders for tasks. The use case lives in the
// tasks domain (tasks/service.ts) and reads the DueIndex. Overdue alerts moved to the
// per-minute SLA watchdog (sla-watchdog/).
import { ScheduledEvent } from 'aws-lambda';
import { sendDueReminders } from '../tasks/service';

export async function handler(_event: ScheduledEvent): Promise<void> {
  const now = new Date();
  console.log('Email reminder job started:', now.toISOString());

  const reminded = await sendDueReminders(now);
  console.log(`Sent reminders for ${reminded} tasks due within 24h`);
}

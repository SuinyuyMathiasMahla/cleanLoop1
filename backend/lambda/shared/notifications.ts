import { dbPut } from './dynamo';
import { notificationExpiresAt } from './retention';
import { forEachUserInZone, getUsers, type UserItem } from './users';
import { zoneAlertRecipients } from './zones';

export interface NotificationRecipient {
  userId?: string;
  expoPushToken?: string;
  /** The saved app language; French speakers get `fr` when the message has it. */
  language?: string;
}

export interface NotificationDetails {
  type: string;
  title: string;
  body: string;
  /** The same message in French, sent to people who chose French in the app. */
  fr?: { title: string; body: string };
  reportId?: string;
  taskId?: string;
}

/** The title and body for one person, in their language when the message has it. */
export function textFor(recipient: NotificationRecipient, details: NotificationDetails) {
  return recipient.language === 'fr' && details.fr
    ? details.fr
    : { title: details.title, body: details.body };
}

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

export async function notifyUsers(
  notificationsTable: string,
  recipients: NotificationRecipient[],
  details: NotificationDetails,
): Promise<void> {
  const now = new Date().toISOString();
  const targets = recipients.filter(
    (recipient): recipient is NotificationRecipient & { userId: string } => !!recipient.userId,
  );
  const writes = await Promise.allSettled(
    targets.map((recipient) =>
      dbPut({
        TableName: notificationsTable,
        Item: {
          notificationId: crypto.randomUUID(),
          userId: recipient.userId,
          type: details.type,
          ...textFor(recipient, details),
          reportId: details.reportId ?? null,
          taskId: details.taskId ?? null,
          read: false,
          createdAt: now,
          expiresAt: notificationExpiresAt(now),
        },
      }),
    ),
  );

  const pushTargets: NotificationRecipient[] = [];
  writes.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      if (targets[index].expoPushToken) pushTargets.push(targets[index]);
    } else {
      console.error(
        `Failed to store ${details.type} notification for ${targets[index].userId}:`,
        result.reason,
      );
    }
  });

  const messages = pushTargets.map((recipient) => ({
    to: recipient.expoPushToken,
    ...textFor(recipient, details),
    sound: 'default',
    channelId: 'default',
    data: {
      type: details.type,
      ...(details.reportId ? { reportId: details.reportId } : {}),
      ...(details.taskId ? { taskId: details.taskId } : {}),
    },
  }));

  for (let offset = 0; offset < messages.length; offset += 100) {
    const batch = messages.slice(offset, offset + 100);
    try {
      const response = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(batch),
        signal: AbortSignal.timeout(6000),
      });
      if (!response.ok) {
        console.error(`Expo push request failed with status ${response.status}`);
        continue;
      }

      const result = (await response.json()) as {
        data?: Array<{ status?: string; message?: string; details?: { error?: string } }>;
      };
      result.data?.forEach((ticket, index) => {
        if (ticket.status === 'error') {
          console.error(
            'Expo push delivery failed:',
            ticket.message ?? ticket.details?.error ?? `ticket ${index}`,
          );
        }
      });
    } catch (error) {
      console.error('Expo push request failed:', error);
    }
  }
}

/**
 * A report's news for its area (FR-028, ADR 0002): citizens whose home zone is the
 * report's zone and who keep community alerts on, plus always the reporters given. A
 * report without a zone reaches its reporters only. Replaces the alert to every citizen.
 */
export async function notifyZone(
  notificationsTable: string,
  zoneId: string | undefined,
  details: NotificationDetails,
  options: { reporterIds?: (string | undefined)[]; excludedUserId?: string } = {},
): Promise<void> {
  const reporterIds = (options.reporterIds ?? []).filter((id): id is string => !!id);
  const reporters = reporterIds.length > 0 ? [...(await getUsers(reporterIds)).values()] : [];

  const zoneUsers: UserItem[] = [];
  if (zoneId) {
    await forEachUserInZone(zoneId, async (users) => {
      zoneUsers.push(...users);
    });
  }

  const recipients = zoneAlertRecipients(zoneUsers, reporters, options.excludedUserId);
  for (let offset = 0; offset < recipients.length; offset += 100) {
    await notifyUsers(notificationsTable, recipients.slice(offset, offset + 100), details);
  }
}

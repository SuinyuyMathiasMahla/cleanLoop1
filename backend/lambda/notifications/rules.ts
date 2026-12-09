// Pure business rules for in-app notifications. Nothing here reads the clock, the network
// or a table, so every rule is unit tested in rules.test.ts.
import { ROLE_SPELLINGS } from '../shared/roles';
import { notificationExpiresAt } from '../shared/retention';

export type Notification = Record<string, any>;

/**
 * The roles a broadcast goes to. `all_citizens` and `all_crew` pick one role; anything
 * else, as before, means every user, which is every role.
 */
export function recipientRoles(recipients: unknown): readonly string[] {
  if (recipients === 'all_citizens') return ROLE_SPELLINGS.citizen;
  if (recipients === 'all_crew') return ROLE_SPELLINGS.crew;
  return [...ROLE_SPELLINGS.citizen, ...ROLE_SPELLINGS.crew, ...ROLE_SPELLINGS.admin];
}

/** A user sees and changes their own notifications; admins may change anyone's. */
export function canManage(
  notification: { userId?: unknown },
  caller: { userId: string; isAdmin: boolean },
): boolean {
  return notification.userId === caller.userId || caller.isAdmin;
}

/** The list shape the apps read: `id`, `sentAt` and `totalCount` added for the admin log. */
export function toListItem(notification: Notification) {
  return {
    ...notification,
    id: notification.notificationId as string,
    sentAt: (notification.sentAt ?? notification.createdAt) as string,
    totalCount: (notification.totalCount ?? notification.sentCount ?? undefined) as
      number | undefined,
  };
}

export interface Message {
  title: string;
  message: string;
  type: string;
  referenceId: string | null;
}

/** Checks the body of `POST /notifications/send`. */
export function parseBroadcast(
  body: Record<string, any>,
): (Message & { recipients: unknown }) | { error: string } {
  if (!body.title || !body.message) return { error: 'title and message are required' };
  return {
    title: body.title,
    message: body.message,
    type: body.type ?? 'general',
    referenceId: body.referenceId ?? null,
    recipients: body.recipients,
  };
}

/** Checks the body of `POST /notifications`. */
export function parseTargeted(
  body: Record<string, any>,
): (Message & { userId: string }) | { error: string } {
  if (!body.userId || !body.title || !body.message) {
    return { error: 'userId, title, and message are required' };
  }
  return {
    userId: body.userId,
    title: body.title,
    message: body.message,
    type: body.type ?? 'info',
    referenceId: body.referenceId ?? null,
  };
}

/** A push token is any non-empty string of a sensible length; Expo checks the rest. */
export function isPushToken(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 200;
}

/** The stored item for one message to one user. */
export function messageItem(
  message: Message,
  userId: string,
  notificationId: string,
  now: string,
): Notification {
  return {
    notificationId,
    userId,
    title: message.title,
    body: message.message,
    message: message.message,
    type: message.type,
    referenceId: message.referenceId,
    read: false,
    createdAt: now,
    expiresAt: notificationExpiresAt(now),
  };
}

/** The admin's own record of a broadcast, shown in their sent log. */
export function sentLogItem(
  message: Message,
  adminId: string,
  recipients: unknown,
  sent: number,
  notificationId: string,
  now: string,
): Notification {
  return {
    notificationId,
    userId: adminId,
    title: message.title,
    body: message.message,
    message: message.message,
    type: 'sent_log',
    recipients,
    sentCount: sent,
    totalCount: sent,
    sentAt: now,
    createdAt: now,
    read: true,
  };
}

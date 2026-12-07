// Use cases for notifications: what each /notifications endpoint does, in terms of the
// rules and the repository. Nothing here knows about HTTP events.
import { clampPageLimit, decodeCursor, encodeCursor } from '../shared/paging';
import * as repo from './repository';
import * as rules from './rules';

export class ServiceError extends Error {
  constructor(
    public readonly status: 400 | 403 | 404,
    message: string,
  ) {
    super(message);
  }
}

export interface Caller {
  userId: string;
  isAdmin: boolean;
}

const badRequest = (message: string) => new ServiceError(400, message);
const forbidden = (message = 'Forbidden') => new ServiceError(403, message);

function requireCaller(caller: Caller | null): Caller {
  if (!caller) throw forbidden();
  return caller;
}

async function loadOwn(caller: Caller, notificationId: string | undefined) {
  if (!notificationId) throw badRequest('notificationId required');
  const notification = await repo.getNotification(notificationId);
  if (!notification) throw new ServiceError(404, 'Notification not found');
  if (!rules.canManage(notification, caller)) throw forbidden('Not your notification');
  return notification;
}

// ── GET /notifications ─────────────────────────────────────────────────────

export async function listNotifications(
  caller: Caller | null,
  query: { limit?: string; lastKey?: string; unreadOnly?: string },
) {
  const { userId } = requireCaller(caller);
  const startKey = decodeCursor<Record<string, unknown>>(query.lastKey);
  if (query.lastKey && !startKey) throw badRequest('Invalid page token');
  const page = await repo.listForUser(userId, {
    limit: clampPageLimit(query.limit, 50, 100),
    startKey,
    unreadOnly: query.unreadOnly === 'true',
  });
  const items = page.items.map(rules.toListItem);
  return { data: items, notifications: items, nextKey: encodeCursor(page.lastKey) };
}

// ── Reading and removing one ───────────────────────────────────────────────

export async function markAsRead(caller: Caller | null, notificationId: string | undefined) {
  const notification = await loadOwn(requireCaller(caller), notificationId);
  await repo.markRead(notification.notificationId);
  return { notificationId: notification.notificationId, read: true };
}

export async function markAllRead(caller: Caller | null) {
  const { userId } = requireCaller(caller);
  const ids = await repo.listUnreadIds(userId);
  await Promise.allSettled(ids.map((id) => repo.markRead(id)));
  return { updated: ids.length };
}

export async function deleteNotification(
  caller: Caller | null,
  notificationId: string | undefined,
) {
  const notification = await loadOwn(requireCaller(caller), notificationId);
  await repo.deleteNotification(notification.notificationId);
  return { notificationId: notification.notificationId, deleted: true };
}

// ── Sending (admin) ────────────────────────────────────────────────────────

/** POST /notifications/send: one message to every user in the chosen group. */
export async function broadcast(caller: Caller | null, body: Record<string, any>) {
  if (!caller?.isAdmin) throw forbidden('Admin only');
  const message = rules.parseBroadcast(body);
  if ('error' in message) throw badRequest(message.error);

  const now = new Date().toISOString();
  let matched = 0;
  let sent = 0;
  await repo.forEachRecipient(rules.recipientRoles(message.recipients), async (users) => {
    const recipients = users.filter((user) => !!user.userId);
    matched += recipients.length;
    const results = await Promise.allSettled(
      recipients.map((user) =>
        repo.putNotification(rules.messageItem(message, user.userId, crypto.randomUUID(), now)),
      ),
    );
    sent += results.filter((result) => result.status === 'fulfilled').length;
  });

  if (matched === 0) return { sent: 0, message: 'No users matched the recipient filter' };

  await repo.putNotification(
    rules.sentLogItem(message, caller.userId, message.recipients, sent, crypto.randomUUID(), now),
  );
  return { sent, message: `Notification sent to ${sent} users` };
}

/** POST /notifications: one message to one user. */
export async function sendToUser(caller: Caller | null, body: Record<string, any>) {
  if (!caller?.isAdmin) throw forbidden('Admin only');
  const message = rules.parseTargeted(body);
  if ('error' in message) throw badRequest(message.error);
  const notification = rules.messageItem(
    message,
    message.userId,
    crypto.randomUUID(),
    new Date().toISOString(),
  );
  await repo.putNotification(notification);
  return { notification };
}

// ── POST /notifications/register-push-token ────────────────────────────────

export async function registerPushToken(caller: Caller | null, token: unknown) {
  const { userId } = requireCaller(caller);
  if (!rules.isPushToken(token)) throw badRequest('expoPushToken is required');
  await repo.setPushToken(userId, token, new Date().toISOString());
  return { registered: true };
}

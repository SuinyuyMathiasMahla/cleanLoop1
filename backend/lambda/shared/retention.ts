// How long rows are kept before DynamoDB's time to live removes them (ADR 0002, section 2).

/** In-app notifications are kept this many days, then expire. */
export const NOTIFICATION_RETENTION_DAYS = 90;

/** The `expiresAt` value DynamoDB TTL reads: whole seconds since 1970, UTC. */
export function notificationExpiresAt(createdAt: string | Date): number {
  const created = typeof createdAt === 'string' ? new Date(createdAt) : createdAt;
  const base = Number.isNaN(created.getTime()) ? Date.now() : created.getTime();
  return Math.floor(base / 1000) + NOTIFICATION_RETENTION_DAYS * 24 * 60 * 60;
}

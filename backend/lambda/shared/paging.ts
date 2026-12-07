// Page size and page cursor helpers shared by every list endpoint. Pure, so they are
// unit tested in paging.test.ts.

export function clampPageLimit(limit: unknown, fallback = 500, maximum = 500): number {
  const parsed = typeof limit === 'string' ? parseInt(limit, 10) : Number(limit);
  return Math.min(Math.max(Number.isFinite(parsed) && parsed > 0 ? parsed : fallback, 1), maximum);
}

/** The `nextKey` a list returns: the position as base64 JSON, or null on the last page. */
export function encodeCursor(value: unknown): string | null {
  return value === undefined || value === null
    ? null
    : Buffer.from(JSON.stringify(value)).toString('base64');
}

/** Reads a `lastKey`; undefined when there is none or it cannot be read. */
export function decodeCursor<T>(cursor: string | undefined): T | undefined {
  if (!cursor) return undefined;
  try {
    const value = JSON.parse(Buffer.from(cursor, 'base64').toString());
    return value && typeof value === 'object' ? (value as T) : undefined;
  } catch {
    return undefined;
  }
}

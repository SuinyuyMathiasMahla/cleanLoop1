type List = (params: Record<string, unknown>) => Promise<{ data: Record<string, unknown> }>;

/** Follow the API's cursor until every page is loaded, stopping on a repeated cursor. */
export async function fetchAll<T>(
  list: List,
  key: string,
  params: Record<string, unknown> = {},
): Promise<T[]> {
  const items: T[] = [];
  const seen = new Set<string>();
  let lastKey: string | undefined;
  do {
    const { data } = await list({ ...params, limit: 500, ...(lastKey ? { lastKey } : {}) });
    items.push(...((data[key] as T[] | undefined) ?? []));
    const next = data.nextKey as string | null | undefined;
    if (next && seen.has(next))
      throw new Error(`Pagination for ${key} returned a repeated cursor.`);
    if (next) seen.add(next);
    lastKey = next ?? undefined;
  } while (lastKey);
  return items;
}

/**
 * One page of `limit` items. A filtered page can come back short with more behind it, so
 * this keeps reading until the page is full or the list ends.
 */
export async function fetchPage<T>(
  list: List,
  key: string,
  params: Record<string, unknown>,
  limit: number,
  from?: string,
): Promise<{ items: T[]; next?: string }> {
  const items: T[] = [];
  let lastKey = from;
  do {
    const { data } = await list({
      ...params,
      limit: limit - items.length,
      ...(lastKey ? { lastKey } : {}),
    });
    items.push(...((data[key] as T[] | undefined) ?? []));
    lastKey = (data.nextKey as string | null | undefined) ?? undefined;
  } while (lastKey && items.length < limit);
  return { items, next: lastKey };
}

/** The instant a day picked in a date field starts or ends, in the admin's time zone. */
export function dayEdge(day: string, edge: 'start' | 'end'): string {
  return new Date(`${day}T${edge === 'start' ? '00:00:00.000' : '23:59:59.999'}`).toISOString();
}

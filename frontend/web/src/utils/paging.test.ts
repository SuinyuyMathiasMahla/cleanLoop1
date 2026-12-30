import { describe, expect, it } from 'vitest';
import { dayEdge, fetchPage } from './paging';

describe('fetchPage', () => {
  it('reads on past short pages until the page is full', async () => {
    const pages: Record<string, { reports: number[]; nextKey: string | null }> = {
      start: { reports: [], nextKey: 'a' },
      a: { reports: [1], nextKey: 'b' },
      b: { reports: [2], nextKey: 'c' },
    };
    const asked: Record<string, unknown>[] = [];
    const list = async (params: Record<string, unknown>) => {
      asked.push(params);
      return { data: pages[(params.lastKey as string) ?? 'start'] };
    };
    const page = await fetchPage<number>(list, 'reports', { type: 'dumping' }, 2);
    expect(page).toEqual({ items: [1, 2], next: 'c' });
    expect(asked.map((p) => p.limit)).toEqual([2, 2, 1]);
    expect(asked.every((p) => p.type === 'dumping')).toBe(true);
  });

  it('gives no next position at the end of the list', async () => {
    const list = async () => ({ data: { reports: [1], nextKey: null } });
    expect((await fetchPage<number>(list, 'reports', {}, 20)).next).toBeUndefined();
  });
});

it('a picked day runs from its first to its last moment', () => {
  const length =
    Date.parse(dayEdge('2026-12-29', 'end')) - Date.parse(dayEdge('2026-12-29', 'start'));
  expect(length).toBe(24 * 60 * 60 * 1000 - 1);
});

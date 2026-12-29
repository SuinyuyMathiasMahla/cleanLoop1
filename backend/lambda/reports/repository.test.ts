import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ddb } from '../shared/dynamo';

process.env.REPORTS_TABLE = 'reports';

type Row = Record<string, any>;

// Pages through `rows` as DynamoDB would: Limit counts what is read, before any matching.
let rows: Row[];
let queries: Row[];
async function fakeSend({ input }: { input: Row }) {
  queries.push(input);
  const start = input.ExclusiveStartKey
    ? rows.findIndex((r) => r.reportId === input.ExclusiveStartKey.reportId) + 1
    : 0;
  const Items = rows.slice(start, start + input.Limit);
  const last = Items.at(-1);
  return {
    Items,
    LastEvaluatedKey:
      start + input.Limit < rows.length
        ? { reportId: last?.reportId, feed: 'REPORT', createdAt: last?.createdAt }
        : undefined,
  };
}

const isDumping = (r: Row) => r.type === 'dumping';

describe('findReports', () => {
  beforeEach(() => {
    ddb.send = fakeSend as unknown as typeof ddb.send;
    queries = [];
    rows = Array.from({ length: 450 }, (_, i) => ({
      reportId: `r${i}`,
      feed: 'REPORT',
      createdAt: String(1000 - i),
      type: i % 100 === 0 ? 'dumping' : 'overflow',
    }));
  });

  it('returns every match once across pages, in order', async () => {
    const { findReports } = await import('./repository');
    const found: string[] = [];
    let startKey: Row | undefined;
    do {
      const page = await findReports({}, isDumping, { limit: 2, startKey });
      assert.ok(page.items.length <= 2);
      found.push(...page.items.map((r) => r.reportId));
      startKey = page.lastKey;
    } while (startKey);
    assert.deepEqual(found, ['r0', 'r100', 'r200', 'r300', 'r400']);
  });

  it('gives no lastKey when the last match is the last report', async () => {
    const { findReports } = await import('./repository');
    rows = rows.slice(0, 101);
    const page = await findReports({}, isDumping, { limit: 2 });
    assert.equal(page.items.length, 2);
    assert.equal(page.lastKey, undefined);
  });

  it('stops reading at the limit per request and says where to go on', async () => {
    const { findReports } = await import('./repository');
    rows = Array.from({ length: 5000 }, (_, i) => ({ reportId: `r${i}`, createdAt: String(i) }));
    const page = await findReports({}, isDumping, { limit: 20 });
    assert.deepEqual(page.items, []);
    assert.equal(queries.length, 10);
    assert.equal(page.lastKey?.reportId, 'r1999');
  });

  it('uses the status index and the dates given', async () => {
    const { findReports } = await import('./repository');
    await findReports({ status: 'pending', ward: 'Molyko' }, isDumping, { limit: 1, from: '5' });
    assert.equal(queries[0].IndexName, 'StatusIndex');
    assert.match(queries[0].KeyConditionExpression, /BETWEEN/);
    assert.equal(queries[0].ExpressionAttributeValues[':from'], '5');
  });
});

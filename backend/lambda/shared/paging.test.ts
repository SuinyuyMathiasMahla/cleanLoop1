import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { clampPageLimit, decodeCursor, encodeCursor } from './paging';

describe('paging', () => {
  it('clamps the page size and falls back on bad input', () => {
    assert.equal(clampPageLimit(undefined, 50), 50);
    assert.equal(clampPageLimit('20', 50), 20);
    assert.equal(clampPageLimit('9000', 50, 100), 100);
    assert.equal(clampPageLimit('0', 50), 50);
    assert.equal(clampPageLimit('abc', 20, 100), 20);
  });

  it('round-trips a cursor and returns null on the last page', () => {
    const key = { reportId: 'r1', feed: 'REPORT', createdAt: '2026-12-01T00:00:00.000Z' };
    assert.deepEqual(decodeCursor(encodeCursor(key)!), key);
    assert.equal(encodeCursor(undefined), null);
  });

  it('refuses a cursor it cannot read', () => {
    assert.equal(decodeCursor('%%%'), undefined);
    assert.equal(decodeCursor(Buffer.from('42').toString('base64')), undefined);
    assert.equal(decodeCursor(undefined), undefined);
  });
});

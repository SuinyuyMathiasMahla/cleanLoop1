import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { NOTIFICATION_RETENTION_DAYS, notificationExpiresAt } from './retention';

describe('notification expiry', () => {
  it('expires 90 days after creation, in whole seconds', () => {
    const created = '2026-12-09T10:00:00.000Z';
    const expected = Date.parse('2027-03-09T10:00:00.000Z') / 1000;
    assert.equal(NOTIFICATION_RETENTION_DAYS, 90);
    assert.equal(notificationExpiresAt(created), expected);
    assert.equal(notificationExpiresAt(new Date(created)), expected);
  });

  it('falls back to now when the creation time cannot be read', () => {
    const before = Math.floor(Date.now() / 1000) + 90 * 86400;
    const value = notificationExpiresAt('not a date');
    assert.ok(Number.isInteger(value));
    assert.ok(value >= before && value <= before + 5);
  });
});

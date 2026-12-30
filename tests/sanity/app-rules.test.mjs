import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alertThreads } from '../../frontend/mobile/src/utils/alerts.ts';
import { TYPICAL_FROM, typicalCleanMs } from '../../frontend/mobile/src/utils/impact.ts';

// The mobile app's rules for alerts and for Your impact. They import nothing, so Node reads
// the TypeScript files as they are.

const HOUR = 3600_000;
const at = (h) => new Date(Date.UTC(2026, 0, 1) + h * HOUR).toISOString();
const alert = (id, hour, fields) => ({
  notificationId: id,
  type: 'task_updated',
  read: true,
  createdAt: at(hour),
  ...fields,
});

test('alerts about one report share a thread, newest first', () => {
  const [thread, ...others] = alertThreads(
    [alert('a', 1, { reportId: 'r1' }), alert('b', 5, { reportId: 'r1', read: false })],
    'report',
  );
  assert.equal(others.length, 0);
  assert.deepEqual(
    thread.items.map((n) => n.notificationId),
    ['b', 'a'],
  );
  assert.equal(thread.unread, 1);
});

test('threads with something unread come first, then the latest', () => {
  const threads = alertThreads(
    [
      alert('a', 9, { reportId: 'r1' }),
      alert('b', 2, { reportId: 'r2', read: false }),
      alert('c', 7, { type: 'general' }),
    ],
    'report',
  );
  assert.deepEqual(
    threads.map((t) => t.key),
    ['report:r2', 'report:r1', 'city'],
  );
});

test('crew threads follow the task, and an alert about neither stands alone', () => {
  const threads = alertThreads(
    [alert('a', 1, { taskId: 't1', reportId: 'r1' }), alert('b', 2, { reportId: 'r2' })],
    'task',
  );
  assert.deepEqual(
    threads.map((t) => t.key),
    ['other:b', 'task:t1'],
  );
});

test('the usual cleaning time is the middle one', () => {
  const cleaned = [30, 2, 10].map((h) => ({
    status: 'resolved',
    createdAt: at(0),
    completedAt: at(h),
  }));
  assert.equal(typicalCleanMs(cleaned), 10 * HOUR);
});

test('no usual cleaning time with too few cleaned reports', () => {
  const one = { status: 'resolved', createdAt: at(0), completedAt: at(5) };
  assert.equal(typicalCleanMs(Array(TYPICAL_FROM - 1).fill(one)), undefined);
  assert.equal(typicalCleanMs(Array(TYPICAL_FROM).fill({ ...one, status: 'pending' })), undefined);
});

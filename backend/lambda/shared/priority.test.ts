import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  byPriorityThenAge,
  defaultPriorityFor,
  highestPriority,
  isPriority,
  priorityOf,
  priorityWithDuplicates,
  raisePriority,
  startByFor,
} from './priority';

describe('priority', () => {
  it('knows the four levels and falls back to medium', () => {
    assert.equal(isPriority('urgent'), true);
    assert.equal(isPriority('URGENT'), false);
    assert.equal(priorityOf(undefined), 'medium');
    assert.equal(priorityOf('low'), 'low');
  });

  it('starts from the category default', () => {
    assert.equal(defaultPriorityFor('dumping'), 'high');
    assert.equal(defaultPriorityFor('overflow'), 'medium');
    assert.equal(defaultPriorityFor('unknown'), 'medium');
  });

  it('raises one level, never past urgent', () => {
    assert.equal(raisePriority('low'), 'medium');
    assert.equal(raisePriority('high'), 'urgent');
    assert.equal(raisePriority('urgent'), 'urgent');
  });

  it('raises once at three duplicates (BR-004)', () => {
    assert.equal(priorityWithDuplicates('medium', 2), 'medium');
    assert.equal(priorityWithDuplicates('medium', 3), 'high');
    assert.equal(priorityWithDuplicates('medium', 9), 'high');
  });

  it('takes the most urgent of several', () => {
    assert.equal(highestPriority(['low', 'high', 'medium']), 'high');
    assert.equal(highestPriority([undefined, 'nonsense']), 'medium');
  });

  it('sorts most urgent first, then oldest', () => {
    const items = [
      { id: 'a', priority: 'low', createdAt: '2026-01-01' },
      { id: 'b', priority: 'urgent', createdAt: '2026-01-03' },
      { id: 'c', priority: 'urgent', createdAt: '2026-01-02' },
      { id: 'd', createdAt: '2026-01-01' },
    ];
    assert.deepEqual(
      items.sort(byPriorityThenAge).map((i) => i.id),
      ['c', 'b', 'd', 'a'],
    );
  });

  it('gives the SLA start limit by priority (BR-007)', () => {
    const from = '2026-12-10T08:00:00.000Z';
    assert.equal(startByFor(from, 'urgent'), '2026-12-10T10:00:00.000Z');
    assert.equal(startByFor(from, 'high'), '2026-12-10T16:00:00.000Z');
    assert.equal(startByFor(from, 'medium'), '2026-12-11T08:00:00.000Z');
    assert.equal(startByFor(from, 'low'), '2026-12-13T08:00:00.000Z');
  });
});

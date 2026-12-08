import { describe, expect, it } from 'vitest';
import {
  assigneesOf,
  crewMonth,
  crewRows,
  finishedAt,
  monthKey,
  shiftMonth,
  startedAt,
  type TaskLike,
} from './crewStats';

// Dates without a zone are read in local time, the same way the portal reads them,
// so these tests pass in any time zone.
const ama = { crewId: 'c1', name: 'Ama' };
const ben = { crewId: 'c2', name: 'Ben' };
const MARCH = '2026-03';

const task = (over: Partial<TaskLike>): TaskLike => ({ status: 'assigned', ...over });

describe('monthKey and shiftMonth', () => {
  it('pads the month', () => {
    expect(monthKey(new Date(2026, 0, 15))).toBe('2026-01');
  });

  it('moves across year boundaries both ways', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2025-12', 1)).toBe('2026-01');
    expect(shiftMonth('2026-03', -14)).toBe('2025-01');
  });
});

describe('who counts on a task', () => {
  it('takes the lead, crewIds and the older crewMemberIds once each', () => {
    const t = task({ crewLeadId: 'c1', crewIds: ['c1', 'c2'], crewMemberIds: ['c3'] });
    expect([...assigneesOf(t)].sort()).toEqual(['c1', 'c2', 'c3']);
  });

  it('counts someone listed only in the older crewMemberIds field', () => {
    const t = task({ crewMemberIds: ['c2'], createdAt: '2026-03-02T09:00:00' });
    const [, benRow] = crewRows([ama, ben], [t], MARCH).sort((a, b) =>
      a.member.crewId.localeCompare(b.member.crewId),
    );
    expect(benRow.assigned).toBe(1);
  });

  it('ignores a task with nobody on it', () => {
    expect(assigneesOf(task({})).size).toBe(0);
  });
});

describe('which month a task falls in', () => {
  it('uses createdAt for assigned, falling back to scheduledAt', () => {
    expect(startedAt(task({ createdAt: '2026-03-01T00:00:00' }))?.getMonth()).toBe(2);
    expect(startedAt(task({ scheduledAt: '2026-04-01T08:00:00' }))?.getMonth()).toBe(3);
  });

  it('uses completedAt for completed, falling back to updatedAt', () => {
    expect(finishedAt(task({ completedAt: '2026-03-31T23:59:00' }))?.getMonth()).toBe(2);
    expect(finishedAt(task({ updatedAt: '2026-02-28T12:00:00' }))?.getMonth()).toBe(1);
  });

  it('treats missing or invalid dates as no date', () => {
    expect(startedAt(task({}))).toBeNull();
    expect(finishedAt(task({ completedAt: 'not a date' }))).toBeNull();
  });

  it('puts the last minute of a month in that month and the next minute in the next', () => {
    const tasks = [
      task({ crewIds: ['c1'], createdAt: '2026-03-31T23:59:00' }),
      task({ crewIds: ['c1'], createdAt: '2026-04-01T00:00:00' }),
      task({ crewIds: ['c1'], createdAt: '2026-02-28T23:59:00' }),
    ];
    expect(crewRows([ama], tasks, MARCH)[0].assigned).toBe(1);
    expect(crewRows([ama], tasks, '2026-04')[0].assigned).toBe(1);
  });

  it('skips tasks whose dates are missing or invalid instead of failing', () => {
    const tasks = [
      task({ crewIds: ['c1'] }),
      task({ crewIds: ['c1'], createdAt: 'garbage', status: 'completed', completedAt: 'nope' }),
    ];
    const [row] = crewRows([ama], tasks, MARCH);
    expect(row).toMatchObject({ assigned: 0, completed: 0, rate: null });
  });
});

describe('completed, on time and the rate', () => {
  it('counts only completed tasks finished in the month', () => {
    const tasks = [
      task({ crewIds: ['c1'], status: 'completed', completedAt: '2026-03-10T10:00:00' }),
      task({ crewIds: ['c1'], status: 'in_progress', completedAt: '2026-03-10T10:00:00' }),
      task({ crewIds: ['c1'], status: 'completed', completedAt: '2026-04-01T10:00:00' }),
    ];
    expect(crewRows([ama], tasks, MARCH)[0].completed).toBe(1);
  });

  it('counts a task finished exactly at its due time as on time', () => {
    const tasks = [
      task({
        crewIds: ['c1'],
        status: 'completed',
        completedAt: '2026-03-10T10:00:00',
        dueAt: '2026-03-10T10:00:00',
      }),
      task({
        crewIds: ['c1'],
        status: 'completed',
        completedAt: '2026-03-10T10:01:00',
        dueAt: '2026-03-10T10:00:00',
      }),
      task({ crewIds: ['c1'], status: 'completed', completedAt: '2026-03-11T10:00:00' }),
    ];
    const [row] = crewRows([ama], tasks, MARCH);
    expect(row.onTime).toBe(1);
    // A task without a due time is completed but never on time.
    expect(row.rate).toBe(33);
  });

  it('leaves the rate empty, not 0%, when nothing is finished', () => {
    const tasks = [task({ crewIds: ['c1'], createdAt: '2026-03-05T09:00:00' })];
    expect(crewRows([ama], tasks, MARCH)[0].rate).toBeNull();
  });

  it('adds up the reports a person resolved', () => {
    const tasks = [
      task({
        crewIds: ['c1'],
        status: 'completed',
        completedAt: '2026-03-10T10:00:00',
        reportIds: ['r1', 'r2'],
      }),
      task({ crewIds: ['c1'], status: 'completed', completedAt: '2026-03-12T10:00:00' }),
    ];
    expect(crewRows([ama], tasks, MARCH)[0].reportsResolved).toBe(2);
  });
});

describe('ordering and the Board summary', () => {
  const tasks = [
    task({ crewIds: ['c2'], status: 'completed', completedAt: '2026-03-10T10:00:00' }),
    task({ crewIds: ['c2'], status: 'completed', completedAt: '2026-03-11T10:00:00' }),
    task({ crewIds: ['c1'], status: 'completed', completedAt: '2026-03-12T10:00:00' }),
  ];

  it('puts the most completed first, then sorts by name', () => {
    const zed = { crewId: 'c3', name: 'Zed' };
    const abe = { crewId: 'c4', name: 'Abe' };
    const order = crewRows([zed, ama, abe, ben], tasks, MARCH).map((r) => r.member.name);
    expect(order).toEqual(['Ben', 'Ama', 'Abe', 'Zed']);
  });

  it('gives the Board the same numbers for the current month', () => {
    expect(crewMonth([ama, ben], tasks, new Date(2026, 2, 20))).toEqual([
      { crewId: 'c2', name: 'Ben', completed: 2, rate: 0 },
      { crewId: 'c1', name: 'Ama', completed: 1, rate: 0 },
    ]);
  });

  it('returns no rows when there is no crew', () => {
    expect(crewRows([], tasks, MARCH)).toEqual([]);
  });
});

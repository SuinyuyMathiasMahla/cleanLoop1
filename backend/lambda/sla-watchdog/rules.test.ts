import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as rules from './rules';

const now = new Date('2026-12-08T12:00:00.000Z');

describe('report SLA', () => {
  it('reads the setting, falling back to 60 minutes', () => {
    assert.equal(rules.reportAssignmentMinutes('90'), 90);
    assert.equal(rules.reportAssignmentMinutes(undefined), 60);
    assert.equal(rules.reportAssignmentMinutes('0'), 60);
    assert.equal(rules.reportAssignmentMinutes('soon'), 60);
  });

  it('gives the cutoff the index is queried with', () => {
    assert.equal(rules.reportCutoff(now, 60), '2026-12-08T11:00:00.000Z');
  });

  it('escalates a pending report older than the SLA', () => {
    const report = { status: 'pending', createdAt: '2026-12-08T10:59:00.000Z' };
    assert.equal(rules.isReportPastSla(report, now, 60), true);
  });

  it('counts a report exactly at the SLA as past it', () => {
    const report = { status: 'pending', createdAt: '2026-12-08T11:00:00.000Z' };
    assert.equal(rules.isReportPastSla(report, now, 60), true);
  });

  it('leaves young, assigned or already escalated reports alone', () => {
    assert.equal(
      rules.isReportPastSla({ status: 'pending', createdAt: '2026-12-08T11:30:00.000Z' }, now, 60),
      false,
    );
    assert.equal(
      rules.isReportPastSla({ status: 'assigned', createdAt: '2026-12-07T00:00:00.000Z' }, now, 60),
      false,
    );
    assert.equal(
      rules.isReportPastSla(
        { status: 'pending', createdAt: '2026-12-07T00:00:00.000Z', slaEscalatedAt: 'x' },
        now,
        60,
      ),
      false,
    );
    assert.equal(rules.isReportPastSla({ status: 'pending' }, now, 60), false);
  });

  it('says how long the report waited', () => {
    assert.match(rules.reportEscalation({ reportId: 'r1', address: 'Molyko' }, 60).body, /1 hour /);
    assert.match(rules.reportEscalation({ reportId: 'r1' }, 120).body, /2 hours/);
    assert.match(rules.reportEscalation({ reportId: 'r1' }, 45).body, /45 minutes/);
    assert.match(rules.reportEscalation({ reportId: 'r1' }, 45).body, /unknown location/);
  });
});

describe('task SLA', () => {
  const task = (fields: Record<string, unknown>) => ({
    status: 'assigned',
    dueAt: '2026-12-08T11:00:00.000Z',
    ...fields,
  });

  it('flags active tasks past their due time', () => {
    for (const status of ['assigned', 'in_progress', 'scheduled']) {
      assert.equal(rules.isTaskOverdue(task({ status }), now), true);
    }
  });

  it('leaves closed, not yet due or already flagged tasks alone', () => {
    assert.equal(rules.isTaskOverdue(task({ status: 'completed' }), now), false);
    assert.equal(rules.isTaskOverdue(task({ status: 'cancelled' }), now), false);
    assert.equal(rules.isTaskOverdue(task({ dueAt: '2026-12-08T13:00:00.000Z' }), now), false);
    assert.equal(rules.isTaskOverdue(task({ overdueAt: 'x' }), now), false);
    assert.equal(rules.isTaskOverdue(task({ overdueAlertSentAt: 'x' }), now), false);
    assert.equal(rules.isTaskOverdue(task({ dueAt: undefined }), now), false);
  });

  it('tells the crew and every admin, each once', () => {
    assert.deepEqual(rules.taskRecipients({ crewLeadId: 'l', crewIds: ['c', 'l'] }, ['a', 'c']), [
      'l',
      'c',
      'a',
    ]);
    assert.deepEqual(rules.taskRecipients({}, ['a']), ['a']);
  });
});

describe('overdue email', () => {
  it('goes to the lead and companions once each, never to admins', () => {
    assert.deepEqual(rules.crewMemberIds({ crewLeadId: 'l', crewIds: ['c', 'l', 'd'] }), [
      'l',
      'c',
      'd',
    ]);
    assert.deepEqual(rules.crewMemberIds({ crewIds: 'not a list' }), []);
    assert.deepEqual(rules.crewMemberIds({}), []);
  });
});

describe('exactly once', () => {
  it('gives the same alert the same ID every run', () => {
    assert.equal(
      rules.escalationId('report', 'r1', 'a1'),
      rules.escalationId('report', 'r1', 'a1'),
    );
    assert.notEqual(
      rules.escalationId('report', 'r1', 'a1'),
      rules.escalationId('report', 'r1', 'a2'),
    );
  });

  it('keeps the overdue task ID the old reminder job used', () => {
    assert.equal(rules.escalationId('task', 't1', 'u1'), 'overdue-t1-u1');
  });
});

describe('task start limit (BR-007)', () => {
  const late = {
    taskId: 't1',
    title: 'Clean illegal dumping',
    status: 'assigned',
    priority: 'high',
    startBy: '2026-12-08T11:59:00.000Z',
    createdBy: 'automatic-assignment',
    reportIds: ['r1'],
    crewLeadId: 'crew1',
  };

  it('finds tasks not started by their limit, once', () => {
    assert.equal(rules.isTaskStartMissed(late, now), true);
    assert.equal(rules.isTaskStartMissed({ ...late, status: 'scheduled' }, now), true);
    assert.equal(rules.isTaskStartMissed({ ...late, status: 'in_progress' }, now), false);
    assert.equal(rules.isTaskStartMissed({ ...late, startMissedAt: 'x' }, now), false);
    assert.equal(
      rules.isTaskStartMissed({ ...late, startBy: '2026-12-08T12:01:00.000Z' }, now),
      false,
    );
    assert.equal(rules.isTaskStartMissed({ ...late, startBy: undefined }, now), false);
  });

  it('reassigns only automatic tasks for one report', () => {
    assert.equal(rules.canReassign(late), true);
    assert.equal(rules.canReassign({ ...late, createdBy: 'admin-1' }), false);
    assert.equal(rules.canReassign({ ...late, reportIds: ['r1', 'r2'] }), false);
  });

  it('tells admins and crew what happened', () => {
    const moved = rules.startMissedEscalation(late, true);
    assert.match(moved.admin.body, /\(high\) was not started within 8 hours/);
    assert.match(moved.admin.body, /back in the queue/);
    assert.equal(moved.crew.title, 'Task given to another crew');
    const kept = rules.startMissedEscalation({ ...late, priority: 'urgent' }, false);
    assert.match(kept.admin.body, /within 2 hours\. Reassign it by hand/);
    assert.match(kept.crew.body, /start it now/);
  });

  it('keeps start alerts apart from overdue alerts', () => {
    assert.notEqual(
      rules.escalationId('start', 't1', 'a1'),
      rules.escalationId('task', 't1', 'a1'),
    );
  });
});

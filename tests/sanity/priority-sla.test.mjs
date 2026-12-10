// Sanity: priorities (BR-004) and SLA start limits (BR-007) end to end against the preview
// stand-in. A report gets its category's priority, its task must start within that
// priority's hours, and the SLA watchdog gives a late automatic task to another crew.
// The watchdog is run "later" through /__sla-sweep?at=, so nobody waits hours.

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { ACCOUNTS, client, signIn, startStandIn } from '../smoke/support.mjs';

// Near Molyko, Buea: the crew lead (crew@) is nearest; Bonduma (crew3@) comes next.
const NEAR_MOLYKO = { lat: 4.1531, lng: 9.2912 };
const HOUR = 3600_000;

let standIn;
const as = {};
before(async () => {
  standIn = await startStandIn();
  for (const name of ['admin', 'citizen', 'crew', 'crew3']) {
    as[name] = client(standIn.base, await signIn(standIn.base, ACCOUNTS[name].email));
  }
});
after(() => standIn?.stop());

const sweepAt = (ms) =>
  client(standIn.base).post(`/__sla-sweep?at=${encodeURIComponent(new Date(ms).toISOString())}`);
const hoursBetween = (from, to) => (new Date(to).getTime() - new Date(from).getTime()) / HOUR;
const nextTaskFor = async (reportId) =>
  (await as.crew3.get('/tasks')).body.tasks.find((t) => t.reportIds.includes(reportId));
const titles = async (api) => (await api.get('/notifications')).body.data.map((n) => n.title);

describe('priority and SLA start limit', () => {
  let report;
  let taskId;

  test('illegal dumping starts at High and its task must start within 8 hours', async () => {
    const res = await as.citizen.post('/reports', {
      type: 'illegal_dumping',
      ...NEAR_MOLYKO,
      address: 'Priority check, Molyko',
    });
    assert.equal(res.status, 201);
    report = res.body.report;
    assert.equal(report.priority, 'high');
    assert.equal(report.status, 'assigned');
    taskId = report.assignedTaskId;

    const { task } = (await as.crew.get(`/tasks/${taskId}`)).body;
    assert.equal(task.crewLeadId, 'u-crew-lead');
    assert.equal(task.priority, 'high');
    assert.equal(hoursBetween(task.createdAt, task.startBy), 8);
  });

  test('only admins set a priority, and only a known one', async () => {
    const path = `/reports/${report.reportId}/priority`;
    assert.equal((await as.citizen.patch(path, { priority: 'urgent' })).status, 403);
    assert.equal((await as.admin.patch(path, { priority: 'critical' })).status, 400);
  });

  test('raising the report to Urgent shortens its task start limit to 2 hours', async () => {
    const res = await as.admin.patch(`/reports/${report.reportId}/priority`, {
      priority: 'urgent',
    });
    assert.equal(res.status, 200);
    const { task } = (await as.crew.get(`/tasks/${taskId}`)).body;
    assert.equal(task.priority, 'urgent');
    assert.equal(hoursBetween(task.createdAt, task.startBy), 2);
  });

  test('the crew sees the most urgent task first', async () => {
    const { tasks } = (await as.crew.get('/tasks')).body;
    assert.equal(tasks[0].taskId, taskId);
  });

  test('a task not started in time goes to the next crew', async () => {
    const swept = await sweepAt(Date.now() + 3 * HOUR);
    assert.equal(swept.status, 200);
    assert.ok(swept.body.tasksReassigned >= 1);

    const old = (await as.admin.get(`/tasks/${taskId}`)).body.task;
    assert.equal(old.status, 'cancelled');
    assert.equal(old.cancelReason, 'sla_start_missed');

    const moved = (await as.citizen.get(`/reports/${report.reportId}`)).body.report;
    assert.equal(moved.status, 'assigned');
    const next = await nextTaskFor(report.reportId);
    assert.ok(next, 'the next nearest crew (Bonduma) has the report now');
    assert.notEqual(next.taskId, taskId);
    assert.equal(next.crewLeadId, 'u-crew-3', 'the crew lead was skipped');
    assert.equal(next.priority, 'urgent');

    assert.ok((await titles(as.crew)).includes('Task given to another crew'));
    assert.ok((await titles(as.admin)).includes('Task not started in time'));
  });

  test('a second sweep does not repeat the reassignment', async () => {
    // Within the new task's own 2-hour limit
    await sweepAt(Date.now() + HOUR);
    assert.equal((await nextTaskFor(report.reportId)).status, 'assigned');
    const notices = (await titles(as.crew)).filter((t) => t === 'Task given to another crew');
    assert.equal(notices.length, 1);
  });
});

describe('admin-planned tasks', () => {
  test('take the most urgent linked report, and a late start is flagged, not moved', async () => {
    const scheduledAt = new Date().toISOString();
    // Sample reports: r-001 is an overflowing bin (Medium), r-002 illegal dumping (High)
    const res = await as.admin.post('/tasks', {
      title: 'Molyko sweep',
      scheduledAt,
      crewLeadId: 'u-crew-lead',
      reportIds: ['r-001', 'r-002'],
    });
    assert.equal(res.status, 201);
    const created = res.body.task;
    assert.equal(created.priority, 'high');
    assert.equal(hoursBetween(scheduledAt, created.startBy), 8);

    await sweepAt(Date.now() + 9 * HOUR);
    const { task } = (await as.admin.get(`/tasks/${created.taskId}`)).body;
    assert.equal(task.status, 'assigned', 'an admin plan is not reassigned');
    assert.ok(task.startMissedAt);
    const notes = (await as.admin.get('/notifications')).body.data;
    assert.ok(notes.some((n) => n.taskId === created.taskId && /Reassign it by hand/.test(n.body)));
  });

  test('a new priority moves the start limit and re-arms the check', async () => {
    const res = await as.admin.post('/tasks', {
      title: 'Bin round',
      scheduledAt: new Date().toISOString(),
      crewLeadId: 'u-crew-lead',
      priority: 'low',
    });
    assert.equal(res.status, 201);
    assert.equal(hoursBetween(res.body.task.scheduledAt, res.body.task.startBy), 72);
    const { taskId } = res.body.task;
    assert.equal((await as.admin.patch(`/tasks/${taskId}`, { priority: 'nope' })).status, 400);
    assert.equal((await as.admin.patch(`/tasks/${taskId}`, { priority: 'urgent' })).status, 200);
    const { task } = (await as.admin.get(`/tasks/${taskId}`)).body;
    assert.equal(hoursBetween(task.scheduledAt, task.startBy), 2);
  });
});

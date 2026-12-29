// Sanity: the core report rules end to end against the preview stand-in.
// A citizen reports with a photo, the nearest crew within 25 km gets the task, the crew
// starts and completes it with evidence, and the report resolves with a notification.

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { ACCOUNTS, TINY_PNG, client, signIn, startStandIn } from '../smoke/support.mjs';

// Near Molyko, Buea: the crew lead (crew@) is based at 4.1527, 9.2906.
const NEAR_MOLYKO = { lat: 4.1531, lng: 9.2912 };
// Kribi, about 170 km south: further than 25 km from every sample crew.
const FAR_AWAY = { lat: 2.9395, lng: 9.9087 };

let standIn;
const as = {};
before(async () => {
  standIn = await startStandIn();
  for (const name of ['admin', 'citizen', 'neighbour', 'crew', 'crew2']) {
    as[name] = client(standIn.base, await signIn(standIn.base, ACCOUNTS[name].email));
  }
});
after(() => standIn?.stop());

async function uploadReportPhoto(api) {
  const link = await api.get('/reports/presigned-upload?contentType=image/png');
  assert.equal(link.status, 200);
  assert.match(link.body.key, /^reports\/u-citizen-1\/.+\.png$/);
  assert.equal((await api.put(link.body.url, TINY_PNG, 'image/png')).status, 200);
  return link.body.key;
}

describe('report lifecycle', () => {
  let report;
  let taskId;

  test('a citizen signs in and creates a report with a photo', async () => {
    const photoKey = await uploadReportPhoto(as.citizen);
    const res = await as.citizen.post('/reports', {
      type: 'overflow_bin',
      ...NEAR_MOLYKO,
      address: 'Sanity check street, Molyko',
      description: 'Bin overflowing since Monday',
      photoKey,
    });
    assert.equal(res.status, 201);
    report = res.body.report;
    assert.equal(report.type, 'overflow');
    assert.equal(report.photoKey, photoKey);
    assert.equal(report.submittedBy, 'u-citizen-1');

    const photo = await as.citizen.get(`/reports/${report.reportId}`);
    assert.ok(photo.body.report.photoUrl.endsWith(photoKey));
  });

  test('the report is assigned to the nearest crew within 25 km', async () => {
    assert.equal(report.status, 'assigned');
    taskId = report.assignedTaskId;
    assert.ok(taskId, 'an automatic task was created');

    const task = await as.crew.get(`/tasks/${taskId}`);
    assert.equal(task.status, 200);
    assert.equal(task.body.task.crewLeadId, 'u-crew-lead', 'Molyko crew is nearest');
    assert.equal(task.body.task.createdBy, 'automatic-assignment');
    assert.deepEqual(task.body.task.reportIds, [report.reportId]);

    const notes = await as.crew.get('/notifications');
    assert.ok(
      notes.body.data.some((n) => n.type === 'task_assigned' && n.taskId === taskId),
      'the crew lead is told about the new task',
    );
    assert.equal((await as.crew2.get(`/tasks/${taskId}`)).status, 403, 'other crews cannot see it');
  });

  test('other citizens are not alerted about it', async () => {
    const notes = await as.neighbour.get('/notifications');
    assert.ok(!notes.body.data.some((n) => n.reportId === report.reportId));
  });

  test('the crew starts the task and the report moves to in progress', async () => {
    const res = await as.crew.patch(`/tasks/${taskId}/status`, { status: 'in_progress' });
    assert.equal(res.status, 200);
    const status = await client(standIn.base).get(`/reports/${report.reportId}/status`);
    assert.equal(status.body.status, 'in_progress');
  });

  test('completing without evidence is refused', async () => {
    const res = await as.crew.patch(`/tasks/${taskId}/status`, { status: 'completed' });
    assert.equal(res.status, 400);
    const status = await as.citizen.get(`/reports/${report.reportId}/status`);
    assert.equal(status.body.status, 'in_progress');
  });

  test('a crew not on the task cannot complete it', async () => {
    const res = await as.crew2.patch(`/tasks/${taskId}/status`, { status: 'completed' });
    assert.equal(res.status, 403);
  });

  test('evidence from another upload folder is refused', async () => {
    const res = await as.crew.patch(`/tasks/${taskId}/status`, {
      status: 'completed',
      evidencePhotoKeys: [report.photoKey],
    });
    assert.equal(res.status, 400);
  });

  test('the crew completes with evidence and the report is resolved with a notification', async () => {
    const link = await as.crew.get(`/tasks/${taskId}/evidence-upload?contentType=image/png`);
    assert.equal(link.status, 200);
    assert.equal((await as.crew.put(link.body.url, TINY_PNG, 'image/png')).status, 200);

    const res = await as.crew.patch(`/tasks/${taskId}/status`, {
      status: 'completed',
      evidencePhotoKeys: [link.body.key],
      companionAttendance: [],
    });
    assert.equal(res.status, 200);

    const detail = await as.citizen.get(`/reports/${report.reportId}`);
    assert.equal(detail.body.report.status, 'resolved');
    assert.ok(detail.body.report.completedAt);
    assert.equal(detail.body.report.evidencePhotoUrls.length, 1);

    const notes = await as.citizen.get('/notifications');
    assert.ok(
      notes.body.data.some((n) => n.type === 'report_resolved' && n.taskId === taskId),
      'the citizen is told the report was resolved',
    );
    const others = await as.neighbour.get('/notifications');
    assert.ok(
      !others.body.data.some((n) => n.taskId === taskId || n.reportId === report.reportId),
      'nobody else is',
    );
  });

  test('a finished task takes no more evidence', async () => {
    const link = await as.crew.get(`/tasks/${taskId}/evidence-upload?contentType=image/png`);
    assert.equal(link.status, 403);
  });

  test('a finished task cannot be moved, and asking for the same status is harmless', async () => {
    const move = (body) => as.admin.patch(`/tasks/${taskId}/status`, body);
    assert.equal((await move({ status: 'in_progress' })).status, 409);
    assert.equal((await move({ status: 'cancelled', reason: 'Too late' })).status, 409);
    assert.equal((await move({ status: 'completed' })).status, 200);
  });

  test('deleting the finished task leaves the cleaned report resolved', async () => {
    const res = await as.admin.del(`/tasks/${taskId}`);
    assert.equal(res.status, 200);
    const status = await as.citizen.get(`/reports/${report.reportId}/status`);
    assert.equal(status.body.status, 'resolved');

    const tasks = await as.admin.get('/tasks?limit=500');
    assert.ok(!tasks.body.tasks.some((t) => t.reportIds.includes(report.reportId)));
  });

  test('an admin reopens the cleaned report only with a reason, and sets nothing else', async () => {
    const move = (body) => as.admin.patch(`/reports/${report.reportId}/status`, body);
    assert.equal((await move({ status: 'in_progress', reason: 'x' })).status, 409);
    assert.equal((await move({ status: 'pending' })).status, 400);
    assert.equal((await move({ status: 'pending', reason: 'Half of it is left' })).status, 200);
    assert.equal((await move({ status: 'resolved', reason: 'x' })).status, 409);

    const { body } = await as.citizen.get(`/reports/${report.reportId}`);
    assert.equal(body.report.status, 'pending');
    assert.equal(body.report.completedAt, null);
    assert.deepEqual(body.report.evidencePhotoUrls, []);
    assert.ok(!JSON.stringify(body).includes('Half of it is left'), 'the reason stays internal');
  });
});

describe('a task that is taken back', () => {
  const leadOf = async (reportId) => {
    const tasks = await as.admin.get('/tasks?limit=500');
    const open = tasks.body.tasks.filter(
      (t) => t.reportIds.includes(reportId) && t.status === 'assigned',
    );
    assert.equal(open.length, 1, 'the report has one open task');
    return open[0];
  };

  for (const way of ['cancelled', 'deleted']) {
    test(`a report whose task was ${way} goes to another crew`, async () => {
      const res = await as.citizen.post('/reports', {
        type: 'overflow_bin',
        ...NEAR_MOLYKO,
        address: 'Taken back street, Molyko',
      });
      const { reportId } = res.body.report;
      const first = await leadOf(reportId);
      assert.equal(first.crewLeadId, 'u-crew-lead');

      const taken =
        way === 'cancelled'
          ? await as.admin.patch(`/tasks/${first.taskId}/status`, {
              status: 'cancelled',
              reason: 'Truck broke down',
            })
          : await as.admin.del(`/tasks/${first.taskId}`);
      assert.equal(taken.status, 200);

      const second = await leadOf(reportId);
      assert.notEqual(second.taskId, first.taskId);
      assert.notEqual(second.crewLeadId, first.crewLeadId);
    });
  }
});

describe('sending the same report again', () => {
  const payload = {
    type: 'overflow_bin',
    ...NEAR_MOLYKO,
    address: 'Sent twice street, Molyko',
    clientKey: 'sanity-0123456789abcdef',
  };

  test('a retry returns the first report and stores nothing new', async () => {
    const first = await as.citizen.post('/reports', payload);
    const again = await as.citizen.post('/reports', payload);
    assert.equal(again.status, 201);
    assert.equal(again.body.report.reportId, first.body.report.reportId);
    assert.equal(again.body.report.trackingCode, first.body.report.trackingCode);

    const mine = await as.citizen.get('/reports/mine?limit=100');
    assert.equal(mine.body.reports.filter((r) => r.address === payload.address).length, 1);
  });

  test('the same key from someone else is a separate report', async () => {
    const mine = await as.citizen.post('/reports', payload);
    const theirs = await as.neighbour.post('/reports', payload);
    assert.equal(theirs.status, 201);
    assert.notEqual(theirs.body.report.reportId, mine.body.report.reportId);
  });

  test('a key too short to be random is refused', async () => {
    const res = await as.citizen.post('/reports', { ...payload, clientKey: 'abc' });
    assert.equal(res.status, 400);
  });
});

describe('reports out of range', () => {
  test('a report further than 25 km from every crew stays pending for an admin', async () => {
    const res = await as.citizen.post('/reports', {
      type: 'illegal_dumping',
      ...FAR_AWAY,
      address: 'Far from any crew',
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.report.status, 'pending');
    assert.equal(res.body.report.assignedTaskId, null);

    const notes = await as.admin.get('/notifications');
    assert.ok(
      notes.body.data.some(
        (n) => n.title === 'Manual assignment required' && n.reportId === res.body.report.reportId,
      ),
    );
  });

  test('a report with a photo that was never uploaded is refused', async () => {
    const res = await as.citizen.post('/reports', {
      type: 'overflow_bin',
      ...NEAR_MOLYKO,
      photoKey: 'reports/u-citizen-1/never-uploaded.png',
    });
    assert.equal(res.status, 400);
  });
});

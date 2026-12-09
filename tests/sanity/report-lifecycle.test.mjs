// Sanity: the core report rules end to end against the preview stand-in.
// A citizen reports with a photo, the nearest crew within 25 km gets the task, the crew
// starts and completes it with evidence, and the report resolves with a notification.
// Alerts about a report go to its reporter and to citizens of its zone only (FR-028,
// ADR 0002): the sample citizen and neighbour both live in Molyko.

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
    assert.equal(report.zoneId, 'molyko', 'the zone comes from the coordinates');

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

  test('citizens of the same zone hear about the new report, the reporter does not', async () => {
    const notes = await as.neighbour.get('/notifications');
    assert.ok(
      notes.body.data.some((n) => n.type === 'report_new' && n.reportId === report.reportId),
    );
    const own = await as.citizen.get('/notifications');
    assert.ok(
      !own.body.data.some((n) => n.type === 'report_new' && n.reportId === report.reportId),
    );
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
  });

  test('a finished task takes no more evidence', async () => {
    const link = await as.crew.get(`/tasks/${taskId}/evidence-upload?contentType=image/png`);
    assert.equal(link.status, 403);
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
    assert.equal(res.body.report.zoneId, undefined, 'outside every zone');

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

describe('area alerts', () => {
  const heard = async (api, type, reportId) =>
    (await api.get('/notifications')).body.data.some(
      (n) => n.type === type && n.reportId === reportId,
    );

  test('anyone can list the zones', async () => {
    const res = await client(standIn.base).get('/zones');
    assert.equal(res.status, 200);
    const ids = res.body.zones.map((zone) => zone.zoneId);
    assert.ok(ids.includes('molyko') && ids.includes('great-soppo'));
  });

  test('a citizen picks a home zone, and an unknown zone is refused', async () => {
    assert.equal((await as.neighbour.patch('/profile', { zoneId: 'atlantis' })).status, 400);
    const res = await as.neighbour.patch('/profile', { zoneId: 'great-soppo' });
    assert.equal(res.status, 200);
    assert.equal(res.body.zoneId, 'great-soppo');
    assert.equal((await as.neighbour.get('/profile')).body.zoneId, 'great-soppo');
  });

  test('a report in another zone does not reach that citizen', async () => {
    const res = await as.citizen.post('/reports', {
      type: 'illegal_dumping',
      ...NEAR_MOLYKO,
      address: 'Area alert check, Molyko',
    });
    assert.equal(res.status, 201);
    const { reportId } = res.body.report;
    assert.equal(await heard(as.neighbour, 'report_new', reportId), false);

    const resolved = await as.admin.patch(`/reports/${reportId}/status`, { status: 'resolved' });
    assert.equal(resolved.status, 200);
    assert.equal(
      await heard(as.citizen, 'report_resolved', reportId),
      true,
      'the reporter is told',
    );
    assert.equal(await heard(as.neighbour, 'report_resolved', reportId), false);
  });

  test('a citizen in the zone with community alerts off is not told', async () => {
    await as.neighbour.patch('/profile', { zoneId: 'molyko', alerts: { community: false } });
    const res = await as.citizen.post('/reports', {
      type: 'overflow_bin',
      ...NEAR_MOLYKO,
      address: 'Muted alert check, Molyko',
    });
    assert.equal(res.status, 201);
    assert.equal(await heard(as.neighbour, 'report_new', res.body.report.reportId), false);
    await as.neighbour.patch('/profile', { alerts: { community: true } });
  });
});

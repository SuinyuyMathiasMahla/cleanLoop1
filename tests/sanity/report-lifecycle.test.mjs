// Sanity: the core report rules end to end against the preview stand-in.
// A citizen reports with a photo, the nearest crew within 25 km gets the task, the crew
// starts and completes it with evidence, and the report resolves with a notification.

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';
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

  // Apart from each other, so the second is not grouped with the first
  const places = { cancelled: { lat: 4.1531, lng: 9.292 }, deleted: { lat: 4.1541, lng: 9.292 } };
  for (const way of ['cancelled', 'deleted']) {
    test(`a report whose task was ${way} goes to another crew`, async () => {
      const res = await as.citizen.post('/reports', {
        type: 'overflow_bin',
        ...places[way],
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

describe('repeat reports of one site', () => {
  const HERE = { lat: 4.1561, lng: 9.2935 };
  const STEPS_AWAY = { lat: 4.1563, lng: 9.2936 }; // about 25 m
  const bin = { type: 'overflow_bin', address: 'Grouped street, Molyko' };
  const guest = () => client(standIn.base);
  const tasksFor = async (id) =>
    (await as.admin.get('/tasks?limit=500')).body.tasks.filter((t) => t.reportIds.includes(id));
  let site;
  let repeat;
  let followed;

  test('nothing is nearby until someone reports it', async () => {
    const path = `/reports/nearby?type=overflow_bin&lat=${HERE.lat}&lng=${HERE.lng}`;
    assert.equal((await guest().get(path)).body.report, null);
    site = (await as.citizen.post('/reports', { ...bin, ...HERE })).body.report;
    const near = (await guest().get(path)).body.report;
    assert.equal(near.reportId, site.reportId);
    assert.ok(!JSON.stringify(near).includes('Ada'), 'without the name of who sent it');
    assert.equal((await guest().get('/reports/nearby?type=overflow_bin')).status, 400);
  });

  test('a report of the same bin joins it and creates no task', async () => {
    repeat = (await as.neighbour.post('/reports', { ...bin, ...STEPS_AWAY })).body.report;
    assert.equal(repeat.siteId, site.reportId);
    assert.equal(repeat.status, 'assigned');
    assert.equal((await tasksFor(repeat.reportId)).length, 0);
    assert.equal((await tasksFor(site.reportId)).length, 1);
  });

  test('another type at the same place is another site', async () => {
    const res = await as.neighbour.post('/reports', {
      ...bin,
      ...STEPS_AWAY,
      type: 'illegal_dumping',
    });
    assert.equal(res.body.report.siteId, null);
  });

  test('a guest says "me too" without a photo and gets a code that follows the site', async () => {
    const res = await guest().post('/reports/guest', {
      ...bin,
      ...STEPS_AWAY,
      sameAs: site.reportId,
    });
    followed = res.body.report;
    const status = await guest().get(`/reports/${followed.trackingCode}/status`);
    assert.equal(status.body.status, 'assigned');
    assert.equal(status.body.siteReports, 3);
  });

  test('"me too" from the same person counts once, and only from nearby', async () => {
    const again = await as.neighbour.post('/reports', {
      ...bin,
      ...HERE,
      sameAs: site.reportId,
    });
    assert.equal(again.body.report.reportId, repeat.reportId);
    const far = await as.crew.post('/reports', { ...bin, ...NEAR_MOLYKO, sameAs: site.reportId });
    assert.equal(far.status, 409);
  });

  test('staff see one report, holding the others, and find it by any of their codes', async () => {
    const list = await as.admin.get(`/reports?search=${followed.trackingCode}`);
    assert.deepEqual(
      list.body.reports.map((r) => [r.reportId, r.siteReports]),
      [[site.reportId, 3]],
    );
    const { report } = (await as.admin.get(`/reports/${site.reportId}`)).body;
    assert.deepEqual(
      report.repeats.map((r) => r.reportId),
      [repeat.reportId, followed.reportId],
    );
    const seen = await as.citizen.get(`/reports/${site.reportId}`);
    assert.equal(seen.body.report.repeats, undefined, 'citizens see the number only');
  });

  test('cleaning the site tells everyone who reported it', async () => {
    const [task] = await tasksFor(site.reportId);
    const link = await as.crew.get(`/tasks/${task.taskId}/evidence-upload?contentType=image/png`);
    await as.crew.put(link.body.url, TINY_PNG, 'image/png');
    const done = await as.crew.patch(`/tasks/${task.taskId}/status`, {
      status: 'completed',
      evidencePhotoKeys: [link.body.key],
      companionAttendance: [],
    });
    assert.equal(done.status, 200);
    for (const [who, own] of [
      ['citizen', site],
      ['neighbour', repeat],
    ]) {
      const notes = (await as[who].get('/notifications')).body.data;
      const mine = notes.filter((n) => n.type === 'report_resolved' && n.taskId === task.taskId);
      assert.deepEqual(
        mine.map((n) => n.reportId),
        [own.reportId],
      );
    }
    const status = await guest().get(`/reports/${followed.trackingCode}/status`);
    assert.equal(status.body.status, 'resolved');
    const next = await as.neighbour.post('/reports', { ...bin, ...HERE });
    assert.equal(next.body.report.siteId, null, 'waste after the cleanup is a new site');
  });

  test('an admin separates a report grouped by mistake, and it gets its own task', async () => {
    const move = { status: 'pending' };
    assert.equal((await as.citizen.patch(`/reports/${repeat.reportId}/status`, move)).status, 403);
    assert.equal((await as.admin.patch(`/reports/${repeat.reportId}/status`, move)).status, 200);
    assert.equal((await tasksFor(repeat.reportId)).length, 1);
    const { report } = (await as.admin.get(`/reports/${site.reportId}`)).body;
    assert.equal(report.siteReports, 2);
  });

  test('deleting a site deletes what was grouped with it', async () => {
    const res = await as.admin.del(`/reports/${site.reportId}`);
    assert.equal(res.body.repeatsDeleted, 1);
    assert.equal((await guest().get(`/reports/${followed.trackingCode}/status`)).status, 404);
  });
});

describe('two places that are really one', () => {
  const bin = { type: 'overflow_bin', address: 'Merged street, Molyko' };
  const HERE = { lat: 4.1611, lng: 9.2985 };
  const ACROSS = { lat: 4.162, lng: 9.2985 }; // 100 m, too far to be grouped on its own
  const read = async (id) => (await as.admin.get(`/reports/${id}`)).body.report;
  const merge = (api, id, siteId) =>
    api.patch(`/reports/${id}/status`, { status: 'duplicate', siteId });
  let site;
  let other;

  test('an admin sees the other open report, and citizens do not', async () => {
    site = (await as.citizen.post('/reports', { ...bin, ...HERE })).body.report;
    other = (await as.neighbour.post('/reports', { ...bin, ...ACROSS })).body.report;
    assert.equal(other.siteId, null);
    const { nearby } = await read(site.reportId);
    assert.deepEqual(
      nearby.map((r) => [r.reportId, r.metres]),
      [[other.reportId, 100]],
    );
    const seen = await as.citizen.get(`/reports/${site.reportId}`);
    assert.equal(seen.body.report.nearby, undefined);
    assert.equal(seen.body.report.priority, undefined);
  });

  test('merging keeps the older one and cancels the second task', async () => {
    const before = await read(other.reportId);
    assert.equal(before.status, 'assigned');
    assert.equal((await merge(as.citizen, site.reportId, other.reportId)).status, 403);
    assert.equal((await merge(as.admin, site.reportId)).status, 400);
    const res = await merge(as.admin, site.reportId, other.reportId);
    assert.deepEqual(res.body, {
      reportId: other.reportId,
      siteId: site.reportId,
      status: 'duplicate',
    });
    const { tasks } = (await as.admin.get('/tasks?limit=500')).body;
    const cancelled = tasks.find((t) => t.reportIds.includes(other.reportId));
    assert.equal(cancelled.status, 'cancelled');
    assert.equal((await read(site.reportId)).siteReports, 2);
    assert.equal((await merge(as.admin, site.reportId, other.reportId)).status, 409);
  });

  test('three repeats raise the priority of the place and its task by one level', async () => {
    const again = { ...bin, ...HERE, sameAs: site.reportId };
    const last = [];
    for (let i = 0; i < 2; i++) {
      assert.equal((await read(site.reportId)).priority, 'medium');
      last.push((await client(standIn.base).post('/reports/guest', again)).body.report);
    }
    const raised = await read(site.reportId);
    assert.deepEqual([raised.priority, raised.priorityRaised], ['high', true]);
    const { tasks } = (await as.admin.get('/tasks?limit=500')).body;
    const task = tasks.find((t) => t.reportIds.includes(site.reportId));
    assert.equal(task.priority, 'high');

    await as.admin.patch(`/reports/${last[1].reportId}/status`, { status: 'pending' });
    assert.equal((await read(site.reportId)).priority, 'medium', 'and back when one is separated');
  });

  test('crews see their most urgent work first', async () => {
    const order = ['urgent', 'high', 'medium', 'low'];
    const { tasks } = (await as.crew.get('/tasks')).body;
    const ranks = tasks.map((t) => order.indexOf(t.priority));
    assert.deepEqual(ranks, [...ranks].sort());
  });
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

  test('a report keeps several photos in order, up to the limit the app shows too', async () => {
    const limits = await Promise.all(
      ['backend/config/photos.json', 'frontend/mobile/src/config/photos.json'].map(async (file) =>
        JSON.parse(await readFile(new URL(`../../${file}`, import.meta.url), 'utf8')),
      ),
    );
    assert.equal(limits[0].maxPerReport, limits[1].maxPerReport);
    const max = limits[0].maxPerReport;
    const keys = [];
    for (let i = 0; i <= max; i += 1) keys.push(await uploadReportPhoto(as.citizen));
    const post = (photoKeys) =>
      as.citizen.post('/reports', { type: 'illegal_dumping', ...FAR_AWAY, photoKeys });

    assert.equal((await post(keys)).status, 400);
    assert.equal((await post(keys[0])).status, 400);
    const { status, body } = await post(keys.slice(0, max));
    assert.equal(status, 201);
    assert.deepEqual(body.report.photoKeys, keys.slice(0, max));
    assert.equal(body.report.photoKey, keys[0]);

    const { report: read } = (await as.citizen.get(`/reports/${body.report.reportId}`)).body;
    assert.equal(read.photoUrls.length, max);
    assert.ok(read.photoUrls.every((url, i) => url.endsWith(keys[i])));
    assert.equal(read.photoUrl, read.photoUrls[0]);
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

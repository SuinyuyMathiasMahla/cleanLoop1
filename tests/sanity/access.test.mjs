/* global Buffer */
// Sanity: privacy and role rules hold against the preview stand-in.
// Guest status lookups expose no contact details, and each role is kept to its routes.

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { ACCOUNTS, TINY_PNG, client, signIn, startStandIn } from '../smoke/support.mjs';

let standIn;
let guest;
const as = {};
before(async () => {
  standIn = await startStandIn();
  guest = client(standIn.base);
  for (const name of ['admin', 'citizen', 'crew']) {
    as[name] = client(standIn.base, await signIn(standIn.base, ACCOUNTS[name].email));
  }
});
after(() => standIn?.stop());

describe('guest reports', () => {
  const guestName = 'Sanity Guest';
  const guestPhone = '+237600000000';
  let reportId;

  before(async () => {
    const link = await guest.get('/reports/guest/presigned-upload?contentType=image/png');
    assert.equal(link.status, 200);
    assert.match(link.body.key, /^guest-uploads\//);
    await guest.put(link.body.url, TINY_PNG, 'image/png');
    const res = await guest.post('/reports/guest', {
      type: 'illegal_dumping',
      lat: 4.1531,
      lng: 9.2912,
      address: 'Guest corner, Molyko',
      photoKey: link.body.key,
      guestName,
      guestPhone,
    });
    assert.equal(res.status, 201);
    reportId = res.body.report.reportId;
  });

  test('status lookup returns the status and no contact details', async () => {
    const res = await guest.get(`/reports/${reportId}/status`);
    assert.equal(res.status, 200);
    assert.deepEqual(Object.keys(res.body).sort(), [
      'crewName',
      'reportId',
      'siteReports',
      'status',
      'steps',
      'trackingCode',
      'updatedAt',
    ]);
    assert.ok(!res.text.includes(guestPhone));
    assert.ok(!res.text.includes(guestName));
  });

  test('the short tracking code finds the same report, typed loosely', async () => {
    const { body } = await guest.get(`/reports/${reportId}/status`);
    assert.match(body.trackingCode, /^[A-Z2-9]{6}$/);
    const loose = `cl-${body.trackingCode.slice(0, 3).toLowerCase()} ${body.trackingCode.slice(3)}`;
    const res = await guest.get(`/reports/${encodeURIComponent(loose)}/status`);
    assert.equal(res.status, 200);
    assert.equal(res.body.reportId, reportId);
  });

  test('the public report view does not show who sent it', async () => {
    const res = await guest.get(`/reports/${reportId}`);
    assert.equal(res.status, 200);
    assert.ok(!res.text.includes(guestPhone));
    assert.ok(!res.text.includes(guestName));
    assert.ok(!('guestPhone' in res.body.report));
    assert.ok(!('submitterName' in res.body.report));
  });

  test('the public feed names nobody and rounds every position', async () => {
    const res = await guest.get('/reports/public?limit=500');
    assert.equal(res.status, 200);
    assert.ok(res.body.reports.some((r) => r.reportId === reportId));
    assert.ok(!res.text.includes(guestPhone));
    for (const r of res.body.reports) {
      assert.ok(!('submitterName' in r));
      for (const value of [r.lat, r.lng]) {
        if (value != null) assert.equal(value, Math.round(value * 1000) / 1000);
      }
    }
  });

  test('citizens see the name on their own reports only, staff on all of them', async () => {
    const feed = await as.citizen.get('/reports/public/authenticated?limit=500');
    const mine = await as.citizen.get('/reports/mine?limit=100');
    const own = new Set(mine.body.reports.map((r) => r.reportId));
    assert.ok(own.size > 0);
    for (const r of feed.body.reports) assert.equal('submitterName' in r, own.has(r.reportId));

    const seenByAdmin = await as.admin.get(`/reports/${reportId}`);
    assert.equal(seenByAdmin.body.report.submitterName, guestName);
  });

  test('a guest cannot use a photo key from a signed-in upload folder', async () => {
    const res = await guest.post('/reports/guest', {
      type: 'overflow_bin',
      address: 'Somewhere',
      photoKey: 'reports/u-citizen-1/someone-elses.png',
    });
    assert.equal(res.status, 400);
  });
});

describe('role checks', () => {
  const adminRoutes = [
    ['get', '/crew'],
    [
      'post',
      '/crew',
      { name: 'X', email: 'x@preview.test', temporaryPassword: 'x', location: 'Molyko' },
    ],
    ['post', '/tasks', { title: 'X', scheduledAt: '2026-12-09T08:00:00Z' }],
    ['patch', '/reports/r-any/status', { status: 'pending', reason: 'X' }],
    ['del', '/reports/r-any'],
    ['post', '/notifications/send', { title: 'X', message: 'Y' }],
    ['post', '/notifications', { userId: 'u-citizen-1', title: 'X', message: 'Y' }],
  ];

  for (const [method, route, body] of adminRoutes) {
    test(`a citizen gets 403 on ${method.toUpperCase()} ${route}`, async () => {
      assert.equal((await as.citizen[method](route, body)).status, 403);
    });
    test(`a crew member gets 403 on ${method.toUpperCase()} ${route}`, async () => {
      assert.equal((await as.crew[method](route, body)).status, 403);
    });
  }

  test('a citizen cannot list tasks', async () => {
    assert.equal((await as.citizen.get('/tasks')).status, 403);
  });

  test('a citizen sees only their own reports on /reports', async () => {
    const res = await as.citizen.get('/reports');
    assert.equal(res.status, 200);
    assert.ok(res.body.reports.length > 0);
    const all = await as.admin.get('/reports?limit=500');
    assert.ok(all.body.reports.length > res.body.reports.length);
  });

  test('staff can narrow the reports by type, place, code and date', async () => {
    const find = async (query) => {
      const res = await as.admin.get(`/reports?limit=500&${query}`);
      assert.equal(res.status, 200);
      return res.body.reports;
    };
    const all = await find('');
    const dumping = await find('type=dumping');
    assert.ok(dumping.length > 0 && dumping.length < all.length);
    assert.ok(dumping.every((r) => r.type === 'dumping'));
    assert.equal((await find('type=illegal_dumping')).length, dumping.length);

    const soppo = await find('search=SOPPO');
    assert.equal(soppo.length, 1);
    assert.equal((await find(`search=%23${soppo[0].reportId}`)).length, 1);
    assert.deepEqual(await find('search=nowhere-at-all'), []);
    assert.deepEqual(await find('search=soppo&type=dumping'), []);

    const { createdAt } = soppo[0];
    const older = await find(`dateTo=${createdAt}`);
    const newer = await find(`dateFrom=${createdAt}`);
    assert.equal(older.length + newer.length, all.length + 1);
    assert.equal((await as.admin.get('/reports?dateFrom=yesterday')).status, 400);
  });

  test('a citizen cannot change a task status', async () => {
    const tasks = await as.admin.get('/tasks');
    const res = await as.citizen.patch(`/tasks/${tasks.body.tasks[0].taskId}/status`, {
      status: 'completed',
    });
    assert.equal(res.status, 403);
  });

  test("a citizen cannot read or delete another user's notification", async () => {
    const crewNote = (await as.crew.get('/notifications')).body.data[0];
    assert.ok(crewNote, 'the crew lead has a seeded notification');
    assert.equal((await as.citizen.patch(`/notifications/${crewNote.id}/read`)).status, 403);
    assert.equal((await as.citizen.del(`/notifications/${crewNote.id}`)).status, 403);
  });

  test('a forged token for an unknown user is treated as signed out', async () => {
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const forged = `${b64({ alg: 'none' })}.${b64({ sub: 'u-nobody', 'custom:role': 'ADMIN' })}.x`;
    assert.equal((await client(standIn.base, forged).get('/crew')).status, 403);
  });

  test('an admin cannot complete a task without evidence', async () => {
    const { tasks } = (await as.admin.get('/tasks?limit=500')).body;
    const open = tasks.find((t) => t.status === 'in_progress');
    const res = await as.admin.patch(`/tasks/${open.taskId}/status`, { status: 'completed' });
    assert.equal(res.status, 400);
  });

  test('an admin can use the admin routes', async () => {
    assert.equal((await as.admin.get('/crew')).status, 200);
    assert.equal((await as.admin.get('/tasks')).status, 200);
  });
});

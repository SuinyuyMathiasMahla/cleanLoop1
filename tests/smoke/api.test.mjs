// Smoke: the preview stand-in boots and a sample of the routes in docs/api/openapi.yaml
// answer with the right status codes and shapes, for every sample role.

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { ACCOUNTS, client, signIn, startStandIn } from './support.mjs';

let standIn;
before(async () => {
  standIn = await startStandIn();
});
after(() => standIn?.stop());

test('the stand-in boots and reports healthy', async () => {
  assert.ok(standIn.bootMs < 15_000, `boot took ${standIn.bootMs} ms`);
  const res = await client(standIn.base).get('/__health');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { ok: true, preview: true });
});

test('the public report feed answers without signing in', async () => {
  const res = await client(standIn.base).get('/reports/public');
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.body.reports));
  assert.ok(res.body.reports.length > 0, 'the seed has public reports');
  assert.ok('nextKey' in res.body);
});

test('the cities served are listed before anyone signs in', async () => {
  const res = await client(standIn.base).get('/cities');
  assert.equal(res.status, 200);
  assert.ok(res.body.cities.length > 0);
  for (const city of res.body.cities) {
    for (const key of ['id', 'name', 'latitude', 'longitude', 'radiusKm', 'phoneExample']) {
      assert.ok(city[key], `${city.id} has ${key}`);
    }
    for (const words of [city.organisation, city.contact]) assert.ok(words.en && words.fr);
    assert.ok(city.areas.length > 0);
  }
});

test('signed-in routes refuse a call with no token', async () => {
  const guest = client(standIn.base);
  for (const route of ['/reports', '/tasks', '/notifications', '/profile']) {
    assert.equal((await guest.get(route)).status, 403, route);
  }
});

test('an unknown route is a 404', async () => {
  assert.equal((await client(standIn.base).get('/no-such-route')).status, 404);
});

for (const [name, account] of Object.entries(ACCOUNTS)) {
  describe(`signed in as ${name} (${account.role})`, () => {
    let api;
    before(async () => {
      api = client(standIn.base, await signIn(standIn.base, account.email));
    });

    test('profile carries the role', async () => {
      const res = await api.get('/profile');
      assert.equal(res.status, 200);
      assert.equal(res.body.email, account.email);
      assert.equal(res.body.role, account.role);
      assert.equal(typeof res.body.userId, 'string');
    });

    test('reports list', async () => {
      const res = await api.get('/reports');
      assert.equal(res.status, 200);
      assert.ok(Array.isArray(res.body.reports));
      for (const r of res.body.reports) {
        assert.equal(typeof r.reportId, 'string');
        assert.match(r.status, /^(pending|assigned|in_progress|resolved)$/);
      }
    });

    test('tasks list', async () => {
      const res = await api.get('/tasks');
      if (account.role === 'CITIZEN') {
        assert.equal(res.status, 403);
        return;
      }
      assert.equal(res.status, 200);
      assert.ok(Array.isArray(res.body.tasks));
      assert.equal(res.body.total, res.body.tasks.length);
      for (const t of res.body.tasks) {
        assert.equal(typeof t.taskId, 'string');
        assert.ok(Array.isArray(t.reportIds));
      }
    });

    test('notifications', async () => {
      const res = await api.get('/notifications');
      assert.equal(res.status, 200);
      assert.ok(Array.isArray(res.body.data));
      assert.deepEqual(res.body.notifications, res.body.data);
      const me = (await api.get('/profile')).body.userId;
      for (const n of res.body.data) {
        assert.equal(n.userId, me, 'only the caller sees their notifications');
        assert.equal(typeof n.read, 'boolean');
      }
    });
  });
}

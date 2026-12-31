// Sanity: setting a report's place by hand: the map's arithmetic, the areas, and what the
// API does with a pin and with only an area.

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { after, before, test } from 'node:test';
import { ACCOUNTS, client, signIn, startStandIn } from '../smoke/support.mjs';
import { fitTo, tilesFor, toPlace, toWorld } from '../../frontend/mobile/src/utils/mapMath.ts';
import { areaAt, byDistance, cityAt, findAreas } from '../../frontend/mobile/src/utils/areas.ts';

const config = async (name) =>
  JSON.parse(
    await readFile(new URL(`../../frontend/mobile/src/config/${name}.json`, import.meta.url)),
  );
const { cities } = await config('cities');
const { areas } = cities[0];
const map = await config('map');
const MOLYKO = areas.find((a) => a.name === 'Molyko');

let standIn;
let admin;
let citizen;
before(async () => {
  standIn = await startStandIn();
  admin = client(standIn.base, await signIn(standIn.base, ACCOUNTS.admin.email));
  citizen = client(standIn.base, await signIn(standIn.base, ACCOUNTS.citizen.email));
});
after(() => standIn?.stop());

const send = async (place) => {
  const res = await citizen.post('/reports', { type: 'illegal_dumping', ...place });
  assert.equal(res.status, 201);
  return res.body.report;
};

test('a spot on the map is the same place both ways', () => {
  // The known picture of Greenwich at zoom 1 starts in the middle of the world
  assert.deepEqual(toWorld({ latitude: 0, longitude: 0 }, 1), { x: 256, y: 256 });
  const back = toPlace(toWorld(MOLYKO, 17), 17);
  assert.ok(Math.abs(back.latitude - MOLYKO.latitude) < 1e-9);
  assert.ok(Math.abs(back.longitude - MOLYKO.longitude) < 1e-9);
});

test('only the pictures around the view are asked for', () => {
  const at = toWorld(MOLYKO, 16);
  const tiles = tilesFor(at, { width: 350, height: 300 }, 16);
  assert.ok(tiles.length <= 20, `${tiles.length} pictures`);
  assert.ok(tiles.some((t) => t.x === Math.floor(at.x / 256) && t.y === Math.floor(at.y / 256)));
  assert.equal(tilesFor({ x: 0, y: 0 }, { width: 100, height: 100 }, 0).length, 1);
});

test('a map of several sites shows them all, as close as it can', () => {
  const view = { width: 360, height: 220 };
  const zoom = { min: 12, max: 16 };
  const sites = [
    { latitude: 4.1527, longitude: 9.2906 },
    { latitude: 4.158, longitude: 9.301 },
  ];
  const fit = fitTo(sites, view, zoom, 60);
  const shown = (at) => {
    const middle = toWorld(fit.center, at);
    return sites.every((s) => {
      const spot = toWorld(s, at);
      return Math.abs(spot.x - middle.x) <= 120 && Math.abs(spot.y - middle.y) <= 50;
    });
  };
  assert.ok(shown(fit.zoom));
  assert.ok(!shown(fit.zoom + 1));
  assert.equal(fitTo([sites[0]], view, zoom, 60).zoom, 16, 'one site is shown close up');
  assert.equal(
    fitTo([sites[0], { latitude: 5.96, longitude: 10.15 }], view, zoom, 60).zoom,
    12,
    'sites too far apart stop at the widest view',
  );
});

test('areas are found by any part of their name, and by the spot', () => {
  assert.deepEqual(
    findAreas(areas, 'soppo').map((a) => a.name),
    ['Great Soppo', 'Small Soppo'],
  );
  assert.equal(findAreas(areas, ' MÓL ')[0].name, 'Molyko');
  assert.equal(findAreas(areas, '').length, areas.length);
  assert.deepEqual(findAreas(areas, 'Douala'), []);
  assert.equal(areaAt(areas, { latitude: 4.1595, longitude: 9.281 }, 2).name, 'Molyko');
  assert.equal(areaAt(areas, { latitude: 4.05, longitude: 9.7 }, 2), undefined);
  assert.equal(new Set(areas.map((a) => a.name)).size, areas.length);
  assert.ok(map.zoom.area >= map.zoom.exact, 'picking an area is close enough for a pin');
});

test('the city is the nearest one that reaches the spot', () => {
  const [buea] = cities;
  const next = { name: 'Next', latitude: 4.0103, longitude: 9.2071, radiusKm: 6 };
  const both = [buea, next];
  assert.equal(cityAt(both, MOLYKO), buea);
  assert.equal(cityAt(both, { latitude: 4.02, longitude: 9.2 }), next);
  const douala = { latitude: 4.05, longitude: 9.7 };
  assert.equal(cityAt(both, douala), undefined, 'too far from both');
  assert.equal(byDistance(both, douala)[0].area, buea, 'still names the closest');
  for (const area of areas) assert.equal(cityAt(both, area), buea, area.name);
});

test('the app ships with the cities the API serves', async () => {
  const served = JSON.parse(
    await readFile(new URL('../../backend/config/cities.json', import.meta.url)),
  );
  assert.deepEqual(cities, served.cities);
});

test('the feed holds one city, and refuses an unknown one', async () => {
  const all = await citizen.get('/cities');
  const ids = all.body.cities.map((c) => c.id);
  assert.ok(ids.length > 1, 'the preview has a second city');
  const feed = async (id) => (await citizen.get(`/reports/public?limit=100&city=${id}`)).body;
  assert.ok((await feed(ids[0])).reports.length > 0);
  assert.deepEqual((await feed(ids[1])).reports, []);
  assert.equal((await citizen.get('/reports/public?city=nowhere')).status, 400);
});

test('a pin counts like a position from the phone', async () => {
  const report = await send({
    lat: 4.1622,
    lng: 9.2843,
    address: 'Behind the taxi park, Molyko',
    locationSource: 'manual',
    locationPrecision: 'exact',
  });
  assert.equal(report.locationSource, 'manual');
  assert.equal(report.status, 'assigned');
});

test('an area alone waits for an admin, who puts it on the map', async () => {
  const place = {
    lat: MOLYKO.latitude,
    lng: MOLYKO.longitude,
    address: 'By the water tank, Molyko',
    locationPrecision: 'area',
  };
  const report = await send(place);
  const second = await send(place);
  assert.equal(report.locationSource, 'manual');
  assert.equal(report.status, 'pending', 'no crew is sent to the middle of an area');
  assert.equal(second.siteId, null, 'two reports of one area are not one place');
  const { body } = await admin.get('/notifications');
  assert.ok(body.data.some((n) => n.reportId === report.reportId && /only an area/.test(n.body)));

  const spot = { lat: 4.1575, lng: 9.2852 };
  const path = `/reports/${report.reportId}`;
  assert.equal((await citizen.patch(path, spot)).status, 403);
  assert.equal((await admin.patch(path, { lat: 4.1 })).status, 400);
  assert.equal((await admin.patch(path, spot)).status, 200);
  const placed = (await admin.get(path)).body.report;
  assert.deepEqual([placed.lat, placed.lng, placed.locationPrecision], [4.1575, 9.2852, 'exact']);
  assert.equal(placed.status, 'assigned');
  assert.equal((await admin.patch(path, spot)).status, 409);
});

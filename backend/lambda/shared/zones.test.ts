import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { inPolygon, toPoint, type Position } from './geo';
import {
  ZONES,
  isZoneId,
  listZones,
  zoneAlertRecipients,
  zoneAt,
  type ZoneCollection,
} from './zones';

// A 1 km square around (4.15, 9.29) with a hole in its south-west corner
const square: Position[] = [
  [9.285, 4.145],
  [9.295, 4.145],
  [9.295, 4.155],
  [9.285, 4.155],
  [9.285, 4.145],
];
const hole: Position[] = [
  [9.286, 4.146],
  [9.288, 4.146],
  [9.288, 4.148],
  [9.286, 4.148],
  [9.286, 4.146],
];

const sample: ZoneCollection = {
  maxDistanceKm: 2,
  features: [
    {
      type: 'Feature',
      properties: { zoneId: 'square', name: 'Square' },
      geometry: { type: 'Polygon', coordinates: [square, hole] },
    },
    {
      type: 'Feature',
      properties: { zoneId: 'east', name: 'East' },
      geometry: { type: 'Point', coordinates: [9.31, 4.15] },
    },
    {
      type: 'Feature',
      properties: { zoneId: 'west', name: 'West' },
      geometry: { type: 'Point', coordinates: [9.27, 4.15] },
    },
  ],
};

describe('geometry', () => {
  it('reads coordinates and refuses missing or impossible ones', () => {
    assert.deepEqual(toPoint('4.15', 9.29), { lat: 4.15, lng: 9.29 });
    assert.equal(toPoint(null, 9.29), null);
    assert.equal(toPoint('', ''), null);
    assert.equal(toPoint(95, 9), null);
    assert.equal(toPoint('abc', 9), null);
  });

  it('finds points inside a polygon and outside its hole', () => {
    assert.equal(inPolygon({ lat: 4.152, lng: 9.292 }, [square, hole]), true);
    assert.equal(inPolygon({ lat: 4.147, lng: 9.287 }, [square, hole]), false, 'in the hole');
    assert.equal(inPolygon({ lat: 4.16, lng: 9.292 }, [square, hole]), false, 'north of it');
  });
});

describe('zone of a point', () => {
  it('prefers the polygon that contains the point', () => {
    assert.equal(zoneAt(4.152, 9.292, sample)?.zoneId, 'square');
  });

  it('otherwise takes the nearest centre within the distance limit', () => {
    assert.equal(zoneAt(4.15, 9.305, sample)?.zoneId, 'east');
    assert.equal(zoneAt(4.147, 9.287, sample)?.zoneId, 'west', 'the hole falls to a centre');
    assert.equal(zoneAt(4.3, 9.6, sample), undefined, 'far from every zone');
  });

  it('has no zone without coordinates', () => {
    assert.equal(zoneAt(undefined, undefined, sample), undefined);
    assert.equal(zoneAt(null, 9.29, sample), undefined);
  });

  it('puts the sample places of Buea in their zones', () => {
    assert.equal(zoneAt(4.1531, 9.2912)?.zoneId, 'molyko');
    assert.equal(zoneAt(4.1751, 9.2391)?.zoneId, 'great-soppo');
    assert.equal(zoneAt(4.1386, 9.2958)?.zoneId, 'mile-17');
    assert.equal(zoneAt(2.9395, 9.9087), undefined, 'Kribi is outside Buea');
  });

  it('lists each zone once and knows its IDs', () => {
    assert.deepEqual(
      listZones(sample).map((zone) => zone.zoneId),
      ['square', 'east', 'west'],
    );
    assert.ok(listZones(ZONES).length >= 5);
    assert.equal(isZoneId('molyko'), true);
    assert.equal(isZoneId('atlantis'), false);
    assert.equal(isZoneId(42), false);
  });
});

describe('who hears about a report in a zone', () => {
  const zoneUsers = [
    { userId: 'c1', role: 'CITIZEN' },
    { userId: 'c2', role: 'citizen', alerts: { community: false } },
    { userId: 'crew', role: 'CREW' },
    { userId: 'me', role: 'CITIZEN' },
  ];

  it('tells citizens of the zone who keep community alerts on, not crew', () => {
    const ids = zoneAlertRecipients(zoneUsers, [], 'me').map((user) => user.userId);
    assert.deepEqual(ids, ['c1']);
  });

  it('always tells the reporter, once, even with community alerts off', () => {
    const reporter = { userId: 'c2', role: 'CITIZEN', alerts: { community: false } };
    const ids = zoneAlertRecipients(zoneUsers, [reporter]).map((user) => user.userId);
    assert.deepEqual(ids, ['c2', 'c1', 'me']);
  });

  it('leaves out the person who caused the alert and users without an ID', () => {
    const users: { userId?: string; role: string }[] = [{ role: 'CITIZEN' }, ...zoneUsers];
    const ids = zoneAlertRecipients(users, [], 'c1').map((user) => user.userId);
    assert.deepEqual(ids, ['me']);
  });
});

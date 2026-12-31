import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ddb } from '../shared/dynamo';
import { City, cityAt, servedCities } from './cities';

process.env.REPORTS_TABLE = 'reports';

const north: City = { id: 'north', name: 'North', latitude: 4.2, longitude: 9.2, radiusKm: 12 };
const south: City = { id: 'south', name: 'South', latitude: 4.05, longitude: 9.2, radiusKm: 12 };
const both = [north, south];

describe('the city a point is in', () => {
  it('is the nearest one that reaches it', () => {
    assert.equal(cityAt(both, 4.2, 9.21)?.id, 'north');
    // About 8 km from one middle and 9 km from the other
    assert.equal(cityAt(both, 4.128, 9.2)?.id, 'north');
    assert.equal(cityAt(both, '4.06', '9.2')?.id, 'south');
  });

  it('is none for a point too far away or missing', () => {
    assert.equal(cityAt(both, 5.96, 10.15), undefined);
    assert.equal(cityAt(both, null, null), undefined);
    assert.equal(cityAt(both, undefined, 9.2), undefined);
    assert.equal(cityAt(both, '', ''), undefined);
  });
});

describe('the cities served', () => {
  it('have their own ids, and areas they reach', () => {
    assert.ok(servedCities.length > 0);
    assert.equal(new Set(servedCities.map((c) => c.id)).size, servedCities.length);
    for (const city of servedCities) {
      const { areas } = city as City & {
        areas: { name: string; latitude: number; longitude: number }[];
      };
      for (const a of areas) {
        assert.equal(cityAt(servedCities, a.latitude, a.longitude)?.id, city.id, a.name);
      }
    }
  });
});

describe('the public feed of one city', () => {
  const rows = [
    { reportId: 'r1', status: 'resolved', createdAt: '3', lat: 4.2, lng: 9.2 },
    { reportId: 'r2', status: 'resolved', createdAt: '2', lat: 4.05, lng: 9.2 },
    { reportId: 'r3', status: 'resolved', createdAt: '1' },
  ];
  const list = async (query: Record<string, string>, cities = both) => {
    const { listPublicReports } = await import('./service');
    const { reports } = await listPublicReports(null, query, cities);
    return reports.map((r: Record<string, unknown>) => r.reportId);
  };
  beforeEach(() => {
    ddb.send = (async (command: { constructor: { name: string } }) =>
      command.constructor.name === 'QueryCommand' ? { Items: rows } : {}) as typeof ddb.send;
  });

  it('holds the reports of that city only', async () => {
    assert.deepEqual(await list({ city: 'north' }), ['r1']);
    assert.deepEqual(await list({ city: 'south', status: 'resolved' }), ['r2']);
  });

  it('holds everything without a city, or while one city is served', async () => {
    assert.deepEqual(await list({}), ['r1', 'r2', 'r3']);
    assert.deepEqual(await list({ city: 'north' }, [north]), ['r1', 'r2', 'r3']);
  });

  it('refuses a city that is not served', async () => {
    await assert.rejects(list({ city: 'gone' }), { status: 400 });
  });
});

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as rules from './rules';

describe('coordinates', () => {
  it('lets blank coordinates fall through to geocoding', () => {
    assert.equal(rules.parseCoordinates(undefined, undefined), undefined);
    assert.equal(rules.parseCoordinates('', null), undefined);
  });

  it('accepts typed coordinates, as numbers or strings', () => {
    assert.deepEqual(rules.parseCoordinates('4.1527', 9.2415), { lat: 4.1527, lng: 9.2415 });
  });

  it('refuses one coordinate without the other, or positions off the globe', () => {
    const error = { error: 'Latitude and longitude must both be valid coordinates.' };
    assert.deepEqual(rules.parseCoordinates(4.15, undefined), error);
    assert.deepEqual(rules.parseCoordinates(91, 9), error);
    assert.deepEqual(rules.parseCoordinates(4, -181), error);
    assert.deepEqual(rules.parseCoordinates('north', 9), error);
  });
});

describe('new crew', () => {
  const body = {
    name: 'Ada',
    email: 'ada@example.com',
    temporaryPassword: 'Temp-pass-1',
    location: ' Molyko ',
    phone: '+237 (6) 70-00.00.00',
  };

  it('needs a name, an email, a password and a location', () => {
    assert.deepEqual(rules.parseNewCrew({ ...body, email: '' }), {
      error: 'name, email, and temporaryPassword are required',
    });
    assert.deepEqual(rules.parseNewCrew({ ...body, location: '  ' }), {
      error: 'A crew location in Buea is required for distance-based assignment',
    });
  });

  it('trims the location and strips the phone number', () => {
    const fields = rules.parseNewCrew(body);
    assert.ok(!('error' in fields));
    assert.equal(fields.location, 'Molyko');
    assert.equal(fields.phone, '+237670000000');
    assert.equal(fields.coordinates, undefined);
  });

  it('keeps typed coordinates and rejects bad ones', () => {
    const fields = rules.parseNewCrew({ ...body, locationLat: 4.15, locationLng: 9.24 });
    assert.ok(!('error' in fields));
    assert.deepEqual(fields.coordinates, { lat: 4.15, lng: 9.24 });
    assert.ok('error' in rules.parseNewCrew({ ...body, locationLat: 4.15 }));
  });

  it('stores the profile with its location', () => {
    const fields = rules.parseNewCrew(body);
    assert.ok(!('error' in fields));
    const profile = rules.newCrewProfile(
      fields,
      'sub1',
      'ada@example.com',
      { lat: 4, lng: 9 },
      'now',
    );
    assert.equal(profile.userId, 'sub1');
    assert.equal(profile.status, 'active');
    assert.equal(profile.locationText, 'Molyko');
    assert.equal(profile.locationLat, 4);
  });

  it('checks a location update', () => {
    assert.deepEqual(rules.parseLocationUpdate({ location: ' Bonduma ' }), { location: 'Bonduma' });
    assert.deepEqual(rules.parseLocationUpdate({}), { error: 'userId and location are required' });
  });

  it('strips phone punctuation', () => {
    assert.equal(rules.sanitisePhone('+237 6-70 (00).00'), '+2376700000');
  });
});

describe('crew list', () => {
  const user: rules.DirectoryUser = {
    username: 'ada@example.com',
    attributes: { sub: 'sub1', name: 'Ada', email: 'ada@example.com' },
    enabled: true,
    lastModified: '2026-12-01T00:00:00.000Z',
  };

  it('leaves a matching profile alone', () => {
    assert.equal(
      rules.reconcileProfile(user, { userId: 'sub1', cognitoUsername: 'ada@example.com' }, 'now'),
      null,
    );
  });

  it('creates a profile for a crew member who has none', () => {
    const profile = rules.reconcileProfile(user, undefined, 'now');
    assert.ok(profile);
    assert.equal(profile.userId, 'sub1');
    assert.equal(profile.role, 'CREW');
    assert.equal(profile.name, 'Ada');
    assert.equal(profile.status, 'active');
    assert.equal(profile.createdAt, 'now');
  });

  it('repairs a profile keyed on the old username, keeping its location', () => {
    const profile = rules.reconcileProfile(
      { ...user, enabled: false },
      { userId: 'ada@example.com', locationText: 'Molyko', createdAt: 'then' },
      'now',
    );
    assert.ok(profile);
    assert.equal(profile.userId, 'sub1');
    assert.equal(profile.locationText, 'Molyko');
    assert.equal(profile.status, 'inactive');
    assert.equal(profile.createdAt, 'then');
  });

  it('shows Cognito details with the stored location', () => {
    const view = rules.crewView(
      user,
      { locationText: 'Molyko', locationLat: 4, locationLng: 9 },
      'sub1',
    );
    assert.deepEqual(view, {
      crewId: 'sub1',
      cognitoUsername: 'ada@example.com',
      name: 'Ada',
      email: 'ada@example.com',
      phone: null,
      location: 'Molyko',
      locationLat: 4,
      locationLng: 9,
      status: 'active',
      lastLogin: '2026-12-01T00:00:00.000Z',
      activeTasks: 0,
    });
  });
});

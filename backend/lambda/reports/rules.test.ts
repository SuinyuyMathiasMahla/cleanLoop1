import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as rules from './rules';

describe('report state machine (docs/api/state-machines.md, target)', () => {
  const allowed: [string, string][] = [
    ['awaiting_media', 'submitted'],
    ['awaiting_media', 'expired'],
    ['submitted', 'pending'],
    ['submitted', 'rejected'],
    ['submitted', 'duplicate'],
    ['pending', 'assigned'],
    ['assigned', 'in_progress'],
    ['assigned', 'pending'],
    ['in_progress', 'resolved'],
    ['in_progress', 'pending'],
    ['resolved', 'pending'],
    ['duplicate', 'pending'],
    ['pending', 'duplicate'],
    ['assigned', 'duplicate'],
  ];
  const refused: [string, string][] = [
    ['pending', 'resolved'],
    ['pending', 'in_progress'],
    ['in_progress', 'duplicate'],
    ['assigned', 'resolved'],
    ['resolved', 'assigned'],
    ['awaiting_media', 'pending'],
    ['rejected', 'pending'],
    ['expired', 'submitted'],
  ];
  for (const [from, to] of allowed) {
    it(`allows ${from} to ${to}`, () => assert.equal(rules.isTargetTransition(from, to), true));
  }
  for (const [from, to] of refused) {
    it(`refuses ${from} to ${to}`, () => assert.equal(rules.isTargetTransition(from, to), false));
  }

  it('refuses unknown statuses', () => {
    assert.equal(rules.isTargetTransition('archived', 'pending'), false);
    assert.equal(rules.isTargetTransition('pending', undefined), false);
  });

  it('lets an admin reopen a cleaned report with a reason', () => {
    assert.deepEqual(rules.checkReopen('resolved', 'pending', ' Still\n dirty '), {
      reason: 'Still dirty',
    });
    for (const reason of [undefined, '  ', 42, 'x'.repeat(501)]) {
      const refused = rules.checkReopen('resolved', 'pending', reason);
      assert.ok('status' in refused && refused.status === 400);
    }
  });

  it('refuses every other step an admin could set by hand', () => {
    for (const from of rules.REPORT_STATUSES) {
      for (const to of rules.REPORT_STATUSES) {
        if (from === 'resolved' && to === 'pending') continue;
        const refused = rules.checkReopen(from, to, 'Because');
        assert.ok('status' in refused && refused.status === 409, `${from} to ${to}`);
      }
    }
  });

  it('knows the statuses a report has', () => {
    for (const status of ['pending', 'assigned', 'in_progress', 'resolved']) {
      assert.equal(rules.isReportStatus(status), true);
    }
    assert.equal(rules.isReportStatus('cancelled'), false);
  });
});

describe('new reports', () => {
  it('maps the app type names to the stored ones', () => {
    assert.equal(rules.normalizeType('overflow_bin'), 'overflow');
    assert.equal(rules.normalizeType('illegal_dumping'), 'dumping');
    assert.equal(rules.normalizeType('dumping'), 'dumping');
    assert.equal(rules.normalizeType(undefined), '');
  });

  it('needs a known type', () => {
    assert.deepEqual(rules.parseNewReport({ address: 'Molyko' }), { error: 'type is required' });
    assert.deepEqual(rules.parseNewReport({ type: 'litter', address: 'Molyko' }), {
      error: 'type must be overflow_bin or illegal_dumping',
    });
  });

  it('needs an address or coordinates', () => {
    assert.deepEqual(rules.parseNewReport({ type: 'overflow_bin' }), {
      error: 'address or location coordinates are required',
    });
  });

  it('takes lat and lng, or latitude and longitude, and never stores coordinates as a ward', () => {
    assert.deepEqual(
      rules.parseNewReport({ type: 'overflow_bin', latitude: 4.1527, longitude: 9.2415 }),
      {
        type: 'overflow',
        lat: 4.1527,
        lng: 9.2415,
        ward: undefined,
        address: '4.1527,9.2415',
      },
    );
    const sentAsWard = rules.parseNewReport({
      type: 'overflow_bin',
      ward: '4.1527, 9.2415',
      lat: 4.1527,
      lng: 9.2415,
    });
    assert.ok(!('error' in sentAsWard));
    assert.equal(sentAsWard.ward, undefined);
  });

  it('keeps a given ward and address, and leaves ward out when nothing gives one', () => {
    const withWard = rules.parseNewReport({
      type: 'dumping',
      address: 'Great Soppo',
      ward: 'Buea Town',
      lat: 4.16,
      lng: 9.24,
    });
    assert.ok(!('error' in withWard));
    assert.equal(withWard.ward, 'Buea Town');
    assert.equal(withWard.address, 'Great Soppo');

    const noWard = rules.parseNewReport({ type: 'dumping', address: 'Great Soppo' });
    assert.ok(!('error' in noWard));
    assert.equal(noWard.ward, undefined);
  });

  it('keeps how the place was set, and only the centre of an area for an area', () => {
    const point = { lat: 4.1591, lng: 9.2805 };
    assert.deepEqual(rules.parseHowPlaced({}, point), {});
    assert.deepEqual(rules.parseHowPlaced({ locationSource: 'manual' }, point), {
      locationSource: 'manual',
      locationPrecision: 'exact',
    });
    assert.deepEqual(
      rules.parseHowPlaced({ locationSource: 'gps', locationPrecision: 'area' }, point),
      { locationSource: 'manual', locationPrecision: 'area' },
    );
    assert.deepEqual(rules.parseHowPlaced({ locationSource: 'gps' }, {}), {});
    assert.ok('error' in rules.parseHowPlaced({ locationPrecision: 'area' }, {}));
  });

  it('takes the spot an admin gives only when it is on the map', () => {
    assert.deepEqual(rules.parsePoint({ lat: '4.15', lng: 9.28 }), { lat: 4.15, lng: 9.28 });
    for (const bad of [
      {},
      { lat: 4 },
      { lat: '', lng: '' },
      { lat: 91, lng: 9 },
      { lat: 'x', lng: 9 },
    ])
      assert.equal(rules.parsePoint(bad), undefined);
  });

  it('never compares a report that names only its area with others', () => {
    const now = new Date('2026-12-30T12:00:00Z');
    const limits = { radiusMetres: 50, windowHours: 72 };
    const site = {
      reportId: 'a',
      type: 'overflow',
      status: 'pending',
      lat: 4.1591,
      lng: 9.2805,
      createdAt: '2026-12-30T11:00:00.000Z',
    };
    const area = { ...site, reportId: 'b', locationPrecision: 'area' };
    assert.equal(rules.findSite(site, [site], now, limits), site);
    assert.equal(rules.findSite(area, [site], now, limits), undefined);
    assert.equal(rules.findSite(site, [area], now, limits), undefined);
    assert.deepEqual(rules.mergeCandidates(area, [site], 250), []);
    assert.deepEqual(rules.mergeCandidates(site, [area], 250), []);
    assert.equal(rules.publicFields(area).locationPrecision, 'area');
    assert.equal(rules.publicFields(site).locationPrecision, 'exact');
  });

  it('tells whether a report can be placed on a map', () => {
    assert.equal(rules.hasCoordinates({ lat: 4.1, lng: 9.2 }), true);
    assert.equal(rules.hasCoordinates({ lat: null, lng: 9.2 }), false);
    assert.equal(rules.hasCoordinates({}), false);
  });
});

describe('photos', () => {
  it('gives each uploader their own prefix', () => {
    assert.equal(rules.uploadPrefixFor('u1'), 'reports/u1/');
    assert.equal(rules.uploadPrefixFor(null), 'guest-uploads/');
  });

  it('accepts only keys issued to this uploader', () => {
    assert.equal(rules.checkPhotoKeyOwner('reports/u1/a.jpg', 'u1'), null);
    assert.equal(rules.checkPhotoKeyOwner('guest-uploads/a.jpg', null), null);
    assert.equal(
      rules.checkPhotoKeyOwner('reports/u2/a.jpg', 'u1'),
      'photoKey was not issued to this uploader',
    );
    assert.equal(
      rules.checkPhotoKeyOwner('guest-uploads/a.jpg', 'u1'),
      'photoKey was not issued to this uploader',
    );
    assert.equal(
      rules.checkPhotoKeyOwner('reports/u1/../u2/a.jpg', 'u1'),
      'photoKey was not issued to this uploader',
    );
    assert.equal(rules.checkPhotoKeyOwner(42, 'u1'), 'photoKey must be a string');
  });

  it('takes several photos in order, each once, up to the limit', () => {
    const [a, b, c] = ['a', 'b', 'c'].map((name) => `reports/u1/${name}.jpg`);
    const parse = (body: Record<string, unknown>) => rules.parsePhotoKeys(body, 'u1', 2);
    assert.deepEqual(parse({ photoKeys: [b, a, b] }), { keys: [b, a] });
    assert.deepEqual(parse({ photoKeys: [a, b, c] }), {
      error: 'A report can have 2 photos at most',
    });
    assert.deepEqual(parse({ photoKeys: [a, 'reports/u2/b.jpg'] }), {
      error: 'photoKey was not issued to this uploader',
    });
    assert.deepEqual(parse({}), { keys: [] });
    assert.equal(rules.maxReportPhotos(undefined), 4);
    assert.equal(rules.maxReportPhotos('6'), 6);
  });

  it('still reads the one photo older apps send and older reports have', () => {
    const photoKey = 'reports/u1/a.jpg';
    assert.deepEqual(rules.parsePhotoKeys({ photoKey }, 'u1', 4), { keys: [photoKey] });
    assert.deepEqual(rules.parsePhotoKeys({ photoKey: null }, 'u1', 4), { keys: [] });
    assert.deepEqual(rules.photoKeysOf({ photoKey }), [photoKey]);
    assert.deepEqual(rules.photoKeysOf({ photoKey, photoKeys: [] }), [photoKey]);
    assert.deepEqual(rules.createdView({ photoKey }).photoKeys, [photoKey]);
  });
});

describe('automatic assignment', () => {
  const report = { lat: 4.1527, lng: 9.2415 };
  const near = { userId: 'near', lat: 4.1537, lng: 9.2415 }; // about 110 m north
  const far = { userId: 'far', lat: 4.4, lng: 9.2415 }; // about 27.5 km north

  it('measures distance on the sphere', () => {
    assert.equal(rules.haversineKm(4.1527, 9.2415, 4.1527, 9.2415), 0);
    assert.ok(Math.abs(rules.haversineKm(0, 0, 1, 0) - 111.19) < 0.01);
  });

  it('picks the nearest crew member within the limit', () => {
    const choice = rules.chooseNearestCrew(report, [far, near], 25);
    assert.equal(choice.kind, 'assign');
    assert.equal(choice.kind === 'assign' && choice.crew.userId, 'near');
  });

  it('keeps the report pending when the nearest is too far', () => {
    const choice = rules.chooseNearestCrew(report, [far], 25);
    assert.equal(choice.kind, 'too_far');
    assert.ok(choice.kind === 'too_far' && choice.distanceKm > 25);
  });

  it('says so when there is no crew with a location', () => {
    assert.deepEqual(rules.chooseNearestCrew(report, [], 25), { kind: 'no_crew' });
  });

  it('gives a tie to the first crew member listed', () => {
    const twin = { ...near, userId: 'twin' };
    const choice = rules.chooseNearestCrew(report, [near, twin], 25);
    assert.equal(choice.kind === 'assign' && choice.crew.userId, 'near');
  });

  it('reads stored coordinates only when both are numbers', () => {
    assert.deepEqual(rules.storedCoordinates({ locationLat: '4.1', locationLng: 9.2 }), {
      lat: 4.1,
      lng: 9.2,
    });
    assert.equal(rules.storedCoordinates({ locationLat: 4.1 }), null);
    assert.equal(rules.storedCoordinates({ locationLat: 'x', locationLng: 9.2 }), null);
    assert.equal(rules.storedCoordinates({ locationLat: null, locationLng: null }), null);
  });

  it('uses only active crew', () => {
    assert.equal(rules.isActiveCrew({ status: 'active' }), true);
    assert.equal(rules.isActiveCrew({ status: 'inactive' }), false);
    assert.equal(rules.isActiveCrew({}), false);
  });

  it('defaults the distance limit to 25 km', () => {
    assert.equal(rules.maximumAssignDistanceKm(undefined), 25);
    assert.equal(rules.maximumAssignDistanceKm('abc'), 25);
    assert.equal(rules.maximumAssignDistanceKm('10'), 10);
  });

  it('builds a task due two days later, led by the chosen crew member', () => {
    const now = new Date('2026-12-01T08:00:00.000Z');
    const task = rules.autoTaskFor(
      { reportId: 'r1', type: 'overflow', description: 'Bin full' },
      'crew1',
      't1',
      now,
    );
    assert.equal(task.title, 'Clean overflowing bin');
    assert.deepEqual(task.reportIds, ['r1']);
    assert.equal(task.crewLeadId, 'crew1');
    assert.deepEqual(task.crewIds, []);
    assert.equal(task.status, 'assigned');
    assert.equal(task.dueAt, '2026-12-03T08:00:00.000Z');
    assert.equal(task.createdBy, 'automatic-assignment');
    assert.equal(
      rules.autoTaskFor({ reportId: 'r2', type: 'dumping' }, 'c', 't', now).title,
      'Clean illegal dumping',
    );
  });

  it('tells the chosen crew where to go and by when, in both languages', () => {
    const text = rules.autoAssignmentText({ address: 'Molyko' }, '2026-12-03T08:00:00.000Z');
    assert.match(text.body, /near Molyko.*03\/12\/2026/);
    assert.match(text.fr.body, /près de Molyko.*03\/12\/2026/);
    assert.match(rules.autoAssignmentText({}, '2026-12-03T08:00:00.000Z').body, /your area/);
  });

  it('passes over a crew the report was already taken back from', () => {
    const crew = [{ userId: 'c1' }, { userId: 'c2' }];
    assert.deepEqual(rules.withoutSkippedCrew(crew, ['c1']), [{ userId: 'c2' }]);
    assert.deepEqual(rules.withoutSkippedCrew(crew, undefined), crew);
    assert.match(
      rules.manualAlertBody({ reportId: 'r1', skippedCrewIds: ['c1'] }),
      /cancelled or removed, and no other/,
    );
  });

  it('explains to admins why a report needs manual assignment', () => {
    assert.equal(rules.manualAlertReason(), 'location_or_crew_unavailable');
    assert.equal(rules.manualAlertReason(30), 'nearest_crew_too_far');
    assert.equal(rules.manualAlertReason(undefined, true), 'only_area_known');
    assert.match(
      rules.manualAlertBody({ reportId: 'r1', address: 'Molyko', locationPrecision: 'area' }),
      /only an area. Place it on the map/,
    );
    assert.match(
      rules.manualAlertBody({ reportId: 'r1', address: 'Molyko' }, 30.04),
      /30\.0 km away/,
    );
    assert.match(rules.manualAlertBody({ reportId: 'r1' }), /unknown location.*No active crew/);
  });

  it('rounds the stored distance to 100 m', () => {
    assert.equal(rules.roundDistanceKm(3.14159), 3.1);
  });
});

describe('sending the same report twice', () => {
  const key = 'k-0123456789abcdef';

  it('gives one ID per sender and key', () => {
    const id = rules.reportIdForKey(key, 'u1');
    assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    assert.equal(rules.reportIdForKey(key, 'u1'), id);
    assert.notEqual(rules.reportIdForKey(key, 'u2'), id);
    assert.notEqual(rules.reportIdForKey(key, null), id);
    assert.notEqual(rules.reportIdForKey(`${key}0`, 'u1'), id);
  });

  it('returns the stored report without internal fields', () => {
    const view = rules.createdView({ reportId: 'r1', feed: 'REPORT', skippedCrewIds: ['c1'] });
    assert.equal(view.reportId, 'r1');
    assert.ok(!('feed' in view));
    assert.ok(!('skippedCrewIds' in view));
  });
});

describe('reading reports', () => {
  it('shows the public only fields without personal details', () => {
    const view = rules.publicFields({
      reportId: 'r1',
      status: 'pending',
      guestPhone: '+237600000000',
      submittedBy: 'u1',
      photoKey: 'reports/u1/a.jpg',
    });
    assert.equal(view.reportId, 'r1');
    assert.ok(!('guestPhone' in view));
    assert.ok(!('submittedBy' in view));
    assert.ok(!('photoKey' in view));
  });

  it('shows the reporter only to staff and to themselves', () => {
    const report = { submittedBy: 'u1' };
    assert.equal(rules.seesReporterDetails(report), false);
    assert.equal(rules.seesReporterDetails(report, { userId: 'u2' }), false);
    assert.equal(rules.seesReporterDetails(report, { userId: 'u1' }), true);
    assert.equal(rules.seesReporterDetails(report, { userId: 'crew1', isStaff: true }), true);
    // A guest report has no sender to match, so a guest never counts as its sender
    assert.equal(rules.seesReporterDetails({}, {}), false);
  });

  it('rounds the public position to about 100 m, and keeps it exact for staff', () => {
    const report = { lat: 4.15274, lng: '9.29061', address: '4.15274, 9.29061' };
    const shown = rules.publicFields(report);
    assert.deepEqual([shown.lat, shown.lng, shown.address], [4.153, 9.291, '4.153,9.291']);
    const exact = rules.publicFields(report, true);
    assert.deepEqual([exact.lat, exact.lng], [4.15274, '9.29061']);
    assert.equal(rules.publicFields({ address: 'Molyko, Buea' }).address, 'Molyko, Buea');
    assert.equal(rules.publicFields({ lat: null }).lat, null);
  });

  it('hides coordinates stored as a ward by older apps', () => {
    assert.equal(rules.publicFields({ ward: '4.1527,9.2415' }).ward, null);
    assert.equal(rules.publicFields({ ward: ' Molyko ' }).ward, 'Molyko');
    assert.equal(rules.publicFields({}).ward, null);
  });

  it('names the author, then the stored name, then the guest, then a default', () => {
    assert.equal(rules.displayName({ name: 'Ada' }, { submittedByName: 'x' }), 'Ada');
    assert.equal(rules.displayName(undefined, { submittedByName: 'Bea' }), 'Bea');
    assert.equal(rules.displayName(null, { guestName: 'Cy' }), 'Cy');
    assert.equal(rules.displayName(undefined, {}), 'Community member');
  });
});

describe('profiles', () => {
  it('checks profile names and phone numbers', () => {
    assert.deepEqual(rules.parseProfileUpdate({ name: ' Ada ', phone: '+237 6 70 00 00 00' }), {
      name: 'Ada',
      phone: '+237 6 70 00 00 00',
    });
    assert.deepEqual(rules.parseProfileUpdate({ name: '' }), {
      error: 'name must be 1-80 characters',
    });
    assert.deepEqual(rules.parseProfileUpdate({ phone: 'call me' }), {
      error: 'phone is not valid',
    });
    assert.deepEqual(rules.parseProfileUpdate({}), { error: 'Nothing to update' });
  });
});

describe('wards from reverse geocoding', () => {
  it('takes the most local named area', () => {
    const components = [
      { long_name: '7GC6+X2', types: ['plus_code'] },
      { long_name: 'Buea', types: ['locality', 'political'] },
      { long_name: 'Molyko', types: ['neighborhood', 'political'] },
    ];
    assert.equal(rules.wardFromGeocode(components), 'Molyko');
  });

  it('falls back to the sublocality, then the town', () => {
    assert.equal(
      rules.wardFromGeocode([
        { long_name: 'Buea', types: ['locality'] },
        { long_name: 'Great Soppo', types: ['sublocality_level_1', 'sublocality'] },
      ]),
      'Great Soppo',
    );
    assert.equal(rules.wardFromGeocode([{ long_name: 'Buea', types: ['locality'] }]), 'Buea');
  });

  it('gives nothing when there is no named area', () => {
    assert.equal(rules.wardFromGeocode([{ long_name: '12', types: ['street_number'] }]), undefined);
    assert.equal(rules.wardFromGeocode(undefined), undefined);
  });
});

describe('short report codes', () => {
  it('makes six characters from the unambiguous alphabet', () => {
    const code = rules.reportCode(new Uint8Array([0, 1, 2, 28, 29, 255]));
    assert.equal(code.length, rules.CODE_LENGTH);
    assert.match(code, /^[ABCDEFGHJKMNPQRTUVWXYZ2346789]{6}$/);
    assert.equal(code.slice(0, 4), 'ABC9');
  });

  it('reads what a person typed, forgiving case, spaces, dashes and a CL prefix', () => {
    assert.equal(rules.normalizeCode('k7q-2mx'), 'K7Q2MX');
    assert.equal(rules.normalizeCode(' CL-K7Q2MX '), 'K7Q2MX');
    assert.equal(rules.normalizeCode('cl k7q 2mx'), 'K7Q2MX');
  });

  it('refuses anything that cannot be a code', () => {
    assert.equal(rules.normalizeCode('K7Q2M'), null);
    assert.equal(rules.normalizeCode('K7Q2MO'), null);
    assert.equal(rules.normalizeCode('3f2a9c1e-0000-4000-8000-000000000000'), null);
    assert.equal(rules.normalizeCode(42), null);
  });
});

describe('report tracker steps', () => {
  const report = {
    status: 'in_progress',
    createdAt: '2026-03-01T08:00:00Z',
    assignedAt: '2026-03-01T08:01:00Z',
    startedAt: '2026-03-01T10:00:00Z',
  };

  it('gives the time of each step reached and null for the rest', () => {
    assert.deepEqual(rules.reportSteps(report), {
      reported: '2026-03-01T08:00:00Z',
      assigned: '2026-03-01T08:01:00Z',
      onSite: '2026-03-01T10:00:00Z',
      cleaned: null,
    });
  });

  it("falls back to the task's times for older reports", () => {
    const steps = rules.reportSteps(
      { status: 'resolved', createdAt: '2026-03-01T08:00:00Z' },
      { createdAt: '2026-03-01T09:00:00Z', completedAt: '2026-03-02T09:00:00Z' },
    );
    assert.equal(steps.assigned, '2026-03-01T09:00:00Z');
    assert.equal(steps.onSite, null);
    assert.equal(steps.cleaned, '2026-03-02T09:00:00Z');
  });

  it('shows no later steps for a report sent back to pending', () => {
    const steps = rules.reportSteps({ ...report, status: 'pending' });
    assert.equal(steps.assigned, null);
    assert.equal(steps.onSite, null);
  });

  it('names the crew by first name only', () => {
    assert.equal(rules.crewFirstName('  Ngwa Peter Tabi '), 'Ngwa');
    assert.equal(rules.crewFirstName(''), null);
    assert.equal(rules.crewFirstName(undefined), null);
  });
});

describe('language and alert choices', () => {
  it('saves a language from the list only', () => {
    assert.deepEqual(rules.parseProfileUpdate({ language: 'fr' }), { language: 'fr' });
    assert.deepEqual(rules.parseProfileUpdate({ language: 'de' }), {
      error: 'language must be one of: en, fr',
    });
    assert.equal(rules.languageOf(undefined), 'en');
  });

  it('treats a missing alert choice as on, and merges a change into the saved ones', () => {
    assert.deepEqual(rules.alertPrefs(undefined), { community: true, tasks: true });
    assert.deepEqual(
      rules.parseProfileUpdate(
        { alerts: { community: false } },
        { alerts: { community: true, tasks: false } },
      ),
      { alerts: { community: false, tasks: false } },
    );
  });

  it('refuses unknown alerts and values that are not true or false', () => {
    assert.ok('error' in rules.parseProfileUpdate({ alerts: { marketing: false } }));
    assert.ok('error' in rules.parseProfileUpdate({ alerts: { community: 'no' } }));
    assert.ok('error' in rules.parseProfileUpdate({ alerts: [] }));
  });
});

describe('finding reports', () => {
  const report = {
    reportId: '7f3c-00ab12',
    trackingCode: 'PVAAAB',
    type: 'dumping',
    ward: 'Molyko',
    address: 'Dépôt de Great Soppo',
  };
  const fits = (filter: rules.ReportFilter) => rules.matchesFilter(report, filter);

  it('accepts either spelling of a type', () => {
    assert.ok(fits({ type: 'dumping' }));
    assert.ok(fits({ type: 'illegal_dumping' }));
    assert.ok(!fits({ type: 'overflow_bin' }));
  });

  it('searches the place and both codes, ignoring case and accents', () => {
    for (const search of ['soppo', 'depot', ' MOLYKO ', 'pvaaab', '#00AB12', '', undefined]) {
      assert.ok(fits({ search }), String(search));
    }
    assert.ok(!fits({ search: 'Mile 17' }));
  });

  it('needs every filter to fit', () => {
    assert.ok(!fits({ type: 'dumping', search: 'soppo', ward: 'Bonduma' }));
  });
});

describe('repeat reports of one site', () => {
  const now = new Date('2026-12-30T12:00:00.000Z');
  const limits = rules.groupingLimits(undefined, undefined);
  const at = (hoursAgo: number) => new Date(now.getTime() - hoursAgo * 3600_000).toISOString();
  const metresNorth = (metres: number) => 4.1527 + metres / 111_195;
  const site = (fields: Record<string, unknown> = {}) => ({
    reportId: 's1',
    type: 'overflow',
    status: 'pending',
    lat: 4.1527,
    lng: 9.2906,
    createdAt: at(1),
    ...fields,
  });
  const report = (metres = 0) => ({ type: 'overflow', lat: metresNorth(metres), lng: 9.2906 });
  const found = (sites: Record<string, unknown>[], metres = 0) =>
    rules.findSite(report(metres), sites, now, limits)?.reportId;

  it('uses 50 metres and 72 hours unless told otherwise', () => {
    assert.deepEqual(limits, { radiusMetres: 50, windowHours: 72 });
    assert.deepEqual(rules.groupingLimits('80', '24'), { radiusMetres: 80, windowHours: 24 });
    assert.deepEqual(rules.groupingLimits('0', 'soon'), limits);
  });

  it('joins an open report of the same type within the distance and the time', () => {
    assert.equal(found([site()], 49), 's1');
    assert.equal(found([site()], 51), undefined);
    assert.equal(found([site({ createdAt: at(72) })]), 's1');
    assert.equal(found([site({ createdAt: at(72.1) })]), undefined);
    assert.equal(found([site({ type: 'dumping' })]), undefined);
  });

  it('joins a site whatever its crew is doing, until it is cleaned', () => {
    for (const status of ['pending', 'assigned', 'in_progress']) {
      assert.equal(found([site({ status })]), 's1');
    }
    assert.equal(found([site({ status: 'resolved' })]), undefined);
    assert.equal(found([site({ status: 'duplicate' })]), undefined);
  });

  it('takes the nearest site, and the oldest of two at the same place', () => {
    const near = site({ reportId: 'near', lat: metresNorth(10) });
    assert.equal(found([site(), near], 9), 'near');
    assert.equal(found([site(), site({ reportId: 'older', createdAt: at(5) })]), 'older');
  });

  it('never guesses without coordinates', () => {
    assert.equal(found([site({ lat: null, lng: null })]), undefined);
    assert.equal(rules.findSite({ type: 'overflow' }, [site()], now, limits), undefined);
  });

  it('shows a repeat with its own words and the progress of its site', () => {
    const shown = rules.withSiteProgress(
      { reportId: 'r2', status: 'duplicate', description: 'Mine', createdAt: at(0) },
      { ...site({ status: 'assigned', assignedAt: at(0.5) }), repeatIds: new Set(['r2', 'r3']) },
    );
    assert.equal(shown.reportId, 'r2');
    assert.equal(shown.description, 'Mine');
    assert.equal(shown.status, 'assigned');
    assert.equal(shown.assignedAt, at(0.5));
    assert.equal(rules.publicFields(shown).siteReports, 3);
    assert.equal(rules.publicFields(site()).siteReports, 1);
  });

  it('lists the site once, and finds it by the code of any repeat', () => {
    const grouped = { ...site(), repeatCodes: new Set(['ABC234']) };
    assert.equal(rules.matchesFilter(grouped, { search: 'abc234' }), true);
    assert.equal(rules.matchesFilter({ ...grouped, status: 'duplicate' }, {}), false);
  });
});

describe('priority of a site (BR-004)', () => {
  const site = (repeats: number, extra = {}) => ({
    type: 'overflow',
    repeatIds: repeats ? new Set(Array.from({ length: repeats }, (_, i) => `r${i}`)) : undefined,
    ...extra,
  });

  it('starts from the kind of waste, and rises one level at three repeats', () => {
    assert.deepEqual(rules.sitePriority(site(2)), { priority: 'medium', priorityRaised: false });
    assert.deepEqual(rules.sitePriority(site(3)), { priority: 'high', priorityRaised: true });
    assert.equal(rules.sitePriority(site(9)).priority, 'high', 'once only');
    assert.equal(rules.sitePriority(site(3, { type: 'dumping' })).priority, 'urgent');
  });

  it('raises a priority set on the report, never past urgent', () => {
    assert.equal(rules.sitePriority(site(3, { priority: 'low' })).priority, 'medium');
    assert.deepEqual(rules.sitePriority(site(3, { priority: 'urgent' })), {
      priority: 'urgent',
      priorityRaised: false,
    });
  });
});

describe('merging two reports of one place', () => {
  const now = new Date('2026-12-30T12:00:00.000Z');
  const row = (reportId: string, extra = {}) => ({
    reportId,
    type: 'overflow',
    status: 'pending',
    lat: 4.1527,
    lng: 9.2906,
    createdAt: '2026-12-30T10:00:00.000Z',
    ...extra,
  });
  const kept = (a: object, b: object) => {
    const plan = rules.planMerge(a, b);
    return plan && [plan.site.reportId, plan.joining.reportId];
  };

  it('keeps the one whose crew is further along, else the older', () => {
    const older = row('b', { createdAt: '2026-12-30T09:00:00.000Z' });
    assert.deepEqual(kept(row('a'), older), ['b', 'a']);
    assert.deepEqual(kept(row('a', { status: 'assigned' }), older), ['a', 'b']);
    assert.deepEqual(kept(older, row('a', { status: 'in_progress' })), ['a', 'b']);
    assert.deepEqual(kept(row('b'), row('a')), ['a', 'b'], 'the same instant is settled by ID');
  });

  it('refuses closed or grouped reports, itself, and two sites with a crew at work', () => {
    assert.equal(kept(row('a'), row('b', { status: 'resolved' })), undefined);
    assert.equal(kept(row('a'), row('b', { status: 'duplicate' })), undefined);
    assert.equal(kept(row('a'), row('a')), undefined);
    const working = { status: 'in_progress' };
    assert.equal(kept(row('a', working), row('b', working)), undefined);
  });

  it('offers other open reports nearby, nearest first, of any type or age', () => {
    const near = row('near', { lat: 4.1536, type: 'dumping', createdAt: '2026-12-01' });
    const nearer = row('nearer', { lat: 4.1531 });
    const far = row('far', { lat: 4.17 });
    const found = rules.mergeCandidates(row('a'), [near, far, row('a'), nearer], 250);
    assert.deepEqual(
      found.map(({ report, metres }) => [report.reportId, metres]),
      [
        ['nearer', 44],
        ['near', 100],
      ],
    );
    assert.deepEqual(rules.mergeCandidates(row('a', { status: 'resolved' }), [nearer], 250), []);
  });

  it('finds the older report a new one missed in the same instant', () => {
    const limits = { radiusMetres: 50, windowHours: 72 };
    const find = (report: object, others: object[]) =>
      rules.findOlderSite(report, others, now, limits)?.reportId;
    assert.equal(find(row('b'), [row('a'), row('b'), row('c')]), 'a');
    assert.equal(find(row('a'), [row('a'), row('b')]), undefined, 'the older one stays');
    assert.equal(find(row('b', { separatedAt: 'x' }), [row('a')]), undefined);
    assert.equal(find(row('b', { reopenedAt: 'x' }), [row('a')]), undefined);
    assert.equal(find(row('b'), [row('a', { type: 'dumping' })]), undefined);
  });
});

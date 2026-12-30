import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ddb } from '../shared/dynamo';

process.env.REPORTS_TABLE = 'reports';

type Row = Record<string, any>;

let report: Row | undefined;
let updates: Row[];
/** What the report's status has become by the time it is written. */
let statusAtWrite: string | undefined;

async function fakeSend(command: { constructor: { name: string }; input: Row }) {
  if (command.constructor.name === 'GetCommand') return { Item: report };
  assert.equal(command.input.ConditionExpression, '#s = :resolved');
  if ((statusAtWrite ?? report?.status) !== 'resolved') {
    throw Object.assign(new Error('refused'), { name: 'ConditionalCheckFailedException' });
  }
  updates.push(command.input);
  return {};
}

const admin = { userId: 'a1', email: '', role: 'ADMIN', isStaff: true, isAdmin: true };
const move = async (body: Row, caller = admin) =>
  (await import('./service')).setReportStatus(caller, 'r1', body);

describe('setting a report status', () => {
  beforeEach(() => {
    ddb.send = fakeSend as unknown as typeof ddb.send;
    report = { reportId: 'r1', status: 'resolved', assignedTaskId: 't1' };
    statusAtWrite = undefined;
    updates = [];
  });

  it('reopens a cleaned report, free of its finished task', async () => {
    await move({ status: 'pending', reason: ' Still  dirty ' });
    assert.equal(updates.length, 1);
    assert.match(updates[0].UpdateExpression, /REMOVE assignedTaskId/);
    assert.equal(updates[0].ExpressionAttributeValues[':reason'], 'Still dirty');
    assert.equal(updates[0].ExpressionAttributeValues[':by'], 'a1');
  });

  it('changes nothing when the report already has the status', async () => {
    await move({ status: 'resolved' });
    assert.deepEqual(updates, []);
  });

  it('refuses other steps, other callers and unknown reports', async () => {
    await assert.rejects(move({ status: 'assigned', reason: 'x' }), { status: 409 });
    await assert.rejects(move({ status: 'pending' }), { status: 400 });
    await assert.rejects(move({ status: 'gone' }), { status: 400 });
    await assert.rejects(move({ status: 'pending', reason: 'x' }, { ...admin, isAdmin: false }), {
      status: 403,
    });
    report = undefined;
    await assert.rejects(move({ status: 'pending', reason: 'x' }), { status: 404 });
    assert.deepEqual(updates, []);
  });

  it('refuses when someone else changed the report first', async () => {
    statusAtWrite = 'pending';
    await assert.rejects(move({ status: 'pending', reason: 'x' }), { status: 409 });
  });
});

describe('placing a report that names only its area', () => {
  const place = async (body: Row, caller = admin) =>
    (await import('./service')).placeReport(caller, 'r1', body);
  let taken: boolean;

  beforeEach(() => {
    // Assigned by hand already, so nothing is announced
    report = { reportId: 'r1', status: 'assigned', locationPrecision: 'area', ward: 'Molyko' };
    updates = [];
    taken = false;
    ddb.send = (async ({ constructor, input }: { constructor: { name: string }; input: Row }) => {
      if (constructor.name === 'GetCommand') return { Item: report };
      if (taken) throw Object.assign(new Error(), { name: 'ConditionalCheckFailedException' });
      updates.push(input);
      return {};
    }) as unknown as typeof ddb.send;
  });

  it('stores the spot, as long as nobody placed or closed it first', async () => {
    assert.deepEqual(await place({ lat: 4.1602, lng: 9.2811 }), {
      reportId: 'r1',
      lat: 4.1602,
      lng: 9.2811,
      locationPrecision: 'exact',
    });
    assert.match(updates[0].ConditionExpression, /locationPrecision = :area/);
    assert.equal(updates[0].ExpressionAttributeValues[':by'], 'a1');
    taken = true;
    await assert.rejects(place({ lat: 4.1602, lng: 9.2811 }), { status: 409 });
  });

  it('refuses other callers, bad spots and reports that have theirs', async () => {
    const spot = { lat: 4.1602, lng: 9.2811 };
    await assert.rejects(place(spot, { ...admin, isAdmin: false }), { status: 403 });
    await assert.rejects(place({ lat: 4.1602 }), { status: 400 });
    report = { ...report, locationPrecision: 'exact' };
    await assert.rejects(place(spot), { status: 409 });
    assert.deepEqual(updates, []);
  });
});

describe('a report of a place already reported', () => {
  const refused = (...codes: string[]) =>
    Object.assign(new Error('refused'), {
      name: 'TransactionCanceledException',
      CancellationReasons: codes.map((Code) => ({ Code })),
    });
  let rows: Record<string, Row>;
  let writes: Row[][];
  let failures: Error[];

  beforeEach(() => {
    rows = {
      s1: {
        reportId: 's1',
        type: 'overflow',
        status: 'assigned',
        ward: 'Molyko',
        lat: 4.1527,
        lng: 9.2906,
        submittedBy: 'ada',
        assignedTaskId: 't1',
        createdAt: new Date(Date.now() - 3600_000).toISOString(),
      },
    };
    writes = [];
    failures = [];
    ddb.send = (async ({ constructor, input }: { constructor: { name: string }; input: Row }) => {
      switch (constructor.name) {
        case 'GetCommand':
          return { Item: input.TableName === 'reports' ? rows[input.Key.reportId] : undefined };
        case 'QueryCommand': {
          const wanted = input.ExpressionAttributeValues[':k'];
          return { Items: Object.values(rows).filter((row) => row.status === wanted) };
        }
        case 'TransactWriteCommand': {
          const failure = failures.shift();
          if (failure) throw failure;
          writes.push(input.TransactItems);
          return {};
        }
        default:
          throw new Error(`Unexpected ${constructor.name}`);
      }
    }) as unknown as typeof ddb.send;
  });

  const ben = { userId: 'ben', email: 'ben@x', role: 'CITIZEN', isStaff: false, isAdmin: false };
  const here = { type: 'overflow_bin', lat: 4.1528, lng: 9.2906, address: 'Molyko' };
  const send = async (body: Row = {}, caller = ben) =>
    (await (await import('./service')).createReport(caller, { ...here, ...body })).report as Row;

  it('is linked to the open report and shows its progress, with no task of its own', async () => {
    const sent = await send();
    assert.equal(sent.siteId, 's1');
    assert.equal(sent.status, 'assigned');
    assert.equal(writes.length, 1);
    const [{ Put: put }, { Update: link }] = writes[0];
    assert.equal(put.Item.status, 'duplicate');
    assert.equal(put.Item.parentReportId, 's1');
    assert.equal(put.Item.feed, undefined);
    assert.deepEqual([...link.ExpressionAttributeValues[':id']], [sent.reportId]);
  });

  it('is tried again when two people report the place in the same instant', async () => {
    failures = [refused('None', 'TransactionConflict')];
    assert.equal((await send()).siteId, 's1');
  });

  it('counts a person who says "me too" twice once', async () => {
    rows.r2 = { ...rows.s1, reportId: 'r2', status: 'duplicate', parentReportId: 's1' };
    rows.r2.submittedBy = 'ben';
    rows.s1.repeatIds = new Set(['r2']);
    assert.equal((await send({ sameAs: 's1' })).reportId, 'r2');
    assert.equal((await send({ sameAs: 's1' }, { ...ben, userId: 'ada' })).reportId, 's1');
    assert.equal(writes.length, 0);
  });

  it('refuses "me too" on a report that is far away, cleaned or cleaned just now', async () => {
    await assert.rejects(send({ sameAs: 's1', lat: 4.16 }), { status: 409 });
    failures = [refused('None', 'ConditionalCheckFailed')];
    await assert.rejects(send({ sameAs: 's1' }), { status: 409 });
    rows.s1.status = 'resolved';
    await assert.rejects(send({ sameAs: 's1' }), { status: 409 });
  });

  it('is made a report of its own by an admin', async () => {
    rows.r1 = { ...rows.s1, reportId: 'r1', status: 'duplicate', parentReportId: 's1' };
    await move({ status: 'pending' });
    const [{ Update: own }, { Update: site }] = writes[0];
    assert.match(own.UpdateExpression, /REMOVE parentReportId/);
    assert.equal(own.ExpressionAttributeValues[':feed'], 'REPORT');
    assert.equal(site.Key.reportId, 's1');
  });
});

describe('joining two reports of one place', () => {
  let rows: Record<string, Row>;
  let writes: Row[][];
  /** Runs before a write; what it changes makes the write fail, as DynamoDB would. */
  let meanwhile: (() => void) | undefined;

  const row = (reportId: string, extra: Row = {}) => ({
    reportId,
    type: 'overflow',
    status: 'pending',
    trackingCode: `CODE-${reportId}`,
    lat: 4.1527,
    lng: 9.2906,
    createdAt: new Date(Date.now() - 1000).toISOString(),
    ...extra,
  });

  beforeEach(() => {
    process.env.TASKS_TABLE = 'tasks';
    rows = { a: row('a'), b: row('b') };
    writes = [];
    meanwhile = undefined;
    ddb.send = (async ({ constructor, input }: { constructor: { name: string }; input: Row }) => {
      switch (constructor.name) {
        case 'GetCommand':
          return { Item: rows[input.Key.reportId ?? input.Key.taskId] };
        case 'QueryCommand': {
          const wanted = input.ExpressionAttributeValues[':k'];
          return { Items: Object.values(rows).filter((r) => r.reportId && r.status === wanted) };
        }
        case 'TransactWriteCommand':
          if (meanwhile) {
            meanwhile();
            meanwhile = undefined;
            throw Object.assign(new Error('refused'), { name: 'TransactionCanceledException' });
          }
          writes.push(input.TransactItems);
          return {};
        default:
          return {};
      }
    }) as unknown as typeof ddb.send;
  });

  const merge = (id: string, siteId?: string, caller = admin) =>
    import('./service').then((s) => s.setReportStatus(caller, id, { status: 'duplicate', siteId }));
  const created = (id: string) => import('./service').then((s) => s.processCreatedReport(id));

  it('groups a new report with an older one it missed, before a crew is sent', async () => {
    assert.equal(await created('b'), 1);
    assert.equal(writes.length, 1);
    const [{ Update: joined }, { Update: site }] = writes[0];
    assert.equal(joined.Key.reportId, 'b');
    assert.equal(joined.ExpressionAttributeValues[':site'], 'a');
    assert.deepEqual([...site.ExpressionAttributeValues[':ids']], ['b']);
    assert.deepEqual([...site.ExpressionAttributeValues[':codes']], ['CODE-b']);
  });

  it('looks again when the older report joined another in the meantime', async () => {
    rows = { a: row('a'), b: row('b'), c: row('c') };
    rows.a.status = 'assigned';
    meanwhile = () => (rows.a.status = 'resolved');
    await created('c');
    assert.equal(writes[0][0].Update.ExpressionAttributeValues[':site'], 'b');
  });

  it('moves the repeats along and cancels the task of the one that joins', async () => {
    rows.a.status = 'assigned';
    rows.b = row('b', {
      status: 'assigned',
      assignedTaskId: 't2',
      repeatIds: new Set(['b1']),
      repeatCodes: new Set(['CODE-b1']),
    });
    rows.t2 = { taskId: 't2', title: 'Clean', status: 'assigned', reportIds: ['b'] };
    assert.deepEqual(await merge('a', 'b'), { reportId: 'b', siteId: 'a', status: 'duplicate' });
    const [, { Update: site }, { Update: moved }, { Update: task }] = writes[0];
    assert.deepEqual([...site.ExpressionAttributeValues[':ids']], ['b', 'b1']);
    assert.deepEqual([...site.ExpressionAttributeValues[':codes']], ['CODE-b', 'CODE-b1']);
    assert.equal(moved.Key.reportId, 'b1');
    assert.equal(task.ExpressionAttributeValues[':cancelled'], 'cancelled');
  });

  it('only takes the report off a task that has others', async () => {
    rows.b = row('b', { status: 'assigned', assignedTaskId: 't2' });
    rows.a.status = 'assigned';
    rows.t2 = { taskId: 't2', status: 'assigned', reportIds: ['b', 'z'] };
    await merge('b', 'a');
    const { Update: task } = writes[0].at(-1)!;
    assert.deepEqual(task.ExpressionAttributeValues[':left'], ['z']);
    assert.equal(task.ExpressionAttributeValues[':cancelled'], undefined);
  });

  it('refuses others, unknown or closed reports, and a crew that has just started', async () => {
    await assert.rejects(merge('a', 'b', { ...admin, isAdmin: false }), { status: 403 });
    await assert.rejects(merge('a'), { status: 400 });
    await assert.rejects(merge('a', 'gone'), { status: 404 });
    meanwhile = () => undefined;
    await assert.rejects(merge('a', 'b'), { status: 409 });
    rows.a.status = 'assigned';
    rows.b = row('b', { status: 'assigned', assignedTaskId: 't2' });
    rows.t2 = { taskId: 't2', status: 'in_progress', reportIds: ['b'] };
    await assert.rejects(merge('a', 'b'), { status: 409 });
    rows.b.status = 'resolved';
    await assert.rejects(merge('a', 'b'), { status: 409 });
    assert.deepEqual(writes, []);
  });
});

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

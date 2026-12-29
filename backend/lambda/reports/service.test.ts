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

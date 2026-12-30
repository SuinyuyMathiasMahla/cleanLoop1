import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ddb } from '../shared/dynamo';

process.env.REPORTS_TABLE = 'reports';
process.env.TASKS_TABLE = 'tasks';
process.env.TASK_ASSIGNMENTS_TABLE = 'task-assignments';
process.env.NOTIFICATIONS_TABLE = 'notifications';
process.env.USERS_TABLE = 'users';

type Row = Record<string, any>;

// The two conditions a release depends on, checked against stored rows as DynamoDB would.
let task: Row | undefined;
let reports: Record<string, Row>;

async function fakeSend(command: { constructor: { name: string }; input: Row }) {
  const { input } = command;
  switch (command.constructor.name) {
    case 'GetCommand':
      return { Item: input.TableName === 'reports' ? reports[input.Key.reportId] : task };
    case 'UpdateCommand': {
      assert.equal(input.TableName, 'reports');
      const report = reports[input.Key.reportId];
      const values = input.ExpressionAttributeValues;
      const condition: string = input.ConditionExpression ?? '';
      if (
        (condition.includes('#s <> :resolved') && report.status === values[':resolved']) ||
        (condition.includes('assignedTaskId = :taskId') &&
          report.assignedTaskId !== values[':taskId'])
      ) {
        throw Object.assign(new Error('refused'), { name: 'ConditionalCheckFailedException' });
      }
      report.status = values[':pending'] ?? values[':resolved'];
      if (values[':pending']) delete report.assignedTaskId;
      return {};
    }
    case 'TransactWriteCommand':
    case 'DeleteCommand':
      task = undefined;
      return {};
    default:
      return {};
  }
}

describe('deleting a task', () => {
  beforeEach(() => {
    ddb.send = fakeSend as unknown as typeof ddb.send;
    task = {
      taskId: 't1',
      title: 'Clean overflowing bin',
      status: 'in_progress',
      crewLeadId: 'crew1',
      crewIds: [],
      reportIds: ['open', 'cleaned', 'moved'],
    };
    reports = {
      open: { status: 'in_progress', assignedTaskId: 't1' },
      cleaned: { status: 'resolved', assignedTaskId: 't1' },
      moved: { status: 'assigned', assignedTaskId: 't2' },
    };
  });

  it('releases only its own unfinished reports', async () => {
    const { deleteTask } = await import('./service');
    const result = await deleteTask({ userId: 'admin1', actor: 'admin' }, 't1');

    assert.deepEqual(result, { taskId: 't1', deleted: true });
    assert.equal(task, undefined);
    assert.equal(reports.open.status, 'pending');
    assert.equal(reports.cleaned.status, 'resolved');
    assert.deepEqual(reports.moved, { status: 'assigned', assignedTaskId: 't2' });
  });
});

describe('asking again to complete a finished task', () => {
  it('finishes the reports the first request missed, and no others', async () => {
    ddb.send = fakeSend as unknown as typeof ddb.send;
    task = {
      taskId: 't1',
      status: 'completed',
      crewLeadId: 'crew1',
      crewIds: [],
      reportIds: ['missed', 'reopened', 'moved'],
    };
    reports = {
      missed: { status: 'in_progress', assignedTaskId: 't1' },
      reopened: { status: 'pending' },
      moved: { status: 'assigned', assignedTaskId: 't2' },
    };
    const { setTaskStatus } = await import('./service');
    await setTaskStatus({ userId: 'crew1', actor: 'crew' }, 't1', { status: 'completed' });

    assert.equal(reports.missed.status, 'resolved');
    assert.equal(reports.reopened.status, 'pending');
    assert.equal(reports.moved.status, 'assigned');
  });
});

describe('cleaning a site several people reported', () => {
  it('tells each person once, about their own report', async () => {
    const told: Row[] = [];
    ddb.send = (async (command: { constructor: { name: string }; input: Row }) => {
      const { input } = command;
      if (command.constructor.name === 'GetCommand' && input.TableName === 'users') {
        return { Item: { userId: input.Key.userId } };
      }
      if (command.constructor.name === 'PutCommand') told.push(input.Item);
      // A copy, as DynamoDB gives, so later writes do not change what was read
      return command.constructor.name === 'PutCommand'
        ? {}
        : structuredClone(await fakeSend(command));
    }) as unknown as typeof ddb.send;
    task = { taskId: 't1', status: 'completed', crewLeadId: 'c', crewIds: [], reportIds: ['site'] };
    reports = {
      site: {
        reportId: 'site',
        status: 'in_progress',
        assignedTaskId: 't1',
        submittedBy: 'ada',
        repeatIds: new Set(['ben-1', 'ben-2', 'guest']),
      },
      'ben-1': { reportId: 'ben-1', status: 'duplicate', submittedBy: 'ben' },
      'ben-2': { reportId: 'ben-2', status: 'duplicate', submittedBy: 'ben' },
      guest: { reportId: 'guest', status: 'duplicate' },
    };
    const { setTaskStatus } = await import('./service');
    await setTaskStatus({ userId: 'c', actor: 'crew' }, 't1', { status: 'completed' });
    assert.deepEqual(told.map((n) => [n.userId, n.reportId]).sort(), [
      ['ada', 'site'],
      ['ben', 'ben-1'],
    ]);
  });
});

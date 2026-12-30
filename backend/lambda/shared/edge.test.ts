import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { APIGatewayProxyEvent, APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda';
import { callerFromClaims, isAdmin, isCrew, parseGroups } from './auth';
import { jsonBody, toApiRequest } from './http';
import { parseWith, ValidationError } from './validation';
import * as taskSchemas from '../tasks/schemas';
import * as reportSchemas from '../reports/schemas';
import * as crewSchemas from '../crew/schemas';
import * as notificationSchemas from '../notifications/schemas';

const claims = { sub: 'u1', email: 'ada@example.com', 'cognito:groups': '[ADMIN CREW]' };

function httpApiEvent(fields: Partial<APIGatewayProxyEventV2WithJWTAuthorizer> = {}) {
  return {
    version: '2.0',
    routeKey: 'PATCH /tasks/{taskId}/status',
    rawPath: '/dev/tasks/t1/status',
    rawQueryString: 'a=1',
    headers: {},
    queryStringParameters: { a: '1' },
    pathParameters: { taskId: 't1' },
    isBase64Encoded: false,
    body: '{"status":"in_progress"}',
    requestContext: {
      http: { method: 'PATCH', path: '/dev/tasks/t1/status' },
      authorizer: { jwt: { claims, scopes: null } },
    },
    ...fields,
  } as unknown as APIGatewayProxyEventV2WithJWTAuthorizer;
}

describe('request adapter', () => {
  it('reads an HTTP API (payload 2.0) event', () => {
    const request = toApiRequest(httpApiEvent());
    assert.equal(request.routeKey, 'PATCH /tasks/{taskId}/status');
    assert.equal(request.method, 'PATCH');
    assert.equal(request.pathParameters.taskId, 't1');
    assert.deepEqual(request.query, { a: '1' });
    assert.deepEqual(jsonBody(request), { status: 'in_progress' });
    assert.equal(request.claims?.sub, 'u1');
  });

  it('decodes a base64 body', () => {
    const request = toApiRequest(
      httpApiEvent({
        isBase64Encoded: true,
        body: Buffer.from('{"title":"Clean up"}').toString('base64'),
      }),
    );
    assert.deepEqual(jsonBody(request), { title: 'Clean up' });
  });

  it('has no claims on a public route', () => {
    const event = httpApiEvent();
    (event.requestContext as { authorizer?: unknown }).authorizer = undefined;
    assert.equal(toApiRequest(event).claims, undefined);
  });

  it('still reads a REST API (payload 1.0) event', () => {
    const request = toApiRequest({
      httpMethod: 'GET',
      resource: '/reports/{reportId}',
      path: '/reports/r1',
      pathParameters: { reportId: 'r1' },
      queryStringParameters: null,
      body: null,
      isBase64Encoded: false,
      requestContext: { authorizer: { claims } },
    } as unknown as APIGatewayProxyEvent);
    assert.equal(request.routeKey, 'GET /reports/{reportId}');
    assert.deepEqual(request.query, {});
    assert.deepEqual(jsonBody(request), {});
    assert.equal(request.claims?.email, 'ada@example.com');
  });
});

describe('caller from token claims', () => {
  it('reads groups in every form API Gateway sends', () => {
    assert.deepEqual(parseGroups('[ADMIN CREW]'), ['ADMIN', 'CREW']);
    assert.deepEqual(parseGroups('[CITIZEN]'), ['CITIZEN']);
    assert.deepEqual(parseGroups('["ADMIN","CREW"]'), ['ADMIN', 'CREW']);
    assert.deepEqual(parseGroups(['CREW']), ['CREW']);
    assert.deepEqual(parseGroups('CREW'), ['CREW']);
    assert.deepEqual(parseGroups(undefined), []);
  });

  it('takes the role from custom:role, then from the groups', () => {
    const fromGroups = callerFromClaims({ sub: 'u1', 'cognito:groups': '[CREW]' });
    assert.equal(fromGroups?.role, 'CREW');
    assert.equal(isCrew(fromGroups), true);
    const fromClaim = callerFromClaims({ sub: 'u1', 'custom:role': 'ADMIN' });
    assert.equal(isAdmin(fromClaim), true);
    assert.equal(callerFromClaims({ sub: 'u1' })?.role, 'CITIZEN');
  });

  it('has no caller without a subject', () => {
    assert.equal(callerFromClaims(undefined), null);
    assert.equal(callerFromClaims({ email: 'x' }), null);
  });
});

describe('edge validation', () => {
  const accepts = (schema: Parameters<typeof parseWith>[0], value: unknown) =>
    assert.doesNotThrow(() => parseWith(schema, value, 'body'));
  const rejects = (schema: Parameters<typeof parseWith>[0], value: unknown, field: string) =>
    assert.throws(
      () => parseWith(schema, value, 'body'),
      (e: unknown) => e instanceof ValidationError && e.message.includes(`"${field}"`),
    );

  it('accepts what the apps send today, extra fields included', () => {
    accepts(taskSchemas.createTaskBody, {
      title: 'Clean bin',
      reportIds: ['r1'],
      crewLeadId: 'c1',
      crewMemberIds: ['c2'],
      scheduledAt: '2026-12-08T08:00:00.000Z',
      dueAt: '',
      clientVersion: '1.4.0',
    });
    accepts(taskSchemas.setStatusBody, {
      status: 'completed',
      evidencePhotoKeys: ['evidence/t1/a.jpg'],
      companionAttendance: [{ userId: 'c2', present: true }],
    });
    accepts(reportSchemas.createReportBody, {
      type: 'overflow_bin',
      latitude: 4.15,
      longitude: '9.24',
      address: 'Molyko',
      photoKey: null,
      photoKeys: ['reports/u1/a.jpg'],
    });
    accepts(crewSchemas.createCrewBody, {
      name: 'Ada',
      email: 'ada@example.com',
      temporaryPassword: 'x',
      location: 'Molyko',
    });
    accepts(notificationSchemas.pushTokenBody, { expoPushToken: 'ExponentPushToken[x]' });
    accepts(taskSchemas.createTaskBody, {});
  });

  it('rejects the wrong types, naming the field', () => {
    rejects(taskSchemas.createTaskBody, { reportIds: 'r1' }, 'reportIds');
    rejects(taskSchemas.setStatusBody, { status: 5 }, 'status');
    rejects(reportSchemas.createReportBody, { lat: { x: 1 } }, 'lat');
    rejects(reportSchemas.createReportBody, { photoKeys: 'a.jpg' }, 'photoKeys');
    rejects(reportSchemas.setStatusBody, { reason: 'x'.repeat(2001) }, 'reason');
    rejects(notificationSchemas.broadcastBody, { title: ['Hi'] }, 'title');
  });

  it('rejects a body that is not an object', () => {
    assert.throws(() => parseWith(taskSchemas.createTaskBody, ['x'], 'body'), ValidationError);
  });

  it('checks query parameters, which arrive as text', () => {
    assert.doesNotThrow(() =>
      parseWith(reportSchemas.listReportsQuery, { limit: '500', status: 'pending' }, 'query'),
    );
    assert.throws(
      () => parseWith(reportSchemas.listReportsQuery, { limit: 'all' }, 'query'),
      /Invalid query field "limit"/,
    );
  });
});

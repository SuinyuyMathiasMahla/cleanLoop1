// HTTP layer for /reports and /profile, and the entry for the pending-report sweep that
// EventBridge runs every minute. The use cases live in service.ts.
import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { created, err, ok, serverError } from '../shared/response';
import { getCaller, isAdmin, isCrew } from '../shared/auth';
import * as service from './service';

const GUEST_UPLOAD_RESOURCE = '/reports/guest/presigned-upload';

function callerOf(event: APIGatewayProxyEvent): service.Caller | null {
  const caller = getCaller(event);
  if (!caller) return null;
  return {
    userId: caller.userId,
    email: caller.email,
    role: caller.role,
    isAdmin: isAdmin(caller),
    isStaff: isAdmin(caller) || isCrew(caller),
  };
}

function bodyOf(event: APIGatewayProxyEvent): Record<string, any> {
  const body = JSON.parse(event.body ?? '{}');
  return body && typeof body === 'object' && !Array.isArray(body) ? body : {};
}

type Route = (
  caller: service.Caller | null,
  event: APIGatewayProxyEvent,
  reportId: string | undefined,
) => Promise<APIGatewayProxyResult>;

const query = (event: APIGatewayProxyEvent) => event.queryStringParameters ?? {};

const routes: Record<string, Route> = {
  'GET /profile': async (caller) => ok(await service.getProfile(caller)),
  'PATCH /profile': async (caller, event) => ok(await service.updateProfile(caller, bodyOf(event))),
  'POST /reports': async (caller, event) =>
    created(await service.createReport(caller, bodyOf(event))),
  'POST /reports/guest': async (caller, event) =>
    created(await service.createReport(caller, bodyOf(event))),
  'GET /reports': async (caller, event) => ok(await service.listReports(caller, query(event))),
  'GET /reports/public': async (caller, event) =>
    ok(await service.listPublicReports(caller, query(event))),
  'GET /reports/public/authenticated': async (caller, event) =>
    ok(await service.listPublicReports(caller, query(event))),
  'GET /reports/mine': async (caller, event) =>
    ok(await service.listMyReports(caller, query(event))),
  'GET /reports/presigned-upload': async (caller, event) =>
    ok(await service.getPresignedUpload(caller, false, query(event).contentType)),
  [`GET ${GUEST_UPLOAD_RESOURCE}`]: async (caller, event) =>
    ok(await service.getPresignedUpload(caller, true, query(event).contentType)),
  'GET /reports/{reportId}': async (caller, _event, reportId) =>
    ok(await service.getReport(caller, reportId)),
  'DELETE /reports/{reportId}': async (caller, _event, reportId) =>
    ok(await service.deleteReport(caller, reportId)),
  'POST /reports/{reportId}/like': async (caller, _event, reportId) =>
    ok(await service.toggleLike(caller, reportId)),
  'POST /reports/{reportId}/comments': async (caller, event, reportId) =>
    created(await service.addComment(caller, reportId, bodyOf(event).text)),
  'GET /reports/{reportId}/status': async (_caller, _event, reportId) =>
    ok(await service.getReportStatus(reportId)),
  'PATCH /reports/{reportId}/status': async (caller, event, reportId) =>
    ok(await service.setReportStatus(caller, reportId, bodyOf(event).status)),
};

export async function handler(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  try {
    if ((event as unknown as { source?: string }).source === 'aws.events') {
      return ok({ processed: await service.processPendingReports() });
    }
    const { httpMethod, resource, path: requestPath } = event;
    console.log(`${httpMethod} ${requestPath}`);
    const route = routes[`${httpMethod} ${resource}`];
    if (!route) return err(404, 'Not found');
    return await route(callerOf(event), event, event.pathParameters?.reportId);
  } catch (e) {
    if (e instanceof service.ServiceError) return err(e.status, e.message);
    if (e instanceof SyntaxError) return err(400, 'The request body is not valid JSON');
    console.error('Unhandled error:', e);
    return serverError();
  }
}

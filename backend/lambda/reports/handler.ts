// HTTP layer for /reports and /profile, and the entry for the pending-report sweep that
// EventBridge runs every minute. Requests are validated against schemas.ts; the use cases
// live in service.ts.
import type { APIGatewayProxyResult } from 'aws-lambda';
import { created, err, ok, serverError } from '../shared/response';
import { getCaller, isAdmin, isCrew } from '../shared/auth';
import { ApiEvent, ApiRequest, toApiRequest } from '../shared/http';
import { readBody as bodyOf, readQuery as queryOf, ValidationError } from '../shared/validation';
import * as schemas from './schemas';
import * as service from './service';

function callerOf(request: ApiRequest): service.Caller | null {
  const caller = getCaller(request);
  if (!caller) return null;
  return {
    userId: caller.userId,
    email: caller.email,
    role: caller.role,
    isAdmin: isAdmin(caller),
    isStaff: isAdmin(caller) || isCrew(caller),
  };
}

type Route = (
  caller: service.Caller | null,
  request: ApiRequest,
  reportId: string | undefined,
) => Promise<APIGatewayProxyResult>;

const routes: Record<string, Route> = {
  'GET /profile': async (caller) => ok(await service.getProfile(caller)),
  'GET /zones': async () => ok(service.getZones()),
  'PATCH /profile': async (caller, request) =>
    ok(await service.updateProfile(caller, bodyOf(request, schemas.profileBody))),
  'DELETE /profile': async (caller) => ok(await service.deleteAccount(caller)),
  'POST /reports': async (caller, request) =>
    created(await service.createReport(caller, bodyOf(request, schemas.createReportBody))),
  'POST /reports/guest': async (caller, request) =>
    created(await service.createReport(caller, bodyOf(request, schemas.createReportBody))),
  'GET /reports': async (caller, request) =>
    ok(await service.listReports(caller, queryOf(request, schemas.listReportsQuery))),
  'GET /reports/public': async (caller, request) =>
    ok(await service.listPublicReports(caller, queryOf(request, schemas.listReportsQuery))),
  'GET /reports/public/authenticated': async (caller, request) =>
    ok(await service.listPublicReports(caller, queryOf(request, schemas.listReportsQuery))),
  'GET /reports/mine': async (caller, request) =>
    ok(await service.listMyReports(caller, queryOf(request, schemas.listReportsQuery))),
  'GET /reports/presigned-upload': async (caller, request) =>
    ok(
      await service.getPresignedUpload(
        caller,
        false,
        queryOf(request, schemas.uploadQuery).contentType,
      ),
    ),
  'GET /reports/guest/presigned-upload': async (caller, request) =>
    ok(
      await service.getPresignedUpload(
        caller,
        true,
        queryOf(request, schemas.uploadQuery).contentType,
      ),
    ),
  'GET /reports/{reportId}': async (caller, _request, reportId) =>
    ok(await service.getReport(caller, reportId)),
  'DELETE /reports/{reportId}': async (caller, _request, reportId) =>
    ok(await service.deleteReport(caller, reportId)),
  'POST /reports/{reportId}/like': async (caller, _request, reportId) =>
    ok(await service.toggleLike(caller, reportId)),
  'POST /reports/{reportId}/comments': async (caller, request, reportId) =>
    created(await service.addComment(caller, reportId, bodyOf(request, schemas.commentBody).text)),
  'GET /reports/{reportId}/status': async (_caller, _request, reportId) =>
    ok(await service.getReportStatus(reportId)),
  'PATCH /reports/{reportId}/status': async (caller, request, reportId) =>
    ok(
      await service.setReportStatus(
        caller,
        reportId,
        bodyOf(request, schemas.setStatusBody).status,
      ),
    ),
  'PATCH /reports/{reportId}/priority': async (caller, request, reportId) =>
    ok(
      await service.setReportPriority(
        caller,
        reportId,
        bodyOf(request, schemas.setPriorityBody).priority,
      ),
    ),
};

export async function handler(event: ApiEvent): Promise<APIGatewayProxyResult> {
  try {
    if ((event as unknown as { source?: string }).source === 'aws.events') {
      return ok({ processed: await service.processPendingReports() });
    }
    const request = toApiRequest(event);
    console.log(`${request.method} ${request.path}`);
    const route = routes[request.routeKey];
    if (!route) return err(404, 'Not found');
    return await route(callerOf(request), request, request.pathParameters.reportId);
  } catch (e) {
    if (e instanceof service.ServiceError) return err(e.status, e.message);
    if (e instanceof ValidationError) return err(400, e.message);
    if (e instanceof SyntaxError) return err(400, 'The request body is not valid JSON');
    console.error('Unhandled error:', e);
    return serverError();
  }
}

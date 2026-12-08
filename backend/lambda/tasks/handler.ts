// HTTP layer for /tasks: routing, validating the request (schemas.ts) and shaping the
// response. The use cases live in service.ts.
import type { APIGatewayProxyResult } from 'aws-lambda';
import { created, err, forbidden, ok, serverError } from '../shared/response';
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
    actor: isAdmin(caller) ? 'admin' : isCrew(caller) ? 'crew' : 'other',
  };
}

type Route = (
  caller: service.Caller,
  request: ApiRequest,
  taskId: string | undefined,
) => Promise<APIGatewayProxyResult>;

const routes: Record<string, Route> = {
  'POST /tasks': async (caller, request) =>
    created(await service.createTask(caller, bodyOf(request, schemas.createTaskBody))),
  'GET /tasks': async (caller, request) =>
    ok(await service.listTasks(caller, queryOf(request, schemas.listTasksQuery))),
  'GET /tasks/{taskId}': async (caller, _request, taskId) =>
    ok(await service.getTask(caller, taskId)),
  'PATCH /tasks/{taskId}': async (caller, request, taskId) =>
    ok(await service.updateTask(caller, taskId, bodyOf(request, schemas.updateTaskBody))),
  'DELETE /tasks/{taskId}': async (caller, _request, taskId) =>
    ok(await service.deleteTask(caller, taskId)),
  'PATCH /tasks/{taskId}/status': async (caller, request, taskId) =>
    ok(await service.setTaskStatus(caller, taskId, bodyOf(request, schemas.setStatusBody))),
  'GET /tasks/{taskId}/evidence-upload': async (caller, request, taskId) =>
    ok(
      await service.getEvidenceUploadUrl(
        caller,
        taskId,
        queryOf(request, schemas.evidenceUploadQuery).contentType,
      ),
    ),
  'GET /tasks/{taskId}/evidence-photos': async (caller, _request, taskId) =>
    ok(await service.listEvidencePhotos(caller, taskId)),
  'DELETE /tasks/{taskId}/evidence-photos': async (caller, request, taskId) =>
    ok(
      await service.deleteEvidencePhoto(
        caller,
        taskId,
        bodyOf(request, schemas.deleteEvidenceBody).key,
      ),
    ),
};

export async function handler(event: ApiEvent): Promise<APIGatewayProxyResult> {
  const request = toApiRequest(event);
  console.log(request.routeKey);
  const route = routes[request.routeKey];
  if (!route) return err(404, 'Not found');

  const caller = callerOf(request);
  if (!caller) return forbidden();
  try {
    return await route(caller, request, request.pathParameters.taskId);
  } catch (e) {
    if (e instanceof service.ServiceError) return err(e.status, e.message);
    if (e instanceof ValidationError) return err(400, e.message);
    if (e instanceof SyntaxError) return err(400, 'The request body is not valid JSON');
    console.error('Unhandled error:', e);
    return serverError();
  }
}

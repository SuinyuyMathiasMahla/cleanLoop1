// HTTP layer for /crew: routing, validating the request (schemas.ts) and shaping the
// response. The use cases live in service.ts.
import type { APIGatewayProxyResult } from 'aws-lambda';
import { created, err, ok, serverError } from '../shared/response';
import { getCaller, isAdmin } from '../shared/auth';
import { ApiEvent, ApiRequest, toApiRequest } from '../shared/http';
import { readBody as bodyOf, ValidationError } from '../shared/validation';
import * as schemas from './schemas';
import * as service from './service';

function callerOf(request: ApiRequest): service.Caller | null {
  const caller = getCaller(request);
  return caller ? { userId: caller.userId, isAdmin: isAdmin(caller) } : null;
}

type Route = (
  caller: service.Caller | null,
  request: ApiRequest,
  userId: string | undefined,
) => Promise<APIGatewayProxyResult>;

const routes: Record<string, Route> = {
  'POST /crew': async (caller, request) =>
    created(await service.createCrew(caller, bodyOf(request, schemas.createCrewBody))),
  'GET /crew': async (caller) => ok(await service.listCrew(caller)),
  'GET /crew/{userId}': async (caller, _request, userId) =>
    ok(await service.getCrewMember(caller, userId)),
  'PATCH /crew/{userId}': async (caller, request, userId) =>
    ok(
      await service.updateCrewLocation(caller, userId, bodyOf(request, schemas.updateLocationBody)),
    ),
  'DELETE /crew/{userId}': async (caller, _request, userId) =>
    ok(await service.deleteCrew(caller, userId)),
};

export async function handler(event: ApiEvent): Promise<APIGatewayProxyResult> {
  const request = toApiRequest(event);
  console.log(request.routeKey);
  const route = routes[request.routeKey];
  if (!route) return err(404, 'Not found');
  try {
    return await route(callerOf(request), request, request.pathParameters.userId);
  } catch (e) {
    if (e instanceof service.ServiceError) return err(e.status, e.message);
    if (e instanceof ValidationError) return err(400, e.message);
    if (e instanceof SyntaxError) return err(400, 'The request body is not valid JSON');
    console.error('Unhandled error:', e);
    return serverError();
  }
}

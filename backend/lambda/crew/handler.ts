// HTTP layer for /crew: routing, reading the request and shaping the response. The use
// cases live in service.ts.
import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { created, err, ok, serverError } from '../shared/response';
import { getCaller, isAdmin } from '../shared/auth';
import * as service from './service';

function callerOf(event: APIGatewayProxyEvent): service.Caller | null {
  const caller = getCaller(event);
  return caller ? { userId: caller.userId, isAdmin: isAdmin(caller) } : null;
}

function bodyOf(event: APIGatewayProxyEvent): Record<string, any> {
  const body = JSON.parse(event.body ?? '{}');
  return body && typeof body === 'object' && !Array.isArray(body) ? body : {};
}

type Route = (
  caller: service.Caller | null,
  event: APIGatewayProxyEvent,
  userId: string | undefined,
) => Promise<APIGatewayProxyResult>;

const routes: Record<string, Route> = {
  'POST /crew': async (caller, event) => created(await service.createCrew(caller, bodyOf(event))),
  'GET /crew': async (caller) => ok(await service.listCrew(caller)),
  'GET /crew/{userId}': async (caller, _event, userId) =>
    ok(await service.getCrewMember(caller, userId)),
  'PATCH /crew/{userId}': async (caller, event, userId) =>
    ok(await service.updateCrewLocation(caller, userId, bodyOf(event))),
  'DELETE /crew/{userId}': async (caller, _event, userId) =>
    ok(await service.deleteCrew(caller, userId)),
};

export async function handler(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  const { httpMethod, resource } = event;
  console.log(`${httpMethod} ${resource}`);
  const route = routes[`${httpMethod} ${resource}`];
  if (!route) return err(404, 'Not found');
  try {
    return await route(callerOf(event), event, event.pathParameters?.userId);
  } catch (e) {
    if (e instanceof service.ServiceError) return err(e.status, e.message);
    if (e instanceof SyntaxError) return err(400, 'The request body is not valid JSON');
    console.error('Unhandled error:', e);
    return serverError();
  }
}

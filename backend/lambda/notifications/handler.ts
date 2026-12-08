// HTTP layer for /notifications: routing, validating the request (schemas.ts) and shaping
// the response. The use cases live in service.ts.
import type { APIGatewayProxyResult } from 'aws-lambda';
import { created, err, ok, serverError } from '../shared/response';
import { getCaller, isAdmin } from '../shared/auth';
import { ApiEvent, ApiRequest, toApiRequest } from '../shared/http';
import { readBody as bodyOf, readQuery as queryOf, ValidationError } from '../shared/validation';
import * as schemas from './schemas';
import * as service from './service';

function callerOf(request: ApiRequest): service.Caller | null {
  const caller = getCaller(request);
  return caller ? { userId: caller.userId, isAdmin: isAdmin(caller) } : null;
}

type Route = (
  caller: service.Caller | null,
  request: ApiRequest,
  notificationId: string | undefined,
) => Promise<APIGatewayProxyResult>;

const routes: Record<string, Route> = {
  'GET /notifications': async (caller, request) =>
    ok(await service.listNotifications(caller, queryOf(request, schemas.listQuery))),
  'POST /notifications': async (caller, request) =>
    created(await service.sendToUser(caller, bodyOf(request, schemas.sendToUserBody))),
  'POST /notifications/send': async (caller, request) =>
    ok(await service.broadcast(caller, bodyOf(request, schemas.broadcastBody))),
  'POST /notifications/read-all': async (caller) => ok(await service.markAllRead(caller)),
  'POST /notifications/register-push-token': async (caller, request) =>
    ok(
      await service.registerPushToken(caller, bodyOf(request, schemas.pushTokenBody).expoPushToken),
    ),
  'PATCH /notifications/{notificationId}/read': async (caller, _request, notificationId) =>
    ok(await service.markAsRead(caller, notificationId)),
  'DELETE /notifications/{notificationId}': async (caller, _request, notificationId) =>
    ok(await service.deleteNotification(caller, notificationId)),
};

export async function handler(event: ApiEvent): Promise<APIGatewayProxyResult> {
  const request = toApiRequest(event);
  console.log(`[handler] ${request.routeKey}`);
  const route = routes[request.routeKey];
  if (!route) return err(404, 'Not found');
  try {
    return await route(callerOf(request), request, request.pathParameters.notificationId);
  } catch (e) {
    if (e instanceof service.ServiceError) return err(e.status, e.message);
    if (e instanceof ValidationError) return err(400, e.message);
    if (e instanceof SyntaxError) return err(400, 'The request body is not valid JSON');
    console.error('[handler] Unhandled error:', e);
    return serverError();
  }
}

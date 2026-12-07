// HTTP layer for /notifications: routing, reading the request and shaping the response.
// The use cases live in service.ts.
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
  notificationId: string | undefined,
) => Promise<APIGatewayProxyResult>;

const routes: Record<string, Route> = {
  'GET /notifications': async (caller, event) =>
    ok(await service.listNotifications(caller, event.queryStringParameters ?? {})),
  'POST /notifications': async (caller, event) =>
    created(await service.sendToUser(caller, bodyOf(event))),
  'POST /notifications/send': async (caller, event) =>
    ok(await service.broadcast(caller, bodyOf(event))),
  'POST /notifications/read-all': async (caller) => ok(await service.markAllRead(caller)),
  'POST /notifications/register-push-token': async (caller, event) =>
    ok(await service.registerPushToken(caller, bodyOf(event).expoPushToken)),
  'PATCH /notifications/{notificationId}/read': async (caller, _event, notificationId) =>
    ok(await service.markAsRead(caller, notificationId)),
  'DELETE /notifications/{notificationId}': async (caller, _event, notificationId) =>
    ok(await service.deleteNotification(caller, notificationId)),
};

export async function handler(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  const { httpMethod, resource } = event;
  console.log(`[handler] ${httpMethod} ${resource}`);
  const route = routes[`${httpMethod} ${resource}`];
  if (!route) return err(404, 'Not found');
  try {
    return await route(callerOf(event), event, event.pathParameters?.notificationId);
  } catch (e) {
    if (e instanceof service.ServiceError) return err(e.status, e.message);
    if (e instanceof SyntaxError) return err(400, 'The request body is not valid JSON');
    console.error('[handler] Unhandled error:', e);
    return serverError();
  }
}

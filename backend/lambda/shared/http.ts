// One request shape for every HTTP handler. API Gateway HTTP API (payload 2.0) and the
// old REST API (payload 1.0) describe the same request differently; handlers read this
// instead, so they work behind either while the API moves over (ADR 0001, section 2).
import type { APIGatewayProxyEvent, APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda';

export type ApiEvent = APIGatewayProxyEvent | APIGatewayProxyEventV2WithJWTAuthorizer;

export interface ApiRequest {
  /** `METHOD /path/{param}`, as routes are declared, such as `GET /tasks/{taskId}`. */
  routeKey: string;
  method: string;
  path: string;
  pathParameters: Record<string, string | undefined>;
  query: Record<string, string | undefined>;
  /** The raw body, already base64-decoded when API Gateway encoded it. */
  body: string | null;
  /** Claims of the verified Cognito token; undefined on public routes. */
  claims?: Record<string, unknown>;
}

function isHttpApiEvent(event: ApiEvent): event is APIGatewayProxyEventV2WithJWTAuthorizer {
  return (event as { version?: string }).version === '2.0';
}

function decodeBody(body: string | null | undefined, isBase64: boolean | undefined) {
  if (body === undefined || body === null) return null;
  return isBase64 ? Buffer.from(body, 'base64').toString('utf8') : body;
}

export function toApiRequest(event: ApiEvent): ApiRequest {
  if (isHttpApiEvent(event)) {
    const method = event.requestContext.http.method;
    return {
      routeKey: event.routeKey,
      method,
      path: event.rawPath,
      pathParameters: event.pathParameters ?? {},
      query: event.queryStringParameters ?? {},
      body: decodeBody(event.body, event.isBase64Encoded),
      claims: event.requestContext.authorizer?.jwt?.claims as Record<string, unknown> | undefined,
    };
  }
  return {
    routeKey: `${event.httpMethod} ${event.resource}`,
    method: event.httpMethod,
    path: event.path,
    pathParameters: event.pathParameters ?? {},
    query: event.queryStringParameters ?? {},
    body: decodeBody(event.body, event.isBase64Encoded),
    claims: event.requestContext?.authorizer?.claims as Record<string, unknown> | undefined,
  };
}

/** The JSON body as an object; `{}` when empty. Throws SyntaxError on bad JSON. */
export function jsonBody(request: ApiRequest): unknown {
  return JSON.parse(request.body || '{}');
}

// Request validation at the edge with zod (ADR 0001, section 2: the HTTP API has no
// request validation of its own). Schemas check shapes and types; the services keep the
// business rules and their messages. Unknown fields pass through, so older app versions
// that send extra fields keep working.
import { z, ZodTypeAny } from 'zod';
import { ApiRequest, jsonBody } from './http';

export class ValidationError extends Error {}

/** Parses `value` with `schema`, or throws a ValidationError naming the first problem. */
export function parseWith<T extends ZodTypeAny>(
  schema: T,
  value: unknown,
  part: 'body' | 'query',
): z.infer<T> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const field = issue.path.join('.');
  throw new ValidationError(`Invalid ${part}${field ? ` field "${field}"` : ''}: ${issue.message}`);
}

/** The request's JSON body, checked against `schema`. */
export function readBody(request: ApiRequest, schema: ZodTypeAny): Record<string, any> {
  return parseWith(schema, jsonBody(request), 'body');
}

/** The request's query parameters, checked against `schema`. */
export function readQuery(
  request: ApiRequest,
  schema: ZodTypeAny,
): Record<string, string | undefined> {
  return parseWith(schema, request.query, 'query');
}

/** A JSON object body with the given known fields, any others kept as they are. */
export const body = <T extends z.ZodRawShape>(shape: T) => z.object(shape).passthrough();

/** Query parameters arrive as strings. */
export const query = <T extends z.ZodRawShape>(shape: T) => z.object(shape).passthrough();

export const text = (max = 5000) => z.string().max(max);
export const id = z.string().min(1).max(200);
export const idList = z.array(id).max(100);
export const limitParam = z.string().regex(/^\d{1,4}$/, 'must be a whole number');
export const cursorParam = z.string().max(4000);
/** Coordinates come as numbers from the apps, as strings from some forms, or null. */
export const coordinate = z.union([z.number(), z.string().max(40)]).nullable();

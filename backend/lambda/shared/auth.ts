// Who is calling, from the claims of the Cognito ID token API Gateway has already
// verified (the JWT authorizer on the HTTP API, or the Cognito authorizer on the REST API).

export interface CallerIdentity {
  userId: string;
  email: string;
  role: string;
  groups: string[];
  sub: string;
}

/**
 * `cognito:groups` arrives as a list, as JSON text, or, from the HTTP API's JWT
 * authorizer, as `[ADMIN CREW]`: brackets around space-separated names.
 */
export function parseGroups(value: unknown): string[] {
  if (!value) return [];
  if (Array.isArray(value)) return value.map(String);
  if (typeof value !== 'string') return [];
  const text = value.trim();
  try {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) return parsed.map(String);
  } catch {
    // Not JSON; read the bracketed form below
  }
  return text
    .replace(/^\[|\]$/g, '')
    .split(/[\s,]+/)
    .filter(Boolean);
}

export function callerFromClaims(
  claims: Record<string, unknown> | undefined,
): CallerIdentity | null {
  if (!claims || typeof claims.sub !== 'string') return null;
  const groups = parseGroups(claims['cognito:groups']);
  const role =
    (claims['custom:role'] as string | undefined) ??
    (groups.includes('ADMIN') ? 'ADMIN' : groups.includes('CREW') ? 'CREW' : 'CITIZEN');
  return {
    userId: claims.sub,
    sub: claims.sub,
    email: (claims.email as string | undefined) ?? '',
    role,
    groups,
  };
}

/** The caller of a request, or null on a public route. */
export function getCaller(request: { claims?: Record<string, unknown> }): CallerIdentity | null {
  return callerFromClaims(request.claims);
}

export function isAdmin(caller: CallerIdentity | null): boolean {
  return caller?.role === 'ADMIN' || caller?.groups.includes('ADMIN') === true;
}

export function isCrew(caller: CallerIdentity | null): boolean {
  return caller?.role === 'CREW' || caller?.groups.includes('CREW') === true;
}

export function isCitizen(caller: CallerIdentity | null): boolean {
  return !isAdmin(caller) && !isCrew(caller);
}

// Request shapes for /reports and /profile, checked at the edge (see shared/validation.ts).
// Required fields and business rules stay in service.ts and rules.ts.
import { z } from 'zod';
import { body, coordinate, cursorParam, limitParam, query, text } from '../shared/validation';

export const createReportBody = body({
  type: text(40).optional(),
  address: text(500).optional(),
  ward: text(120).optional(),
  lat: coordinate.optional(),
  lng: coordinate.optional(),
  latitude: coordinate.optional(),
  longitude: coordinate.optional(),
  locationSource: z.enum(['gps', 'manual']).optional(),
  locationPrecision: z.enum(['exact', 'area']).optional(),
  description: text(2000).optional(),
  guestName: text(120).nullable().optional(),
  guestPhone: text(40).nullable().optional(),
  photoKeys: z.array(text(500)).max(20).optional(),
  // From app versions that send one photo
  photoKey: text(500).nullable().optional(),
  clientKey: z
    .string()
    .regex(/^[\w-]{16,100}$/, 'must be 16-100 letters, digits, - or _')
    .optional(),
  sameAs: text(100).optional(),
});

const instant = z.string().datetime({ offset: true });

export const listReportsQuery = query({
  status: text(40).optional(),
  ward: text(120).optional(),
  city: text(40).optional(),
  type: text(40).optional(),
  search: text(120).optional(),
  dateFrom: instant.optional(),
  dateTo: instant.optional(),
  limit: limitParam.optional(),
  lastKey: cursorParam.optional(),
});

export const nearbyQuery = query({
  type: text(40).optional(),
  lat: text(30).optional(),
  lng: text(30).optional(),
});

export const uploadQuery = query({
  contentType: text(100).optional(),
  filename: text(300).optional(),
});

export const setStatusBody = body({
  status: text(40).optional(),
  reason: text(2000).optional(),
  siteId: text(100).optional(),
});

export const placeReportBody = body({
  lat: coordinate.optional(),
  lng: coordinate.optional(),
});

export const profileBody = body({
  name: text(200).optional(),
  phone: text(40).optional(),
  language: text(5).optional(),
  // alerts passes through and is checked key by key in rules.parseProfileUpdate
});

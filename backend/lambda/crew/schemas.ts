// Request shapes for /crew, checked at the edge (see shared/validation.ts). Required
// fields and business rules stay in service.ts and rules.ts.
import { body, coordinate, text } from '../shared/validation';

export const createCrewBody = body({
  name: text(200).optional(),
  email: text(320).optional(),
  phone: text(40).nullable().optional(),
  location: text(300).optional(),
  locationLat: coordinate.optional(),
  locationLng: coordinate.optional(),
  temporaryPassword: text(256).optional(),
});

export const updateLocationBody = body({
  location: text(300).optional(),
  locationLat: coordinate.optional(),
  locationLng: coordinate.optional(),
});

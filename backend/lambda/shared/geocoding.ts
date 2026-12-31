// Turns a free-text place into coordinates, and a point into its ward, with version 4 of
// the Google Geocoding API. The key comes from Secrets Manager through getSecret; without it
// geocoding is off. The town searched in comes from backend/config/service-area.json.
import { getSecret } from './secrets';

const API = 'https://geocode.googleapis.com/v4/geocode';
const TIMEOUT_MS = 4000;

export interface AddressComponent {
  longText?: unknown;
  types?: unknown;
}

interface GeocodeResult {
  location?: { latitude?: unknown; longitude?: unknown };
  addressComponents?: AddressComponent[];
}

/**
 * The results for one lookup, or null when the key is missing or the call fails. Google is
 * asked for `fields` only. The key travels in a header, so it is never part of a logged URL.
 */
async function lookUp(
  path: string,
  fields: string,
  timeoutMs: number,
): Promise<GeocodeResult[] | null> {
  const { GEOCODING_SECRET_NAME, GEOCODING_REGION, GEOCODING_LANGUAGE } = process.env;
  try {
    const key = await getSecret(GEOCODING_SECRET_NAME);
    if (!key) {
      console.warn('Geocoding key not set; skipping geocoding');
      return null;
    }
    const url = new URL(`${API}/${path}`);
    if (GEOCODING_REGION) url.searchParams.set('regionCode', GEOCODING_REGION);
    // One language, so a ward keeps one spelling and reports can be filtered by it
    if (GEOCODING_LANGUAGE) url.searchParams.set('languageCode', GEOCODING_LANGUAGE);
    const response = await fetch(url, {
      headers: { 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': fields },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      console.error(`Geocoding refused; status ${response.status}`);
      return null;
    }
    return ((await response.json()) as { results?: GeocodeResult[] }).results ?? [];
  } catch (error) {
    console.error('Geocoding error:', error);
    return null;
  }
}

/**
 * Coordinates for a place, or null when the key is missing, Google finds nothing or the
 * call fails. The service area is added so partial addresses resolve locally.
 */
export async function geocodePlace(
  locationText: string,
): Promise<{ lat: number; lng: number } | null> {
  const address = [locationText, process.env.GEOCODING_AREA].filter(Boolean).join(', ');
  const results = await lookUp(
    `address/${encodeURIComponent(address)}`,
    'results.location',
    TIMEOUT_MS,
  );
  const { latitude, longitude } = results?.[0]?.location ?? {};
  if (typeof latitude !== 'number' || typeof longitude !== 'number') return null;
  return { lat: latitude, lng: longitude };
}

/**
 * The address parts Google gives for a point, for naming its ward, or undefined when the
 * key is missing or the call fails. Kept short: a new report waits for it.
 */
export async function reverseGeocode(
  lat: number,
  lng: number,
  timeoutMs = 2500,
): Promise<AddressComponent[] | undefined> {
  const results = await lookUp(`location/${lat},${lng}`, 'results.addressComponents', timeoutMs);
  // The first result is the most precise; later ones add the wider areas.
  return results?.flatMap((r) => r.addressComponents ?? []);
}

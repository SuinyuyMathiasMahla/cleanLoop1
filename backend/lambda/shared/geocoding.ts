// Turns a free-text place in Buea into coordinates, and a point into its ward, with the
// Google Geocoding API. The key comes from Secrets Manager through getSecret; without it
// geocoding is off.
import { getSecret } from './secrets';

const GEOCODING_SECRET_NAME = process.env.GEOCODING_SECRET_NAME;
const TIMEOUT_MS = 4000;

interface GeocodeResponse {
  status?: string;
  results?: { geometry?: { location?: { lat?: unknown; lng?: unknown } } }[];
}

/**
 * Coordinates for a place, or null when the key is missing, Google finds nothing or the
 * call fails. ", Buea, Cameroon" is added so partial addresses resolve locally.
 */
export async function geocodeBueaLocation(
  locationText: string,
): Promise<{ lat: number; lng: number } | null> {
  const apiKey = await getSecret(GEOCODING_SECRET_NAME).catch((e) => {
    console.error('Could not read the geocoding key:', e);
    return '';
  });
  if (!apiKey) {
    console.warn('Geocoding key not set; skipping geocoding');
    return null;
  }
  try {
    const address = encodeURIComponent(`${locationText}, Buea, Cameroon`);
    const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${address}&key=${apiKey}`;
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) return null;
    const data = (await response.json()) as GeocodeResponse;
    const point = data.status === 'OK' ? data.results?.[0]?.geometry?.location : undefined;
    const lat = Number(point?.lat);
    const lng = Number(point?.lng);
    if (!point || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      console.warn(`Geocoding found nothing; status ${data.status}`);
      return null;
    }
    return { lat, lng };
  } catch (error) {
    console.error('Geocoding error:', error);
    return null;
  }
}

export interface AddressComponent {
  long_name?: unknown;
  types?: unknown;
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
  const apiKey = await getSecret(GEOCODING_SECRET_NAME).catch(() => '');
  if (!apiKey) return undefined;
  try {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${apiKey}`;
    const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok) return undefined;
    const data = (await response.json()) as {
      status?: string;
      results?: { address_components?: AddressComponent[] }[];
    };
    if (data.status !== 'OK') return undefined;
    // The first result is the most precise; later ones add the wider areas.
    return (data.results ?? []).flatMap((r) => r.address_components ?? []);
  } catch (error) {
    console.error('Reverse geocoding error:', error);
    return undefined;
  }
}

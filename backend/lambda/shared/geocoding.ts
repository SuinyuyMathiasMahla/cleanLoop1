// Turns a free-text place in Buea into coordinates with the Google Geocoding API. The
// key comes from Secrets Manager through getSecret; without it geocoding is off.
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

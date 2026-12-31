import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import { SecretsManagerClient } from '@aws-sdk/client-secrets-manager';
import { geocodePlace, reverseGeocode } from './geocoding';

const KEY = 'test-key';
const asked = () => {
  const [url, init] = (fetch as unknown as ReturnType<typeof mock.fn>).mock.calls[0].arguments;
  return { url: new URL(String(url)), headers: (init as RequestInit).headers };
};
const answer = (body: unknown, status = 200) =>
  mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify(body), { status }));

beforeEach(() => {
  mock.method(SecretsManagerClient.prototype, 'send', async () => ({ SecretString: KEY }));
  mock.method(console, 'error', () => {});
  Object.assign(process.env, {
    GEOCODING_SECRET_NAME: 'geocoding-test',
    GEOCODING_AREA: 'Douala, Cameroon',
    GEOCODING_REGION: 'CM',
    GEOCODING_LANGUAGE: 'en',
  });
});
afterEach(() => mock.restoreAll());

describe('geocoding', () => {
  it('searches in the configured town and keeps the key out of the address', async () => {
    answer({ results: [{ location: { latitude: 4.02, longitude: 9.7 } }] });
    assert.deepEqual(await geocodePlace('Bonapriso / Rue 1'), { lat: 4.02, lng: 9.7 });
    const { url, headers } = asked();
    assert.equal(
      decodeURIComponent(url.pathname),
      '/v4/geocode/address/Bonapriso / Rue 1, Douala, Cameroon',
    );
    assert.equal(url.searchParams.get('regionCode'), 'CM');
    assert.ok(!url.href.includes(KEY));
    assert.equal((headers as Record<string, string>)['X-Goog-Api-Key'], KEY);
  });

  it('gives nothing when no place is found, or when Google refuses', async () => {
    answer({});
    assert.equal(await geocodePlace('nowhere'), null);
    mock.restoreAll();
    mock.method(console, 'error', () => {});
    answer({ error: { status: 'PERMISSION_DENIED' } }, 403);
    assert.equal(await geocodePlace('Bonapriso'), null);
    assert.equal(await reverseGeocode(4.02, 9.7), undefined);
  });

  it('gives the address parts of a point, the most precise first', async () => {
    const part = (longText: string) => ({ longText, types: ['political'] });
    answer({
      results: [
        { addressComponents: [part('Rue 1')] },
        { addressComponents: [part('Bonapriso'), part('Douala')] },
      ],
    });
    assert.deepEqual(await reverseGeocode(4.02, 9.7), [
      part('Rue 1'),
      part('Bonapriso'),
      part('Douala'),
    ]);
    assert.equal(asked().url.pathname, '/v4/geocode/location/4.02,9.7');
  });
});

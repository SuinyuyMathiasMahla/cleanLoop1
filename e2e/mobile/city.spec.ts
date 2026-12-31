import { test, expect } from '../fixtures';
import { APP, signInMobile } from './helpers';

// The browser stands in Molyko, Buea (playwright.config.ts). The stand-in serves Buea and a
// made-up second city, Ebonda (frontend/preview-server/cities.json).

test.describe('first launch', () => {
  test.use({ city: '' });

  test('finds the city from the position, and asks only once', async ({ page }) => {
    await page.goto(APP);
    await expect(page.getByRole('heading', { name: 'Which city are you in?' })).toBeVisible();
    await page.getByRole('button', { name: 'Use my location' }).click();
    await expect(page.getByRole('heading', { name: 'You are in Buea' })).toBeVisible();
    await page.getByRole('button', { name: 'Continue in Buea' }).click();
    await expect(page.getByRole('button', { name: 'Buea, Change city' })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('button', { name: 'Buea, Change city' })).toBeVisible();
  });

  test('takes a city from the list, and names it everywhere', async ({ page }) => {
    await page.goto(APP);
    await page.getByRole('button', { name: /^Ebonda/ }).click();
    await expect(page.getByRole('button', { name: 'Ebonda, Change city' })).toBeVisible();
    await expect(
      page.getByText('Cleanups in Ebonda will appear here as crews finish them.'),
    ).toBeVisible();
    await expect(page.getByText('Buea')).toHaveCount(0);
  });

  test('says so when the person is outside every city', async ({ page, context }) => {
    await context.setGeolocation({ latitude: 4.05, longitude: 9.7 });
    await page.goto(APP);
    await page.getByRole('button', { name: 'Use my location' }).click();
    await expect(page.getByRole('heading', { name: 'Not where you are yet' })).toBeVisible();
    await expect(page.getByText(/The closest city is Buea, 5\d km away/)).toBeVisible();
    await page.getByRole('button', { name: /^Buea/ }).click();
    await expect(page.getByRole('button', { name: 'Buea, Change city' })).toBeVisible();
  });

  test('offers the list when the position is refused', async ({ page, context }) => {
    await context.clearPermissions();
    // Chromium's fake prompts accept everything, so the refusal comes from the page
    await page.addInitScript(() => {
      const refused = { code: 1, PERMISSION_DENIED: 1, message: 'refused' };
      navigator.geolocation.getCurrentPosition = (_ok, no) =>
        no?.(refused as GeolocationPositionError);
      const query = navigator.permissions.query.bind(navigator.permissions);
      navigator.permissions.query = async (d) =>
        d.name === 'geolocation' ? ({ state: 'denied' } as PermissionStatus) : query(d);
    });
    await page.goto(APP);
    await page.getByRole('button', { name: 'Use my location' }).click();
    await expect(page.getByText(/Location is off for CleanLoop/)).toBeVisible();
    await page.getByRole('button', { name: /^Buea/ }).click();
    await expect(page.getByRole('button', { name: 'Buea, Change city' })).toBeVisible();
  });

  test('works without a connection, with the list the app ships with', async ({ page }) => {
    await page.route('**/cities', (r) => r.abort());
    await page.goto(APP);
    await expect(page.getByRole('button', { name: /^Buea/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Ebonda/ })).toHaveCount(0);
  });

  test('has a search once the list is long, and says when nothing matches', async ({ page }) => {
    await page.route('**/cities', async (route) => {
      const { cities } = await (await route.fetch()).json();
      const more = ['Arno', 'Bexley', 'Corin', 'Dunmore', 'Elstow', 'Farrow'].map((name) => ({
        ...cities[1],
        id: name,
        name,
      }));
      await route.fulfill({ json: { cities: [...cities, ...more] } });
    });
    await page.goto(APP);
    const search = page.getByRole('textbox', { name: 'Search for a city' });
    await search.fill('ebo');
    await expect(page.getByRole('button', { name: /^Ebonda/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Buea/ })).toHaveCount(0);
    await search.fill('zzz');
    await expect(page.getByRole('heading', { name: 'No city called “zzz”' })).toBeVisible();
    await page.getByRole('button', { name: 'Show all cities' }).click();
    await expect(page.getByRole('button', { name: /^Buea/ })).toBeVisible();
  });
});

test('a city that is no longer served has to be chosen again', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cl-city', 'gone'));
  await page.goto(APP);
  await expect(page.getByRole('heading', { name: 'Which city are you in?' })).toBeVisible();
});

test('the city is changed from the profile, and the feed follows', async ({ page }) => {
  await signInMobile(page, 'citizen@preview.test');
  await expect(page.getByRole('heading', { name: 'Around Buea' })).toBeVisible();
  await page.getByRole('button', { name: 'Your profile and language' }).click();
  await page.getByRole('button', { name: /^City/ }).click();
  await page.getByRole('button', { name: /^Ebonda/ }).click();
  await expect(page.getByText('Contact Ebonda Clean Streets')).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('heading', { name: 'Around Ebonda' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Be the first in Ebonda' })).toBeVisible();
});

import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { APP, takePhoto } from './helpers';

// Setting the place by hand, for a phone that cannot find it. The map's pictures come from
// this file, so nothing leaves the machine.

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const MOLYKO = { lat: 4.1591, lng: 9.2805 };

const showMap = (page: Page) =>
  page.route(/tile\.openstreetmap\.org/, (route) =>
    route.fulfill({ contentType: 'image/png', body: TINY_PNG }),
  );

async function openPicker(page: Page) {
  await page.goto(APP);
  await page.getByRole('button', { name: 'Report waste' }).first().click();
  await takePhoto(page);
  await page.getByRole('radio', { name: /^Overflowing bin/ }).click();
  await page.getByRole('button', { name: 'Set the place' }).click();
  await expect(page.getByText('Where is the waste?')).toBeVisible();
}

async function moveMap(page: Page, dx: number, dy: number) {
  const box = (await page.getByTestId('map').boundingBox())!;
  const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 6 });
  await page.mouse.up();
}

/** Sends the report and gives back what the app sent. */
async function send(page: Page) {
  const request = page.waitForRequest(
    (r) => r.method() === 'POST' && new URL(r.url()).pathname === '/reports/guest',
  );
  await page.getByRole('button', { name: 'Send report' }).click();
  const body = (await request).postDataJSON();
  await expect(page.getByRole('heading', { name: 'Sent.' })).toBeVisible();
  return body;
}

test.describe('setting the place by hand', () => {
  test.use({ permissions: ['camera'] });

  test('the pin gives the exact spot, with a landmark', async ({ page }) => {
    await showMap(page);
    await openPicker(page);
    await page.getByRole('textbox', { name: 'Area' }).fill('Atlantis');
    await expect(page.getByText(/^No area called “Atlantis”/)).toBeVisible();
    await page.getByRole('textbox', { name: 'Area' }).fill('moly');
    await page.getByRole('button', { name: 'Molyko' }).click();

    // The middle of the area is not a spot yet, and the crew needs a landmark
    const use = page.getByRole('button', { name: 'Use this spot' });
    await use.click();
    await expect(page.getByRole('alert')).toContainText('Move the map');
    await moveMap(page, -100, 60);
    await use.click();
    await expect(page.getByText(/^Name something close by/)).toBeVisible();
    await page.getByRole('textbox', { name: 'Landmark' }).fill('Behind the taxi park');
    await use.click();
    await expect(page.getByText('Behind the taxi park, Molyko')).toBeVisible();

    const sent = await send(page);
    expect(sent).toMatchObject({
      locationSource: 'manual',
      locationPrecision: 'exact',
      address: 'Behind the taxi park, Molyko',
    });
    // 100 points left and 60 down, at 360 / (256 * 2^16) degrees a point: east and north
    expect(sent.lng - MOLYKO.lng).toBeCloseTo((100 * 360) / (256 * 2 ** 16), 4);
    expect(sent.lat).toBeGreaterThan(MOLYKO.lat);
  });

  test('without the map, the area alone is enough', async ({ page }) => {
    await openPicker(page);
    await expect(page.getByText('The map did not load')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Use this spot' })).toHaveCount(0);
    const only = page.getByRole('button', { name: 'I only know the area' });
    await only.click();
    await expect(page.getByRole('alert')).toContainText('Choose an area first');
    await page.getByRole('button', { name: 'Molyko' }).click();
    await page.getByRole('textbox', { name: 'Landmark' }).fill('By the water tank');
    await only.click();
    expect(await send(page)).toMatchObject({
      ...MOLYKO,
      locationSource: 'manual',
      locationPrecision: 'area',
      address: 'By the water tank, Molyko',
    });
  });

  test('offers the phone’s own position when it comes back', async ({ page, context }) => {
    await page.clock.install();
    await openPicker(page);
    await page.getByRole('button', { name: 'Molyko' }).click();
    await page.getByRole('textbox', { name: 'Landmark' }).fill('By the water tank');
    await page.getByRole('button', { name: 'I only know the area' }).click();
    await context.grantPermissions(['camera', 'geolocation']);
    await page.clock.runFor(21_000);
    await expect(page.getByText('Your phone found your place')).toBeVisible();
    await page.getByRole('button', { name: 'Use it' }).click();
    await expect(page.getByText('Your phone found your place')).toHaveCount(0);
    expect(await send(page)).toMatchObject({ locationSource: 'gps', lat: 4.1527, lng: 9.2906 });
  });
});

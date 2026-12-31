import { API, test, expect } from '../fixtures';
import { signInMobile, takePhoto } from './helpers';

// citizen@preview.test (Ada Preview) has three reports: r-001 waiting, r-004 on site and
// r-005 cleaned.

test.describe('citizen', () => {
  test.beforeEach(async ({ page }) => {
    await signInMobile(page, 'citizen@preview.test');
  });

  test('signs in and sees their reports on Home', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Your profile and language' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Your reports, 2 on the way' })).toBeVisible();
    await expect(
      page.getByRole('button', { name: /^Molyko market, near the taxi park/ }),
    ).toBeVisible();
  });

  test('Home follows the report picked from the row', async ({ page }) => {
    const card = page.getByRole('button', { name: /^Checkpoint, along the stream/ });
    await expect(card).toHaveCount(0);
    await page.getByRole('button', { name: /^Show Checkpoint, along the stream/ }).click();
    await expect(card).toBeVisible();
    await card.click();
    await expect(page.getByRole('heading', { name: 'Chi is on site' })).toBeVisible();
  });

  test('Home filters what happens around the city', async ({ page }) => {
    const cleaned = page.getByRole('button', { name: /^Mile 17 motor park/ });
    const waiting = page.getByRole('button', { name: /^Behind Bonduma junction/ });
    await expect(waiting).toBeVisible();
    await page.getByRole('button', { name: 'Cleaned', exact: true }).click();
    await expect(cleaned).toBeVisible();
    await expect(waiting).toHaveCount(0);
    await page.getByRole('button', { name: 'On the way', exact: true }).click();
    await expect(waiting).toBeVisible();
    await expect(cleaned).toHaveCount(0);
  });

  test('Home without a connection offers to try again', async ({ page }) => {
    const lists = /\/reports\/(mine|public)/;
    await page.route(lists, (route) => route.abort());
    await page.reload();
    await expect(page.getByText('No connection yet')).toBeVisible();
    await page.unroute(lists);
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { name: 'Your reports, 2 on the way' })).toBeVisible();
  });

  test('My reports loads the next page with Show more', async ({ page }) => {
    // Force a page size of 2 (the app asks for 20) so the three seeded reports span two
    // pages and the "Show more" request with `lastKey` is exercised.
    await page.route('**/reports/mine?*', (route) => {
      const url = new URL(route.request().url());
      url.searchParams.set('limit', '2');
      return route.continue({ url: url.toString() });
    });
    await page.getByRole('tab', { name: 'Reports' }).click();
    await expect(page.getByRole('heading', { name: 'Your reports' })).toBeVisible();
    const first = page.getByRole('button', { name: /^Molyko market, near the taxi park/ });
    const second = page.getByRole('button', { name: /^Checkpoint, along the stream/ });
    const third = page.getByRole('button', { name: /University of Buea main gate/ });
    await expect(first).toBeVisible();
    await expect(second).toBeVisible();
    await expect(third).toHaveCount(0);

    const next = page.waitForRequest((r) => /\/reports\/mine\?.*lastKey=/.test(r.url()));
    await page.getByRole('button', { name: 'Show more' }).click();
    await next;
    await expect(third).toBeVisible();
    await expect(page.getByRole('button', { name: 'Show more' })).toHaveCount(0);
  });

  test('creates a report with a photo', async ({ page }) => {
    await page.getByRole('button', { name: 'Report waste' }).first().click();
    await takePhoto(page);
    await expect(page.getByRole('heading', { name: 'What did you see?' })).toBeVisible();

    // Sending without saying what it is asks for it instead
    await page.getByRole('button', { name: 'Send report' }).click();
    await expect(page.getByText('Choose what you saw.', { exact: true })).toBeVisible();

    // The photo goes on its own as soon as the type is chosen
    const upload = page.waitForRequest(
      (r) => r.method() === 'PUT' && r.url().includes('/__files/'),
    );
    await page.getByRole('radio', { name: /^Dumped waste/ }).click();
    expect((await upload).headers()['content-type']).toMatch(/^image\//);
    await expect(page.getByText('Photo sent')).toBeVisible();
    await page.getByRole('button', { name: 'In a drain' }).click();

    const created = page.waitForResponse(
      (r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/reports',
    );
    await page.getByRole('button', { name: 'Send report' }).click();
    const res = await created;
    expect(res.status()).toBeLessThan(300);
    const body = await res.json();
    expect(body.report.photoKey).toBeTruthy();

    await expect(page.getByRole('heading', { name: 'Sent.' })).toBeVisible();
    await page.getByRole('button', { name: 'Follow this report' }).click();
    await expect(page.getByRole('heading', { name: 'What happened' })).toBeVisible();
    await expect(page.getByText('In a drain')).toBeVisible();
    await expect(page.getByRole('img', { name: 'Dumped waste' })).toBeVisible();
  });

  test('sends several photos with one report', async ({ page }) => {
    await page.getByRole('button', { name: 'Report waste' }).first().click();
    await takePhoto(page);
    await page.getByRole('button', { name: 'Add a photo' }).click();
    await takePhoto(page);
    await takePhoto(page);
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByRole('button', { name: 'Photo 3 of 3' })).toBeVisible();

    // One too many: it is taken out before anything is sent
    await page.getByRole('button', { name: 'Remove photo' }).click();
    await expect(page.getByRole('button', { name: /^Photo \d of 2$/ })).toHaveCount(2);
    await page.getByRole('radio', { name: /^Dumped waste/ }).click();
    await expect(page.getByText('2 photos sent')).toBeVisible();

    const created = page.waitForResponse(
      (r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/reports',
    );
    await page.getByRole('button', { name: 'Send report' }).click();
    expect((await (await created).json()).report.photoKeys).toHaveLength(2);
    await page.getByRole('button', { name: 'Follow this report' }).click();
    await expect(page.getByRole('img', { name: 'Dumped waste, 2/2' })).toBeVisible();
  });

  test('stops at four photos and goes back to them', async ({ page }) => {
    await page.getByRole('button', { name: 'Report waste' }).first().click();
    await takePhoto(page);
    await page.getByRole('button', { name: 'Add a photo' }).click();
    for (let i = 0; i < 3; i += 1) await takePhoto(page);
    await expect(page.getByRole('button', { name: 'Photo 4 of 4' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add a photo' })).toHaveCount(0);
  });

  test('keeps every photo on the phone without a connection, then sends them', async ({ page }) => {
    const api = /:4010\//;
    await page.getByRole('button', { name: 'Report waste' }).first().click();
    await takePhoto(page);
    await page.getByRole('button', { name: 'Add a photo' }).click();
    await takePhoto(page);
    await page.getByRole('button', { name: 'Done' }).click();
    await page.route(api, (route) => route.abort());
    await page.getByRole('radio', { name: /^Dumped waste/ }).click();
    await expect(page.getByText('Photos kept on your phone')).toBeVisible();
    await page.getByRole('button', { name: 'Send report' }).click();
    await expect(page.getByRole('heading', { name: 'Saved on your phone.' })).toBeVisible();
    await page.unroute(api);

    const created = page.waitForResponse(
      (r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/reports',
    );
    await page.getByRole('button', { name: 'Close' }).click();
    await page.getByRole('button', { name: 'Try now' }).click();
    expect((await (await created).json()).report.photoKeys).toHaveLength(2);
  });

  test('Reports can be filtered, searched and shown as photos', async ({ page }) => {
    await page.getByRole('tab', { name: 'Reports' }).click();
    const cleaned = page.getByRole('button', { name: /^University of Buea main gate/ });
    const waiting = page.getByRole('button', { name: /^Molyko market, near the taxi park/ });
    await expect(waiting).toBeVisible();
    await page.getByRole('button', { name: 'Cleaned 1' }).click();
    await expect(cleaned).toBeVisible();
    await expect(waiting).toHaveCount(0);

    await page.getByRole('radio', { name: 'Buea' }).click();
    await page.getByRole('textbox', { name: 'Search a place or code' }).fill('mile motor');
    await expect(page.getByRole('button', { name: /^Mile 17 motor park/ })).toBeVisible();
    await expect(waiting).toHaveCount(0);
    await page.getByRole('textbox', { name: 'Search a place or code' }).fill('nowhere');
    await expect(page.getByRole('heading', { name: 'No report matches' })).toBeVisible();
    await page.getByRole('button', { name: 'Clear the search' }).click();
    // A phone starts with a list and a laptop with photos, until the person chooses
    await page.setViewportSize({ width: 412, height: 915 });
    await expect(page.getByRole('button', { name: 'Show as photos' })).toBeVisible();
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.getByRole('button', { name: 'Show as a list' }).click();
    await expect(waiting).toBeVisible();
    await page.getByRole('button', { name: 'Show as photos' }).click();
    await expect(waiting).toBeVisible();
    await page.setViewportSize({ width: 412, height: 915 });
    await expect(page.getByRole('button', { name: 'Show as a list' })).toBeVisible();
  });

  test('Alerts opens the report a thread is about and marks it read', async ({ page }) => {
    await page.getByRole('tab', { name: /^Alerts/ }).click();
    await page.getByRole('button', { name: /^Checkpoint, along the stream.*1 new/ }).click();
    await expect(page.getByRole('heading', { name: 'Chi is on site' })).toBeVisible();
    await page.getByRole('button', { name: 'Back' }).click();
    await page.getByRole('tab', { name: /^Alerts/ }).click();
    await page.getByRole('button', { name: 'Unread' }).click();
    await expect(page.getByRole('button', { name: /^Buea Council/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Checkpoint, along the stream/ })).toHaveCount(
      0,
    );
  });

  test('opens a report and shows who is cleaning it', async ({ page }) => {
    await page.getByRole('tab', { name: 'Reports' }).click();
    await page.getByRole('button', { name: /^Checkpoint, along the stream/ }).click();
    // The heading names the crew lead (Chi Fieldlead) once a crew is on site
    await expect(page.getByRole('heading', { name: 'Chi is on site' })).toBeVisible();
  });
});

test.describe('citizen with no reports', () => {
  test('first sign-in explains the four steps and shows the city', async ({ page, request }) => {
    await request.post(`${API}/__reset?data=first-login`);
    await signInMobile(page, 'citizen@preview.test');
    await expect(page.getByRole('heading', { name: 'How a report travels' })).toBeVisible();
    // A laptop has the width for all four steps; a phone opens them one at a time
    // The guest's Home, hidden behind this one, has the same words
    const onSite = page
      .getByText('The crew has arrived and is cleaning up.')
      .filter({ visible: true });
    await page.setViewportSize({ width: 1366, height: 900 });
    await expect(onSite).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(onSite).toHaveCount(0);
    await page.getByRole('button', { name: 'Step 3 of 4, On site' }).click();
    await expect(onSite).toBeVisible();
    await expect(page.getByRole('button', { name: /^Behind Bonduma junction/ })).toBeVisible();
  });

  test('Reports offers a first report or the city instead', async ({ page, request }) => {
    await request.post(`${API}/__reset?data=first-login`);
    await signInMobile(page, 'citizen@preview.test');
    await page.getByRole('tab', { name: 'Reports' }).click();
    await expect(page.getByRole('heading', { name: 'No reports yet' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send your first report' })).toBeVisible();
    await page.getByRole('button', { name: 'See reports around Buea' }).click();
    await expect(page.getByRole('button', { name: /^Behind Bonduma junction/ })).toBeVisible();
  });

  test('a city with no reports says what will appear', async ({ page, request }) => {
    await request.post(`${API}/__reset?data=empty`);
    await signInMobile(page, 'citizen@preview.test');
    await expect(page.getByRole('heading', { name: 'Be the first in Buea' })).toBeVisible();
  });
});

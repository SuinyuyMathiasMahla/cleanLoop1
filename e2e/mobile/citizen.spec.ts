import { API, test, expect } from '../fixtures';
import { signInMobile, takePhoto } from './helpers';

// citizen@preview.test (Ada Preview) has three reports: r-001 waiting, r-004 on site and
// r-005 cleaned. r-004 has one thank and one comment from Ben Sample.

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

  test('My reports loads the next page with See all', async ({ page }) => {
    // Force a page size of 2 (the app asks for 20) so the three seeded reports span two
    // pages and the "See all" request with `lastKey` is exercised.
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
    await page.getByRole('button', { name: 'See all' }).click();
    await next;
    await expect(third).toBeVisible();
    await expect(page.getByRole('button', { name: 'See all' })).toHaveCount(0);
  });

  test('creates a report with a photo', async ({ page }) => {
    await page.getByRole('button', { name: 'Report waste' }).first().click();
    await takePhoto(page);
    await expect(page.getByRole('heading', { name: 'What did you see?' })).toBeVisible();
    await page.getByRole('button', { name: /^Dumped waste/ }).click();
    await expect(page.getByRole('heading', { name: 'Ready to send?' })).toBeVisible();

    const upload = page.waitForRequest(
      (r) => r.method() === 'PUT' && r.url().includes('/__files/'),
    );
    const created = page.waitForResponse(
      (r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/reports',
    );
    await page.getByRole('button', { name: 'Send report' }).click();
    expect((await upload).headers()['content-type']).toMatch(/^image\//);
    const res = await created;
    expect(res.status()).toBeLessThan(300);
    const body = await res.json();
    expect(body.report.photoKey).toBeTruthy();

    await expect(page.getByRole('heading', { name: 'Sent.' })).toBeVisible();
    await page.getByRole('button', { name: 'Follow this report' }).click();
    await expect(page.getByRole('button', { name: 'See every step' })).toBeVisible();
    await expect(page.getByRole('img', { name: 'Dumped waste' })).toBeVisible();
  });

  test('thanks the crew and comments on a report', async ({ page }) => {
    await page.getByRole('tab', { name: 'Reports' }).click();
    await page.getByRole('button', { name: /^Checkpoint, along the stream/ }).click();
    // The heading names the crew lead (Chi Fieldlead) once a crew is on site
    await expect(page.getByRole('heading', { name: 'Chi is on site' })).toBeVisible();

    await page.getByRole('button', { name: 'Thank the crew, 1 thank' }).click();
    await expect(page.getByRole('button', { name: 'Thank the crew, 2 thanks' })).toBeVisible();

    await page.getByRole('button', { name: '1 comment' }).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet).toContainText('Same problem on the other side of the bridge.');
    await sheet.getByRole('textbox', { name: 'Write a comment' }).fill('Thank you, crew.');
    await sheet.getByRole('button', { name: 'Send' }).click();
    await expect(sheet).toContainText('Thank you, crew.');
    await expect(sheet).toContainText('Ada Preview');
  });
});

test.describe('citizen with no reports', () => {
  test('first sign-in explains the four steps and shows the city', async ({ page, request }) => {
    await request.post(`${API}/__reset?data=first-login`);
    await signInMobile(page, 'citizen@preview.test');
    await expect(page.getByRole('heading', { name: 'How a report travels' })).toBeVisible();
    await page.getByRole('button', { name: 'Step 3 of 4, On site' }).click();
    await expect(page.getByText('The crew has arrived and is cleaning up.')).toBeVisible();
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

import type { APIRequestContext, Page } from '@playwright/test';
import { API, expect, test } from '../fixtures';
import { APP, signInMobile, takePhoto } from './helpers';

// The browser stands at the geolocation in playwright.config.ts; a neighbour has already
// reported an overflowing bin a few steps away.
async function neighbourReports(request: APIRequestContext) {
  const res = await request.post(`${API}/reports/guest`, {
    data: {
      type: 'overflow_bin',
      lat: 4.1528,
      lng: 9.2906,
      address: 'Molyko, a few steps away',
    },
  });
  return (await res.json()).report as { reportId: string };
}

async function photographBin(page: Page) {
  await takePhoto(page);
  await page.getByRole('radio', { name: /^Overflowing bin/ }).click();
}

test.describe('a place already reported', () => {
  test('a citizen says "me too" without sending the photo, and follows it', async ({
    page,
    request,
  }) => {
    const site = await neighbourReports(request);
    const uploads: string[] = [];
    page.on('request', (r) => {
      if (r.method() === 'PUT') uploads.push(r.url());
    });
    await signInMobile(page, 'neighbour@preview.test');
    await page.getByRole('button', { name: 'Report waste' }).first().click();
    await photographBin(page);
    await expect(page.getByText('Already reported here')).toBeVisible();

    const created = page.waitForResponse(
      (r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/reports',
    );
    await page.getByRole('button', { name: 'Me too, follow it' }).click();
    const { report } = await (await created).json();
    expect(report.siteId).toBe(site.reportId);
    await expect(page.getByRole('heading', { name: 'Added.' })).toBeVisible();
    expect(uploads, 'no photo was sent').toEqual([]);

    await page.getByRole('button', { name: 'Follow this report' }).click();
    await expect(page.getByText('2 reports of this place', { exact: true })).toBeVisible();
  });

  test('someone who already reported the place is taken to their report', async ({
    page,
    context,
  }) => {
    // Beside r-003, which this citizen sent
    await context.setGeolocation({ latitude: 4.1751, longitude: 9.2391 });
    await signInMobile(page, 'neighbour@preview.test');
    await page.getByRole('button', { name: 'Report waste' }).first().click();
    await photographBin(page);
    await expect(page.getByText('You already reported this')).toBeVisible();
    await page.getByRole('button', { name: 'Open your report' }).click();
    await expect(page.getByText('3 reports of this place', { exact: true })).toBeVisible();
  });

  test('a guest sends their own photo and still gets a code for the place', async ({
    page,
    request,
  }) => {
    await neighbourReports(request);
    await page.goto(APP);
    await page.getByRole('button', { name: 'Report waste' }).first().click();
    await photographBin(page);
    await expect(page.getByRole('button', { name: 'Me too, follow it' })).toBeVisible();
    await page.getByRole('button', { name: 'Send report' }).click();
    await expect(page.getByRole('heading', { name: 'Added.' })).toBeVisible();
    await page.getByRole('button', { name: 'Check its status' }).click();
    await expect(page.getByText('2 reports of this place', { exact: true })).toBeVisible();
  });
});

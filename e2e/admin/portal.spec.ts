import { readFile } from 'node:fs/promises';
import { API, test, expect } from '../fixtures';
import { nav, signInAdmin } from './helpers';

// Admin portal flows. Counts below assume the preview seed (frontend/preview-server/seed.mjs):
// 7 reports (3 waiting, 1 crew assigned, 1 on site, 2 cleaned), 3 tasks and 3 crew members.
// If the seed changes, update these expectations with it.

test.describe('admin portal', () => {
  test.beforeEach(async ({ page }) => {
    await signInAdmin(page);
  });

  test('board shows the report counts for each step', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1, name: 'Today', exact: true })).toBeVisible();
    await expect(page.getByText('3 reports are waiting for a crew.')).toBeVisible();
    await expect(page.getByRole('link', { name: '1. Waiting 3' })).toBeVisible();
    await expect(page.getByRole('link', { name: '2. Crew assigned 1' })).toBeVisible();
    await expect(page.getByRole('link', { name: '3. On site 1' })).toBeVisible();
    await expect(page.getByRole('link', { name: '4. Cleaned 2' })).toBeVisible();
    await expect(page.getByText('2 of 7 reports are clean.')).toBeVisible();
  });

  test('reports list filters by step', async ({ page }) => {
    await nav(page, /^Reports/).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Reports' })).toBeVisible();
    const rows = page.getByRole('table').getByRole('rowgroup').nth(1).getByRole('row');
    await expect(rows).toHaveCount(7);

    const steps = page.getByRole('group', { name: 'Filter by step' });
    await steps.getByRole('button', { name: 'Waiting' }).click();
    await expect(rows).toHaveCount(3);
    await steps.getByRole('button', { name: 'Cleaned' }).click();
    await expect(rows).toHaveCount(2);
    await steps.getByRole('button', { name: 'All' }).click();
    await expect(rows).toHaveCount(7);
  });

  test('reports list filters by type and search', async ({ page }) => {
    await nav(page, /^Reports/).click();
    const rows = page.getByRole('table').getByRole('rowgroup').nth(1).getByRole('row');
    await expect(rows).toHaveCount(7);
    await page.getByRole('combobox', { name: 'Type' }).selectOption({ label: 'Illegal dumping' });
    await expect(rows).toHaveCount(3);
    await page.getByRole('combobox', { name: 'Type' }).selectOption({ label: 'All types' });

    await page.getByRole('searchbox', { name: 'Search place or code' }).fill('Soppo');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('Great Soppo roundabout');

    // The Board counts every report, whatever the Reports page is filtered to.
    await nav(page, 'Board').click();
    await expect(page.getByText('2 of 7 reports are clean.')).toBeVisible();
  });

  test('report details show every photo that was sent', async ({ page }) => {
    await nav(page, /^Reports/).click();
    const row = page.getByRole('row', { name: /#R-001/ });
    await row.getByRole('button', { name: 'Open report' }).click();
    const photo = page.getByRole('dialog').getByRole('img', { name: /^Photo of the report at/ });
    const first = await photo.getAttribute('src');
    await expect(page.getByRole('button', { name: /^Show photo \d of 3$/ })).toHaveCount(3);
    await page.getByRole('button', { name: 'Show photo 2 of 3' }).click();
    await expect(photo).not.toHaveAttribute('src', first!);
  });

  test('report details show the submitter and no raw coordinates', async ({ page }) => {
    await nav(page, /^Reports/).click();
    const row = page.getByRole('row', { name: /#R-001/ });
    await row.getByRole('button', { name: 'Open report' }).click();

    const dialog = page.getByRole('dialog', { name: 'Report #R-001' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('definition').filter({ hasText: 'Ada Preview' })).toBeVisible();
    await expect(dialog).toContainText('Molyko market, near the taxi park');
    // The seed stores `ward` as "lat,lng" (see #63). Raw coordinates must never be shown.
    await expect(dialog).not.toContainText(/-?\d+\.\d{3,},\s?-?\d+\.\d{3,}/);

    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toBeHidden();
  });

  test('reports are saved as a PDF or an Excel sheet, past the page on screen', async ({
    page,
  }) => {
    // Two reports to a page, so the export has to read on by itself
    await page.route('**/reports?*', (route) => {
      const url = new URL(route.request().url());
      url.searchParams.set('limit', '2');
      return route.continue({ url: url.toString() });
    });
    await nav(page, /^Reports/).click();
    const save = async (item: string) => {
      await page.getByRole('button', { name: 'Export' }).click();
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('menuitem', { name: item }).click(),
      ]);
      const file = await readFile(await download.path());
      return { name: download.suggestedFilename(), file };
    };

    const pdf = await save('PDF document');
    expect(pdf.name).toMatch(/^cleanloop-reports-\d{4}-\d{2}-\d{2}\.pdf$/);
    expect(pdf.file.subarray(0, 5).toString()).toBe('%PDF-');

    let read = 0;
    page.on('response', async (res) => {
      if (new URL(res.url()).pathname === '/reports') read += (await res.json()).reports.length;
    });
    const excel = await save('Excel sheet');
    expect(excel.name).toMatch(/\.xlsx$/);
    // An .xlsx file is a zip archive
    expect(excel.file.subarray(0, 2).toString()).toBe('PK');
    await expect.poll(() => read).toBe(7);
  });

  test('reports of one place are one row, and one of them can be separated', async ({ page }) => {
    await nav(page, /^Reports/).click();
    const row = page.getByRole('row').filter({ hasText: 'Great Soppo roundabout' });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('3 reports');
    await row.getByRole('button', { name: 'Open report' }).click();

    const dialog = page.getByRole('dialog');
    const others = dialog.getByRole('region', { name: 'Also reported here' });
    await expect(others.getByRole('listitem')).toHaveCount(2);
    await others
      .getByRole('listitem')
      .filter({ hasText: 'Rats around the bin' })
      .getByRole('button', { name: 'Separate' })
      .click();
    await expect(others.getByRole('listitem')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(row).toContainText('2 reports');
    await expect(page.getByRole('row').filter({ hasText: 'beside the pharmacy' })).toHaveCount(1);
  });

  test('an admin merges two reports of the same place', async ({ page, request }) => {
    const send = (address: string, lat: number) =>
      request.post(`${API}/reports/guest`, {
        data: { type: 'overflow_bin', lat, lng: 9.2985, address },
      });
    await send('Merge street, the first', 4.1611);
    await send('Merge street, the second', 4.162);

    await nav(page, /^Reports/).click();
    const rows = page.getByRole('row').filter({ hasText: 'Merge street' });
    await expect(rows).toHaveCount(2);
    await rows
      .filter({ hasText: 'the second' })
      .getByRole('button', { name: 'Open report' })
      .click();
    const near = page.getByRole('region', { name: 'Open reports close by' });
    await expect(near.getByText('100 m away')).toBeVisible();
    await near.getByRole('button', { name: 'Same place' }).click();
    await page.getByRole('button', { name: 'Merge reports' }).click();

    // The older one stays, and the dialog moves on to it
    const others = page.getByRole('region', { name: 'Also reported here' });
    await expect(others.getByRole('listitem')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText('the first');
    await expect(rows).toContainText('2 reports');
  });

  test('a cleaned report is reopened with a reason', async ({ page }) => {
    await nav(page, /^Reports/).click();
    const row = page.getByRole('row', { name: /Mile 17 motor park/ });
    await expect(page.getByRole('button', { name: 'Reopen report' })).toHaveCount(2);
    await row.getByRole('button', { name: 'Reopen report' }).click();

    const dialog = page.getByRole('dialog', { name: 'Reopen this report?' });
    const confirm = dialog.getByRole('button', { name: 'Reopen report' });
    await confirm.click();
    await expect(dialog.getByText('Give a reason for reopening this report')).toBeVisible();
    await dialog.getByRole('textbox', { name: 'Reason' }).fill('Half of it is still there');
    await confirm.click();
    await expect(dialog).toBeHidden();
    await expect(row).toContainText('Waiting');
    await expect(row.getByRole('button', { name: 'Reopen report' })).toHaveCount(0);
  });

  test('task status menu saves through PATCH /tasks/{id}/status and updates the counts', async ({
    page,
  }) => {
    await nav(page, 'Tasks').click();
    await expect(page.getByRole('heading', { level: 1, name: 'Tasks' })).toBeVisible();
    await expect(page.getByText('3 tasks', { exact: true })).toBeVisible();

    const row = page.getByRole('row', { name: /Great Soppo roundabout/ });
    const saved = page.waitForRequest(
      (r) => r.method() === 'PATCH' && /\/tasks\/t-001\/status$/.test(new URL(r.url()).pathname),
    );
    await row.getByRole('combobox', { name: 'Change status' }).selectOption({ label: 'On site' });
    const req = await saved;
    expect(req.postDataJSON()).toMatchObject({ status: 'in_progress' });
    expect((await req.response())?.status()).toBe(200);

    await expect(row.getByRole('combobox', { name: 'Change status' })).toHaveValue('in_progress');
    await expect(page.getByText('3 tasks', { exact: true })).toBeVisible();
    const main = page.getByRole('main');
    await expect(main.getByText(/^\s*Crew assigned\s*0\s*$/)).toBeVisible();
    await expect(main.getByText(/^\s*On site\s*2\s*$/)).toBeVisible();

    // Reload to prove the change was persisted, not just applied optimistically in the UI.
    await page.reload();
    await expect(
      page.getByRole('row', { name: /Great Soppo roundabout/ }).getByRole('combobox', {
        name: 'Change status',
      }),
    ).toHaveValue('in_progress');
  });

  test('crew page lists the sample crew', async ({ page }) => {
    await nav(page, /^Crew$/).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Crew' })).toBeVisible();
    await expect(page.getByText('3 crew members')).toBeVisible();
    const members = page.getByRole('main').getByRole('listitem');
    await expect(members).toHaveCount(3);
    for (const name of ['Chi Fieldlead', 'Dan Collector', 'Eve Sweeper']) {
      await expect(members.filter({ hasText: name })).toBeVisible();
    }
    await expect(members.filter({ hasText: 'Chi Fieldlead' })).toContainText('crew@preview.test');
  });

  test('an announcement is sent and listed', async ({ page }) => {
    await nav(page, 'Announcements').click();
    await expect(page.getByRole('heading', { level: 1, name: 'Announcements' })).toBeVisible();
    await page.getByRole('radio', { name: 'Crew' }).check();
    await page.getByRole('textbox', { name: 'Title' }).fill('No collection on Friday');
    await page.getByRole('textbox', { name: 'Message' }).fill('Trucks are in for service.');
    const sent = page.waitForResponse(
      (r) => r.request().method() === 'POST' && /\/notifications/.test(r.url()),
    );
    await page.getByRole('button', { name: 'Send announcement' }).click();
    expect((await sent).ok()).toBe(true);
    const list = page.getByRole('main').getByRole('listitem');
    await expect(list.filter({ hasText: 'No collection on Friday' }).first()).toBeVisible();
  });

  test('sign out returns to the sign-in page', async ({ page }) => {
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  });

  test('changes language and theme from their menus', async ({ page }) => {
    await page.getByRole('button', { name: 'Theme, Same as device' }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await page.getByRole('button', { name: 'Theme, Same as device' }).click();
    await page.getByRole('menuitemradio', { name: 'Dark' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.getByRole('button', { name: 'Language, English' }).click();
    await page.getByRole('menuitemradio', { name: 'Français' }).click();
    await expect(page.getByRole('button', { name: 'Langue, Français' })).toBeVisible();
  });
});

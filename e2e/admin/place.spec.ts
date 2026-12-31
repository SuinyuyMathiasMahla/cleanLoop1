import { API, test, expect } from '../fixtures';
import { nav, signInAdmin } from './helpers';

test('an admin puts a report that names only its area on the map', async ({ page, request }) => {
  await request.post(`${API}/reports/guest`, {
    data: {
      type: 'illegal_dumping',
      lat: 4.1591,
      lng: 9.2805,
      address: 'By the water tank, Molyko',
      locationPrecision: 'area',
    },
  });
  await signInAdmin(page);
  await nav(page, /^Reports/).click();
  const row = page.getByRole('row', { name: /By the water tank/ });
  await expect(row).toContainText('Area only');
  await row.getByRole('button', { name: 'Open report' }).click();
  await page.getByRole('button', { name: 'Place on the map' }).click();

  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Save the spot' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Move the pin');
  await dialog.locator('.leaflet-container').click({ position: { x: 120, y: 90 } });
  await dialog.getByRole('button', { name: 'Save the spot' }).click();
  // Placed, so a crew is on its way like for any other report
  await expect(dialog.getByText('Crew assigned')).toBeVisible();
  await expect(dialog.getByText('Only the area is known')).toHaveCount(0);
});

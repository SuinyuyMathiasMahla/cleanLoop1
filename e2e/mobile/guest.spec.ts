import { test, expect } from '../fixtures';
import { APP, takePhoto } from './helpers';

test.describe('guest', () => {
  test('reports without an account, then checks the status with the code', async ({ page }) => {
    await page.goto(APP);
    await page.getByRole('button', { name: 'Report waste' }).first().click();
    await takePhoto(page);
    await page.getByRole('radio', { name: /^Overflowing bin/ }).click();
    await page.getByRole('button', { name: 'Let the crew call you' }).click();
    await page.getByRole('textbox', { name: 'Your name' }).fill('Test Guest');

    const created = page.waitForResponse(
      (r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/reports/guest',
    );
    await page.getByRole('button', { name: 'Send report' }).click();
    expect((await created).status()).toBeLessThan(300);
    await expect(page.getByRole('heading', { name: 'Sent.' })).toBeVisible();
    // Six-character tracking code from an alphabet without look-alikes (no I, L, O, S, 0, 1, 5)
    const code = (
      await page
        .getByText(/^[A-HJKMNP-RT-Z2-46-9]{6}$/)
        .first()
        .textContent()
    )?.trim();
    expect(code, 'report code shown after sending').toBeTruthy();

    // Start a fresh visit and look the report up by code, as a guest would days later.
    await page.goto(APP);
    // The phone remembers it too
    await expect(page.getByText('Your reports on this phone')).toBeVisible();
    await page.getByRole('button', { name: 'Check a report' }).click();
    await page.getByRole('textbox', { name: 'Report code' }).fill(code!);
    await page.getByRole('button', { name: 'Check status' }).click();
    await expect(page.getByText(/Step [1-4] of 4/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Check another report' })).toBeVisible();
  });

  test('an unknown code is not found', async ({ page }) => {
    await page.goto(APP);
    await page.getByRole('button', { name: 'Check a report' }).click();
    await page.getByRole('textbox', { name: 'Report code' }).fill('r-does-not-exist');
    await page.getByRole('button', { name: 'Check status' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByText(/Step [1-4] of 4/)).toHaveCount(0);
  });

  test('changes language and theme from their menus', async ({ page }) => {
    await page.goto(APP);
    await page.getByRole('button', { name: 'Language, English' }).click();
    await page.getByRole('radio', { name: 'Français' }).click();
    await expect(page.getByRole('button', { name: 'Se connecter' })).toBeVisible();
    await page.getByRole('button', { name: 'Thème, Comme le téléphone' }).click();
    await page.getByRole('radio', { name: 'Sombre' }).click();
    await expect(page.getByRole('radio')).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Thème, Sombre' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Langue, Français' })).toBeVisible();
  });
});

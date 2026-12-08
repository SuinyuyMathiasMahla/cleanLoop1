import type { Page } from '@playwright/test';
import { expect } from '../fixtures';

export const APP = 'http://localhost:8090';

/** Signs in to the mobile app (web build) with a sample account; any password works. */
export async function signInMobile(page: Page, email: string) {
  await page.goto(APP);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill('preview-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('tablist')).toBeVisible();
}

/**
 * Takes a photo with the live camera. Chromium plays e2e/fixtures/waste-photo.y4m as the
 * camera, and the shutter does nothing until the stream has a frame, so wait for it.
 */
export async function takePhoto(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() =>
        [...document.querySelectorAll('video')].some((v) => v.readyState >= 2 && v.videoWidth > 0),
      ),
    )
    .toBe(true);
  await page.getByRole('button', { name: 'Take photo' }).click();
}

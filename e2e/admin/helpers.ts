import type { Page } from '@playwright/test';
import { expect } from '../fixtures';

export const PORTAL = 'http://localhost:3100';

/** Signs in to the admin portal as the sample admin (any password works in preview). */
export async function signInAdmin(page: Page) {
  await page.goto(PORTAL);
  await page.getByRole('textbox', { name: 'Email address' }).fill('admin@preview.test');
  await page.getByRole('textbox', { name: 'Password' }).fill('preview-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('navigation', { name: 'Main menu' })).toBeVisible();
}

/** Returns a link in the portal's side navigation, scoped so page content cannot match. */
export function nav(page: Page, name: string | RegExp) {
  return page.getByRole('navigation', { name: 'Main menu' }).getByRole('link', { name });
}

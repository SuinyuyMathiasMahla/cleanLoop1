import { test, expect } from '../fixtures';
import { signInMobile, takePhoto } from './helpers';

// crew2@preview.test (Dan Collector) leads t-001, assigned, with no companions.

test.describe('crew', () => {
  test.beforeEach(async ({ page }) => {
    await signInMobile(page, 'crew2@preview.test');
  });

  test('sees their tasks', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'One task waits for you.' })).toBeVisible();
    await page.getByRole('tab', { name: 'Tasks' }).click();
    await expect(page.getByRole('heading', { name: 'Your tasks' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'To do 1' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Clean overflowing bin, To do' })).toBeVisible();
  });

  test('starts a task and completes it with an evidence photo', async ({ page }) => {
    await page.getByRole('tab', { name: 'Tasks' }).click();
    await page.getByRole('button', { name: 'Clean overflowing bin, To do' }).click();
    await expect(page.getByRole('heading', { name: 'Clean overflowing bin' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Finish task' })).toBeDisabled();

    const started = page.waitForRequest(
      (r) => r.method() === 'PATCH' && /\/tasks\/t-001\/status$/.test(r.url()),
    );
    await page.getByRole('button', { name: 'Start task' }).click();
    expect((await started).postDataJSON()).toMatchObject({ status: 'in_progress' });
    await expect(page.getByRole('button', { name: 'Start task' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Add a photo' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await takePhoto(page);
    await expect(page.getByText('1 photo')).toBeVisible();

    const done = page.waitForRequest(
      (r) => r.method() === 'PATCH' && /\/tasks\/t-001\/status$/.test(r.url()),
    );
    await page.getByRole('button', { name: 'Finish task' }).click();
    const req = await done;
    expect(req.postDataJSON()).toMatchObject({ status: 'completed' });
    expect(req.postDataJSON().evidencePhotoKeys).toHaveLength(1);
    expect((await req.response())?.status()).toBe(200);
  });
});

import { test, expect } from '../fixtures';
import { MOBILE_SCREENS } from '../../frontend/preview-server/screens.mjs';
import { appliesTo, captureViewports, scenarios } from './capture';

const APP = 'http://localhost:8090';

for (const scenario of scenarios()) {
  test.describe(`mobile app, ${scenario} data`, () => {
    for (const screen of MOBILE_SCREENS) {
      if (!appliesTo(screen, scenario)) continue;

      test(screen.title, async ({ page }, testInfo) => {
        // The preview entry route loads the scenario, signs in and opens the screen,
        // the same link the phone helper sends to Expo Go (app/preview.tsx).
        const params = new URLSearchParams({ scenario, as: screen.as, to: screen.to });
        await page.goto(`${APP}/preview?${params}`);
        await expect(page).not.toHaveURL(/\/preview\b/, { timeout: 30_000 });
        await page.waitForLoadState('networkidle');
        await captureViewports(page, testInfo, { app: 'mobile', scenario, screen });
      });
    }
  });
}

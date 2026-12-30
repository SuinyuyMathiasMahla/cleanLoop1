import { test, API } from '../fixtures';
import { PORTAL, signInAdmin } from '../admin/helpers';
import { ADMIN_SCREENS } from '../../frontend/preview-server/screens.mjs';
import { appliesTo, captureViewports, scenarios } from './capture';

for (const scenario of scenarios()) {
  test.describe(`admin portal, ${scenario} data`, () => {
    for (const screen of ADMIN_SCREENS) {
      if (!appliesTo(screen, scenario)) continue;

      test(screen.title, async ({ page, request }, testInfo) => {
        await request.post(`${API}/__reset?data=${scenario}`);
        if (screen.as) await signInAdmin(page);
        await page.goto(`${PORTAL}${screen.to}`);
        await page.waitForLoadState('networkidle');
        await captureViewports(page, testInfo, { app: 'admin', scenario, screen });
      });
    }
  });
}

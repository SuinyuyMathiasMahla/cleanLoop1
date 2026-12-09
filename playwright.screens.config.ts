import { defineConfig } from '@playwright/test';
import regression from './playwright.config';

// Screen capture for design review: photographs every screen in
// frontend/preview-server/screens.mjs at every review viewport, for each scenario, and
// builds a gallery at e2e/.screens/index.html. It also flags pages that scroll sideways.
//
//   pnpm screens                                     sample and empty data, all viewports
//   $env:SCREENS_SCENARIOS='busy,overdue'; pnpm screens
//   $env:SCREENS_VIEWPORTS='pixel-7,laptop'; pnpm screens
//   pnpm screens --project=mobile                    mobile app only
//
// Not part of the regression pipeline: it records how screens look, it does not judge them.

export default defineConfig({
  ...regression,
  testDir: './e2e/screens',
  testMatch: '*.screens.ts',
  retries: 0,
  timeout: 10 * 60_000,
  globalSetup: './e2e/global-setup.ts',
  globalTeardown: './e2e/screens/gallery.ts',
  outputDir: './e2e/.screens/.results',
  reporter: [['list']],
  use: { ...regression.use, trace: 'off', video: 'off', screenshot: 'off' },
  projects: [
    { name: 'admin', testMatch: 'admin.screens.ts' },
    { name: 'mobile', testMatch: 'mobile.screens.ts' },
  ],
});

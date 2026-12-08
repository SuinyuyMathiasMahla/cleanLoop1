import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';

// Regression suite: the admin portal and the mobile app (web build) running against the
// preview stand-in (frontend/preview-server), so every test sees the fictional sample
// data and nothing reaches AWS. See e2e/README.md.

const CI = !!process.env.CI;
const WEB = 'http://localhost:3100';
const MOBILE = 'http://localhost:8090';

// Chromium's fake camera plays this clip, so the apps' live camera takes a real photo.
const fakeCamera = path.resolve(__dirname, 'e2e/fixtures/waste-photo.y4m');
const chromiumArgs = [
  '--use-fake-ui-for-media-stream',
  '--use-fake-device-for-media-stream',
  `--use-file-for-fake-video-capture=${fakeCamera}`,
];

export default defineConfig({
  testDir: './e2e',
  // The stand-in keeps its data in one process, so tests run one at a time and reset it.
  fullyParallel: false,
  workers: 1,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  globalSetup: './e2e/global-setup.ts',
  // Traces, screenshots and videos of failed tests, and the HTML report (both ignored by git)
  outputDir: './e2e/.results',
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: './e2e/.report' }],
    ...(CI ? ([['github']] as const) : []),
  ],
  use: {
    locale: 'en-US',
    timezoneId: 'Africa/Douala',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    navigationTimeout: 60_000,
    actionTimeout: 15_000,
    permissions: ['camera', 'geolocation'],
    // Molyko, Buea: within reach of the sample crews, so automatic assignment runs
    geolocation: { latitude: 4.1527, longitude: 9.2906 },
    launchOptions: { args: chromiumArgs },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } },
    },
    {
      name: 'pixel-7',
      testDir: './e2e/mobile',
      use: {
        ...devices['Pixel 7'],
        viewport: { width: 412, height: 915 },
      },
    },
  ],
  // Each launcher starts the stand-in on 4010, or reuses it when the other got there first.
  webServer: [
    {
      command: 'node frontend/preview-server/start.mjs web',
      url: WEB,
      reuseExistingServer: !CI,
      timeout: 120_000,
    },
    {
      command: 'node frontend/preview-server/start.mjs mobile',
      url: MOBILE,
      reuseExistingServer: !CI,
      timeout: 300_000,
      env: { CI: '1' },
    },
  ],
});

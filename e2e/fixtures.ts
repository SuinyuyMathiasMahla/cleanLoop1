import { test as base, expect } from '@playwright/test';

export const API = 'http://127.0.0.1:4010';

// Every test starts from the sample data, whatever scenario was loaded last, and no
// request leaves this machine.
export const test = base.extend<{ fresh: void; city: string }>({
  // The city chosen on an earlier launch; empty for a new install
  city: ['buea', { option: true }],
  fresh: [
    async ({ request, context, city }, use) => {
      await request.post(`${API}/__reset?data=sample`);
      await context.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
      // Once per browser, so a city chosen in the test is kept
      await context.addInitScript((id) => {
        if (id && !localStorage.getItem('cl-city')) localStorage.setItem('cl-city', id);
      }, city);
      await use();
    },
    { auto: true },
  ],
});
export { expect };

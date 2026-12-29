import { test as base, expect } from '@playwright/test';

export const API = 'http://127.0.0.1:4010';

// Every test starts from the sample data, whatever scenario was loaded last, and no
// request leaves this machine.
export const test = base.extend<{ fresh: void }>({
  fresh: [
    async ({ request, context }, use) => {
      await request.post(`${API}/__reset?data=sample`);
      await context.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
      await use();
    },
    { auto: true },
  ],
});
export { expect };

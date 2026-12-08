import { test as base, expect } from '@playwright/test';

export const API = 'http://127.0.0.1:4010';

// Every test starts from the seed data, and no request leaves this machine.
export const test = base.extend<{ fresh: void }>({
  fresh: [
    async ({ request, context }, use) => {
      await request.post(`${API}/__reset`);
      await context.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
      await use();
    },
    { auto: true },
  ],
});
export { expect };

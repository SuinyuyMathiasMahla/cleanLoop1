/* global fetch, URL */
// Smoke: the mobile app's web export builds and its index loads.
// Uses frontend/mobile/dist when an export is already there (CI exports it first),
// otherwise runs `expo export --platform web` with preview settings.

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { ROOT, previewEnv, runPnpm, serveStatic } from './support.mjs';

const MOBILE = path.join(ROOT, 'frontend', 'mobile');
const DIST = path.join(MOBILE, 'dist');

let site;
before(async () => {
  if (!existsSync(path.join(DIST, 'index.html'))) {
    await runPnpm(MOBILE, ['exec', 'expo', 'export', '--platform', 'web'], {
      ...previewEnv(),
      CI: '1',
    });
  }
  site = await serveStatic(DIST);
});
after(() => site?.stop());

test('the web export index loads with its bundle', async () => {
  const res = await fetch(`${site.base}/`);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /<div id="root">/);
  const scripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(scripts.length > 0, 'the index loads a script bundle');
  for (const src of scripts) {
    const js = await fetch(new URL(src, site.base));
    assert.equal(js.status, 200, src);
    assert.ok((await js.text()).length > 1000, `${src} is a real bundle`);
  }
});

/* global fetch, URL */
// Smoke: the admin portal production build is served and / returns the app shell.
// Uses frontend/web/dist when a build is already there (CI builds it first), otherwise
// builds it with preview settings, so no real API address is baked in.

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { ROOT, previewEnv, runPnpm, serveStatic } from './support.mjs';

const WEB = path.join(ROOT, 'frontend', 'web');
const DIST = path.join(WEB, 'dist');

let site;
before(async () => {
  if (!existsSync(path.join(DIST, 'index.html'))) {
    await runPnpm(WEB, ['build'], previewEnv());
  }
  site = await serveStatic(DIST);
});
after(() => site?.stop());

test('/ returns the admin portal shell', async () => {
  const res = await fetch(`${site.base}/`);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /<div id="root"><\/div>/);
  const scripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(scripts.length > 0, 'the shell loads a script bundle');
  for (const src of scripts) {
    const js = await fetch(new URL(src, site.base));
    assert.equal(js.status, 200, src);
    assert.ok((await js.text()).length > 1000, `${src} is a real bundle`);
  }
});

test('a client-side route also returns the shell', async () => {
  const res = await fetch(`${site.base}/reports`);
  assert.equal(res.status, 200);
  assert.match(await res.text(), /<div id="root"><\/div>/);
});

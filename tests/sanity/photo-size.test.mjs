// Sanity: the size a photo is made before it is uploaded.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resizeFor } from '../../frontend/mobile/src/utils/photoSize.ts';

test('a photo is made to fit its longer side, and never larger', () => {
  assert.deepEqual(resizeFor({ width: 4032, height: 3024 }, 1600), { width: 1600 });
  assert.deepEqual(resizeFor({ width: 3024, height: 4032 }, 1600), { height: 1600 });
  assert.deepEqual(resizeFor({ width: 2000, height: 2000 }, 1600), { width: 1600 });
  assert.equal(resizeFor({ width: 1600, height: 1200 }, 1600), null);
  assert.equal(resizeFor({ width: 240, height: 180 }, 1600), null);
});

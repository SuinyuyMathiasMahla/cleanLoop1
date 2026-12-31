// Sanity: which issues a merged pull request closes (.github/workflows/issues.yml).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { closingIssues } from '../../.github/scripts/linked-issues.mjs';

test("GitHub's closing words count, in any case", () => {
  assert.deepEqual(
    closingIssues('fix(web): a list (#7)', 'Closes #40\nfixes: #41, RESOLVED #42'),
    [40, 41, 42],
  );
});

test('one closing word can name several issues, each counted once', () => {
  assert.deepEqual(closingIssues('Closes #1, #2 and #3. Closes #2.'), [1, 2, 3]);
});

test('work that is only related to an issue leaves it open', () => {
  assert.deepEqual(closingIssues('Part of #43', 'for #89, see #12, discloses #5, prefixes #6'), []);
});

test('examples in code and hidden comments close nothing', () => {
  assert.deepEqual(
    closingIssues('Write `Closes #1`.\n```\nCloses #2\n```\n<!-- Closes #3 -->'),
    [],
  );
});

test('a pull request without a description closes nothing', () => {
  assert.deepEqual(closingIssues('chore: tidy', null, undefined), []);
});

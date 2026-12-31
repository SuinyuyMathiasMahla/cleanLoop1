// The issues a pull request finishes, read from its title and description. GitHub acts on
// closing words only for the default branch; issues.yml uses this for `development`.
// Prints the numbers separated by spaces. Reads PR_TITLE and PR_BODY from the environment.

import { argv, env, stdout } from 'node:process';
import { pathToFileURL } from 'node:url';

/** GitHub's own closing words. "Part of #12" and "for #12" are left alone on purpose. */
const CLOSING =
  /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\s+((?:#\d+(?:\s*(?:,|and|&)\s*)?)+)/gi;

/** Code and hidden comments show examples, they do not close anything. */
const withoutExamples = (text) =>
  text
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`\n]*`/g, ' ');

export function closingIssues(...texts) {
  const found = new Set();
  for (const text of texts) {
    for (const [, list] of withoutExamples(text ?? '').matchAll(CLOSING)) {
      for (const [, number] of list.matchAll(/#(\d+)/g)) found.add(Number(number));
    }
  }
  return [...found];
}

if (argv[1] && import.meta.url === pathToFileURL(argv[1]).href) {
  stdout.write(closingIssues(env.PR_TITLE, env.PR_BODY).join(' '));
}

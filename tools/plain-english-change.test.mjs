// The plain-English change stays a design: the runner lands a commit, not a sentence.
// Run: node --test tools/plain-english-change.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const text = readFileSync(resolve(root, 'docs/design/plain-english-change.md'), 'utf8');

test('the design names the runner\'s real input and does not pretend a sentence can land', () => {
  assert.match(text, /cr\/<seat>\/<slug>/);
  assert.match(text, /review-pr\.mjs --gate/);
  assert.match(text, /does not read a sentence and invent a diff/);
  assert.match(text, /No new endpoint/);
});

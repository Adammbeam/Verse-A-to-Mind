import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const page = fs.readFileSync(path.join(root, 'void-live-deploy/podcasts/index.html'), 'utf8');

test('podcasts page has Discover Opportunities section', () => {
  assert.match(page, /Discover Opportunities/);
  assert.match(page, /id="oppPane"/);
  assert.match(page, /id="oppH"/);
  assert.match(page, /discover/i);
  assert.match(page, /opportunit/i);
});

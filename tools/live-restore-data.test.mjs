// Live copies of db-toolbox.js, r2-files.js, and prompt-guard.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isReadOnlySql } from '../void-live-deploy/lib/db-toolbox.js';
import { safeKey } from '../void-live-deploy/lib/r2-files.js';
import { scrubPrompt } from '../void-live-deploy/lib/prompt-guard.js';

test('live database toolbox, file keys, and prompt scrub', () => {
  assert.equal(isReadOnlySql('SELECT 1'), true);
  assert.equal(isReadOnlySql('DELETE FROM t'), false);
  assert.equal(safeKey('notes', 'a/b.txt'), 'verse-files/notes/a/b.txt');
  assert.throws(() => safeKey('notes', '../x'), /invalid file key/);
  const hidden = 'ghp_' + 'a'.repeat(20);
  const scrubbed = scrubPrompt('token ' + hidden);
  assert.equal(scrubbed.redacted, true);
  assert.ok(!scrubbed.text.includes(hidden));
});

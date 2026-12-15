import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('studio-play.js declares named before use', () => {
  const src = readFileSync('void-live-deploy/lib/studio-play.js', 'utf8');
  const declIdx = src.indexOf("const named =");
  const useIdx = src.indexOf("if (!named && shouldWait");
  assert.ok(declIdx >= 0 && useIdx >= 0, 'both present');
  assert.ok(declIdx < useIdx, 'named declared before use (TDZ fix)');
});

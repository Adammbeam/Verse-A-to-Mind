import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('Comet Chase exposes window.cometChase.state and controls', () => {
  const src = readFileSync('void-live-deploy/games/comet-chase/app.js', 'utf8');
  assert.match(src, /window\.cometChase\s*=/);
  assert.match(src, /get state\(\)/);
  assert.match(src, /newGame/);
  assert.match(src, /step\(/);
  assert.match(src, /input:/);
});

test('Comet Chase has level config', () => {
  const src = readFileSync('void-live-deploy/games/comet-chase/app.js', 'utf8');
  assert.match(src, /level/i);
});

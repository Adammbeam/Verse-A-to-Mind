import { test } from 'node:test';
import assert from 'node:assert/strict';
import { thinkingLine, create } from '../void-live-deploy/skills/chess-rules.js';

test('thinkingLine shows depth, positions, and leaning move while Verse thinks', () => {
  const s = create();
  const line = thinkingLine({ depth: 3, nodes: 12345, best: { from: 12, to: 28, piece: 'P', promo: null } }, s);
  assert.match(line, /^Verse is thinking/);
  assert.match(line, /3 moves deep/);
  assert.match(line, /12,345 positions/);
  assert.match(line, /leaning e4/);
});

test('thinkingLine falls back to plain thinking when no best info yet', () => {
  const s = create();
  assert.equal(thinkingLine(null, s), 'Verse is thinking…');
  assert.equal(thinkingLine({}, s), 'Verse is thinking…');
});

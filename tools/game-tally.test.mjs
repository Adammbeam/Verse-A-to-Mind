import test from 'node:test';
import assert from 'node:assert/strict';
import { noteWin, tallyLine } from '../void-live-deploy/lib/game-tally.js';
import { tileFill } from '../void-live-deploy/games/merge-void/color.js';

test('a win builds a streak and a loss clears it', () => {
  let t = noteWin(null, 'you');
  t = noteWin(t, 'you');
  assert.equal(tallyLine(t), 'You 2 · Verse 0 · streak 2');
  t = noteWin(t, 'verse');
  assert.equal(t.streak, 0);
  assert.equal(t.verse, 1);
  assert.equal(noteWin(t, 'tie').you, 2);
});

test('every merge tile value has its own colour', () => {
  const values = [2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048];
  const colors = values.map(tileFill);
  assert.notEqual(colors[0], colors[1]);
  assert.equal(new Set(colors).size, colors.length);
});

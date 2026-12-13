// Full-screen Null Sweep, Verse Pong and Dim the Verse: the counter, the rally, and the best line.
import test from 'node:test';
import assert from 'node:assert/strict';
import { clearedCount } from '../void-live-deploy/games/null-sweep/count.js';
import { aiY, catchY } from '../void-live-deploy/games/pong/ai.js';
import { bestText } from '../void-live-deploy/games/dim-void/best.js';

test('Cleared counts the safe cells that are open, including a flood of them', () => {
  const grid = [
    [{ open: true, mine: false }, { open: true, mine: false }, { open: false, mine: true }],
    [{ open: true, mine: false }, { open: false, mine: false }, { open: false, mine: false }],
  ];
  assert.equal(clearedCount(grid), 3);
  assert.equal(clearedCount([]), 0);
});

test('Verse moves onto a ball that is coming straight across', () => {
  let ey = 8;
  const ball = { x: 20, y: 90, vx: 2.2, vy: 0 };
  for (let i = 0; i < 200 && ball.x < 304; i++) {
    ey = aiY(ey, ball, 180, 0);
    ball.x += ball.vx;
    ball.y += ball.vy;
  }
  assert.ok(ball.y + 4 >= ey - 1 && ball.y + 4 <= ey + 21, 'paddle ' + ey + ' ball ' + ball.y);
  const bounced = catchY(40, 10, 2.2, -1.5, 180);
  assert.ok(bounced >= 4 && bounced <= 176);
});

test('a best that was just saved is still on the line after the level moves on', () => {
  assert.equal(bestText(null, 1), 'Best —');
  assert.equal(bestText({ 1: 4 }, 1), 'Best 4');
  assert.equal(bestText({ 1: 4 }, 2), 'Best 4 on level 1');
});

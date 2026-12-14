// Verse Pong: the rules of every mode, checked (the originals are named in docs/MAP.md's Verse Pong line).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, MODES, PHYS, W, H } from '../void-live-deploy/lib/pong/engine.js';
const run = (g, sec, each) => { for (let i = 0; i < Math.round(sec * 60) && g.state.phase === 'play'; i++) { if (each) each(g.state); g.tick(1 / 60); } };
const live = (g) => { g.state.serveT = 0; g.tick(1 / 60); return g.state.ball; };

test('every mode is a full match: a player who stands still loses to Verse', () => {
  for (const mode of Object.keys(MODES)) { const g = createMatch({ mode, seed: 5 }); run(g, 600, (s) => g.setTarget(0, 60, 20));
    assert.equal(g.state.phase, 'over', mode + ' ended'); assert.equal(g.state.winner, 1, mode + ': Verse won'); }
});

test('Classic: where the ball meets the paddle sets the angle, rallies speed it up, and a moving paddle adds curve', () => {
  const g = createMatch({ p2: 'human' }), s = g.state, b = live(g), p = s.pads[0];
  Object.assign(b, { x: 58, y: p.y - 30, vx: -PHYS.base, vy: 0, spin: 0 }); p.vy = 0; g.tick(1 / 60);
  assert.ok(b.vx > 0 && b.vy < -50, 'hit near the top goes up'); assert.equal(s.rally, 1);
  const before = b.vx; s.rally = 10; const x0 = b.x; g.tick(1 / 60); assert.ok(b.x - x0 > before / 60 * 1.4, 'faster after a long rally');
  const h = createMatch({ p2: 'human' }), t = h.state, c = live(h), q = t.pads[0]; t.targets[0].y = 0; Object.assign(c, { x: 58, y: q.y, vx: -PHYS.base, vy: 0 }); h.tick(1 / 60);
  assert.ok(c.spin < 0, 'a paddle moving up puts curve on the ball'); const vy = c.vy; h.tick(1 / 60); assert.ok(c.vy < vy, 'and the ball bends');
});

test('Doubles has two paddles a side; Hockey bounces off the end boards but scores through the goal mouth', () => {
  assert.equal(createMatch({ mode: 'doubles' }).state.pads.length, 4);
  const g = createMatch({ mode: 'hockey', p2: 'human' }), s = g.state, b = live(g); s.pads.forEach((p) => { p.y = 40; p.h = 10; }); s.targets.forEach((t) => (t.y = 0));
  Object.assign(b, { x: 760, y: 60, vx: 400, vy: 0, spin: 0 }); run(g, 0.2); assert.ok(b.vx < 0, 'boards outside the mouth bounce it back'); assert.deepEqual(s.score, [0, 0]);
  Object.assign(b, { x: 760, y: H / 2, vx: 400, vy: 0 }); run(g, 0.3); assert.deepEqual(s.score, [1, 0], 'through the mouth is a goal');
});

test('Squash: both players face one wall and must take turns', () => {
  const g = createMatch({ mode: 'squash', p2: 'human' }), s = g.state, b = live(g); assert.equal(s.turn, 0);
  const me = s.pads[0], you = s.pads[1]; you.y = me.y = H / 2; Object.assign(b, { x: me.x + 40, y: H / 2, vx: -PHYS.base, vy: 0 }); s.targets.forEach((t) => (t.y = H / 2));
  run(g, 0.3); assert.equal(s.turn, 1, 'after my hit it is the other player'); assert.ok(b.vx > 0);
  Object.assign(b, { x: 300, y: H / 2, vx: -PHYS.base, vy: 0 }); s.turn = 1; you.y = 20; s.targets[1].y = 0; run(g, 1.5);
  assert.deepEqual(s.score, [1, 0], 'the ball passes my paddle on their turn, and they lose the point');
});

test('Tennis: every hit clears the net and lands in the far court; two bounces lose the point', () => {
  for (let x = 40; x < 380; x += 30) for (let y = 200; y < 390; y += 30) {
    const g = createMatch({ mode: 'tennis', p2: 'human' }), s = g.state, b = live(g), p = s.pads[0]; Object.assign(p, { x, y, vx: 0, vy: 0 }); s.targets[0] = { x, y }; s.targets[1] = { x: 790, y: 200 };
    Object.assign(b, { x: x + 10, y, vx: -50, vy: 0, last: 1, side: 0, bounces: 0, inArea: true }); g.tick(1 / 60); assert.equal(b.last, 0, 'hit from ' + x + ',' + y);
    let landed = null; for (let i = 0; i < 300 && landed === null; i++) { const n = s.events.length; g.tick(1 / 60); const e = s.events.slice(n).find((q) => q.type === 'bounce' || q.type === 'net'); if (e) landed = e; }
    assert.ok(landed && landed.type === 'bounce' && landed.x > PHYS.netX && landed.x < W, 'cleared the net and landed in from ' + x + ',' + y);
  }
  const g = createMatch({ mode: 'tennis', p2: 'human' }), s = g.state, b = live(g); s.targets[1] = { x: 790, y: 200 }; Object.assign(b, { x: 600, y: 300, vx: 0, vy: 0, last: 0, side: 1, bounces: 0, inArea: false }); run(g, 3);
  assert.deepEqual(s.score, [1, 0], 'the ball bounced twice on their side');
});

test('Tennis needs a two-point lead; the longest rally is kept', () => {
  const g = createMatch({ mode: 'tennis', p2: 'human' }), s = g.state; s.score = [3, 3]; s.ball.live = true; s.rally = 6;
  Object.assign(s.ball, { x: 600, y: 300, vx: 0, vy: 0, last: 0, side: 1, bounces: 0 }); s.targets[1] = { x: 790, y: 200 }; run(g, 3); assert.equal(s.phase, 'play', '4-3 is not a win');
  assert.ok(s.longest >= 6);
});

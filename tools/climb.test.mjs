// Verse Climb: the rules, checked (the platform family it answers is in docs/MAP.md's Verse Climb line).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRun, MODES, W, yOn, dailySeed } from '../void-live-deploy/lib/climb/engine.js';
const run = (g, sec) => { for (let i = 0; i < Math.round(sec * 60); i++) g.tick(1 / 60); };

test('the Treehouse: one whole ladder joins every branch to the next, and the kitten waits on the top deck', () => {
  const g = createRun({ mode: 'tower', seed: 3 }), s = g.state;
  for (let k = 0; k < 5; k++) { const lo = s.plats[k], hi = s.plats[k + 1];
    assert.ok(s.ladders.some((l) => !l.broken && Math.abs(l.bot - yOn(lo, l.x)) < 1 && Math.abs(l.top - yOn(hi, l.x)) < 1), 'branch ' + k + ' has a whole ladder up'); }
  assert.ok(s.items.some((i) => i.kind === 'friend' && i.y === 84));
});

test('climbing, jumping and gravity: up on a ladder climbs, a jump lands back on the branch', () => {
  const g = createRun({ mode: 'tower', seed: 3 }), s = g.state; s.spawn = 99; const l = s.ladders.find((l) => !l.broken && l.bot === 590);
  s.me.x = l.x; s.me.y = 590; g.press('up'); run(g, 0.5); assert.ok(s.me.climb && s.me.y < 590, 'climbing'); g.release('up');
  const h = createRun({ mode: 'dojo', seed: 1 }), t = h.state; t.spawn = 99; assert.ok(h.jump()); run(h, 0.1); assert.ok(t.me.y < 540); run(h, 1); assert.equal(t.me.y, 540); assert.ok(t.me.on);
});

test('a rolling log knocks you down, the mallet smashes it, and reaching the kitten clears the stage', () => {
  const g = createRun({ mode: 'tower', seed: 1 }), s = g.state; s.spawn = 99; s.me.safe = 0; s.foes = [{ kind: 'log', x: s.me.x + 30, y: 590, vx: -1, on: 0, r: 11, spin: 0 }]; run(g, 0.4);
  assert.ok(s.events.some((e) => e.type === 'down' && e.why === 'log'));
  const h = createRun({ mode: 'tower', seed: 1 }), t = h.state; t.spawn = 99; t.me.safe = 0; t.me.hammer = 5; t.foes = [{ kind: 'log', x: t.me.x + 30, y: 590, vx: -1, on: 0, r: 11, spin: 0 }]; run(h, 0.4);
  assert.equal(t.stats.smashed, 1);
  const c = createRun({ mode: 'tower', seed: 1 }), u = c.state; u.me.x = 250; u.me.y = 84; run(c, 0.05); assert.equal(u.stats.clears, 1);
});

test('the Jungle: a pit is deadly, the vine carries you over, treasure scores, and eight rooms clear it', () => {
  const g = createRun({ mode: 'jungle', seed: 2 }), s = g.state; s.me.safe = 0; s.plats = []; run(g, 1); assert.ok(s.events.some((e) => e.type === 'down' && e.why === 'fall'));
  const h = createRun({ mode: 'jungle', seed: 2 }), t = h.state; t.items = [{ kind: 'gem', x: t.me.x, y: t.me.y - 20 }]; run(h, 0.05); assert.equal(t.stats.treasure, 1); assert.ok(t.score >= 4000);
  const v = createRun({ mode: 'jungle', seed: 2 }), u = v.state; u.vine = { px: 240, py: 300, len: 190, a: 0.9, t: 0 }; u.me.on = false; u.me.x = 240; u.me.y = 520; u.me.vy = 0; run(v, 0.05); assert.ok(u.me.swing, 'caught the vine');
  const c = createRun({ mode: 'jungle', seed: 2 }), w = c.state; for (let r = 0; r < 8; r++) { w.foes = []; w.plats = [{ x1: -20, y1: 540, x2: W + 20, y2: 540 }]; w.me.x = W - 10; w.me.y = 540; w.me.on = true; run(c, 0.05); }
  assert.equal(w.stats.clears, 1);
});

test('the Dojo: a punch knocks a sparring critter out, ducking lets a pinecone fly over, and the big panda ends it', () => {
  const g = createRun({ mode: 'dojo', seed: 4 }), s = g.state; s.spawn = 99; s.foes = [{ kind: 'walker', x: s.me.x + 36, y: 540, dir: -1, hp: 1, cool: 5, hit: 0 }]; s.me.face = 1;
  g.punch(); run(g, 0.3); assert.equal(s.stats.ko, 1);
  const h = createRun({ mode: 'dojo', seed: 4 }), t = h.state; t.spawn = 99; t.me.safe = 0; t.foes = [{ kind: 'cone', x: t.me.x + 60, y: 512, dir: -1 }]; h.press('down'); run(h, 0.5); assert.equal(t.hearts, 5, 'ducked under');
  const c = createRun({ mode: 'dojo', seed: 4 }), u = c.state; u.beaten = 16; u.spawn = 99; run(c, 0.05); const p = u.foes.find((f) => f.kind === 'panda'); assert.ok(p);
  u.foes = []; u.bossDone = true; run(c, 0.05); assert.equal(u.stats.clears, 1);
});

test('modes, the daily seed, and the end of a run', () => {
  assert.deepEqual(MODES.story.stages, ['tower', 'jungle', 'dojo']); assert.equal(dailySeed(new Date(Date.UTC(2026, 11, 14))), 20261214);
  const g = createRun({ mode: 'jungle', seed: 5 }), s = g.state; for (let i = 0; i < 10 && s.phase === 'play'; i++) { s.me.safe = 0; s.plats = []; run(g, 2.5); }
  assert.equal(s.phase, 'over');
});

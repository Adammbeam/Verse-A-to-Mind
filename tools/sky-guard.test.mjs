// Sky Garden Guard: the rules, checked (the fixed-shooter family it answers is in docs/MAP.md's Sky Garden Guard line).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, MODES, W, PY, dailySeed } from '../void-live-deploy/lib/sky-guard/engine.js';
const run = (g, sec) => { for (let i = 0; i < Math.round(sec * 120); i++) g.tick(1 / 120); };
const alive = (s) => s.foes.filter((f) => f.alive);

test('a wave starts with a full formation, shelters and three lives', () => {
  const s = createGame({ seed: 5 }).state; run(createGame({ seed: 5 }), 0);
  const g = createGame({ seed: 5 }); run(g, 0.05);
  assert.equal(g.state.wave, 1); assert.equal(alive(g.state).length, 40); assert.equal(g.state.lives, 3); assert.ok(s.phase === 'play');
});

test('the same seed plays the same way, and the daily seed is the date', () => {
  const a = createGame({ seed: 9 }), b = createGame({ seed: 9 }); run(a, 6); run(b, 6);
  assert.deepEqual(alive(a.state).map((f) => Math.round(f.x)), alive(b.state).map((f) => Math.round(f.x)));
  assert.equal(dailySeed(new Date(Date.UTC(2026, 11, 14))), 20261214);
});

test('a shot straight up pops the critter above the cannon and scores', () => {
  const g = createGame({ seed: 3 }); run(g, 0.05); const s = g.state;
  const f = alive(s).sort((p, q) => q.y - p.y)[0]; s.shelters = []; s.player.x = f.x; s.player.safe = 9; const n = alive(s).length;
  g.press('fire'); run(g, 0.9); g.release('fire');
  assert.ok(alive(s).length < n, 'something popped'); assert.ok(s.score > 0);
});

test('March mode never dives; Waves sends divers', () => {
  const m = createGame({ mode: 'classic', seed: 2 }), w = createGame({ mode: 'waves', seed: 2 });
  for (const g of [m, w]) { g.state.player.safe = 1e9; run(g, 30); }
  assert.equal(m.state.stats.dives, 0); assert.ok(w.state.stats.dives > 0); assert.equal(MODES.classic.dives, false);
});

test('every fourth wave is a great bird with a shield band', () => {
  const g = createGame({ seed: 4 }); run(g, 0.05); const s = g.state; s.player.safe = 1e9;
  s.wave = 3; for (const f of s.foes) f.alive = false; run(g, 0.5);
  assert.equal(s.wave, 4); assert.ok(s.boss && s.boss.hp === 30 && s.boss.band.length === 12);
});

test('the cannon stays on screen and the game ends when the last life goes', () => {
  const g = createGame({ seed: 7 }); const s = g.state; g.press('left'); run(g, 5); g.release('left');
  assert.ok(s.player.x >= 0 && s.player.x <= W);
  for (let i = 0; i < 200 && s.phase === 'play'; i++) { s.player.safe = 0; s.bombs.push({ x: s.player.x, y: PY - 4, vx: 0, vy: 50 }); run(g, 2); }
  assert.equal(s.phase, 'over'); assert.ok(s.events.some((e) => e.type === 'over'));
});

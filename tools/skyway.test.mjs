// Verse Skyway: the rules, checked (the scrolling-flyer family it answers is in docs/MAP.md's Verse Skyway line).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRun, MODES, W, PY, ROW, STRETCH, dailySeed } from '../void-live-deploy/lib/skyway/engine.js';
const run = (g, sec) => { for (let i = 0; i < Math.round(sec * 120); i++) g.tick(1 / 120); };
const godMode = (s) => { s.player.safe = 1e9; };

test('the course always leaves room to fly: wide enough, and the banks move slowly', () => {
  for (const seed of [1, 7, 42]) { const g = createRun({ seed }), s = g.state; godMode(s); run(g, 60);
    const rows = Object.keys(s.rows).map(Number).sort((a, b) => a - b);
    for (let i = 1; i < rows.length; i++) { const a = s.rows[rows[i - 1]], b = s.rows[rows[i]]; if (rows[i] !== rows[i - 1] + 1) continue;
      assert.ok(b.r - b.l >= 130, 'open water at least 130 wide'); assert.ok(Math.abs(b.l - a.l) <= 5 && Math.abs(b.r - a.r) <= 5, 'banks move at most 5 px a row');
      if (b.island) assert.ok((b.r - b.l) / 2 - b.island >= 70, 'both channels past an island stay open'); } }
});

test('each stretch ends at a bridge, and shooting it scores and counts', () => {
  const g = createRun({ seed: 3 }), s = g.state; godMode(s);
  const br = s.foes.find((f) => f.kind === 'bridge'); assert.equal(br.wy, (STRETCH - 4) * ROW);
  s.foes = [br]; s.dist = br.wy - 200; for (let i = 0; i < 3; i++) { s.player.cool = 0; g.fire(); run(g, 0.4); s.dist = br.wy - 200; }
  assert.equal(s.stats.bridges, 1); assert.ok(s.score >= 500);
});

test('fuel burns, a depot fills it, and an empty tank costs a life; Calm has no fuel', () => {
  const g = createRun({ seed: 2 }), s = g.state; godMode(s); run(g, 4); assert.ok(s.fuel < 1);
  s.fuel = 0.5; s.foes = [{ kind: 'fuel', x: s.player.x, wy: s.dist, vx: 0, hp: 1, wake: 0 }]; run(g, 0.05); assert.ok(s.fuel > 0.5, 'the depot fills the tank');
  const h = createRun({ seed: 2 }), t = h.state; t.player.safe = 0; t.foes = []; t.fuel = 0.001; for (const k of Object.keys(t.rows)) { t.rows[k].l = 20; t.rows[k].r = W - 20; t.rows[k].island = 0; }
  run(h, 0.2); assert.ok(t.events.some((e) => e.type === 'crash' && e.why === 'fuel'));
  const c = createRun({ mode: 'calm', seed: 2 }); godMode(c.state); run(c, 10); assert.equal(c.state.fuel, 1); assert.equal(MODES.calm.fuel, false);
});

test('flying into a bank crashes; a rescue scores; the worlds go river, sky, reef', () => {
  const g = createRun({ seed: 5 }), s = g.state; s.player.safe = 0; s.player.x = 10; run(g, 0.05);
  assert.ok(s.events.some((e) => e.type === 'crash' && e.why === 'bank'));
  const h = createRun({ seed: 5 }), t = h.state; godMode(t); t.foes = [{ kind: 'rescue', x: t.player.x, wy: t.dist + 4, vx: 0, hp: 1, wake: 0 }]; run(h, 0.05);
  assert.equal(t.stats.rescues, 1);
  const w = createRun({ seed: 9 }), u = w.state; godMode(u); const seen = new Set(); for (let i = 0; i < 6; i++) { u.dist = (i * STRETCH + 20) * ROW; run(w, 0.1); seen.add(u.world); }
  assert.deepEqual([...seen], ['river', 'sky', 'reef']);
});

test('the same seed flies the same course; the daily seed is the date; the game ends', () => {
  const a = createRun({ seed: 11 }), b = createRun({ seed: 11 }); run(a, 5); run(b, 5);
  assert.deepEqual(a.state.foes.map((f) => Math.round(f.x)), b.state.foes.map((f) => Math.round(f.x)));
  assert.equal(dailySeed(new Date(Date.UTC(2026, 11, 14))), 20261214);
  const g = createRun({ seed: 4 }), s = g.state; for (let i = 0; i < 40 && s.phase === 'play'; i++) { s.player.safe = 0; s.player.x = 4; run(g, 2.5); }
  assert.equal(s.phase, 'over');
});

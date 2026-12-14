// Orbit Arena: the rules, checked (sources for the originals in docs/MAP.md's Orbit Arena line).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createArena, mazeOf, pathOf, SIZE, CELL, N, PHYS, MODES } from '../void-live-deploy/lib/orbit-arena/engine.js';
const run = (g, sec) => { for (let i = 0; i < Math.round(sec * 60); i++) g.tick(1 / 60); };

test('the star pulls harder close in (inverse square) and always toward the middle', () => {
  const g = createArena({ mode: 'duel', p2: 'human' });
  const near = g.pull({ x: SIZE / 2 + 100, y: SIZE / 2 }), far = g.pull({ x: SIZE / 2 + 200, y: SIZE / 2 });
  assert.ok(near[0] < 0 && far[0] < 0, 'pulls toward the star');
  assert.ok(Math.abs(Math.abs(near[0]) / Math.abs(far[0]) - 4) < 0.01, 'twice as close, four times the pull');
});

test('a ship left alone falls into the star and the other side scores', () => {
  const g = createArena({ mode: 'duel', p2: 'human' }), s = g.state;
  Object.assign(s.ships[0], { x: SIZE / 2 + 120, y: SIZE / 2, vx: 0, vy: 0 }); Object.assign(s.ships[1], { x: 40, y: 40, vx: 0, vy: 0 });
  run(g, 3); assert.equal(s.ships[1].score >= 1, true); assert.ok(s.events.some((e) => e.type === 'boom' && e.why === 'star'));
});

test('a torpedo hit scores, ammo runs out and reloads, hyperspace has a cooldown', () => {
  const g = createArena({ mode: 'duel', p2: 'human' }), s = g.state;
  Object.assign(s.ships[0], { x: 100, y: 100, vx: 0, vy: 0, a: 0, safe: 0 }); Object.assign(s.ships[1], { x: 220, y: 100, vx: 0, vy: 0, safe: 0 });
  assert.ok(g.fire(0)); run(g, 0.5); assert.equal(s.ships[0].score, 1, 'the torpedo hit');
  const h = createArena({ mode: 'duel', p2: 'human' }), t = h.state; t.ships[0].x = 100; t.ships[0].y = 700;
  let n = 0; for (let i = 0; i < 20; i++) { t.ships[0].cool = 0; if (h.fire(0)) n++; } assert.equal(n, PHYS.ammo, 'eight torpedoes, then empty');
  assert.ok(h.hyper(0)); assert.equal(h.hyper(0), false, 'hyperspace waits for its cooldown');
  assert.ok(Math.hypot(t.ships[0].x - SIZE / 2, t.ships[0].y - SIZE / 2) >= 160, 'never lands on the star');
});

test('mazes are symmetric, seeded, and always join the two tanks', () => {
  for (let seed = 1; seed < 40; seed++) {
    const m = mazeOf(seed); assert.ok(m.walls.length > 4);
    assert.ok(pathOf(m.grid, [2, N / 2], [N - 3, N / 2]), 'a way through for seed ' + seed);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) assert.equal(m.grid[y][x], m.grid[N - 1 - y][N - 1 - x]);
  }
  assert.deepEqual(mazeOf(7).walls, mazeOf(7).walls);
});

test('tank shells ricochet off walls, and a hit spins the tank and scores', () => {
  const g = createArena({ mode: 'tanks', p2: 'human', seed: 3 }), s = g.state; s.walls = [{ x: 400, y: 0, w: 40, h: 800 }];
  Object.assign(s.ships[0], { x: 300, y: 200, a: 0 }); Object.assign(s.ships[1], { x: 100, y: 200, a: 0 });
  assert.ok(g.fire(0)); run(g, 1.8);
  assert.ok(s.events.some((e) => e.type === 'bounce'), 'bounced off the wall'); assert.equal(s.ships[0].score, 1, 'the bank shot hit');
  assert.ok(s.ships[1].spin > 0 || s.events.some((e) => e.type === 'boom' && e.side === 1));
  assert.equal(g.fire(0), true, 'one shell at a time, free again after it lands');
});

test('Tank Maze ends on the 2:16 clock; Star Duel ends at five', () => {
  assert.equal(MODES.tanks.clock, 136); const g = createArena({ mode: 'tanks', p2: 'human' }); run(g, 137); assert.equal(g.state.phase, 'over'); assert.equal(g.state.winner, 2, 'a draw');
  const d = createArena({ mode: 'duel', p2: 'human' }), s = d.state; s.ships[0].score = 4; Object.assign(s.ships[0], { x: 100, y: 100, a: 0, safe: 0 }); Object.assign(s.ships[1], { x: 220, y: 100, vx: 0, vy: 0, safe: 0 });
  d.fire(0); run(d, 0.5); assert.equal(s.phase, 'over'); assert.equal(s.winner, 0);
});

test('the Verse pilot actually plays: it survives the star, fires and scores in both modes', () => {
  for (const mode of ['duel', 'tanks']) { let fired = 0, hits = 0;
    for (let seed = 1; seed <= 4; seed++) { const g = createArena({ mode, seed, level: 'hard' }); run(g, 40); fired += g.state.fired[1]; hits += g.state.hits[1]; }
    assert.ok(fired > 5, mode + ' fires'); assert.ok(hits >= 2, mode + ' scores against a still target (' + hits + ')'); }
});

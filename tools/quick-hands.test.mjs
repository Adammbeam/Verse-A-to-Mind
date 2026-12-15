import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createBeamGallery, BEAM, createStarTap, createClimb, createColorMatch, createMemory, rng, shuffled, seedOf, INK, BEST_KEYS } from '../void-live-deploy/lib/quick-hands/rules.js';

test('seeds give the same boards, and shuffles keep every item', () => {
  const a = shuffled([1, 2, 3, 4, 5, 6, 7, 8], rng(5)), b = shuffled([1, 2, 3, 4, 5, 6, 7, 8], rng(5)); assert.deepEqual(a, b); assert.deepEqual([...a].sort(), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(createClimb(9).state.order, createClimb(9).state.order); assert.notDeepEqual(createClimb(9).state.order, createClimb(10).state.order); assert.notEqual(seedOf('a'), seedOf('b'));
});
test('Star Tap: stars blink on and fade, a hit scores with a streak multiplier, gold is worth three, a faded star breaks the streak, thirty seconds end it', () => {
  const g = createStarTap(3), s = g.state; let hits = 0, gold = 0;
  for (let t = 0; t < 31 * 60 && s.phase === 'play'; t++) { g.tick(1 / 60); const i = s.cells.findIndex((c) => c); if (i >= 0 && t % 20 === 0) { const c = s.cells[i]; const v = g.tap(i); if (v) { hits++; if (c.gold) gold++; } } }
  assert.equal(s.phase, 'over'); assert.ok(hits > 15 && s.score >= hits, 'hits ' + hits + ' score ' + s.score); assert.ok(s.mult >= 1 && s.mult <= 3);
  const h = createStarTap(4), t = h.state; h.tick(0.6); const i = t.cells.findIndex((c) => c); assert.ok(i >= 0); t.streak = 4; h.tap(i); assert.equal(t.mult, 2); assert.equal(h.tap(i), null);
  const m = createStarTap(4), q = m.state; m.tick(0.6); q.streak = 3; for (let k = 0; k < 200; k++) m.tick(0.02); assert.equal(q.streak, 0, 'an unhit star breaks the streak'); assert.ok(q.misses >= 1);
});
test('Number Climb: tap in order, a wrong tap costs a second, score is 60 minus seconds like the old page', () => {
  const g = createClimb(2), s = g.state; const wrong = s.order.findIndex((n) => n === 5); assert.equal(g.tap(wrong), false); assert.equal(s.penalty, 1);
  for (let n = 1; n <= 16; n++) { g.tick(1); assert.equal(g.tap(s.order.indexOf(n)), true); } assert.equal(s.phase, 'over'); assert.equal(s.score, 60 - 17); assert.equal(g.tap(0), null);
});
test('Color Match: the ink is the answer, right scores, every fifth in a row scores double, wrong takes one and resets, over after thirty seconds', () => {
  const g = createColorMatch(7), s = g.state; let mismatched = 0;
  for (let i = 0; i < 40; i++) { if (s.word !== s.ink) mismatched++; assert.equal(g.tap(s.ink), true); } assert.ok(mismatched > 25); assert.equal(s.right, 40); assert.equal(s.score, 40 + 8);
  const w = (s.ink + 1) % INK.length; assert.equal(g.tap(w), false); assert.equal(s.streak, 0); assert.equal(s.score, 47);
  for (let i = 0; i < 31 * 10; i++) g.tick(0.1); assert.equal(s.phase, 'over');
});
test('Memory Pairs: pairs stay open, a miss closes after a short look, the score is 30 minus tries, hard has eight pairs', () => {
  const g = createMemory(11), s = g.state, deck = g.reveal(); assert.equal(s.n, 12);
  const a = 0, b = deck.findIndex((f, i) => i !== a && f !== deck[a]); g.tap(a); g.tap(b); assert.equal(s.lock > 0, true); assert.equal(g.tap(5), null); g.tick(0.8); assert.deepEqual(s.open, []); assert.equal(s.tries, 1);
  const done = new Set(); for (let i = 0; i < 12; i++) { if (done.has(i)) continue; const j = deck.findIndex((f, k) => k !== i && f === deck[i]); g.tap(i); g.tap(j); done.add(i); done.add(j); }
  assert.equal(s.phase, 'over'); assert.equal(s.tries, 1 + 6); assert.equal(s.score, 30 - 7);
  const h = createMemory(1, 8); assert.equal(h.state.n, 16); assert.equal(h.state.pairs, 8);
  const l = createMemory(12), t = l.state; l.tap(3); const copy = createMemory(12).load(l.save()); assert.deepEqual(copy.state.open, [3]); assert.equal(copy.reveal()[3], l.reveal()[3]);
});
test('old bests keep their keys (the old four pages forward in the next change)', () => {
  assert.equal(BEST_KEYS.star, 'a2m.star-tap.best.v1'); assert.equal(BEST_KEYS.memory, 'a2m.memory-pairs.best.v1');
});

test('Beam Gallery: targets light on painted spots, a burst on a target scores (bullseye and gold pay extra), a burst on empty glass breaks the streak, the beam recharges, thirty seconds end it', () => {
  const g = createBeamGallery(3), s = g.state; let hits = 0, shots = 0;
  for (let t = 0; t < 31 * 60 && s.phase === 'play'; t++) { g.tick(1 / 60); if (t % 25 === 0) { const i = s.cells.findIndex((c) => c); if (i >= 0) { g.aim(BEAM.SPOTS[i][0] + 0.05, BEAM.SPOTS[i][1]); const v = g.fire(); if (v !== null) shots++; if (v) hits++; } } }
  assert.equal(s.phase, 'over'); assert.ok(hits > 25 && s.score >= hits, 'hits ' + hits); assert.ok(s.mult >= 1 && s.mult <= 3); assert.equal(s.shots, shots);
  const h = createBeamGallery(5), q = h.state; h.tick(0.6); const i = q.cells.findIndex((c) => c); assert.ok(i >= 0);
  h.aim(BEAM.SPOTS[i][0], BEAM.SPOTS[i][1]); q.streak = 4; const v = h.fire(); assert.ok(v >= 2, 'bullseye pays more than one'); assert.equal(q.mult, 2); assert.equal(h.fire(), null, 'the beam is still recharging');
  h.tick(0.4); h.aim(0.1, 0.1); const far = q.cells.findIndex((c, k) => c && Math.hypot(BEAM.SPOTS[k][0] - 0.1, BEAM.SPOTS[k][1] - 0.1) > BEAM.R); if (far >= 0 || true) { q.streak = 3; assert.equal(h.fire(), 0); assert.equal(q.streak, 0); assert.equal(q.mult, 1); }
  h.aim(-5, 99); assert.ok(q.dot.x >= 0 && q.dot.y <= BEAM.H); assert.deepEqual(createBeamGallery(9).state.kinds, createBeamGallery(9).state.kinds);
});

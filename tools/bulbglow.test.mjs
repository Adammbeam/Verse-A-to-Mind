// Bulbglow rules: every level plays to the end in node. node --test tools/bulbglow.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, winLines, judge, aiMove, createTTT, createNim, nimAi } from '../void-live-deploy/lib/bulbglow/rules.js';
import { rng } from '../void-live-deploy/lib/quick-hands/rules.js';
test('the level list is in release order and every level names its original and its fix', () => {
  assert.deepEqual(LEVELS.map((l) => l.year), [...LEVELS.map((l) => l.year)].sort()); for (const l of LEVELS) { assert.ok(l.name && l.original && l.fix && l.kind); }
});
test('win lines: 8 on a 3 by 3, 10 for four in a row on 4 by 4', () => { assert.equal(winLines(3, 3).length, 8); assert.equal(winLines(4, 4).length, 10); assert.equal(judge([1, 1, 1, 0, 2, 2, 0, 0, 0], winLines(3, 3)).winner, 1); assert.equal(judge([1, 2, 1, 1, 2, 2, 2, 1, 1], winLines(3, 3)).winner, 'draw'); });
function match(level, n, k, humanRandom, seed, humanFirst) { const g = createTTT({ n, k, level, seed, humanFirst }), r = rng(seed + 99), s = g.state;
  while (s.phase === 'play') { if (s.turn === 1) { const e = s.board.map((c, i) => (c ? -1 : i)).filter((i) => i >= 0); g.play(e[Math.floor(r() * e.length)]); } else g.aiPlay(); } return s.winner; }
test('Impossible never loses on a 3 by 3, going first or second, against random play, and wins most games', () => {
  let wins = 0; for (let i = 0; i < 60; i++) { const w = match(3, 3, 3, true, i + 1, i % 2 === 0); assert.notEqual(w, 1, 'seed ' + i); if (w === 2) wins++; } assert.ok(wins > 40, 'wins ' + wins);
});
test('Learner takes a win and blocks a loss, Visitor is beatable', () => {
  const r = rng(1); assert.equal(aiMove([2, 2, 0, 1, 1, 0, 0, 0, 0], 3, 3, 2, 1, r), 2); assert.equal(aiMove([1, 1, 0, 0, 2, 0, 0, 0, 0], 3, 3, 2, 1, r), 2);
  let lost = 0; for (let i = 0; i < 40; i++) if (match(0, 3, 3, true, i + 5, true) === 1) lost++; assert.ok(lost > 5, 'Visitor lost ' + lost);
});
test('bigger boards play to the end, and a human can still move only on their turn', () => {
  for (const [n, k] of [[4, 4], [5, 4]]) { const w = match(3, n, k, true, 7, true); assert.ok([1, 2, 'draw'].includes(w)); }
  const g = createTTT({ humanFirst: false }); assert.equal(g.play(0), false); g.aiPlay(); assert.equal(g.state.turn, 1); assert.equal(g.play(g.state.board.findIndex((c) => c)), false); assert.equal(g.play(g.state.board.findIndex((c) => !c)), true);
});
test('Nim: the machine plays the winning move from a winning position, normal and Misère, and the last counter decides', () => {
  assert.deepEqual(nimAi([1, 3, 5, 6], false), [0, 1]);
  for (const misere of [false, true]) { let machineWins = 0; for (let seed = 1; seed < 40; seed++) { const g = createNim({ misere, level: 2, seed, humanFirst: seed % 2 === 0 }), s = g.state, r = rng(seed);
      while (s.phase === 'play') { if (s.turn === 1) { const h = s.heaps.findIndex((x) => x > 0); g.play(h, 1 + Math.floor(r() * s.heaps[h])); } else g.aiPlay(); } if (s.winner === 2) machineWins++; assert.ok(s.heaps.every((x) => x === 0)); }
    assert.ok(machineWins >= 33, (misere ? 'Misère' : 'Normal') + ' machine wins ' + machineWins); }
  const e = createNim({ level: 0, seed: 3 }); assert.equal(e.play(0, 2), false); assert.equal(e.play(1, 3), true); assert.equal(e.play(1, 1), false);
});

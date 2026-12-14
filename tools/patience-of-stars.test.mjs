// Automated verification suite for Patience of Stars (rules, solver, seed bank, daily, hints, undo, auto-finish).
// Run: node --test tools/patience-of-stars.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SUITS,
  applyMove,
  canAutoFinish,
  canPlaceOnFoundation,
  canPlaceOnTableau,
  createGame,
  findHints,
  getAgentState,
  getDailySeed,
  isWon,
  nextAutoFinishMove,
  undoMove,
} from '../void-live-deploy/games/patience-of-stars/rules.js';
import { solveDeal } from '../void-live-deploy/games/patience-of-stars/solver.js';
import { SEEDS } from '../void-live-deploy/games/patience-of-stars/seeds.js';

function card(suit, rank, faceUp = true) {
  return { suit, rank, faceUp, id: `${suit}${rank}` };
}

test('initial deal invariants for Draw-1 and Draw-3', () => {
  for (const mode of ['draw1', 'draw3']) {
    const g = createGame({ seed: 42, mode, verified: true });
    assert.equal(g.mode, mode);
    assert.equal(g.stock.length, 24);
    assert.equal(g.waste.length, 0);
    assert.deepEqual(g.foundations.map((f) => f.length), [0, 0, 0, 0]);
    assert.deepEqual(g.tableau.map((c) => c.length), [1, 2, 3, 4, 5, 6, 7]);

    const ids = new Set();
    for (const s of g.stock) {
      assert.equal(s.faceUp, false);
      ids.add(s.id);
    }
    for (let col = 0; col < 7; col++) {
      for (let i = 0; i < g.tableau[col].length; i++) {
        const c = g.tableau[col][i];
        assert.equal(c.faceUp, i === g.tableau[col].length - 1);
        ids.add(c.id);
      }
    }
    assert.equal(ids.size, 52);

    const g2 = createGame({ seed: 42, mode, verified: true });
    assert.deepEqual(g.tableau, g2.tableau);
    assert.deepEqual(g.stock, g2.stock);
  }
});

test('tableau placement legality: alternating colors, descending ranks, King-only empty columns', () => {
  assert.equal(canPlaceOnTableau(card('H', 7), [card('S', 8)]), true);
  assert.equal(canPlaceOnTableau(card('D', 7), [card('H', 8)]), false);
  assert.equal(canPlaceOnTableau(card('C', 6), [card('S', 8)]), false);
  assert.equal(canPlaceOnTableau(card('H', 7), [card('S', 8, false)]), false);
  assert.equal(canPlaceOnTableau(card('S', 13), []), true);
  assert.equal(canPlaceOnTableau(card('H', 12), []), false);
});

test('multi-card run move and automatic face-down flip + score', () => {
  const g = createGame({ seed: 1, mode: 'draw1' });
  g.tableau[0] = [card('S', 2, false), card('C', 9, true), card('D', 8, true), card('S', 7, true)];
  g.tableau[1] = [card('H', 10, true)];
  const res = applyMove(g, {
    type: 'tableau-to-tableau',
    from: 0,
    cardIndex: 1,
    to: 1,
    card: card('C', 9, true),
  });
  assert.equal(res.ok, true);
  assert.equal(res.flipped, true);
  assert.equal(g.score, 5);
  assert.equal(g.tableau[0].length, 1);
  assert.equal(g.tableau[0][0].faceUp, true);
  assert.deepEqual(g.tableau[1].map((c) => c.id), ['H10', 'C9', 'D8', 'S7']);
});

test('foundation build and pull-back to tableau', () => {
  const g = createGame({ seed: 1, mode: 'draw1' });
  g.waste = [card('S', 1), card('S', 2)];
  g.tableau[0] = [card('H', 3)];
  assert.equal(canPlaceOnFoundation(card('S', 1), 0, g.foundations), true);
  assert.equal(canPlaceOnFoundation(card('H', 1), 0, g.foundations), false);

  assert.equal(applyMove(g, { type: 'waste-to-foundation', to: 0, card: card('S', 2) }).ok, false);
  g.waste = [card('S', 2), card('S', 1)];
  assert.equal(applyMove(g, { type: 'waste-to-foundation', to: 0, card: card('S', 1) }).ok, true);
  assert.equal(applyMove(g, { type: 'waste-to-foundation', to: 0, card: card('S', 2) }).ok, true);
  assert.equal(g.score, 20);

  // Pull 2S back onto 3H
  assert.equal(applyMove(g, { type: 'foundation-to-tableau', from: 0, to: 0, card: card('S', 2) }).ok, true);
  assert.equal(g.score, 5);
  assert.deepEqual(g.tableau[0].map((c) => c.id), ['H3', 'S2']);
});

test('Draw-1 and Draw-3 stock draws, partial tails, and exact-order recycle', () => {
  const g1 = createGame({ seed: 7, mode: 'draw1' });
  const initialOrder1 = g1.stock.map((c) => c.id);
  for (let i = 0; i < 24; i++) {
    assert.equal(applyMove(g1, { type: 'draw-stock' }).ok, true);
  }
  assert.equal(g1.stock.length, 0);
  assert.equal(g1.waste.length, 24);
  assert.equal(applyMove(g1, { type: 'recycle-stock' }).ok, true);
  assert.deepEqual(g1.stock.map((c) => c.id), initialOrder1);

  const g3 = createGame({ seed: 7, mode: 'draw3' });
  const initialOrder3 = g3.stock.map((c) => c.id);
  // Leave 5 cards in stock to verify 3 + 2 partial tail
  g3.stock = g3.stock.slice(0, 5);
  const tail5 = g3.stock.map((c) => c.id);
  assert.equal(applyMove(g3, { type: 'draw-stock' }).ok, true);
  assert.equal(g3.waste.length, 3);
  assert.equal(g3.stock.length, 2);
  assert.equal(applyMove(g3, { type: 'draw-stock' }).ok, true);
  assert.equal(g3.waste.length, 5);
  assert.equal(g3.stock.length, 0);
  assert.equal(applyMove(g3, { type: 'recycle-stock' }).ok, true);
  assert.deepEqual(g3.stock.map((c) => c.id), tail5);
  assert.ok(initialOrder3.length === 24);
});

test('undo restores flipped card state, positions, score, and moves', () => {
  const g = createGame({ seed: 3, mode: 'draw1' });
  g.tableau[0] = [card('C', 5, false), card('H', 6, true)];
  g.tableau[1] = [card('S', 7, true)];
  applyMove(g, { type: 'tableau-to-tableau', from: 0, cardIndex: 1, to: 1, card: card('H', 6) });
  assert.equal(g.tableau[0][0].faceUp, true);
  assert.equal(g.score, 5);
  assert.equal(g.moves, 1);

  assert.equal(undoMove(g), true);
  assert.equal(g.tableau[0][0].faceUp, false);
  assert.equal(g.tableau[0].length, 2);
  assert.equal(g.tableau[1].length, 1);
  assert.equal(g.score, 0);
  assert.equal(g.moves, 0);
  assert.equal(g.undoCount, 1);
});

test('hints avoid King-to-empty loops and detect true dead ends', () => {
  const g = createGame({ seed: 1, mode: 'draw1' });
  g.stock = [];
  g.waste = [];
  g.foundations = [[], [], [], []];
  g.tableau = [[card('S', 13)], [], [], [], [], [], []];
  const hints = findHints(g);
  assert.equal(hints.length, 0);
});

test('auto-finish eligibility respects Draw-1 vs Draw-3 parity and completes to 52/52', () => {
  const g3 = createGame({ seed: 1, mode: 'draw3' });
  g3.tableau = [[], [], [], [], [], [], []];
  g3.stock = [card('S', 1, false), card('H', 1, false)];
  g3.waste = [];
  assert.equal(canAutoFinish(g3), false);

  g3.stock = [];
  g3.waste = [card('D', 13)];
  for (let s = 0; s < 4; s++) {
    const suit = SUITS[s];
    const topRank = suit === 'D' ? 12 : 13;
    for (let r = 1; r <= topRank; r++) g3.foundations[s].push(card(suit, r));
  }
  assert.equal(canAutoFinish(g3), true);
  const m = nextAutoFinishMove(g3);
  assert.equal(m.type, 'waste-to-foundation');
  applyMove(g3, m);
  assert.equal(isWon(g3), true);
});

test('daily seed is deterministic per UTC date and mode and agent readout is complete', () => {
  const s1 = getDailySeed('2026-12-14', 'draw1', SEEDS);
  const s2 = getDailySeed('2026-12-14', 'draw1', SEEDS);
  const s3 = getDailySeed('2026-12-14', 'draw3', SEEDS);
  assert.equal(s1, s2);
  assert.ok(SEEDS.draw1.includes(s1));
  assert.ok(SEEDS.draw3.includes(s3));

  const g = createGame({ seed: s1, mode: 'draw1', verified: true, isDaily: true, dailyDate: '2026-12-14' });
  const snap = getAgentState(g, null, { elapsedSec: 12 });
  assert.equal(snap.game, 'patience-of-stars');
  assert.equal(snap.isDaily, true);
  assert.equal(snap.dailyDate, '2026-12-14');
  assert.equal(snap.foundations.length, 4);
  assert.equal(snap.tableau.length, 7);
});

test('shipped seed banks are unique and every sampled Draw-1 and Draw-3 seed solves to 52/52', () => {
  assert.ok(SEEDS.draw1.length >= 120);
  assert.ok(SEEDS.draw3.length >= 120);
  assert.equal(new Set(SEEDS.draw1).size, SEEDS.draw1.length);
  assert.equal(new Set(SEEDS.draw3).size, SEEDS.draw3.length);

  for (const mode of ['draw1', 'draw3']) {
    for (const seed of SEEDS[mode]) {
      const g = createGame({ seed, mode, verified: true });
      const res = solveDeal(g, { maxNodes: 8000 });
      assert.equal(res.solvable, true, `${mode} seed ${seed} should be solvable`);
      const replay = createGame({ seed, mode, verified: true });
      for (const m of res.moves) {
        assert.equal(applyMove(replay, m).ok, true);
      }
      assert.equal(isWon(replay), true, `${mode} seed ${seed} should replay to 52/52`);
    }
  }
});

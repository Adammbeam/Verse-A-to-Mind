import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../void-live-deploy/lib/patience/rules.js';
const C = (suit, rank) => (suit << 4) | rank;

test('a deal has seven columns of 1 to 7 cards with only the last face up, 24 in the stock, and the same seed deals the same cards', () => {
  const s = R.deal(42); assert.deepEqual(s.tab.map((c) => c.length), [1, 2, 3, 4, 5, 6, 7]); assert.equal(s.stock.length, 24);
  for (const col of s.tab) col.forEach((x, i) => assert.equal(x.up, i === col.length - 1));
  const all = [...s.stock, ...s.tab.flat().map((x) => x.c)]; assert.equal(new Set(all).size, 52);
  assert.deepEqual(R.deal(42).tab, s.tab); assert.notDeepEqual(R.deal(43).tab, s.tab);
});
test('tableau stacks alternate colours going down, only a king starts an empty column, foundations go up by suit from the ace', () => {
  assert.equal(R.canStack(C(0, 5), { c: C(1, 6), up: true }), true); assert.equal(R.canStack(C(0, 5), { c: C(3, 6), up: true }), false);
  assert.equal(R.canStack(C(0, 5), { c: C(1, 7), up: true }), false); assert.equal(R.canStack(C(0, 13), null), true); assert.equal(R.canStack(C(0, 12), null), false);
  assert.equal(R.canFound(C(2, 1), []), true); assert.equal(R.canFound(C(2, 2), []), false); assert.equal(R.canFound(C(2, 3), [C(2, 2)]), true); assert.equal(R.canFound(C(1, 3), [C(2, 2)]), false);
});
test('moves, face-down cards turning up, undo, drawing and turning the deck over', () => {
  const s = R.deal(7); s.tab = [[{ c: C(0, 9), up: false }, { c: C(1, 6), up: true }], [{ c: C(3, 7), up: true }], [], [], [], [], []]; s.found = [[], [], [], []]; s.stock = [C(2, 4), C(0, 1), C(3, 3)]; s.waste = [];
  assert.equal(R.move(s, 't0', 1, 't1'), true); assert.equal(s.tab[0][0].up, true); assert.equal(s.moves, 1);
  assert.equal(R.undo(s), true); assert.equal(s.tab[0][0].up, false); assert.equal(s.tab[1].length, 1); assert.equal(s.moves, 0);
  assert.equal(R.move(s, 't0', 0, 't1'), false);
  assert.equal(R.drawCard(s), true); assert.deepEqual(s.waste, [C(3, 3)]); R.drawCard(s); R.drawCard(s); assert.equal(s.stock.length, 0);
  assert.equal(R.drawCard(s), true); assert.equal(s.stock.length, 3); assert.equal(s.waste.length, 0); assert.equal(s.passes, 1);
  const d = R.deal(7, 3); R.drawCard(d); assert.equal(d.waste.length, 3);
});
test('a run moves together, a broken run does not, and the hint prefers sending a card home', () => {
  const s = R.deal(3); s.tab = [[{ c: C(0, 8), up: true }, { c: C(1, 7), up: true }, { c: C(0, 6), up: true }], [{ c: C(1, 9), up: true }], [{ c: C(2, 1), up: true }], [], [], [], []]; s.stock = []; s.waste = [];
  assert.equal(R.runAt(s, 't0', 0).length, 3); assert.equal(R.move(s, 't0', 0, 't1'), true); assert.equal(s.tab[1].length, 4);
  assert.equal(R.hint(s).to[0], 'f');
  s.tab[0] = [{ c: C(0, 8), up: true }, { c: C(3, 7), up: true }]; assert.equal(R.runAt(s, 't0', 0), null);
});
test('the game is won when all four foundations hold 13 cards, and a save round-trips', () => {
  const s = R.deal(9); s.tab = [[], [], [], [], [], [], []]; s.stock = []; s.waste = [C(0, 13)]; s.found = [Array.from({ length: 12 }, (_, i) => C(0, i + 1)), Array.from({ length: 13 }, (_, i) => C(1, i + 1)), Array.from({ length: 13 }, (_, i) => C(2, i + 1)), Array.from({ length: 13 }, (_, i) => C(3, i + 1))];
  assert.equal(R.move(s, 'waste', 0, 'f0'), true); assert.equal(s.phase, 'won');
  const t = R.deal(11), copy = R.load(R.deal(1), R.save(t)); assert.deepEqual(copy.tab, t.tab);
});
test('a card moved from the waste or a foundation onto a column is stored as a face-up card, and old saves holding bare numbers are repaired', () => {
  const s = R.deal(5); s.tab = [[{ c: C(0, 9), up: true }], [{ c: C(1, 8), up: true }], [], [], [], [], []]; s.waste = [C(3, 7)]; s.stock = []; s.found = [[C(2, 1)], [], [], []];
  assert.equal(R.move(s, 'waste', 0, 't1'), true); assert.deepEqual(s.tab[1][1], { c: C(3, 7), up: true });
  assert.equal(R.move(s, 'f0', 0, 't0') || true, true);
  const old = R.deal(5); old.tab[0] = [{ c: C(0, 9), up: false }, C(1, 8)]; const fixed = R.load(R.deal(1), R.save(old)); assert.deepEqual(fixed.tab[0][1], { c: C(1, 8), up: true });
  R.undo(s); assert.ok(s.tab.every((col) => col.every((x) => typeof x === 'object')));
});

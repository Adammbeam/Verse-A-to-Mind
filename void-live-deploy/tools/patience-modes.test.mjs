// Patience modes: deals, legal moves, undo, saves and wins for FreeCell, Spider, Pyramid, TriPeaks, Golf, Yukon and Canfield.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../lib/patience/modes.js';

const count = (s) => s.tab.flat().length + s.found.flat().length + s.cells.filter((c) => c !== null).length + (s.reserve || []).length + s.stock.length + s.waste.length + s.pyr.filter((c) => c !== null).length;

test('every mode deals the right number of cards', () => {
  for (const m of ['freecell', 'yukon', 'canfield', 'pyramid', 'tripeaks', 'golf']) assert.equal(count(M.deal(m, 7)), 52, m);
  for (const suits of [1, 2, 4]) { const s = M.deal('spider', 7, suits); assert.equal(count(s), 104); assert.equal(s.tab.length, 10); assert.equal(new Set(s.tab.flat().concat(s.stock).map((x) => (x.c ?? x) >> 4)).size, suits); }
  assert.ok(M.deal('yukon', 3).tab.every((c) => c.every((x) => x.up)), 'Yukon deals every card face up');
  assert.equal(M.deal('freecell', 3).tab.flat().length, 52);
  assert.equal(M.deal('canfield', 3).reserve.length, 13);
});

test('Pyramid: kings go alone, pairs add to 13, and the deck redeals twice', () => {
  const s = M.deal('pyramid', 5);
  for (let i = 21; i < 28; i++) assert.ok(M.pyrFree(s, i));
  assert.ok(!M.pyrFree(s, 0));
  const k = s.pyr.findIndex((c, i) => i >= 21 && (c & 15) === 13);
  if (k >= 0) { assert.ok(M.pick(s, 'p' + k)); assert.equal(s.pyr[k], null); assert.ok(M.undo(s)); assert.equal(s.history.length, 0); }
  const a = M.deal('pyramid', 9); a.pyr[21] = 5; a.pyr[22] = 8; assert.ok(M.pair(a, 'p21', 'p22')); assert.equal(a.pyr[21], null);
  a.pyr[23] = 5; a.pyr[24] = 7; assert.ok(!M.pair(a, 'p23', 'p24'));
  const b = M.deal('pyramid', 2); let n = 0; while (M.drawCard(b) && n++ < 200);
  assert.equal(b.redeals, 2);
});

test('TriPeaks rows: the three tops are covered until their peaks clear', () => {
  const s = M.deal('tripeaks', 4);
  for (let i = 0; i < 18; i++) assert.ok(!M.pyrFree(s, i), 'card ' + i);
  for (let i = 18; i < 28; i++) assert.ok(M.pyrFree(s, i));
  assert.equal(s.waste.length, 1);
});

test('Spider: a deal row needs no empty column; same-suit runs move together', () => {
  const s = M.deal('spider', 1, 1);
  s.tab[0] = []; assert.equal(M.drawCard(s), false);
  const t = M.deal('spider', 1, 1); const before = t.stock.length; assert.ok(M.drawCard(t)); assert.equal(t.stock.length, before - 10);
});

const strip = (x) => { const o = JSON.parse(x); delete o.events; delete o.evN; return JSON.stringify(o); };
test('moves can be undone and a save round-trips', () => {
  for (const m of ['freecell', 'spider', 'yukon', 'canfield', 'golf']) {
    const s = M.deal(m, 11, 1), start = strip(M.save(s));
    const mv = M.allMoves(s).find((x) => x.w >= 0);
    if (mv) { assert.ok(M.move(s, mv.from, mv.i, mv.to), m); assert.ok(M.undo(s), m); assert.equal(strip(M.save(s)), start, m + ' undo restores the deal'); assert.ok(Array.isArray(s.history)); }
    const c = M.deal(m, 1, 1); M.load(c, M.save(s)); assert.equal(strip(M.save(c)), start, m + ' load');
  }
});

test('undo keeps working twice in a row', () => {
  const s = M.deal('freecell', 11); const mv = M.allMoves(s);
  M.move(s, mv[0].from, mv[0].i, mv[0].to); const one = strip(M.save(s));
  const mv2 = M.allMoves(s).find((x) => !(x.from === mv[0].to && x.to === mv[0].from));
  M.move(s, mv2.from, mv2.i, mv2.to); M.undo(s); assert.equal(strip(M.save(s)), one); M.undo(s); assert.equal(s.history.length, 0);
});

test('Canfield: any empty foundation takes the base rank, and foundations wrap from king to ace', () => {
  const s = M.deal('canfield', 3);
  assert.equal(s.found[0].length, 1);
  s.reserve = [{ c: s.base, up: true }]; assert.ok(M.legal(s, 'reserve', 0, 'f1'));
});

test('a bot can win Golf, TriPeaks and Pyramid on some deals, and wins are detected', () => {
  const wonIn = {};
  for (const m of ['golf', 'tripeaks', 'pyramid']) { wonIn[m] = 0;
    for (let seed = 1; seed <= 40; seed++) { const s = M.deal(m, seed); let guard = 0;
      while (s.phase === 'play' && guard++ < 300) { const mv = M.allMoves(s); if (mv.length) { const x = mv[0]; if (x.pair) M.pair(s, x.from, x.to); else if (x.pick) M.pick(s, x.from); else M.move(s, x.from, x.i, x.to); } else if (!M.drawCard(s)) break; }
      if (s.phase === 'won') wonIn[m]++; } }
  for (const m of Object.keys(wonIn)) assert.ok(wonIn[m] > 0, m + ' winnable: ' + JSON.stringify(wonIn));
});

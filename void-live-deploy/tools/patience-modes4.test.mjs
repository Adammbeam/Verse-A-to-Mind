// Patience modes, fourth set: Eight Off, Simple Simon, Beleaguered Castle, La Belle Lucie, Russian Solitaire.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../lib/patience/modes.js';

const strip = (x) => { const o = JSON.parse(x); delete o.events; delete o.evN; return JSON.stringify(o); };
const cards = (s) => s.tab.flat().length + s.found.flat().length + s.stock.length + s.cells.filter((c) => c !== null).length;
const MODES = ['eightoff', 'simplesimon', 'beleaguered', 'labellelucie', 'russian'];

test('fourth-set modes are listed and deal every card', () => {
  for (const m of MODES) { assert.ok(M.MODES[m] && M.MODES[m].help, m); assert.equal(cards(M.deal(m, 3)), 52, m); }
  assert.equal(M.deal('eightoff', 3).cells.length, 8);
  assert.equal(M.deal('simplesimon', 3).tab.length, 10);
  const b = M.deal('beleaguered', 3); assert.equal(b.tab.length, 8); assert.ok(b.tab.every((c) => c.length === 6)); assert.ok(b.found.every((f) => f.length === 1 && (f[0] & 15) === 1));
  const l = M.deal('labellelucie', 3); assert.equal(l.tab.length, 18); assert.equal(l.tab[17].length, 1);
  assert.deepEqual(M.deal('russian', 3).tab.map((c) => c.length), [1, 6, 7, 8, 9, 10, 11]);
  assert.ok(M.deal('russian', 3).tab.every((c) => c.every((x) => x.up)));
});

test('same-suit building: Eight Off, La Belle Lucie and Russian; any suit in Simple Simon and Beleaguered Castle', () => {
  const e = M.deal('eightoff', 1); e.tab[0] = [{ c: 9, up: true }]; e.tab[1] = [{ c: 8, up: true }]; e.tab[2] = [{ c: 24, up: true }];
  assert.ok(M.legal(e, 't1', 0, 't0')); assert.ok(!M.legal(e, 't2', 0, 't0'));
  assert.ok(M.move(e, 't1', 0, 'c7')); assert.equal(e.cells[7], 8);
  const l = M.deal('labellelucie', 1); l.tab[0] = [{ c: 9, up: true }]; l.tab[1] = [{ c: 8, up: true }]; l.tab[2] = [{ c: 24, up: true }]; l.tab[3] = [];
  assert.ok(M.legal(l, 't1', 0, 't0')); assert.ok(!M.legal(l, 't2', 0, 't0')); assert.ok(!M.legal(l, 't1', 0, 't3'), 'empty fans stay empty');
  const b = M.deal('beleaguered', 1); b.tab[0] = [{ c: 9, up: true }]; b.tab[1] = [{ c: 24, up: true }]; b.tab[2] = [{ c: 8, up: true }, { c: 23, up: true }];
  assert.ok(M.legal(b, 't1', 0, 't0'), 'heart 8 on spade 9'); assert.ok(!M.legal(b, 't2', 0, 't0'), 'only the top card moves');
  const ss = M.deal('simplesimon', 1); ss.tab[0] = [{ c: 9, up: true }]; ss.tab[1] = [{ c: 24, up: true }];
  assert.ok(M.legal(ss, 't1', 0, 't0'));
});

test("La Belle Lucie redeals at most twice and keeps all 52 cards", () => {
  const s = M.deal('labellelucie', 2); assert.ok(M.drawCard(s)); assert.ok(M.drawCard(s)); assert.ok(!M.drawCard(s)); assert.equal(cards(s), 52);
});

test('undo and save round-trip in every fourth-set mode', () => {
  for (const m of MODES) { const s = M.deal(m, 6), start = strip(M.save(s));
    const mv = M.allMoves(s).find((x) => x.w >= 0); if (mv) { assert.ok(M.move(s, mv.from, mv.i, mv.to), m); assert.ok(M.undo(s)); assert.equal(strip(M.save(s)), start, m); assert.ok(Array.isArray(s.history)); }
    const c = M.deal(m, 1); M.load(c, M.save(s)); assert.equal(strip(M.save(c)), start, m); }
});

test('a bot plays every fourth-set mode without losing cards', () => {
  for (const m of MODES) for (let seed = 1; seed <= 4; seed++) { const s = M.deal(m, seed); let guard = 0;
    while (s.phase === 'play' && guard++ < 200) { const mv = M.allMoves(s).filter((x) => x.w >= 0); if (mv.length) { const x = mv[(seed + guard) % mv.length]; M.move(s, x.from, x.i, x.to); } else if (!M.drawCard(s)) break; }
    assert.equal(cards(s), 52, m + ' seed ' + seed); }
});

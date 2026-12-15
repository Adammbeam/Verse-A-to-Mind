// Patience modes, second set: Forty Thieves, Scorpion, Spiderette, Baker's Dozen, Baker's Game.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../lib/patience/modes.js';

const strip = (x) => { const o = JSON.parse(x); delete o.events; delete o.evN; return JSON.stringify(o); };
const cards = (s) => s.tab.flat().length + s.found.flat().length + s.stock.length + s.waste.length + s.cells.filter((c) => c !== null).length;
const MODES = ['fortythieves', 'scorpion', 'spiderette', 'bakersdozen', 'bakersgame'];

test('second-set modes are listed and deal every card', () => {
  for (const m of MODES) assert.ok(M.MODES[m] && M.MODES[m].name, m);
  assert.equal(cards(M.deal('fortythieves', 3)), 104);
  for (const m of ['scorpion', 'spiderette', 'bakersdozen', 'bakersgame']) assert.equal(cards(M.deal(m, 3)), 52, m);
  const ft = M.deal('fortythieves', 3); assert.equal(ft.tab.length, 10); assert.equal(ft.found.length, 8); assert.equal(ft.stock.length, 64);
  const sc = M.deal('scorpion', 3); assert.equal(sc.stock.length, 3); assert.equal(sc.tab[0].filter((x) => !x.up).length, 3); assert.equal(sc.tab[6].filter((x) => !x.up).length, 0);
  const bd = M.deal('bakersdozen', 5); assert.equal(bd.tab.length, 13);
  for (const col of bd.tab) { const k = col.findIndex((x) => (x.c & 15) === 13); if (k >= 0) assert.ok(col.slice(0, k + 1).every((x, j) => j === k || (x.c & 15) === 13) || k === 0, 'kings sink to the bottom'); }
});

test('Forty Thieves: same suit builds down, one card at a time, any card fills a gap, deck turns one', () => {
  const s = M.deal('fortythieves', 8);
  s.tab[0] = [{ c: 5, up: true }, { c: 4, up: true }]; // two spades stacked: only the top card moves
  assert.equal(M.runAt(s, 't0', 0), null); assert.deepEqual(M.runAt(s, 't0', 1), [4]);
  s.tab[1] = [{ c: 5, up: true }]; assert.ok(M.legal(s, 't0', 1, 't1'));
  s.tab[2] = [{ c: 21, up: true }]; assert.ok(!M.legal(s, 't0', 1, 't2'), 'heart 5 cannot take spade 4');
  s.tab[3] = []; assert.ok(M.legal(s, 't0', 1, 't3'));
  const n = s.stock.length; assert.ok(M.drawCard(s)); assert.equal(s.stock.length, n - 1); assert.equal(s.waste.length, 1);
});

test('Scorpion moves a card with everything on it; Spiderette needs an empty column free before dealing', () => {
  const s = M.deal('scorpion', 2);
  const col = s.tab[6]; const run = M.runAt(s, 't6', 3); assert.equal(run.length, col.length - 3);
  assert.ok(M.drawCard(s)); assert.equal(s.stock.length, 0); assert.ok(!M.drawCard(s));
  const t = M.deal('spiderette', 2); t.tab[0] = []; assert.ok(!M.drawCard(t));
  const u = M.deal('spiderette', 2); assert.ok(M.drawCard(u)); assert.equal(u.stock.length, 17);
});

test("Baker's Dozen never fills an empty column; Baker's Game builds down in suit", () => {
  const s = M.deal('bakersdozen', 4); s.tab[0] = []; s.tab[1] = [{ c: 7, up: true }];
  assert.ok(!M.legal(s, 't1', 0, 't0'));
  const b = M.deal('bakersgame', 4); b.tab[0] = [{ c: 9, up: true }]; b.tab[1] = [{ c: 8, up: true }]; b.tab[2] = [{ c: 24, up: true }];
  assert.ok(M.legal(b, 't1', 0, 't0'), 'spade 8 on spade 9'); assert.ok(!M.legal(b, 't2', 0, 't0'), 'heart 8 not on spade 9');
  b.cells = [null, null, null, null]; assert.ok(M.move(b, 't1', 0, 'c0')); assert.equal(b.cells[0], 8);
});

test('undo and save work in every second-set mode', () => {
  for (const m of MODES) { const s = M.deal(m, 6), start = strip(M.save(s));
    const mv = M.allMoves(s).find((x) => x.w >= 0); if (mv) { assert.ok(M.move(s, mv.from, mv.i, mv.to), m); assert.ok(M.undo(s)); assert.equal(strip(M.save(s)), start, m); assert.ok(Array.isArray(s.history)); }
    const c = M.deal(m, 1); M.load(c, M.save(s)); assert.equal(c.mode, m); }
});

test('a bot plays every second-set mode without breaking card counts', () => {
  for (const m of MODES) for (let seed = 1; seed <= 5; seed++) { const s = M.deal(m, seed), total = cards(s); let guard = 0;
    while (s.phase === 'play' && guard++ < 250) { const mv = M.allMoves(s).filter((x) => x.w >= 0); if (mv.length) { const x = mv[Math.floor(seed * 7 + guard) % mv.length]; M.move(s, x.from, x.i, x.to); } else if (!M.drawCard(s)) break; }
    assert.equal(cards(s), total, m + ' seed ' + seed); }
});

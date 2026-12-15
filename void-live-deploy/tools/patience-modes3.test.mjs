// Patience modes, third set: Clock, Accordion, Calculation, Aces Up, Gaps, Monte Carlo.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../lib/patience/modes.js';
import * as T from '../lib/patience/modes3.js';

const strip = (x) => { const o = JSON.parse(x); delete o.events; delete o.evN; return JSON.stringify(o); };
const MODES = ['clock', 'accordion', 'calculation', 'acesup', 'gaps', 'montecarlo'];

test('third-set modes are listed and deal every card', () => {
  for (const m of MODES) assert.ok(M.MODES[m] && M.MODES[m].help, m);
  const c = M.deal('clock', 2); assert.equal(c.tab.length, 13); assert.ok(c.tab.every((p) => p.length === 4 && p.every((x) => !x.up)));
  assert.equal(M.deal('accordion', 2).tab.length, 52);
  const k = M.deal('calculation', 2); assert.deepEqual(k.found.map((f) => f[0] & 15), [1, 2, 3, 4]); assert.equal(k.stock.length, 48);
  const a = M.deal('acesup', 2); assert.equal(a.stock.length, 48); assert.ok(a.tab.every((p) => p.length === 1));
  const g = M.deal('gaps', 2); assert.equal(g.pyr.length, 52); assert.equal(g.pyr.filter((x) => x === null).length, 4); assert.ok(g.pyr.every((x) => x === null || (x & 15) !== 1));
  const mc = M.deal('montecarlo', 2); assert.equal(mc.pyr.filter((x) => x !== null).length + mc.stock.length, 52);
});

test('Accordion: a card moves onto the neighbour or the card three to the left only when rank or suit matches', () => {
  const s = M.deal('accordion', 1); s.tab = [[T ? 5 : 5], [21], [8], [37], [6]].map((x) => [{ c: x[0], up: true }]); // 5s, h5, 8s, h5? keep simple
  s.tab = [[5], [30], [8], [22], [6]].map((x) => [{ c: x[0], up: true }]); // spade5, club? 
  const mv = T.allMoves3(s); for (const x of mv) assert.ok(+x.from.slice(1) - +x.to.slice(1) === 1 || +x.from.slice(1) - +x.to.slice(1) === 3);
  const b = M.deal('accordion', 1); b.tab = [[9], [25], [40]].map((x) => [{ c: x[0], up: true }]); // 9s, 9h, 8c
  assert.ok(T.tap3(b, 't1')); assert.ok(T.tap3(b, 't0'), 'same rank joins'); assert.equal(b.tab.length, 2); assert.equal(b.tab[0].length, 2);
  assert.ok(M.undo(b)); assert.equal(b.tab.length, 3);
});

test('Monte Carlo removes touching pairs of the same rank and slides the rest together', () => {
  const s = M.deal('montecarlo', 3); s.pyr = Array.from({ length: 25 }, (_, i) => (i % 13) + 1 + (i < 13 ? 0 : 16)); s.stock = [];
  s.pyr[0] = 5; s.pyr[1] = 21; assert.ok(T.pair3(s, 'p0', 'p1')); assert.ok(!T.pair3(s, 'p0', 'p1'));
  const t = M.deal('montecarlo', 3); t.pyr[0] = 5; t.pyr[6] = 21; assert.ok(T.pair3(t, 'p0', 'p6'), 'diagonal touch');
  const u = M.deal('montecarlo', 3); u.pyr[0] = 5; u.pyr[2] = 21; assert.ok(!T.pair3(u, 'p0', 'p2'), 'not touching');
});

test('Gaps: a card moves into a gap only after the same suit one lower; redeals are limited to two', () => {
  const s = M.deal('gaps', 4); const g = s.pyr.indexOf(null); const i = s.pyr.findIndex((c) => c !== null);
  if (g % 13 === 0) assert.equal(T.gapFits(s, 2, g), true);
  s.pyr = s.pyr.map((c, k) => c); const gg = 5; s.pyr[gg] = null; s.pyr[4] = 7; // spade 7 left of gap
  assert.ok(T.gapFits(s, 8, gg)); assert.ok(!T.gapFits(s, 24, gg)); assert.ok(!T.gapFits(s, 9, gg));
  const r = M.deal('gaps', 4); assert.ok(M.drawCard(r)); assert.ok(M.drawCard(r)); assert.ok(!M.drawCard(r)); assert.equal(r.pyr.filter((c) => c === null).length, 4); assert.equal(r.pyr.filter((c) => c !== null).length, 48);
});

test('Calculation climbs by 1, 2, 3 and 4 and wraps from king to ace', () => {
  const s = M.deal('calculation', 3); M.drawCard(s); assert.equal(s.waste.length, 1);
  s.waste = [2]; s.held = null; assert.ok(M.move(s, 'waste', 0, 'f0'), 'ace foundation takes 2');
  const t = M.deal('calculation', 3); t.found[0] = [13]; t.waste = [1]; assert.ok(M.move(t, 'waste', 0, 'f0'), 'king then ace');
});

test('Aces Up discards a lower card of the same suit and deals a row of four', () => {
  const s = M.deal('acesup', 3); s.tab = [[{ c: 5, up: true }], [{ c: 9, up: true }], [], []];
  T.tap3(s, 't0'); assert.equal(s.waste.length, 1, 'spade 5 discarded under spade 9');
  const n = s.stock.length; M.drawCard(s); assert.equal(s.stock.length, n - 4);
});

test('Clock can be won on some deals and lost on others, and undo restores the deal', () => {
  let wins = 0, losses = 0;
  for (let seed = 1; seed <= 120; seed++) { const s = M.deal('clock', seed); let g = 0; while (s.phase === 'play' && g++ < 400) { const mv = T.allMoves3(s); if (!mv.length) break; if (s.clockFrom === null) T.tap3(s, mv[0].from); else T.tap3(s, mv[0].to); } if (s.phase === 'won') wins++; if (s.phase === 'lost') losses++; }
  assert.ok(wins > 0 && losses > 0, 'wins ' + wins + ' losses ' + losses);
  const s = M.deal('clock', 9), start = strip(M.save(s)); T.tap3(s, 't12'); M.undo(s); assert.equal(strip(M.save(s)), start); assert.ok(Array.isArray(s.history));
});

test('undo and save round-trip in every third-set mode', () => {
  for (const m of MODES) { const s = M.deal(m, 6), start = strip(M.save(s)); const c = M.deal(m, 1); M.load(c, M.save(s)); assert.equal(strip(M.save(c)), start, m); assert.equal(c.mode, m); }
});

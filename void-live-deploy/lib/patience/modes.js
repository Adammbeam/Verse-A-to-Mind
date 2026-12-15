// Patience modes beyond Klondike: FreeCell, Spider, Pyramid, TriPeaks, Golf, Yukon and Canfield, so Verse's Patience covers the solitaire styles the old machines had.
// Same card numbers as rules.js (suit = c >> 4, rank = c & 15). Piles hold {c, up}. Pile ids: 't0'.. tableau, 'f0'.. foundations, 'c0'.. free cells / reserve, 'stock', 'waste', 'pNN' pyramid cards.
import { suitOf, rankOf, isRed, rng } from './rules.js';
import * as M2 from './modes2.js';
import * as M3 from './modes3.js';
export { suitOf, rankOf, isRed };
export const MODES = {
  klondike: { name: 'Klondike', help: 'Build the four foundations up from ace to king by suit. On the table, stack cards down in alternating colours.' },
  freecell: { name: 'FreeCell', help: 'All cards are face up in eight columns. Park single cards in the four free cells. Build foundations up by suit; on the table, stack down in alternating colours.' },
  spider: { name: 'Spider', help: 'Build runs down from king to ace. A run of one suit moves together. A full same-suit run from king to ace leaves the table. Tap the deck to deal a new row.' },
  yukon: { name: 'Yukon', help: 'Like Klondike, but every card is face up and you may move any face-up card together with everything on top of it.' },
  canfield: { name: 'Canfield', help: 'Foundations start from the base card and go up by suit, wrapping from king to ace. The table builds down, wrapping too. A reserve of thirteen feeds the table. The deck turns three at a time.' },
  pyramid: { name: 'Pyramid', help: 'Remove pairs of free cards that add up to 13. Kings go alone. Tap the deck to turn cards onto the waste.' },
  tripeaks: { name: 'TriPeaks', help: 'Remove a free card that is one rank above or below the waste card, ace and king count as neighbours. Tap the deck for a new waste card. Chain removals for bonus points.' },
  golf: { name: 'Golf', help: 'Move the bottom card of a column onto the waste if it is one rank above or below it. Tap the deck for a new waste card. Clear all seven columns.' },
  ...M2.MODES2,
  ...M3.MODES3,
};
const shuffled = (seed, decks = 1, suits = null) => { const r = rng(seed), d = []; for (let k = 0; k < decks; k++) for (let s = 0; s < 4; s++) for (let v = 1; v <= 13; v++) d.push(((suits ? suits[s] : s) << 4) | v); for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } return d; };
const up = (c) => ({ c, up: true }), down = (c) => ({ c, up: false });
const base = (seed, mode) => ({ seed, mode, draw: 1, tab: [], found: [], cells: [], stock: [], waste: [], pyr: [], moves: 0, passes: 0, score: 0, chain: 0, phase: 'play', history: [], time: 0, events: [], evN: 0, redeals: 0 });

export function deal(mode, seed = 1, opt = 1) { if (M3.isMode3(mode)) return M3.deal3(mode, seed); if (M2.isMode2(mode)) return M2.deal2(mode, seed);
  const s = base(seed, mode);
  if (mode === 'spider') { const suits = opt === 1 ? [0, 0, 0, 0] : opt === 2 ? [0, 1, 0, 1] : [0, 1, 2, 3]; const d = shuffled(seed, 2, suits); s.draw = opt; let n = 0;
    for (let c = 0; c < 10; c++) { const col = [], k = c < 4 ? 6 : 5; for (let i = 0; i < k; i++) col.push(i === k - 1 ? up(d[n++]) : down(d[n++])); s.tab.push(col); }
    s.stock = d.slice(n); s.found = []; return s; }
  const d = shuffled(seed); let n = 0;
  if (mode === 'freecell') { for (let c = 0; c < 8; c++) s.tab.push([]); for (let i = 0; i < 52; i++) s.tab[i % 8].push(up(d[i])); s.cells = [null, null, null, null]; s.found = [[], [], [], []]; }
  else if (mode === 'yukon') { for (let c = 0; c < 7; c++) { const col = []; for (let k = 0; k <= c; k++) col.push(up(d[n++])); s.tab.push(col); } for (let c = 1; c < 7; c++) for (let k = 0; k < 4; k++) s.tab[c].push(up(d[n++])); s.found = [[], [], [], []]; } // Yukon: 1, 6, 7, 8, 9, 10, 11 cards, all face up
  else if (mode === 'canfield') { s.reserve = d.slice(0, 13).map(up); n = 13; const b = d[n++]; s.base = rankOf(b); s.found = [[b], [], [], []]; for (let c = 0; c < 4; c++) s.tab.push([up(d[n++])]); s.stock = d.slice(n); s.draw = 3; }
  else if (mode === 'pyramid' || mode === 'tripeaks') { for (let i = 0; i < 28; i++) s.pyr.push(d[i]); s.stock = d.slice(28); if (mode === 'tripeaks') s.waste = [s.stock.pop()]; }
  else if (mode === 'golf') { for (let c = 0; c < 7; c++) { const col = []; for (let k = 0; k < 5; k++) col.push(up(d[n++])); s.tab.push(col); } s.stock = d.slice(n); s.waste = [s.stock.pop()]; }
  return s;
}
const snap = (s) => { const h = s.history; s.history = null; const t = JSON.stringify(s); s.history = h; return t; };
const emit = (s, type, extra) => { s.events.push({ n: ++s.evN, type, ...extra }); if (s.events.length > 30) s.events.shift(); };
const remember = (s) => { s.history.push(snap(s)); if (s.history.length > 400) s.history.shift(); };
export function undo(s) { if (M3.isMode3(s.mode)) return M3.undo3(s); if (M2.isMode2(s.mode)) return M2.undo2(s); if (!s.history.length) return false; const t = JSON.parse(s.history.pop()), ev = s.events, n = s.evN, hs = s.history; for (const k of Object.keys(t)) s[k] = t[k]; s.history = hs; s.events = ev; s.evN = n; emit(s, 'undo', {}); return true; }
export const save = (s) => snap(s); // modes2 uses the same snapshot
export function load(s, t) { if (M3.isMode3(s.mode)) return M3.load3(s, t); if (M2.isMode2(s.mode)) return M2.load2(s, t); const o = JSON.parse(t); for (const k of Object.keys(o)) s[k] = o[k]; s.history = []; s.events = s.events || []; return s; }

export function pileOf(s, id) { if (id === 'stock') return s.stock; if (id === 'waste') return s.waste; if (id === 'reserve') return s.reserve; if (id[0] === 't') return s.tab[+id.slice(1)]; if (id[0] === 'f') return s.found[+id.slice(1)]; if (id[0] === 'c') return s.cells; return null; }
const top = (p) => (p && p.length ? p[p.length - 1] : null);
const cardAt = (x) => (x === null || x === undefined ? null : typeof x === 'number' ? x : x.c);
const alt = (a, b) => isRed(a) !== isRed(b);
const wrapDown = (below, above) => ((rankOf(above) - rankOf(below) + 13) % 13) === 1; // below is one lower than above, king below ace

// which pyramid cards are free (not covered)
export function pyrFree(s, i) { if (s.pyr[i] === null) return false; if (s.mode === 'tripeaks') { if (i >= 18) return true; return covers(s, i).every((j) => s.pyr[j] === null); } const row = rowOf(i), start = row * (row + 1) / 2; if (row === 6) return true; if (s.mode === 'pyramid') { const k = i - start; return s.pyr[i + row + 1] === null && s.pyr[i + row + 2] === null; } return covers(s, i).every((j) => s.pyr[j] === null); }
export const rowOf = (i) => { let r = 0; while ((r + 1) * (r + 2) / 2 <= i) r++; return r; };
function covers(s, i) { // TriPeaks: rows 0..2 are the three peaks; card at row r, k is covered by row r+1 cards
  const row = i < 3 ? 0 : i < 9 ? 1 : i < 18 ? 2 : 3, k = i < 3 ? i : i < 9 ? i - 3 : i < 18 ? i - 9 : i - 18; if (row >= 3) return [];
  // peaks: row 0 has cards 0,1,2 (peak tops); row 1: 3..8; row 2: 9..17; row 3: 18..27
  if (row === 2) { const p = Math.floor(k / 3), j = k % 3; return j === 0 ? [18 + p * 3] : j === 1 ? [18 + p * 3, 19 + p * 3] : [19 + p * 3, 20 + p * 3]; }
  if (row === 1) { const p = Math.floor(k / 2), j = k % 2; return j === 0 ? [9 + p * 3, 10 + p * 3] : [10 + p * 3, 11 + p * 3]; }
  return [3 + k * 2, 4 + k * 2];
}
const adjacent = (a, b) => { const d = Math.abs(rankOf(a) - rankOf(b)); return d === 1 || d === 12; };

// cards that would move from 'from' starting at index i
export function runAt(s, from, i) { if (M3.isMode3(s.mode)) return M3.runAt3(s, from, i); if (M2.isMode2(s.mode)) return M2.runAt2(s, from, i);
  const m = s.mode;
  if (m === 'pyramid' || m === 'tripeaks') {
    if (from === 'waste') return m === 'pyramid' && s.waste.length ? [s.waste[s.waste.length - 1]] : null;
    if (from[0] !== 'p') return null; const k = +from.slice(1); return pyrFree(s, k) ? [s.pyr[k]] : null;
  }
  if (m === 'golf') { if (from[0] !== 't') return null; const col = s.tab[+from.slice(1)]; return col.length && i === col.length - 1 ? [col[i].c] : null; }
  if (from === 'waste') return s.waste.length && i === s.waste.length - 1 ? [s.waste[i]] : null;
  if (from === 'reserve') return s.reserve.length ? [s.reserve[s.reserve.length - 1].c] : null;
  if (from[0] === 'c') { if (m === 'freecell') { const c = s.cells[+from.slice(1)]; return c === null ? null : [c]; } return null; }
  if (from[0] === 'f') { const f = s.found[+from.slice(1)]; return f && f.length && i === f.length - 1 ? [f[i]] : null; }
  if (from[0] !== 't') return null; const col = s.tab[+from.slice(1)]; if (i < 0 || i >= col.length || !col[i].up) return null;
  if (m === 'yukon') return col.slice(i).map((x) => x.c);
  for (let k = i + 1; k < col.length; k++) { const a = col[k - 1].c, b = col[k].c; if (!col[k].up) return null;
    if (m === 'spider') { if (rankOf(b) !== rankOf(a) - 1 || suitOf(b) !== suitOf(a)) return null; }
    else if (m === 'canfield') { if (!wrapDown(b, a) || !alt(a, b)) return null; }
    else if (rankOf(b) !== rankOf(a) - 1 || !alt(a, b)) return null; }
  return col.slice(i).map((x) => x.c);
}
const freeCells = (s) => s.cells.filter((c) => c === null).length, emptyCols = (s) => s.tab.filter((c) => !c.length).length;
export function legal(s, from, i, to) { if (M3.isMode3(s.mode)) return M3.legal3(); if (M2.isMode2(s.mode)) return M2.legal2(s, from, i, to);
  const m = s.mode; if (from === to) return false; const run = runAt(s, from, i); if (!run) return false; const card = run[0];
  if (m === 'pyramid') return false;
  if (m === 'tripeaks' || m === 'golf') return to === 'waste' && adjacent(card, s.waste[s.waste.length - 1]);
  if (to[0] === 'f') { if (run.length !== 1 || m === 'spider') return false; const f = s.found[+to.slice(1)], t = top(f);
    if (m === 'canfield') return t === null ? rankOf(card) === s.base : suitOf(t) === suitOf(card) && (rankOf(card) - rankOf(t) + 13) % 13 === 1;
    return t === null ? rankOf(card) === 1 : suitOf(t) === suitOf(card) && rankOf(t) === rankOf(card) - 1; }
  if (to[0] === 'c') { if (m !== 'freecell' || run.length !== 1 || from[0] === 'f') return false; return s.cells[+to.slice(1)] === null; }
  if (to[0] === 't') { const col = s.tab[+to.slice(1)], t = top(col);
    if (m === 'canfield') { if (from[0] === 'f') return false; if (!col.length) return from === 'reserve'; return t.up && wrapDown(card, t.c) && alt(card, t.c); }
    if (m === 'spider') return !t || rankOf(t.c) === rankOf(card) + 1;
    if (m === 'freecell') { const max = (freeCells(s) + 1) * Math.pow(2, emptyCols(s) - (!col.length ? 1 : 0)); if (run.length > max) return false; }
    if (m === 'yukon' && from[0] === 'f') return false;
    return !t ? (m === 'spider' || rankOf(card) === 13) : t.up && rankOf(t.c) === rankOf(card) + 1 && alt(t.c, card); }
  return false;
}
function flip(s, col) { const t = top(col); if (t && !t.up) { t.up = true; s.score += 5; emit(s, 'flip', { card: t.c }); } }
function checkSpider(s, c) { const col = s.tab[c]; if (col.length < 13) return; const run = col.slice(-13); if (!run.every((x) => x.up)) return; for (let k = 1; k < 13; k++) if (rankOf(run[k].c) !== rankOf(run[k - 1].c) - 1 || suitOf(run[k].c) !== suitOf(run[0].c)) return; if (rankOf(run[0].c) !== 13) return; col.splice(-13); s.found.push(run.map((x) => x.c)); s.score += 100; emit(s, 'cleared', { n: s.found.length }); flip(s, col); }
function won(s) { const m = s.mode; let w = false;
  if (m === 'spider') w = s.found.length === 8; else if (m === 'pyramid' || m === 'tripeaks') w = s.pyr.every((c) => c === null); else if (m === 'golf') w = s.tab.every((c) => !c.length);
  else if (m === 'canfield') w = s.found.every((f) => f.length === 13); else w = s.found.every((f) => f.length === 13);
  if (w && s.phase !== 'won') { s.phase = 'won'; emit(s, 'won', { score: s.score, moves: s.moves }); } }
function refill(s) { if (s.mode !== 'canfield') return; for (let c = 0; c < 4; c++) if (!s.tab[c].length && s.reserve.length) s.tab[c].push(s.reserve.pop()); }
export function move(s, from, i, to) { if (M3.isMode3(s.mode)) return M3.move3(s, from, i, to); if (M2.isMode2(s.mode)) return M2.move2(s, from, i, to);
  if (s.phase !== 'play' || !legal(s, from, i, to)) return false; remember(s);
  const run = runAt(s, from, i); take(s, from, i, run.length);
  const dst = pileOf(s, to);
  if (to[0] === 'c') s.cells[+to.slice(1)] = run[0]; else if (to[0] === 't') for (const c of run) dst.push(up(c)); else for (const c of run) dst.push(c);
  if (from[0] === 't') flip(s, s.tab[+from.slice(1)]);
  s.moves++; s.score += to[0] === 'f' ? 10 : 2;
  if (s.mode === 'spider') { if (from[0] === 't') checkSpider(s, +from.slice(1)); if (to[0] === 't') checkSpider(s, +to.slice(1)); }
  refill(s); emit(s, 'move', { from, to, n: run.length, card: run[0] }); won(s); return true;
}
function take(s, from, i, n) {
  if (from === 'waste') return [s.waste.pop()];
  if (from === 'reserve') return [s.reserve.pop().c];
  if (from[0] === 'c') { const c = s.cells[+from.slice(1)]; s.cells[+from.slice(1)] = null; return [c]; }
  const p = pileOf(s, from); return p.splice(i, n).map(cardAt);
}
// Pyramid and TriPeaks: tap a free card (or the waste top in Pyramid) to remove it
export function pick(s, from) {
  const m = s.mode; if (s.phase !== 'play') return false;
  if (m === 'pyramid') { const k = +from.slice(1); if (from[0] === 'p' && pyrFree(s, k) && rankOf(s.pyr[k]) === 13) { remember(s); s.pyr[k] = null; s.score += 15; s.moves++; emit(s, 'remove', { card: 13 }); won(s); return true; } return false; }
  if (m === 'tripeaks' && from[0] === 'p') { const k = +from.slice(1); if (!pyrFree(s, k) || !adjacent(s.pyr[k], s.waste[s.waste.length - 1])) return false; remember(s); s.waste.push(s.pyr[k]); s.pyr[k] = null; s.chain++; s.score += 10 * s.chain; s.moves++; emit(s, 'remove', { chain: s.chain }); won(s); return true; }
  return false;
}
export function pair(s, a, b) { // Pyramid: two free cards that add to 13
  if (s.mode !== 'pyramid' || s.phase !== 'play' || a === b) return false; const ca = cardOf(s, a), cb = cardOf(s, b); if (ca === null || cb === null) return false;
  if (rankOf(ca) + rankOf(cb) !== 13) return false; remember(s); removeCard(s, a); removeCard(s, b); s.moves++; s.score += 20; emit(s, 'remove', {}); won(s); return true;
}
function cardOf(s, id) { if (id === 'waste') return s.waste.length ? s.waste[s.waste.length - 1] : null; if (id[0] === 'p') { const k = +id.slice(1); return pyrFree(s, k) ? s.pyr[k] : null; } return null; }
function removeCard(s, id) { if (id === 'waste') s.waste.pop(); else s.pyr[+id.slice(1)] = null; }
export function drawCard(s) { if (M3.isMode3(s.mode)) return M3.drawCard3(s); if (M2.isMode2(s.mode)) return M2.drawCard2(s);
  const m = s.mode; if (s.phase !== 'play') return false;
  if (m === 'freecell' || m === 'yukon') return false;
  if (m === 'spider') { if (!s.stock.length || s.tab.some((c) => !c.length)) return false; remember(s); for (let c = 0; c < 10; c++) { s.tab[c].push(up(s.stock.pop())); } for (let c = 0; c < 10; c++) checkSpider(s, c); s.moves++; emit(s, 'draw', { n: 10 }); won(s); return true; }
  if (m === 'pyramid') { if (!s.stock.length) { if (!s.waste.length || s.redeals >= 2) return false; remember(s); s.stock = s.waste.slice().reverse(); s.waste = []; s.redeals++; emit(s, 'recycle', { passes: s.redeals }); return true; } remember(s); s.waste.push(s.stock.pop()); s.moves++; emit(s, 'draw', { n: 1 }); return true; }
  if (m === 'tripeaks' || m === 'golf') { if (!s.stock.length) return false; remember(s); s.waste.push(s.stock.pop()); s.chain = 0; s.moves++; emit(s, 'draw', { n: 1 }); return true; }
  if (m === 'canfield') { if (!s.stock.length) { if (!s.waste.length) return false; remember(s); s.stock = s.waste.slice().reverse(); s.waste = []; s.passes++; emit(s, 'recycle', { passes: s.passes }); return true; } remember(s); const n = Math.min(3, s.stock.length); for (let k = 0; k < n; k++) s.waste.push(s.stock.pop()); s.moves++; emit(s, 'draw', { n }); return true; }
  return false;
}
const sources = (s) => { const out = [], m = s.mode;
  if (m === 'pyramid' || m === 'tripeaks') { for (let k = 0; k < 28; k++) if (pyrFree(s, k)) out.push(['p' + k, 0]); if (m === 'pyramid' && s.waste.length) out.push(['waste', s.waste.length - 1]); return out; }
  if (s.waste.length && (m === 'canfield')) out.push(['waste', s.waste.length - 1]);
  if (m === 'canfield' && s.reserve.length) out.push(['reserve', s.reserve.length - 1]);
  if (m === 'freecell') for (let c = 0; c < 4; c++) if (s.cells[c] !== null) out.push(['c' + c, 0]);
  if (m !== 'golf') for (let f = 0; f < s.found.length; f++) if (s.found[f].length && m !== 'spider') out.push(['f' + f, s.found[f].length - 1]);
  for (let c = 0; c < s.tab.length; c++) { const col = s.tab[c]; if (m === 'golf') { if (col.length) out.push(['t' + c, col.length - 1]); continue; } for (let i = 0; i < col.length; i++) if (col[i].up) out.push(['t' + c, i]); }
  return out; };
const targets = (s) => { const out = [], m = s.mode; if (m === 'tripeaks' || m === 'golf') return ['waste']; if (m === 'pyramid') return [];
  if (m !== 'spider') for (let f = 0; f < 4; f++) out.push('f' + f); if (m === 'freecell') for (let c = 0; c < 4; c++) out.push('c' + c); for (let c = 0; c < s.tab.length; c++) out.push('t' + c); return out; };
export function allMoves(s) { if (M3.isMode3(s.mode)) return M3.allMoves3(s); if (M2.isMode2(s.mode)) return M2.allMoves2(s);
  const out = [], m = s.mode;
  if (m === 'pyramid') { const src = sources(s); for (const [a] of src) { if (a[0] === 'p' && rankOf(s.pyr[+a.slice(1)]) === 13) out.push({ from: a, i: 0, to: a, w: 3, pick: true }); } for (let x = 0; x < src.length; x++) for (let y = x + 1; y < src.length; y++) if (pairOk(s, src[x][0], src[y][0])) out.push({ from: src[x][0], i: 0, to: src[y][0], w: 3, pair: true }); return out; }
  if (m === 'tripeaks') { for (const [a] of sources(s)) if (legalTri(s, a)) out.push({ from: a, i: 0, to: 'waste', w: 3, pick: true }); return out; }
  for (const [from, i] of sources(s)) for (const to of targets(s)) { if (!legal(s, from, i, to)) continue; if (from[0] === 'f' && to[0] !== 't' ) continue;
    let w = to[0] === 'f' ? 3 : 1; if (from[0] === 't' && to[0] === 't' && i === 0 && !s.tab[+to.slice(1)].length) w = -1; if (from[0] === 'c' && to[0] === 'c') continue; out.push({ from, i, to, w }); }
  return out.sort((a, b) => b.w - a.w);
}
const legalTri = (s, a) => a[0] === 'p' && pyrFree(s, +a.slice(1)) && adjacent(s.pyr[+a.slice(1)], s.waste[s.waste.length - 1]);
const pairOk = (s, a, b) => { const ca = cardOf(s, a), cb = cardOf(s, b); return ca !== null && cb !== null && rankOf(ca) !== 13 && rankOf(ca) + rankOf(cb) === 13; };
export const hint = (s) => M3.isMode3(s.mode) ? M3.hint3(s) : M2.isMode2(s.mode) ? M2.hint2(s) : hint1(s);
const hint1 = (s) => allMoves(s)[0] || ((s.stock.length || ((s.mode === 'canfield' || s.mode === 'pyramid') && s.waste.length)) && s.mode !== 'freecell' && s.mode !== 'yukon' ? { from: 'stock' } : null);
export function sendHome(s, from, i) { if (M2.isMode2(s.mode)) return M2.sendHome2(s, from, i); if (s.mode === 'spider' || s.mode === 'golf' || s.mode === 'tripeaks' || s.mode === 'pyramid') return false; for (let f = 0; f < 4; f++) if (legal(s, from, i, 'f' + f)) return move(s, from, i, 'f' + f); return false; }
export const canAuto = (s) => false;
export const autoStep = (s) => false;
export const lost = (s) => M3.isMode3(s.mode) ? M3.lost3(s) : M2.isMode2(s.mode) ? M2.lost2(s) : lost1(s);
const lost1 = (s) => s.phase === 'play' && !allMoves(s).length && !(hint(s) && hint(s).from === 'stock') && !(s.mode === 'spider' && s.stock.length);

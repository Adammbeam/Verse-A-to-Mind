// Patience modes, third set: Clock, Accordion, Calculation, Aces Up, Gaps and Monte Carlo.
// Same state shape as modes.js. Grid games use s.pyr as a flat grid (null = empty). Pile ids: 'tN' piles, 'pNN' grid cells, 'stock', 'waste'.
import { suitOf, rankOf, rng } from './rules.js';
export const MODES3 = {
  clock: { name: 'Clock', help: 'Thirteen piles of four, face down: twelve around a clock face and one in the middle for the kings. Tap a pile to turn up its top card, then tap the pile where it belongs (ace at one o\'clock, jack at eleven, queen at twelve, king in the middle). You win if every card is turned up before the fourth king.' },
  accordion: { name: 'Accordion', help: 'Cards lie in a row. Move a card onto its neighbour to the left, or onto the card three places to the left, if they share a rank or a suit. Squeeze the whole row into one pile.' },
  calculation: { name: 'Calculation', help: 'Four foundations start at ace, 2, 3 and 4 and climb by 1, 2, 3 and 4, wrapping past king. Four waste piles hold cards you are not ready to use. Tap the deck to turn a card, then tap where it goes.' },
  acesup: { name: 'Aces Up', help: 'Tap the deck to deal one card onto each of the four piles. Discard a top card if another pile shows a higher card of the same suit (ace is high). Move a top card to an empty pile. Leave only the four aces.' },
  gaps: { name: 'Gaps', help: 'Four rows of thirteen, with the aces taken out to leave gaps. Tap a card, then a gap, to move it there if it follows the same suit one rank higher than the card on the gap\'s left. A gap at the left edge takes a 2. Tap the deck to gather and redeal, twice at most.' },
  montecarlo: { name: 'Monte Carlo', help: 'Five rows of five. Tap two touching cards of the same rank, even diagonally, to remove them. The cards slide together and the deck fills the empty spaces. Clear the whole deck.' },
};
export const isMode3 = (m) => Object.prototype.hasOwnProperty.call(MODES3, m);
const up = (c) => ({ c, up: true });
function shuffled(seed) { const r = rng(seed), d = []; for (let s = 0; s < 4; s++) for (let v = 1; v <= 13; v++) d.push((s << 4) | v); for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } return d; }
export function deal3(mode, seed = 1) {
  const s = { seed, mode, draw: 1, tab: [], found: [], cells: [], stock: [], waste: [], pyr: [], reserve: [], moves: 0, passes: 0, score: 0, chain: 0, phase: 'play', history: [], time: 0, events: [], evN: 0, redeals: 0, held: null, clockFrom: null };
  const d = shuffled(seed); let n = 0;
  if (mode === 'clock') { for (let p = 0; p < 13; p++) { const col = []; for (let k = 0; k < 4; k++) col.push({ c: d[n++], up: false }); s.tab.push(col); } }
  else if (mode === 'accordion') { for (const c of d) s.tab.push([up(c)]); }
  else if (mode === 'calculation') { for (let f = 0; f < 4; f++) { const k = d.findIndex((c, i) => i >= 0 && rankOf(c) === f + 1 && !s.found.some((x) => x.includes(c))); s.found.push([d.splice(k, 1)[0]]); } s.stock = d; for (let w = 0; w < 4; w++) s.tab.push([]); }
  else if (mode === 'acesup') { for (let c = 0; c < 4; c++) s.tab.push([]); s.stock = d; for (let c = 0; c < 4; c++) s.tab[c].push(up(s.stock.pop())); }
  else if (mode === 'gaps') { const rest = d.filter((c) => rankOf(c) !== 1); for (let r = 0; r < 4; r++) { for (let c = 0; c < 12; c++) s.pyr.push(rest[r * 12 + c]); s.pyr.push(null); } }
  else if (mode === 'montecarlo') { s.pyr = d.slice(0, 25); s.stock = d.slice(25); settle(s); }
  return s;
}
const snap = (s) => { const h = s.history; s.history = null; const t = JSON.stringify(s); s.history = h; return t; };
const emit = (s, type, extra) => { s.events.push({ n: ++s.evN, type, ...extra }); if (s.events.length > 30) s.events.shift(); };
const remember = (s) => { s.history.push(snap(s)); if (s.history.length > 400) s.history.shift(); };
export function undo3(s) { if (!s.history.length) return false; const t = JSON.parse(s.history.pop()), ev = s.events, n = s.evN, hs = s.history; for (const k of Object.keys(t)) s[k] = t[k]; s.history = hs; s.events = ev; s.evN = n; s.held = null; s.clockFrom = null; emit(s, 'undo', {}); return true; }
export const save3 = (s) => snap(s);
export function load3(s, t) { const o = JSON.parse(t); for (const k of Object.keys(o)) s[k] = o[k]; s.history = []; s.events = s.events || []; s.held = null; s.clockFrom = null; return s; }
const top = (p) => (p && p.length ? p[p.length - 1] : null);
function won(s, w) { if (w && s.phase !== 'won') { s.phase = 'won'; emit(s, 'won', { score: s.score, moves: s.moves }); } }
// ---------- Monte Carlo
function settle(s) { // rows slide left, then columns slide up, then the stock fills empty cells left to right, top to bottom
  for (let pass = 0; pass < 2; pass++) { for (let r = 0; r < 5; r++) { const row = []; for (let c = 0; c < 5; c++) if (s.pyr[r * 5 + c] !== null) row.push(s.pyr[r * 5 + c]); while (row.length < 5) row.push(null); for (let c = 0; c < 5; c++) s.pyr[r * 5 + c] = row[c]; }
    for (let c = 0; c < 5; c++) { const col = []; for (let r = 0; r < 5; r++) if (s.pyr[r * 5 + c] !== null) col.push(s.pyr[r * 5 + c]); while (col.length < 5) col.push(null); for (let r = 0; r < 5; r++) s.pyr[r * 5 + c] = col[r]; } }
  for (let i = 0; i < 25; i++) if (s.pyr[i] === null && s.stock.length) s.pyr[i] = s.stock.pop();
}
const touching = (a, b) => { const ra = Math.floor(a / 5), ca = a % 5, rb = Math.floor(b / 5), cb = b % 5; return a !== b && Math.abs(ra - rb) <= 1 && Math.abs(ca - cb) <= 1; };
export function pair3(s, a, b) { if (s.mode !== 'montecarlo' || s.phase !== 'play') return false; const i = +a.slice(1), j = +b.slice(1); if (s.pyr[i] === null || s.pyr[j] === null || !touching(i, j) || rankOf(s.pyr[i]) !== rankOf(s.pyr[j])) return false;
  remember(s); s.pyr[i] = null; s.pyr[j] = null; s.moves++; s.score += 10; emit(s, 'remove', {}); settle(s); won(s, s.pyr.every((c) => c === null)); return true; }
// ---------- Gaps
const gapLeft = (s, g) => (g % 13 === 0 ? null : s.pyr[g - 1]);
export function gapFits(s, card, g) { if (s.pyr[g] !== null) return false; const left = gapLeft(s, g); if (left === null) return rankOf(card) === 2; return suitOf(left) === suitOf(card) && rankOf(card) === rankOf(left) + 1; }
export function gapMove(s, from, g) { if (s.mode !== 'gaps' || s.phase !== 'play' || from[0] !== 'p') return false; const i = +from.slice(1), card = s.pyr[i]; if (card === null || !gapFits(s, card, g)) return false;
  remember(s); s.pyr[g] = card; s.pyr[i] = null; s.moves++; s.score += 5; emit(s, 'move', { from, to: 'p' + g }); won(s, gapSolved(s)); return true; }
function gapSolved(s) { for (let r = 0; r < 4; r++) { let prev = 1, suit = null; for (let c = 0; c < 13; c++) { const x = s.pyr[r * 13 + c]; if (c === 12) { if (x !== null) return false; continue; } if (x === null || rankOf(x) !== prev + 1) return false; if (suit === null) suit = suitOf(x); else if (suitOf(x) !== suit) return false; prev++; } } return true; }
// ---------- tap handling for the third set; returns true when the tap did something
export function tap3(s, pile) {
  const m = s.mode; if (s.phase !== 'play') return false;
  if (m === 'clock') { const p = +pile.slice(1); if (pile[0] !== 't') return false; const col = s.tab[p];
    if (s.clockFrom === null) { if (!col.length) return false; remember(s); const t = col[col.length - 1]; if (!t.up) { t.up = true; } s.clockFrom = p; return true; }
    const src = s.tab[s.clockFrom], card = top(src).c, home = rankOf(card) === 13 ? 12 : rankOf(card) - 1;
    if (p !== home) { s.clockFrom = null; return false; }
    src.pop(); if (home === 12) s.tab[12].unshift({ c: card, up: true }); else s.tab[home].unshift({ c: card, up: true });
    s.clockFrom = null; s.moves++; s.score += 2; emit(s, 'move', { from: pile, to: 't' + home });
    const kings = s.tab[12].filter((x) => rankOf(x.c) === 13 && x.up).length; if (s.tab.every((c) => c.every((x) => x.up))) won(s, true); else if (kings >= 4 && rankOf(card) === 13) { s.phase = 'lost'; emit(s, 'lost', {}); }
    return true; }
  if (m === 'accordion') { if (pile[0] !== 't') return false; const p = +pile.slice(1); if (s.held === null) { s.held = p; return true; } const from = s.held; s.held = null; return accordionMove(s, from, p); }
  if (m === 'calculation') { if (pile === 'stock') { if (s.stock.length) { remember(s); s.waste.push(s.stock.pop()); s.held = 'waste'; emit(s, 'draw', { n: 1 }); } return true; }
    if (s.held === null) { if ((pile === 'waste' && s.waste.length) || (pile[0] === 't' && s.tab[+pile.slice(1)].length)) s.held = pile; return true; }
    const from = s.held; if (from === pile) { s.held = null; return true; } const ok = calcMove(s, from, pile); s.held = ok ? null : (pile === 'waste' || pile[0] === 't' ? pile : null); return ok; }
  if (m === 'acesup') { if (pile === 'stock') return drawCard3(s); if (pile[0] !== 't') return false; const p = +pile.slice(1);
    if (s.held === null) { if (!s.tab[p].length) return false; if (acesDiscardable(s, p)) return acesDiscard(s, p); s.held = p; return true; }
    const from = s.held; s.held = null; if (from === p) return acesDiscardable(s, p) ? acesDiscard(s, p) : false; return acesMove(s, from, p); }
  if (m === 'gaps') { if (pile === 'stock') return drawCard3(s); if (pile[0] !== 'p') return false; const i = +pile.slice(1);
    if (s.pyr[i] === null) { if (s.held === null) return false; const from = s.held; s.held = null; return gapMove(s, 'p' + from, i); }
    s.held = s.held === i ? null : i; return true; }
  if (m === 'montecarlo') { if (pile[0] !== 'p') return false; const i = +pile.slice(1); if (s.pyr[i] === null) return false;
    if (s.held === null) { s.held = i; return true; } const from = s.held; if (from === i) { s.held = null; return true; } if (pair3(s, 'p' + from, 'p' + i)) { s.held = null; return true; } s.held = i; return true; }
  return false;
}
function accordionMove(s, from, to) { const d = from - to; if (!(d === 1 || d === 3) || to < 0) return false; const a = top(s.tab[from]).c, b = top(s.tab[to]).c; if (rankOf(a) !== rankOf(b) && suitOf(a) !== suitOf(b)) return false;
  remember(s); s.tab[to] = s.tab[from].concat(s.tab[to]); s.tab.splice(from, 1); s.moves++; s.score += 5; emit(s, 'move', { from: 't' + from, to: 't' + to }); won(s, s.tab.length === 1); return true; }
const calcBase = (f) => f + 1;
function calcFits(s, card, f) { const pile = s.found[f], t = top(pile), step = f + 1; const want = ((rankOf(t) - 1 + step) % 13) + 1; return rankOf(card) === want; }
function calcMove(s, from, to) { if (to[0] !== 'f' && to[0] !== 't') return false; const card = from === 'waste' ? top(s.waste) : top(s.tab[+from.slice(1)]); if (card === null || card === undefined) return false;
  if (to[0] === 'f') { if (!calcFits(s, card, +to.slice(1))) return false; } else if (from !== 'waste') return false;
  remember(s); if (from === 'waste') s.waste.pop(); else s.tab[+from.slice(1)].pop();
  if (to[0] === 'f') s.found[+to.slice(1)].push(card); else s.tab[+to.slice(1)].push(up(card));
  s.moves++; s.score += to[0] === 'f' ? 10 : 1; emit(s, 'move', { from, to }); won(s, s.found.every((f) => f.length === 13)); return true; }
const aceHigh = (c) => (rankOf(c) === 1 ? 14 : rankOf(c));
function acesDiscardable(s, p) { const t = top(s.tab[p]); if (!t || rankOf(t.c) === 1) return false; return s.tab.some((c, k) => k !== p && c.length && suitOf(top(c).c) === suitOf(t.c) && aceHigh(top(c).c) > aceHigh(t.c)); }
function acesDiscard(s, p) { remember(s); s.waste.push(s.tab[p].pop().c); s.moves++; s.score += 5; emit(s, 'remove', {}); acesCheck(s); return true; }
function acesMove(s, from, to) { if (!s.tab[from].length || s.tab[to].length) return false; remember(s); s.tab[to].push(s.tab[from].pop()); s.moves++; emit(s, 'move', { from: 't' + from, to: 't' + to }); return true; }
function acesCheck(s) { won(s, !s.stock.length && s.tab.every((c) => c.length === 1 && rankOf(c[0].c) === 1)); }
export function drawCard3(s) { const m = s.mode; if (s.phase !== 'play') return false;
  if (m === 'calculation') { if (!s.stock.length) return false; remember(s); s.waste.push(s.stock.pop()); s.held = null; s.moves++; emit(s, 'draw', { n: 1 }); return true; }
  if (m === 'acesup') { if (!s.stock.length) return false; remember(s); for (let c = 0; c < 4; c++) if (s.stock.length) s.tab[c].push(up(s.stock.pop())); s.moves++; emit(s, 'draw', { n: 4 }); return true; }
  if (m === 'gaps') { if (s.redeals >= 2) return false; remember(s); const rest = s.pyr.filter((c) => c !== null); const order = []; for (let r = 0; r < 4; r++) { const row = []; for (let c = 0; c < 13; c++) { const x = s.pyr[r * 13 + c]; row.push(x); } order.push(row); }
    // gather: keep completed runs from the left of each row in place, shuffle the rest with a seeded shuffle, and lay them back leaving the aces out
    const keep = order.map((row) => { let k = 0; while (k < 12 && row[k] !== null && rankOf(row[k]) === k + 2 && (k === 0 || (row[k - 1] !== null && suitOf(row[k - 1]) === suitOf(row[k])))) k++; return row.slice(0, k); });
    const kept = new Set(keep.flat()); const pool = rest.filter((c) => !kept.has(c)); const rr = rng(s.seed + 101 * (s.redeals + 1)); for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rr() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const grid = []; for (let r = 0; r < 4; r++) { const row = keep[r].slice(); while (row.length < 12) row.push(pool.pop()); row.push(null); for (const x of row) grid.push(x); } s.pyr = grid; s.redeals++; s.moves++; emit(s, 'recycle', { passes: s.redeals }); return true; }
  return false;
}
export function allMoves3(s) { const out = [], m = s.mode; if (s.phase !== 'play') return out;
  if (m === 'accordion') { for (let p = 1; p < s.tab.length; p++) for (const d of [1, 3]) { const to = p - d; if (to < 0) continue; const a = top(s.tab[p]).c, b = top(s.tab[to]).c; if (rankOf(a) === rankOf(b) || suitOf(a) === suitOf(b)) out.push({ from: 't' + p, i: 0, to: 't' + to, w: d === 3 ? 2 : 1 }); } }
  else if (m === 'montecarlo') { for (let a = 0; a < 25; a++) for (let b = a + 1; b < 25; b++) if (s.pyr[a] !== null && s.pyr[b] !== null && touching(a, b) && rankOf(s.pyr[a]) === rankOf(s.pyr[b])) out.push({ from: 'p' + a, i: 0, to: 'p' + b, w: 1, pair: true }); }
  else if (m === 'gaps') { for (let g = 0; g < 52; g++) if (s.pyr[g] === null) for (let i = 0; i < 52; i++) if (s.pyr[i] !== null && gapFits(s, s.pyr[i], g)) out.push({ from: 'p' + i, i: 0, to: 'p' + g, w: 1, gap: true }); }
  else if (m === 'acesup') { for (let p = 0; p < 4; p++) { if (acesDiscardable(s, p)) out.push({ from: 't' + p, i: 0, to: 'discard', w: 3, discard: true }); if (s.tab[p].length) for (let q = 0; q < 4; q++) if (!s.tab[q].length) out.push({ from: 't' + p, i: 0, to: 't' + q, w: 1 }); } }
  else if (m === 'calculation') { const src = []; if (s.waste.length) src.push('waste'); for (let t = 0; t < 4; t++) if (s.tab[t].length) src.push('t' + t);
    for (const from of src) { const card = from === 'waste' ? top(s.waste) : top(s.tab[+from.slice(1)]); for (let f = 0; f < 4; f++) if (calcFits(s, card, f)) out.push({ from, i: 0, to: 'f' + f, w: 3 }); if (from === 'waste') for (let t = 0; t < 4; t++) out.push({ from, i: 0, to: 't' + t, w: 0 }); } }
  else if (m === 'clock') { if (s.clockFrom !== null) { const card = top(s.tab[s.clockFrom]).c; out.push({ from: 't' + s.clockFrom, i: 0, to: 't' + (rankOf(card) === 13 ? 12 : rankOf(card) - 1), w: 1, clock: true }); } else { const p = s.tab.findIndex((c) => c.length && !top(c).up); const q = p >= 0 ? p : s.tab.findIndex((c) => c.length); if (q >= 0) out.push({ from: 't' + q, i: 0, to: 't' + q, w: 1, clock: true }); } }
  return out;
}
export const hint3 = (s) => allMoves3(s).find((x) => x.w > 0) || (s.stock.length && (s.mode === 'acesup' || s.mode === 'calculation') ? { from: 'stock' } : s.mode === 'gaps' && s.redeals < 2 ? { from: 'stock' } : null);
export const lost3 = (s) => s.phase === 'lost' || (s.phase === 'play' && !allMoves3(s).length && !hint3(s));
export const runAt3 = (s, from, i) => null;
export const legal3 = () => false;
export const move3 = (s, from, i, to) => { if (s.mode === 'gaps' && to[0] === 'p') return gapMove(s, from, +to.slice(1)); if (s.mode === 'montecarlo') return pair3(s, from, to); if (s.mode === 'accordion' || s.mode === 'calculation' || s.mode === 'acesup' || s.mode === 'clock') { const a = tap3(s, from); if (s.mode === 'clock' || s.mode === 'accordion' || s.mode === 'calculation' || s.mode === 'acesup') { if (s.mode === 'acesup' && to === 'discard') return a; return tap3(s, to) || a; } } return false; };

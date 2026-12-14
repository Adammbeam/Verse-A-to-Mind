// Patience rules: Verse's solitaire (Klondike), built to beat the text-terminal PATIENCE of the Wang VS. Pure and seeded, so a daily deal is the same for everyone.
// Places: 't0'..'t6' tableau columns, 'f0'..'f3' foundations, 'stock', 'waste'. A card is a number 0..51: suit = c >> 4 (0 spade, 1 heart, 2 diamond, 3 club), rank = c & 15 (1 ace .. 13 king).
export const suitOf = (c) => c >> 4, rankOf = (c) => c & 15, isRed = (c) => { const s = suitOf(c); return s === 1 || s === 2; };
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const seedOf = (text) => { let h = 2166136261; for (const c of String(text)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

export function deal(seed = 1, draw = 1) {
  const r = rng(seed), deck = []; for (let s = 0; s < 4; s++) for (let k = 1; k <= 13; k++) deck.push((s << 4) | k);
  for (let i = 51; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  const tab = []; let n = 0;
  for (let c = 0; c < 7; c++) { const col = []; for (let k = 0; k <= c; k++) col.push({ c: deck[n++], up: k === c }); tab.push(col); }
  return { seed, draw, tab, found: [[], [], [], []], stock: deck.slice(n), waste: [], moves: 0, passes: 0, score: 0, phase: 'play', history: [], time: 0, events: [], evN: 0 };
}
const snap = (s) => JSON.stringify({ tab: s.tab, found: s.found, stock: s.stock, waste: s.waste, moves: s.moves, passes: s.passes, score: s.score, phase: s.phase });
const restore = (s, t) => Object.assign(s, JSON.parse(t));
const emit = (s, type, extra) => { s.events.push({ n: ++s.evN, type, ...extra }); if (s.events.length > 30) s.events.shift(); };
const remember = (s) => { s.history.push(snap(s)); if (s.history.length > 400) s.history.shift(); };

export const pileOf = (s, id) => (id === 'stock' ? s.stock : id === 'waste' ? s.waste : id[0] === 't' ? s.tab[+id.slice(1)] : id[0] === 'f' ? s.found[+id.slice(1)] : null);
export const topOf = (p) => (p.length ? p[p.length - 1] : null);
export const cardOf = (x) => (typeof x === 'number' ? x : x.c);

// can the card land on the top of a tableau column?
export function canStack(card, toTop) { return toTop === null ? rankOf(card) === 13 : toTop.up && rankOf(toTop.c) === rankOf(card) + 1 && isRed(toTop.c) !== isRed(card); }
export function canFound(card, found) { const t = topOf(found); return t === null ? rankOf(card) === 1 : suitOf(t) === suitOf(card) && rankOf(t) === rankOf(card) - 1; }

// the cards that would move from 'from' starting at index i (a tableau run, or the top card of the waste or a foundation)
export function runAt(s, from, i) {
  if (from === 'waste') return i === s.waste.length - 1 && s.waste.length ? [s.waste[s.waste.length - 1]] : null;
  if (from[0] === 'f') { const f = pileOf(s, from); return i === f.length - 1 && f.length ? [f[f.length - 1]] : null; }
  if (from[0] !== 't') return null; const col = pileOf(s, from); if (i < 0 || i >= col.length || !col[i].up) return null;
  for (let k = i + 1; k < col.length; k++) if (!col[k].up || rankOf(col[k].c) !== rankOf(col[k - 1].c) - 1 || isRed(col[k].c) === isRed(col[k - 1].c)) return null;
  return col.slice(i).map((x) => x.c);
}
export function legal(s, from, i, to) {
  const run = runAt(s, from, i); if (!run || from === to) return false;
  if (to[0] === 'f') return run.length === 1 && canFound(run[0], pileOf(s, to));
  if (to[0] === 't') return canStack(run[0], topOf(pileOf(s, to)));
  return false;
}
function flipTop(s, col) { const t = topOf(col); if (t && !t.up) { t.up = true; s.score += 5; emit(s, 'flip', { card: t.c }); return true; } return false; }
export function move(s, from, i, to) {
  if (s.phase !== 'play' || !legal(s, from, i, to)) return false; remember(s);
  const src = pileOf(s, from), dst = pileOf(s, to), run = runAt(s, from, i);
  const cards = src.splice(i, src.length - i);
  if (to[0] === 't') for (const c of cards) dst.push({ c: cardOf(c), up: true }); else for (const c of cards) dst.push(cardOf(c));
  if (from[0] === 't') flipTop(s, src);
  s.moves++;
  if (to[0] === 'f') s.score += 10; else if (from[0] === 'f') s.score -= 15; else if (from === 'waste') s.score += 5;
  s.score = Math.max(0, s.score);
  emit(s, 'move', { from, to, n: run.length, card: run[0] });
  if (s.found.every((f) => f.length === 13)) { s.phase = 'won'; emit(s, 'won', { score: s.score, moves: s.moves }); }
  return true;
}
// stock: draw 'draw' cards; an empty stock turns the waste back over (a pass)
export function drawCard(s) {
  if (s.phase !== 'play') return false;
  if (!s.stock.length) { if (!s.waste.length) return false; remember(s); s.stock = s.waste.slice().reverse(); s.waste = []; s.passes++; emit(s, 'recycle', { passes: s.passes }); return true; }
  remember(s); const n = Math.min(s.draw, s.stock.length); for (let k = 0; k < n; k++) s.waste.push(s.stock.pop()); s.moves++; emit(s, 'draw', { n }); return true;
}
export function undo(s) { if (!s.history.length) return false; const ev = s.events, n = s.evN; restore(s, s.history.pop()); s.events = ev; s.evN = n; emit(s, 'undo', {}); return true; }

// every legal move, best first: to a foundation, uncovering a face-down card or emptying the waste, then the rest
export function allMoves(s) {
  const out = [], srcs = [];
  if (s.waste.length) srcs.push(['waste', s.waste.length - 1]);
  for (let f = 0; f < 4; f++) if (s.found[f].length) srcs.push(['f' + f, s.found[f].length - 1]);
  for (let c = 0; c < 7; c++) for (let i = 0; i < s.tab[c].length; i++) if (s.tab[c][i].up) srcs.push(['t' + c, i]);
  for (const [from, i] of srcs) for (const to of ['f0', 'f1', 'f2', 'f3', 't0', 't1', 't2', 't3', 't4', 't5', 't6']) {
    if (!legal(s, from, i, to)) continue;
    const col = from[0] === 't' ? s.tab[+from.slice(1)] : null, uncovers = col && i > 0 && !col[i - 1].up, king = col && i === 0 && rankOf(col[0].c) === 13;
    if (to[0] === 't' && king) continue; // a king with its whole column moved to an empty column changes nothing
    if (from[0] === 'f' && to[0] === 't') continue;
    if (from[0] === 'f' && to[0] === 'f') continue; // foundation to foundation is never progress // legal, but rarely a hint
    let w = to[0] === 'f' ? 3 : uncovers ? 2 : from === 'waste' ? 1 : 0;
    if (from[0] === 't' && to[0] === 't' && !uncovers) w = -1;
    out.push({ from, i, to, w });
  }
  return out.sort((a, b) => b.w - a.w);
}
export const hint = (s) => allMoves(s)[0] || (s.stock.length || s.waste.length ? { from: 'stock' } : null);
export function sendHome(s, from, i) { for (let f = 0; f < 4; f++) if (legal(s, from, i, 'f' + f)) return move(s, from, i, 'f' + f); return false; }
// auto-finish is safe once no card is face down and the stock and waste are empty
export const canAuto = (s) => s.phase === 'play' && !s.stock.length && !s.waste.length && s.tab.every((col) => col.every((x) => x.up));
export function autoStep(s) { if (!canAuto(s)) return false; for (const m of allMoves(s)) if (m.to[0] === 'f') return move(s, m.from, m.i, m.to); return false; }
export const save = (s) => snap(s);
// saves made before the fix can hold bare numbers in a column; they are face-up cards
export function tidy(s) { for (const col of s.tab) for (let i = 0; i < col.length; i++) if (typeof col[i] === 'number') col[i] = { c: col[i], up: true }; return s; }
export function load(s, t) { restore(s, t); tidy(s); s.history = []; return s; }

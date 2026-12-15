// Patience modes, second set: tableau solitaires with one-card or group moves. Forty Thieves, Scorpion, Spiderette, Baker's Dozen, Baker's Game.
// Same state shape and pile ids as modes.js, so the page can play them the same way.
import { suitOf, rankOf, isRed, rng } from './rules.js';
export const MODES2 = {
  fortythieves: { name: 'Forty Thieves', help: 'Two decks. Build the eight foundations up from ace to king by suit. On the table, build down by one in the same suit, one card at a time. Any card may fill an empty column. Tap the deck to turn one card.' },
  scorpion: { name: 'Scorpion', help: 'Move any face-up card with everything on it onto a card one rank higher, any suit. A king group may fill an empty column. A full run from king to ace in one suit leaves the table. Tap the deck to deal the last three cards.' },
  spiderette: { name: 'Spiderette', help: 'One-deck Spider. Build runs down by one, any suit, but only a run of one suit moves together. A full same-suit run from king to ace leaves the table. Tap the deck to deal a new row.' },
  bakersdozen: { name: "Baker's Dozen", help: 'Thirteen columns of four, with every king moved to the bottom of its column. Move one card onto a card one rank higher, any suit. Foundations build up from ace by suit. Empty columns stay empty.' },
  eightoff: { name: 'Eight Off', help: 'All cards face up in eight columns, with eight free cells on the side. Build down by one in the same suit. Only same-suit runs move together. Foundations build up from ace by suit.' },
  simplesimon: { name: 'Simple Simon', help: 'Ten columns, all face up. Build down by one, any suit. Only a same-suit run moves together. A full same-suit run from king to ace leaves the table. Any card may fill an empty column.' },
  beleaguered: { name: 'Beleaguered Castle', help: 'The four aces start in the middle. Eight columns of six surround them. Build the foundations up by suit. On the table, build down by one, any suit, one card at a time. Any card may fill an empty column.' },
  labellelucie: { name: 'La Belle Lucie', help: 'Seventeen fans of three cards, all face up. Move one card onto a card one rank higher in the same suit. Foundations build up from ace by suit. When stuck, gather the fans and deal again, twice at most.' },
  russian: { name: 'Russian Solitaire', help: 'Klondike with every card face up, but the table builds down by one in the same suit. Groups move only as a same-suit run. Foundations build up from ace by suit.' },
  bakersgame: { name: "Baker's Game", help: 'FreeCell where the table builds down by one in the same suit. Park single cards in the four free cells. Foundations build up from ace by suit.' },
};
const up = (c) => ({ c, up: true }), down = (c) => ({ c, up: false });
function shuffled(seed, decks = 1) { const r = rng(seed), d = []; for (let k = 0; k < decks; k++) for (let s = 0; s < 4; s++) for (let v = 1; v <= 13; v++) d.push((s << 4) | v); for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } return d; }
export const isMode2 = (m) => Object.prototype.hasOwnProperty.call(MODES2, m);
export function deal2(mode, seed = 1) {
  const s = { seed, mode, draw: 1, tab: [], found: [], cells: [], stock: [], waste: [], pyr: [], reserve: [], moves: 0, passes: 0, score: 0, chain: 0, phase: 'play', history: [], time: 0, events: [], evN: 0, redeals: 0 };
  let n = 0;
  if (mode === 'fortythieves') { const d = shuffled(seed, 2); for (let c = 0; c < 10; c++) { const col = []; for (let k = 0; k < 4; k++) col.push(up(d[n++])); s.tab.push(col); } s.stock = d.slice(n); s.found = Array.from({ length: 8 }, () => []); return s; }
  const d = shuffled(seed);
  if (mode === 'scorpion') { for (let c = 0; c < 7; c++) { const col = []; for (let k = 0; k < 7; k++) col.push(c < 4 && k < 3 ? down(d[n++]) : up(d[n++])); s.tab.push(col); } s.stock = d.slice(n); }
  else if (mode === 'spiderette') { for (let c = 0; c < 7; c++) { const col = []; for (let k = 0; k <= c; k++) col.push(k === c ? up(d[n++]) : down(d[n++])); s.tab.push(col); } s.stock = d.slice(n); }
  else if (mode === 'bakersdozen') { for (let c = 0; c < 13; c++) { const col = []; for (let k = 0; k < 4; k++) col.push(up(d[n++])); const ki = col.findIndex((x) => rankOf(x.c) === 13); if (ki > 0) col.unshift(col.splice(ki, 1)[0]); s.tab.push(col); } s.found = [[], [], [], []]; }
  else if (mode === 'eightoff') { for (let c = 0; c < 8; c++) s.tab.push([]); for (let i = 0; i < 52; i++) s.tab[i % 8].push(up(d[i])); s.cells = Array.from({ length: 8 }, () => null); s.found = [[], [], [], []]; }
  else if (mode === 'simplesimon') { for (let c = 0; c < 10; c++) s.tab.push([]); for (let i = 0; i < 52; i++) s.tab[i % 10].push(up(d[i])); }
  else if (mode === 'beleaguered') { const aces = d.filter((c) => rankOf(c) === 1), rest = d.filter((c) => rankOf(c) !== 1); s.found = aces.map((c) => [c]); for (let c = 0; c < 8; c++) { const col = []; for (let k = 0; k < 6; k++) col.push(up(rest[c * 6 + k])); s.tab.push(col); } }
  else if (mode === 'labellelucie') { for (let c = 0; c < 18; c++) { const col = []; for (let k = 0; k < 3 && c * 3 + k < 52; k++) col.push(up(d[c * 3 + k])); s.tab.push(col); } s.found = [[], [], [], []]; }
  else if (mode === 'russian') { for (let c = 0; c < 7; c++) { const col = []; for (let k = 0; k <= c; k++) col.push(up(d[n++])); s.tab.push(col); } for (let c = 1; c < 7; c++) for (let k = 0; k < 4; k++) s.tab[c].push(up(d[n++])); s.found = [[], [], [], []]; }
  else if (mode === 'bakersgame') { for (let c = 0; c < 8; c++) s.tab.push([]); for (let i = 0; i < 52; i++) s.tab[i % 8].push(up(d[i])); s.cells = [null, null, null, null]; s.found = [[], [], [], []]; }
  return s;
}
const snap = (s) => { const h = s.history; s.history = null; const t = JSON.stringify(s); s.history = h; return t; };
const emit = (s, type, extra) => { s.events.push({ n: ++s.evN, type, ...extra }); if (s.events.length > 30) s.events.shift(); };
const remember = (s) => { s.history.push(snap(s)); if (s.history.length > 400) s.history.shift(); };
export function undo2(s) { if (!s.history.length) return false; const t = JSON.parse(s.history.pop()), ev = s.events, n = s.evN, hs = s.history; for (const k of Object.keys(t)) s[k] = t[k]; s.history = hs; s.events = ev; s.evN = n; emit(s, 'undo', {}); return true; }
export const save2 = (s) => snap(s);
export function load2(s, t) { const o = JSON.parse(t); for (const k of Object.keys(o)) s[k] = o[k]; s.history = []; s.events = s.events || []; return s; }
const top = (p) => (p && p.length ? p[p.length - 1] : null);
const val = (x) => (typeof x === 'number' ? x : x.c);

export function runAt2(s, from, i) {
  const m = s.mode;
  if (from === 'waste') return s.waste.length ? [s.waste[s.waste.length - 1]] : null;
  if (from[0] === 'c') { if (m !== 'bakersgame' && m !== 'eightoff') return null; const c = s.cells[+from.slice(1)]; return c === null ? null : [c]; }
  if (from[0] === 'f') return null;
  if (from[0] !== 't') return null; const col = s.tab[+from.slice(1)]; if (i < 0 || i >= col.length || !col[i].up) return null;
  if (m === 'scorpion') return col.slice(i).map((x) => x.c);
  if (m === 'spiderette' || m === 'bakersgame' || m === 'eightoff' || m === 'simplesimon' || m === 'russian') { for (let k = i + 1; k < col.length; k++) { const a = col[k - 1].c, b = col[k].c; if (!col[k].up || rankOf(b) !== rankOf(a) - 1 || suitOf(b) !== suitOf(a)) return null; } return col.slice(i).map((x) => x.c); }
  return i === col.length - 1 ? [col[i].c] : null; // Forty Thieves, Baker's Dozen, Beleaguered Castle and La Belle Lucie move one card
}
const freeCells = (s) => s.cells.filter((c) => c === null).length, emptyCols = (s) => s.tab.filter((c) => !c.length).length;
export function legal2(s, from, i, to) {
  const m = s.mode; if (from === to || s.phase !== 'play') return false; const run = runAt2(s, from, i); if (!run) return false; const card = run[0];
  if (to[0] === 'f') { if (run.length !== 1 || m === 'scorpion' || m === 'spiderette') return false; const f = s.found[+to.slice(1)], t = top(f); return t === null || t === undefined ? rankOf(card) === 1 : suitOf(val(t)) === suitOf(card) && rankOf(val(t)) === rankOf(card) - 1; }
  if (to[0] === 'c') { if ((m !== 'bakersgame' && m !== 'eightoff') || run.length !== 1) return false; return s.cells[+to.slice(1)] === null; }
  if (to[0] !== 't') return false; const col = s.tab[+to.slice(1)], t = top(col);
  if (m === 'bakersgame' || m === 'eightoff') { const max = (freeCells(s) + 1) * Math.pow(2, emptyCols(s) - (!col.length ? 1 : 0)); if (run.length > max) return false; }
  if (!t) { if (m === 'bakersdozen' || m === 'labellelucie') return false; if (m === 'scorpion' || m === 'spiderette') return rankOf(card) === 13; return true; }
  if (!t.up) return false;
  if (m === 'bakersgame' || m === 'eightoff' || m === 'fortythieves' || m === 'labellelucie' || m === 'russian') return suitOf(t.c) === suitOf(card) && rankOf(t.c) === rankOf(card) + 1;
  return rankOf(t.c) === rankOf(card) + 1;
}
function flip(s, col) { const t = top(col); if (t && !t.up) { t.up = true; s.score += 5; emit(s, 'flip', { card: t.c }); } }
function checkRun(s, c) { const col = s.tab[c]; if (!col || col.length < 13) return; const run = col.slice(-13); if (!run.every((x) => x.up) || rankOf(run[0].c) !== 13) return; for (let k = 1; k < 13; k++) if (rankOf(run[k].c) !== rankOf(run[k - 1].c) - 1 || suitOf(run[k].c) !== suitOf(run[0].c)) return; col.splice(-13); s.found.push(run.map((x) => x.c)); s.score += 100; emit(s, 'cleared', { n: s.found.length }); flip(s, col); }
function won(s) { const m = s.mode; let w = false;
  if (m === 'scorpion' || m === 'spiderette' || m === 'simplesimon') w = s.found.length === 4; else if (m === 'fortythieves') w = s.found.every((f) => f.length === 13); else w = s.found.every((f) => f.length === 13);
  if (w && s.phase !== 'won') { s.phase = 'won'; emit(s, 'won', { score: s.score, moves: s.moves }); } }
function take(s, from, i, n) { if (from === 'waste') return [s.waste.pop()]; if (from[0] === 'c') { const c = s.cells[+from.slice(1)]; s.cells[+from.slice(1)] = null; return [c]; } return s.tab[+from.slice(1)].splice(i, n).map(val); }
export function move2(s, from, i, to) {
  if (!legal2(s, from, i, to)) return false; remember(s);
  const run = runAt2(s, from, i); take(s, from, i, run.length);
  if (to[0] === 'c') s.cells[+to.slice(1)] = run[0]; else if (to[0] === 't') for (const c of run) s.tab[+to.slice(1)].push(up(c)); else for (const c of run) s.found[+to.slice(1)].push(c);
  if (from[0] === 't') flip(s, s.tab[+from.slice(1)]);
  s.moves++; s.score += to[0] === 'f' ? 10 : 2;
  if (s.mode === 'scorpion' || s.mode === 'spiderette' || s.mode === 'simplesimon') { for (let c = 0; c < s.tab.length; c++) checkRun(s, c); }
  emit(s, 'move', { from, to, n: run.length, card: run[0] }); won(s); return true;
}
export function drawCard2(s) {
  const m = s.mode; if (s.phase !== 'play') return false;
  if (m === 'labellelucie') { if (s.redeals >= 2) return false; remember(s); const all = s.tab.flat(); const rr = rng(s.seed + 77 * (s.redeals + 1)); for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(rr() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; } s.tab = []; for (let c = 0; c < 18; c++) { const col = all.slice(c * 3, c * 3 + 3); if (col.length || c < 17) s.tab.push(col); } s.tab = s.tab.filter((c) => c.length); s.redeals++; s.moves++; emit(s, 'recycle', { passes: s.redeals }); return true; }
  if (m === 'fortythieves') { if (!s.stock.length) return false; remember(s); s.waste.push(s.stock.pop()); s.moves++; emit(s, 'draw', { n: 1 }); return true; }
  if (m === 'scorpion') { if (!s.stock.length) return false; remember(s); for (let c = 0; c < 3 && s.stock.length; c++) s.tab[c].push(up(s.stock.pop())); s.moves++; emit(s, 'draw', { n: 3 }); for (let c = 0; c < 7; c++) checkRun(s, c); won(s); return true; }
  if (m === 'spiderette') { if (!s.stock.length || s.tab.some((c) => !c.length)) return false; remember(s); for (let c = 0; c < 7 && s.stock.length; c++) s.tab[c].push(up(s.stock.pop())); s.moves++; emit(s, 'draw', { n: 7 }); for (let c = 0; c < 7; c++) checkRun(s, c); won(s); return true; }
  return false;
}
function sources(s) { const out = [], m = s.mode;
  if (s.waste.length && m === 'fortythieves') out.push(['waste', s.waste.length - 1]);
  if (m === 'bakersgame' || m === 'eightoff') for (let c = 0; c < s.cells.length; c++) if (s.cells[c] !== null) out.push(['c' + c, 0]);
  for (let c = 0; c < s.tab.length; c++) { const col = s.tab[c]; for (let i = 0; i < col.length; i++) if (col[i].up) out.push(['t' + c, i]); }
  return out; }
export function allMoves2(s) {
  const out = [], m = s.mode, targets = [];
  if (m !== 'scorpion' && m !== 'spiderette' && m !== 'simplesimon') for (let f = 0; f < s.found.length; f++) targets.push('f' + f);
  if (m === 'bakersgame' || m === 'eightoff') for (let c = 0; c < s.cells.length; c++) targets.push('c' + c);
  for (let c = 0; c < s.tab.length; c++) targets.push('t' + c);
  for (const [from, i] of sources(s)) for (const to of targets) { if (!legal2(s, from, i, to)) continue; if (from[0] === 'c' && to[0] === 'c') continue;
    let w = to[0] === 'f' ? 3 : 1; if (from[0] === 't' && to[0] === 't' && i === 0 && !s.tab[+to.slice(1)].length) w = -1; out.push({ from, i, to, w }); }
  return out.sort((a, b) => b.w - a.w);
}
export const hint2 = (s) => allMoves2(s)[0] || (s.mode === 'labellelucie' && s.redeals < 2 ? { from: 'redeal' } : null) || (s.stock.length && !(s.mode === 'spiderette' && s.tab.some((c) => !c.length)) ? { from: 'stock' } : null);
export function sendHome2(s, from, i) { for (let f = 0; f < s.found.length; f++) if (legal2(s, from, i, 'f' + f)) return move2(s, from, i, 'f' + f); return false; }
export const lost2 = (s) => s.phase === 'play' && !allMoves2(s).length && !hint2(s);

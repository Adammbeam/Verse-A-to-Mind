
// Verse Puzzle Parlor, extra rooms: Slide (sliding picture tiles), Gems (swap neighbouring gems to line up three) and Cube (a 2x2 colour cube to twist back).
// Each takes the parlor state s, the seeded random R, add(points) and ev(type). Pure: no DOM.
const shuffle = (R, a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const SLIDE_ART = ['rocket', 'castle', 'garden'];

// ---- Slide
export function slideSolved(t) { return t.every((v, i) => v === (i === t.length - 1 ? 0 : i + 1)); }
export function startSlide(s, R) { const n = s.slideN || (s.level >= 4 ? 5 : 4), size = n * n; let t = [...Array(size - 1).keys()].map((v) => v + 1).concat([0]), e = size - 1, last = -1;
  // scramble with legal slides from the finished picture, never undoing the last slide straight away
  for (let k = 0; k < size * 12; k++) { const r = Math.floor(e / n), c = e % n, nb = []; if (r > 0) nb.push(e - n); if (r < n - 1) nb.push(e + n); if (c > 0) nb.push(e - 1); if (c < n - 1) nb.push(e + 1);
    const pick = nb.filter((q) => q !== last); const j = pick[Math.floor(R() * pick.length)]; t[e] = t[j]; t[j] = 0; last = e; e = j; }
  if (slideSolved(t)) { const j = e === size - 1 ? e - 1 : e + 1; t[e] = t[j]; t[j] = 0; }
  s.slide = { n, t, moves: 0, par: { 3: 30, 4: 80, 5: 160 }[n] || 80, art: Math.floor(R() * SLIDE_ART.length) }; }
export function setSlideN(s, R, n) { if (![3, 4, 5].includes(n)) return; s.slideN = n; s.reveal = 0; startSlide(s, R); }
function solvable(t, n) { const a = t.filter((v) => v); let inv = 0; for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) if (a[i] > a[j]) inv++;
  if (n % 2) return inv % 2 === 0; const row = Math.floor(t.indexOf(0) / n); return (inv + (n - 1 - row)) % 2 === 0 ? false : true; }
export function slideTap(s, i, add, ev) { const S = s.slide, n = S.n, e = S.t.indexOf(0), r = Math.floor(i / n), c = i % n, er = Math.floor(e / n), ec = e % n;
  if (i === e) return; const sameRow = r === er, sameCol = c === ec; if (!sameRow && !sameCol) return;
  const step = sameRow ? (c < ec ? 1 : -1) : (r < er ? n : -n); let p = e; const path = []; while (p !== i) { p -= step; path.push(p); }
  for (const q of path) { const from = q; const to = from + step; S.t[to] = S.t[from]; } S.t[i] = 0; S.moves += path.length; ev('slide', { n: path.length });
  if (slideSolved(S.t)) { const pts = 300 + Math.max(0, S.par - S.moves) * 10; add(pts); s.reveal = 1.8; ev('slidedone', { pts }); } }

// ---- Gems
export const GEM_COLORS = 5;
function gemsFind(G, n) { const mark = new Set();
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { const v = G[r * n + c]; if (v < 0) continue;
    let k = 1; while (c + k < n && G[r * n + c + k] === v) k++; if (k >= 3) for (let j = 0; j < k; j++) mark.add(r * n + c + j);
    k = 1; while (r + k < n && G[(r + k) * n + c] === v) k++; if (k >= 3) for (let j = 0; j < k; j++) mark.add((r + j) * n + c); }
  return mark; }
function gemsFill(G, n, R) { for (let c = 0; c < n; c++) { const col = []; for (let r = n - 1; r >= 0; r--) if (G[r * n + c] >= 0) col.push(G[r * n + c]); while (col.length < n) col.push(Math.floor(R() * GEM_COLORS)); for (let r = n - 1, j = 0; r >= 0; r--, j++) G[r * n + c] = col[j]; } }
function gemsHasMove(G, n) { for (let i = 0; i < n * n; i++) for (const d of [1, n]) { const j = i + d; if (j >= n * n || (d === 1 && i % n === n - 1)) continue; [G[i], G[j]] = [G[j], G[i]]; const ok = gemsFind(G, n).size > 0; [G[i], G[j]] = [G[j], G[i]]; if (ok) return true; } return false; }
export function startGems(s, R) { const n = 7; let G = Array(n * n).fill(0); do { G = Array.from({ length: n * n }, () => Math.floor(R() * GEM_COLORS)); } while (gemsFind(G, n).size || !gemsHasMove(G, n));
  s.gems = { n, G, sel: -1, goal: 600 + s.level * 300, got: 0, moves: 18 + s.level * 2, combo: 0, R }; }
export function gemsTap(s, i, add, ev) { const m = s.gems, n = m.n; if (m.sel < 0) { m.sel = i; ev('select'); return; } const a = m.sel; m.sel = -1; if (a === i) return;
  const adj = Math.abs(a - i) === n || (Math.abs(a - i) === 1 && Math.floor(a / n) === Math.floor(i / n)); if (!adj) { m.sel = i; ev('select'); return; }
  const G = m.G; [G[a], G[i]] = [G[i], G[a]]; let mark = gemsFind(G, n); if (!mark.size) { [G[a], G[i]] = [G[i], G[a]]; ev('noswap'); return; }
  m.moves--; let combo = 0; while (mark.size) { combo++; const pts = mark.size * 20 * combo; add(pts); m.got += pts; for (const k of mark) G[k] = -1; gemsFill(G, n, m.R); mark = gemsFind(G, n); }
  ev('gems', { combo }); if (!gemsHasMove(G, n)) { do { const sh = shuffle(m.R, G); for (let k = 0; k < G.length; k++) G[k] = sh[k]; } while (gemsFind(G, n).size || !gemsHasMove(G, n)); ev('shuffle'); }
  if (m.got >= m.goal) { const pts = 200 + m.moves * 15; add(pts); s.reveal = 1.8; ev('gemsdone', { pts }); } else if (m.moves <= 0) { s.lives--; s.reveal = 1.8; ev('gemsout'); } }

// ---- Cube (2x2): stickers numbered by face: U 0-3, R 4-7, F 8-11, D 12-15, L 16-19, B 20-23
const FACE = { U: 0, R: 4, F: 8, D: 12, L: 16, B: 20 };
// quarter turns clockwise as seen looking at that face, as cycles of sticker positions
const TURN = {
  U: [[0, 1, 3, 2], [16, 8, 4, 20], [17, 9, 5, 21]],
  D: [[12, 13, 15, 14], [10, 18, 22, 6], [11, 19, 23, 7]],
  R: [[4, 5, 7, 6], [3, 11, 15, 22], [1, 9, 13, 20]],
  L: [[16, 17, 19, 18], [0, 23, 12, 8], [2, 21, 14, 10]],
  F: [[8, 9, 11, 10], [2, 4, 13, 19], [3, 6, 12, 17]],
  B: [[20, 21, 23, 22], [0, 18, 15, 5], [1, 16, 14, 7]],
};
function cycle(c, cyc) { for (const ring of cyc) { if (ring.length < 2) continue; const last = c[ring[ring.length - 1]]; for (let i = ring.length - 1; i > 0; i--) c[ring[i]] = c[ring[i - 1]]; c[ring[0]] = last; } }
export function cubeTurn(c, f, times = 1) { for (let i = 0; i < times; i++) cycle(c, TURN[f]); return c; }
export const cubeSolved = (c) => c.every((v, i) => v === Math.floor(i / 4));
export function startCube(s, R) { const c = Array.from({ length: 24 }, (_, i) => Math.floor(i / 4)), faces = Object.keys(FACE), scr = 3 + s.level * 2, log = [];
  for (let i = 0; i < scr; i++) { const f = faces[Math.floor(R() * 6)], t = 1 + Math.floor(R() * 3); if (log.length && log[log.length - 1][0] === f) { i--; continue; } cubeTurn(c, f, t); log.push([f, t]); }
  s.cube = { c, moves: 0, scr, log, spin: 0 }; }
export function cubeMove(s, f, times, add, ev) { const k = s.cube; if (!TURN[f]) return; cubeTurn(k.c, f, times); k.moves++; ev('twist', { f });
  if (cubeSolved(k.c)) { const pts = 300 + Math.max(0, k.scr * 2 - k.moves) * 20; add(pts); s.reveal = 1.8; ev('cubedone', { pts }); } }


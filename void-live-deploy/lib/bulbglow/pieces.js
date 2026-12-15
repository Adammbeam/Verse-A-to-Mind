// Bulbglow boards: chess (Turochamp's level) and draughts (Strachey's level). Rules and a computer player with no page attached, so a test can play whole games in node.
// Pure and seeded. You are side 1 at the bottom of the board (White in chess); Verse is side 2.
import { rng } from '../quick-hands/rules.js';
export const BOARD_NAMES = ['Paper machine', 'Club', 'Strong', 'Master'];
const inb = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8, white = (p) => p !== '' && p === p.toUpperCase();
const ND = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]], KD = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const VAL = { p: 100, n: 320, b: 335, r: 500, q: 900, k: 0 };
// ---- chess: every rule (castling, en passant, promotion to a queen, stalemate, fifty moves, bare kings)
export function chessNew() { const b = Array(64).fill(''), back = 'rnbqkbnr'; for (let c = 0; c < 8; c++) { b[c] = back[c]; b[8 + c] = 'p'; b[48 + c] = 'P'; b[56 + c] = back[c].toUpperCase(); } return { b, w: true, c: 'KQkq', ep: -1, half: 0, ply: 0 }; }
function attacked(b, sq, byW) {
  const r = sq >> 3, c = sq & 7, is = (p, ch) => p === (byW ? ch.toUpperCase() : ch);
  for (const [dr, dc] of ND) if (inb(r + dr, c + dc) && is(b[(r + dr) * 8 + c + dc], 'n')) return true;
  const pr = r + (byW ? 1 : -1); for (const dc of [-1, 1]) if (inb(pr, c + dc) && is(b[pr * 8 + c + dc], 'p')) return true;
  for (const [dr, dc] of KD) { if (inb(r + dr, c + dc) && is(b[(r + dr) * 8 + c + dc], 'k')) return true; let rr = r + dr, cc = c + dc; while (inb(rr, cc)) { const p = b[rr * 8 + cc]; if (p) { if (is(p, 'q') || is(p, dr && dc ? 'b' : 'r')) return true; break; } rr += dr; cc += dc; } }
  return false; }
function pseudo(s) {
  const { b, w } = s, out = [], add = (f, t, x = {}) => out.push({ f, t, ...x });
  for (let f = 0; f < 64; f++) { const p = b[f]; if (!p || white(p) !== w) continue; const r = f >> 3, c = f & 7, k = p.toLowerCase();
    if (k === 'p') { const d = w ? -1 : 1, nr = r + d, last = nr === (w ? 0 : 7);
      if (inb(nr, c) && !b[nr * 8 + c]) { add(f, nr * 8 + c, last ? { pr: 1 } : {}); if (r === (w ? 6 : 1) && !b[(nr + d) * 8 + c]) add(f, (nr + d) * 8 + c, { dp: 1 }); }
      for (const dc of [-1, 1]) if (inb(nr, c + dc)) { const t = nr * 8 + c + dc, q = b[t]; if (q && white(q) !== w) add(f, t, last ? { pr: 1, cap: 1 } : { cap: 1 }); else if (t === s.ep) add(f, t, { ep: 1, cap: 1 }); } }
    else if (k === 'n' || k === 'k') { for (const [dr, dc] of k === 'n' ? ND : KD) if (inb(r + dr, c + dc)) { const t = (r + dr) * 8 + c + dc, q = b[t]; if (!q || white(q) !== w) add(f, t, q ? { cap: 1 } : {}); }
      if (k === 'k') for (const [flag, rook, between, pass] of w ? [['K', 63, [61, 62], [61, 62]], ['Q', 56, [57, 58, 59], [59, 58]]] : [['k', 7, [5, 6], [5, 6]], ['q', 0, [1, 2, 3], [3, 2]]]) if (s.c.includes(flag) && f === (w ? 60 : 4) && b[rook] === (w ? 'R' : 'r') && between.every((x) => !b[x]) && !attacked(b, f, !w) && pass.every((x) => !attacked(b, x, !w))) add(f, pass[1], { cs: rook }); }
    else for (const [dr, dc] of KD) { if ((k === 'r' && dr && dc) || (k === 'b' && !(dr && dc))) continue; let rr = r + dr, cc = c + dc; while (inb(rr, cc)) { const t = rr * 8 + cc, q = b[t]; if (!q) add(f, t); else { if (white(q) !== w) add(f, t, { cap: 1 }); break; } rr += dr; cc += dc; } } }
  return out; }
function apply(s, m) {
  const b = s.b.slice(), p = b[m.f]; b[m.t] = m.pr ? (s.w ? 'Q' : 'q') : p; b[m.f] = ''; if (m.ep) b[m.t + (s.w ? 8 : -8)] = ''; if (m.cs !== undefined) { b[m.t > m.f ? m.f + 1 : m.f - 1] = b[m.cs]; b[m.cs] = ''; }
  let c = s.c; for (const [sq, fl] of [[60, 'KQ'], [63, 'K'], [56, 'Q'], [4, 'kq'], [7, 'k'], [0, 'q']]) if (m.f === sq || m.t === sq) for (const x of fl) c = c.replace(x, '');
  return { b, w: !s.w, c, ep: m.dp ? (m.f + m.t) / 2 : -1, half: p.toLowerCase() === 'p' || m.cap ? 0 : s.half + 1, ply: s.ply + 1 }; }
const kingAt = (b, w) => b.indexOf(w ? 'K' : 'k');
export const inCheck = (s) => attacked(s.b, kingAt(s.b, s.w), !s.w);
export function chessMoves(s) { return pseudo(s).filter((m) => { const n = apply(s, m); return !attacked(n.b, kingAt(n.b, s.w), !s.w); }); }
export const chessApply = apply;
function evalC(s) { let v = 0; for (let i = 0; i < 64; i++) { const p = s.b[i]; if (!p) continue; const k = p.toLowerCase(), r = i >> 3, c = i & 7, w = white(p), rel = w ? 7 - r : r, cn = 4 - (Math.abs(r - 3.5) + Math.abs(c - 3.5)) / 1.75;
  const x = VAL[k] + (k === 'n' || k === 'b' ? cn * 9 : k === 'p' ? rel * 5 + cn * 4 : k === 'k' ? (rel === 0 ? 14 : -rel * 6) : k === 'q' ? cn * 2 : 0); v += w ? x : -x; } return s.w ? v : -v; }
const order = (s) => (m) => (m.cap ? 1000 + VAL[(s.b[m.t] || 'p').toLowerCase()] - VAL[s.b[m.f].toLowerCase()] / 10 : m.pr ? 900 : 0), TO = {};
function search(s, d, a, bt, dl) {
  if (dl && performance.now() > dl) throw TO; const ms = chessMoves(s); if (!ms.length) return inCheck(s) ? -1e5 - d : 0; if (s.half >= 100) return 0; if (!d) return evalC(s);
  const o = order(s); ms.sort((x, y) => o(y) - o(x)); let best = -Infinity; for (const m of ms) { const v = -search(apply(s, m), d - 1, -bt, -a, dl); if (v > best) best = v; if (best > a) a = best; if (a >= bt) break; } return best; }
// level 0 Paper machine: looks one move ahead and wobbles, as a hand-worked paper program would. 1 Club: two moves. 2 Strong: three. 3 Master: up to six moves deep inside about a second.
export function chessPick(s, level, r) {
  const ms = chessMoves(s); if (!ms.length) return null; const o = order(s); ms.sort((x, y) => o(y) - o(x)); const maxD = [1, 2, 3, 6][level], dl = level === 3 ? performance.now() + 1100 : 0, noise = [70, 10, 2, 0][level]; let best = ms[0];
  for (let d = 1; d <= maxD; d++) { try { let cur = null, cv = -Infinity; for (const m of ms) { const v = -search(apply(s, m), d - 1, -Infinity, -cv + 1e-9, dl) + r() * noise; if (v > cv) { cv = v; cur = m; } } best = cur; if (cv > 9e4) break; } catch (e) { if (e !== TO) throw e; break; } }
  return best; }
// ---- draughts (English rules): men step forward, kings both ways, jumping is forced, multiple jumps, a man that reaches the far row is crowned and stops. 1 and 3 are yours (man, king), 2 and 4 are Verse's.
export function draughtsNew(first = 1) { const b = Array(64).fill(0); for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if ((r + c) % 2 === 1) { if (r < 3) b[r * 8 + c] = 2; else if (r > 4) b[r * 8 + c] = 1; } return { b, t: first, quiet: 0, ply: 0 }; }
const own = (p) => (p & 1 ? 1 : 2);
function jumps(b, f, p, t) { const out = [], king = p > 2; b[f] = 0;
  const go = (at, caps, man) => { let more = false; const r = at >> 3, c = at & 7; for (const dr of [-1, 1]) { if (man && dr !== (t === 1 ? -1 : 1)) continue; for (const dc of [-1, 1]) { const lr = r + 2 * dr, lc = c + 2 * dc; if (!inb(lr, lc)) continue; const m = (r + dr) * 8 + c + dc, l = lr * 8 + lc, q = b[m]; if (!q || own(q) === t || caps.includes(m) || b[l]) continue; more = true; const nc = [...caps, m]; if (man && lr === (t === 1 ? 0 : 7)) out.push({ f, t: l, caps: nc }); else go(l, nc, man); } } if (!more && caps.length) out.push({ f, t: at, caps }); };
  go(f, [], !king); b[f] = p; return out; }
export function draughtsMoves(s) { const { b, t } = s, js = [], st = [];
  for (let f = 0; f < 64; f++) { const p = b[f]; if (!p || own(p) !== t) continue; js.push(...jumps(b, f, p, t)); const r = f >> 3, c = f & 7; for (const dr of [-1, 1]) { if (p < 3 && dr !== (t === 1 ? -1 : 1)) continue; for (const dc of [-1, 1]) if (inb(r + dr, c + dc) && !b[(r + dr) * 8 + c + dc]) st.push({ f, t: (r + dr) * 8 + c + dc, caps: [] }); } }
  return js.length ? js : st; }
export function draughtsApply(s, m) { const b = s.b.slice(), p = b[m.f]; b[m.f] = 0; for (const x of m.caps) b[x] = 0; const row = m.t >> 3; b[m.t] = p < 3 && row === (s.t === 1 ? 0 : 7) ? p + 2 : p; return { b, t: 3 - s.t, quiet: m.caps.length || p < 3 ? 0 : s.quiet + 1, ply: s.ply + 1 }; }
function evalD(s) { let v = 0; for (let i = 0; i < 64; i++) { const p = s.b[i]; if (!p) continue; const r = i >> 3, c = i & 7, o = own(p), rel = o === 1 ? 7 - r : r, x = p > 2 ? 175 : 100 + rel * 4 + (rel === 0 ? 8 : 0) + (c > 1 && c < 6 ? 2 : 0); v += o === 1 ? x : -x; } return s.t === 1 ? v : -v; }
function dsearch(s, d, a, bt) { const ms = draughtsMoves(s); if (!ms.length) return -1e5 - d; if (s.quiet >= 80) return 0; if (!d) return evalD(s); let best = -Infinity; for (const m of ms) { const v = -dsearch(draughtsApply(s, m), d - 1, -bt, -a); if (v > best) best = v; if (best > a) a = best; if (a >= bt) break; } return best; }
export function draughtsPick(s, level, r) { const ms = draughtsMoves(s); if (!ms.length) return null; if (level === 0) return ms[Math.floor(r() * ms.length)]; const d = [0, 2, 5, 8][level]; let best = ms[0], bv = -Infinity;
  for (const m of ms) { const v = -dsearch(draughtsApply(s, m), d - 1, -Infinity, Infinity) + r() * 0.5; if (v > bv) { bv = v; best = m; } } return best; }
// ---- one game for the page: state, play(from, to), aiPlay(), targets(from)
export function createBoard(kind, o = {}) {
  const chess = kind === 'chess', r = rng(o.seed ?? 1), level = Math.max(0, Math.min(3, o.level ?? 2)); let s = chess ? chessNew() : draughtsNew(o.humanFirst === false ? 2 : 1), n = 0;
  const G = { game: kind, n: 8, board: [], turn: 1, phase: 'play', winner: null, events: [], last: null, check: false, line: null, k: 0 }, push = (e) => G.events.push({ n: ++n, ...e });
  const list = () => (chess ? chessMoves(s) : draughtsMoves(s)), turnOf = () => (chess ? (s.w ? 1 : 2) : s.t);
  const sync = (who) => { G.board = s.b.slice(); G.turn = turnOf(); G.check = chess && inCheck(s); const ms = list(); let end = null;
    if (!ms.length) end = chess ? (G.check ? who : 'draw') : who; else if (chess ? s.half >= 100 || s.ply >= 300 || s.b.every((p) => !p || p.toLowerCase() === 'k') : s.quiet >= 80 || s.ply >= 300) end = 'draw';
    if (end) { G.phase = 'over'; G.winner = end; push({ type: 'over', winner: end }); } };
  const doMove = (m, who) => { const cap = chess ? !!m.cap : m.caps.length > 0; s = chess ? apply(s, m) : draughtsApply(s, m); G.last = { f: m.f, t: m.t }; push({ type: 'move', who, f: m.f, t: m.t, cap }); sync(who); };
  sync(0); G.events.length = 0;
  return { state: G, targets: (f) => (G.phase === 'play' && G.turn === 1 ? list().filter((m) => m.f === f).map((m) => m.t) : []), moves: list,
    play(f, t) { if (G.phase !== 'play' || G.turn !== 1) return false; const m = list().find((x) => x.f === f && x.t === t); if (!m) return false; doMove(m, 1); return true; },
    aiPlay() { if (G.phase !== 'play' || G.turn !== 2) return false; const m = chess ? chessPick(s, level, r) : draughtsPick(s, level, r); if (!m) return false; doMove(m, 2); return true; },
    raw: () => s }; }

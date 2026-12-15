// Bulbglow: Verse's video version of the very first screen games (1950 onward): lamp boards, dot screens and light pens, each one a level named for the machine it answers.
// This file is the rules with no page attached, so a test can play every level in node. Pure and seeded: the same seed gives the same game.
import { rng } from '../quick-hands/rules.js';
export const LEVELS = [
  { id: 'turochamp', year: 1948, name: 'Turochamp', kind: 'chess', original: 'a chess program Alan Turing and David Champernowne wrote down on paper, too complicated for any computer of the day, so Turing worked its rules by hand against a human player in 1952', fix: 'Original: it never ran on a machine, took about half an hour a move by hand, and played at a low level. Verse: a whole chessboard with every rule (castling, en passant, promotion), four strengths from a paper-machine wobble up to a Master that thinks six moves ahead, and every legal move lit when you pick a piece.' },
  { id: 'bertie', year: 1950, name: 'Bertie the Brain', kind: 'ttt', size: 3, k: 3, original: 'a room-sized cabinet of lamps built for the Canadian National Exhibition, playing tic-tac-toe', fix: 'Original: one machine in one hall, for a few weeks. Verse: a warm lamp board you can play anywhere, with four levels from Visitor to Impossible, and a record of how you do.' },
  { id: 'nimrod', year: 1951, name: 'Nimrod', kind: 'nim', original: 'a special-purpose computer Ferranti built to play Nim for the 1951 Festival of Britain', fix: 'Original: a one-trick machine you could only meet in person. Verse: take any counters from one row, last counter wins (or loses in Misère), three levels, and it never needs a hall.' },
  { id: 'strachey', year: 1952, name: 'Strachey Checkers', kind: 'draughts', original: 'a draughts program Christopher Strachey wrote for the Pilot ACE (a first try in 1951, finished in 1952) and ran on the Ferranti Mark 1, showing the board on a cathode-ray tube', fix: 'Original: a static picture that redrew only when a move was made, with one fixed strength. Verse: a phosphor board that lights your legal jumps, forced captures and multiple jumps done properly, four strengths from Paper machine to Master, and a fresh game every time.' },
  { id: 'latchfold', year: 1952, name: 'Latchfold', kind: 'flock', original: 'Stanley Gill\'s game for the EDSAC, where a dot standing for a sheep walked toward a line standing for a fence and you chose one of two gates by breaking the tape reader\'s light beam', fix: 'Original: one dot, two gates, one try. Verse: a whole flock in ten waves, two to five gates, paths that bend with the wind (and a late gust in Storm), four levels, and you need to bring seven in ten home.' },
  { id: 'oxo', year: 1952, name: 'OXO', kind: 'ttt', size: 3, k: 3, original: 'noughts and crosses on a small dot screen, picked with a telephone dial, on the Cambridge EDSAC', fix: 'Original: one game, then it reset, with no score and no choices. Verse: the same dial numbers on a glowing dot screen, first to three wins, you or Verse can go first, and four levels.' },
  { id: 'tx0', year: 1959, name: 'TX-0 Tic-Tac-Toe', kind: 'ttt', size: 3, k: 3, original: 'noughts and crosses on a vector screen with a light pen, on the MIT TX-0', fix: 'Original: a solved game, so the best you could do was draw. Verse: your pointer is the light pen, and bigger boards (4 by 4 and 5 by 5, four in a row) so winning is possible again.' },
];
export const TTT_NAMES = ['Visitor', 'Learner', 'Clever', 'Impossible'], NIM_NAMES = ['Easy', 'Fair', 'Fearless'], NIM_SLIP = [0.55, 0.2, 0];
// ---- noughts and crosses on an n by n board, k in a row. 0 empty, 1 you (X), 2 Verse (O).
export function winLines(n, k) { const out = []; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) { const ex = x + dx * (k - 1), ey = y + dy * (k - 1); if (ex < 0 || ex >= n || ey < 0 || ey >= n) continue; out.push(Array.from({ length: k }, (_, i) => (y + dy * i) * n + x + dx * i)); } return out; }
export function judge(b, lines) { for (const l of lines) { const c = b[l[0]]; if (c && l.every((i) => b[i] === c)) return { winner: c, line: l }; } return b.includes(0) ? null : { winner: 'draw', line: null }; }
function heat(b, lines, me) { let v = 0; for (const l of lines) { let a = 0, o = 0; for (const i of l) { if (b[i] === me) a++; else if (b[i]) o++; } if (a && o) continue; if (a) v += 10 ** a; else if (o) v -= 10 ** o; } return v; }
function nega(b, lines, turn, depth, a, bt) { const j = judge(b, lines); if (j) return j.winner === 'draw' ? 0 : -(1e6 + depth); if (!depth) return heat(b, lines, turn); let best = -Infinity;
  for (let i = 0; i < b.length; i++) { if (b[i]) continue; b[i] = turn; const v = -nega(b, lines, 3 - turn, depth - 1, -bt, -a); b[i] = 0; if (v > best) best = v; if (best > a) a = best; if (a >= bt) break; } return best; }
// level 0 Visitor: any empty square. 1 Learner: takes a win, blocks a loss. 2 Clever: plays perfectly but slips one move in four. 3 Impossible: searches the whole game (3 by 3) or five moves deep (bigger boards).
export function aiMove(b, n, k, me, level, r) {
  const lines = winLines(n, k), empty = []; b.forEach((c, i) => { if (!c) empty.push(i); }); if (!empty.length) return -1; const pick = (a) => a[Math.floor(r() * a.length)];
  const finishes = (who) => empty.filter((i) => { b[i] = who; const j = judge(b, lines); b[i] = 0; return j && j.winner === who; });
  if (level === 0) return pick(empty); if (level === 1) { const w = finishes(me); if (w.length) return pick(w); const bl = finishes(3 - me); return pick(bl.length ? bl : empty); }
  if (level === 2 && r() < 0.25) return pick(empty);
  const depth = n === 3 ? 9 : n === 4 ? 5 : 4; let best = -Infinity, ties = [];
  for (const i of empty) { b[i] = me; const v = -nega(b, lines, 3 - me, depth - 1, -Infinity, Infinity); b[i] = 0; if (v > best) { best = v; ties = [i]; } else if (v === best) ties.push(i); } return pick(ties);
}
export function createTTT({ n = 3, k = 3, level = 3, seed = 1, humanFirst = true } = {}) {
  const r = rng(seed), lines = winLines(n, k), s = { game: 'ttt', n, k, level, board: Array(n * n).fill(0), turn: humanFirst ? 1 : 2, phase: 'play', winner: null, line: null, moves: 0, last: -1, events: [], evN: 0 };
  const emit = (type, extra) => { s.events.push({ n: ++s.evN, type, ...extra }); if (s.events.length > 24) s.events.shift(); };
  const put = (i, who) => { s.board[i] = who; s.moves++; s.last = i; emit('mark', { cell: i, who }); const j = judge(s.board, lines); if (j) { s.phase = 'over'; s.winner = j.winner; s.line = j.line; emit('over', { winner: j.winner }); } else s.turn = 3 - who; return true; };
  return { get state() { return s; }, play(i) { if (s.phase !== 'play' || s.turn !== 1 || s.board[i] !== 0 || i < 0 || i >= s.board.length) return false; return put(i, 1); },
    aiPlay() { if (s.phase !== 'play' || s.turn !== 2) return -1; const i = aiMove(s.board, n, k, 2, level, r); put(i, 2); return i; } };
}
// ---- Nim: rows of counters; take any number from one row (from its right end); last counter wins, or loses in Misère.
export const NIM_ROWS = [1, 3, 5, 7];
export function nimAi(heaps, misere) {
  const x = heaps.reduce((a, h) => a ^ h, 0); let mv = null; for (let i = 0; i < heaps.length; i++) if ((heaps[i] ^ x) < heaps[i]) { mv = [i, heaps[i] - (heaps[i] ^ x)]; break; }
  if (!mv) { const i = heaps.indexOf(Math.max(...heaps)); return [i, 1]; }
  if (misere) { const after = heaps.slice(); after[mv[0]] -= mv[1]; if (after.every((h) => h <= 1)) { const ones = after.filter((h) => h === 1).length; if (ones % 2 === 0) { mv = after[mv[0]] === 0 ? [mv[0], mv[1] - 1] : [mv[0], heaps[mv[0]]]; } } }
  return mv;
}
export function createNim({ heaps = NIM_ROWS, misere = false, level = 2, seed = 1, humanFirst = true } = {}) {
  const r = rng(seed), s = { game: 'nim', heaps: heaps.slice(), start: heaps.slice(), misere, level, turn: humanFirst ? 1 : 2, phase: 'play', winner: null, last: null, events: [], evN: 0 };
  const emit = (type, extra) => { s.events.push({ n: ++s.evN, type, ...extra }); if (s.events.length > 24) s.events.shift(); };
  const take = (h, c, who) => { s.heaps[h] -= c; s.last = { h, c, who }; emit('take', { h, c, who }); if (s.heaps.every((x) => x === 0)) { s.phase = 'over'; s.winner = misere ? 3 - who : who; emit('over', { winner: s.winner }); } else s.turn = 3 - who; return true; };
  return { get state() { return s; }, play(h, c) { if (s.phase !== 'play' || s.turn !== 1 || h < 0 || h >= s.heaps.length || c < 1 || c > s.heaps[h]) return false; return take(h, c, 1); },
    aiPlay() { if (s.phase !== 'play' || s.turn !== 2) return null; let mv; if (r() < NIM_SLIP[level]) { const ok = s.heaps.map((x, i) => i).filter((i) => s.heaps[i] > 0), h = ok[Math.floor(r() * ok.length)]; mv = [h, 1 + Math.floor(r() * s.heaps[h])]; } else mv = nimAi(s.heaps, misere); take(mv[0], mv[1], 2); return mv; } };
}

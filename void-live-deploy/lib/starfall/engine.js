// Starfall Stacks, Verse's falling-block game: the rules with no page attached, so a test (and an agent) can play it in node.
// Built on lib/game-kit.js (seeded randomness). Behaviour follows the documented modern standard, written fresh for Verse:
//   rotation by per-state offset tables (kicks = offset(from) - offset(to)): https://tetris.wiki/Super_Rotation_System
//   7-piece bag: https://tetris.wiki/Random_Generator  scoring, back-to-back and combos: https://tetris.wiki/Scoring
//   3-corner twist detection: https://tetris.wiki/T-Spin  0.5 s lock delay with 15 move resets, DAS 167 ms, ARR 33 ms: https://tetris.wiki/Tetris_Guideline
//   speed curve and 10 lines a level: https://tetris.wiki/Marathon
import { rng } from '../game-kit.js';

export const COLS = 10, ROWS = 22, HIDDEN = 2; // rows 0 and 1 are above the visible well
export const KINDS = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];
// each shard as cells around its turning cell, y pointing up (state 0, flat side down)
const SHAPE = { I: [[-1, 0], [0, 0], [1, 0], [2, 0]], J: [[-1, 1], [-1, 0], [0, 0], [1, 0]], L: [[1, 1], [-1, 0], [0, 0], [1, 0]], O: [[0, 1], [1, 1], [0, 0], [1, 0]], S: [[0, 1], [1, 1], [-1, 0], [0, 0]], T: [[0, 1], [-1, 0], [0, 0], [1, 0]], Z: [[-1, 1], [0, 1], [0, 0], [1, 0]] };
const OFF = {
  std: [[[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]], [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]]],
  I: [[[0, 0], [-1, 0], [2, 0], [-1, 0], [2, 0]], [[-1, 0], [0, 0], [0, 0], [0, 1], [0, -2]], [[-1, 1], [1, 1], [-2, 1], [1, 0], [-2, 0]], [[0, 1], [0, 1], [0, 1], [0, -1], [0, 2]]],
  O: [[[0, 0]], [[0, -1]], [[-1, -1]], [[-1, 0]]],
};
export const MODES = { marathon: { goal: 150, label: 'Marathon' }, sprint: { goal: 40, label: 'Sprint 40' }, ultra: { seconds: 120, label: 'Ultra 2:00' }, zen: { label: 'Zen' } };
export const POINTS = { lines: [0, 100, 300, 500, 800], twist: [400, 800, 1200, 1600], mini: [100, 200, 400], perfect: [0, 800, 1200, 1800, 2000], combo: 50 };
export const TIMING = { lock: 0.5, resets: 15, das: 0.167, arr: 0.033, soft: 20 };
export const secondsPerRow = (level) => Math.pow(0.8 - (Math.min(level, 20) - 1) * 0.007, Math.min(level, 20) - 1);
export const dailySeed = (d = new Date()) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();

/** the five places a turn tries, in order, as (x right, y up): offset(from) - offset(to). */
export const kicksOf = (kind, from, to) => { const t = OFF[kind] || OFF.std; return t[from].map((o, i) => [o[0] - t[to][i][0], o[1] - t[to][i][1]]); };
export function cellsOf(kind, rot, x, y) {
  return SHAPE[kind].map(([cx, cy]) => { let a = cx, b = cy; for (let r = 0; r < rot; r++) [a, b] = [b, -a]; return [x + a, y - b]; });
}

export function createGame({ seed = 1, mode = 'marathon', level = 1, das = TIMING.das, arr = TIMING.arr } = {}) {
  let s, next;
  const g = {
    get state() { return s; },
    newGame(o = {}) { seed = o.seed ?? seed; mode = o.mode ?? mode; level = o.level ?? level; s = fresh(); return g; },
    press, release, tick, hold, hardDrop, rotate,
    setHandling(o) { if (o.das != null) s.das = o.das; if (o.arr != null) s.arr = o.arr; },
    ghostY: () => (s.piece ? dropY(s.piece) : null),
    save: () => JSON.stringify(s),
    load(text) { const o = JSON.parse(text); if (!o || o.v !== 1 || !Array.isArray(o.board)) throw new Error('not a Starfall Stacks save'); s = o; next = rng(0); return g; },
  };
  function fresh() {
    const st = { v: 1, seed, mode, startLevel: level, level, board: Array.from({ length: ROWS }, () => '.'.repeat(COLS)), piece: null, queue: [], bag: [], bagRng: seed >>> 0,
      hold: null, held: false, score: 0, lines: 0, time: 0, phase: 'play', b2b: -1, combo: -1, fall: 0, lockT: 0, resets: 0, lowest: 0, last: null,
      keys: { left: false, right: false, soft: false }, dasT: 0, arrT: 0, dasDir: null, das, arr, events: [], evN: 0,
      stats: { pieces: 0, quads: 0, twists: 0, minis: 0, maxCombo: 0, maxB2b: 0, perfect: 0, keys: 0, singles: 0, doubles: 0, triples: 0 } };
    s = st; fill(); spawn(); return st;
  }
  // the 7-piece bag, drawn from game-kit's seeded generator; its position is kept in the state so a save replays the same pieces
  function fill() { while (s.queue.length < 6) { if (!s.bag.length) { const r = rng(s.bagRng); const b = KINDS.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } s.bagRng = (s.bagRng + 0x9e3779b9) >>> 0; s.bag = b; } s.queue.push(s.bag.shift()); } }
  const emit = (type, extra = {}) => { s.evN++; s.events.push({ n: s.evN, type, t: +s.time.toFixed(2), ...extra }); if (s.events.length > 30) s.events.shift(); };
  const at = (x, y) => (x < 0 || x >= COLS || y >= ROWS ? '#' : y < 0 ? '.' : s.board[y][x]);
  const fits = (p, x = p.x, y = p.y, rot = p.rot) => cellsOf(p.kind, rot, x, y).every(([cx, cy]) => at(cx, cy) === '.');
  const dropY = (p) => { let y = p.y; while (fits(p, p.x, y + 1)) y++; return y; };
  function spawn(kind) {
    kind = kind || s.queue.shift(); fill();
    const p = { kind, rot: 0, x: 4, y: 1 };
    s.piece = p; s.lockT = 0; s.resets = 0; s.fall = 0; s.last = null; s.lowest = p.y;
    if (!fits(p)) { s.phase = 'over'; s.piece = null; emit('topout'); return; }
    if (fits(p, p.x, p.y + 1)) p.y++; // shards appear above the well and drop in at once
    s.lowest = p.y;
  }
  function moved() { // a move or turn on the floor buys more time, but only 15 times per shard
    const p = s.piece; if (p.y > s.lowest) { s.lowest = p.y; s.resets = 0; }
    if (!fits(p, p.x, p.y + 1) && s.resets < TIMING.resets) { s.lockT = 0; s.resets++; }
  }
  function shift(dx) { const p = s.piece; if (!p || !fits(p, p.x + dx)) return false; p.x += dx; s.last = 'move'; moved(); return true; }
  function rotate(dir = 1) {
    const p = s.piece; if (!p || s.phase !== 'play') return false; s.stats.keys++;
    const to = (p.rot + (dir > 0 ? 1 : 3)) % 4, table = OFF[p.kind] || OFF.std;
    for (let i = 0; i < table[0].length; i++) {
      const kx = table[p.rot][i][0] - table[to][i][0], ky = table[p.rot][i][1] - table[to][i][1];
      if (fits(p, p.x + kx, p.y - ky, to)) { p.x += kx; p.y -= ky; p.rot = to; s.last = 'rotate'; s.lastKick = i; moved(); emit('rotate'); return true; }
    }
    return false;
  }
  function press(key) {
    if (s.phase !== 'play' || !s.piece) return;
    if (key === 'left' || key === 'right') { s.keys[key] = true; s.stats.keys++; s.dasDir = key; s.dasT = 0; s.arrT = 0; shift(key === 'left' ? -1 : 1); }
    else if (key === 'soft') s.keys.soft = true;
    else if (key === 'cw') rotate(1); else if (key === 'ccw') rotate(-1);
    else if (key === 'hard') hardDrop(); else if (key === 'hold') hold();
  }
  function release(key) {
    if (!s.keys || !(key in s.keys)) return; s.keys[key] = false;
    if (key === s.dasDir) { s.dasDir = s.keys.left ? 'left' : s.keys.right ? 'right' : null; s.dasT = 0; }
  }
  function hold() {
    if (s.phase !== 'play' || !s.piece || s.held) return false; s.stats.keys++;
    const k = s.piece.kind; const out = s.hold; s.hold = k; s.held = true; spawn(out || undefined); emit('hold', { kind: k }); return true;
  }
  function hardDrop() {
    const p = s.piece; if (!p || s.phase !== 'play') return; s.stats.keys++;
    const y = dropY(p); if (y > p.y) { s.score += 2 * (y - p.y); p.y = y; s.last = 'drop'; }
    lock();
  }
  // the 3-corner rule: after a turn, three of the four corners round a T's centre are filled; both front corners filled = a full twist
  function twist(p) {
    if (p.kind !== 'T' || s.last !== 'rotate') return null;
    const c = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([dx, dy]) => at(p.x + dx, p.y - dy) !== '.');
    if (c.filter(Boolean).length < 3) return null;
    const front = [[0, 1], [1, 2], [2, 3], [3, 0]][p.rot].map((i) => c[i]); // the two corners on the side the T points to
    return front[0] && front[1] ? 'full' : s.lastKick === 4 ? 'full' : 'mini';
  }
  function lock() {
    const p = s.piece, tw = twist(p), cells = cellsOf(p.kind, p.rot, p.x, p.y);
    if (cells.every(([, y]) => y < HIDDEN)) { s.phase = 'over'; s.piece = null; emit('lockout'); return; }
    for (const [x, y] of cells) if (y >= 0) s.board[y] = s.board[y].slice(0, x) + p.kind + s.board[y].slice(x + 1);
    const full = s.board.map((r, i) => (r.includes('.') ? -1 : i)).filter((i) => i >= 0);
    s.board = Array.from({ length: full.length }, () => '.'.repeat(COLS)).concat(s.board.filter((_, i) => !full.includes(i)));
    const n = full.length, lv = s.level; s.stats.pieces++;
    let base = tw === 'full' ? (n ? POINTS.twist[n] : POINTS.twist[0]) : tw === 'mini' ? POINTS.mini[Math.min(n, 2)] : POINTS.lines[n];
    const hard = n === 4 || (tw && n > 0);
    if (n) { if (hard) { s.b2b++; if (s.b2b > 0) base *= 1.5; } else s.b2b = -1; s.combo++; } else s.combo = -1;
    let gain = Math.round(base * lv) + (s.combo > 0 ? POINTS.combo * s.combo * lv : 0);
    const perfect = n > 0 && s.board.every((r) => r === '.'.repeat(COLS)); if (perfect) { gain += POINTS.perfect[n] * lv; s.stats.perfect++; }
    s.score += gain; s.lines += n;
    if (n === 4) s.stats.quads++; if (tw === 'full') s.stats.twists++; if (tw === 'mini') s.stats.minis++; if (n === 1) s.stats.singles++; if (n === 2) s.stats.doubles++; if (n === 3) s.stats.triples++;
    s.stats.maxCombo = Math.max(s.stats.maxCombo, s.combo); s.stats.maxB2b = Math.max(s.stats.maxB2b, s.b2b);
    emit('lock', { kind: p.kind, lines: n, twist: tw, gain, combo: Math.max(0, s.combo), b2b: s.b2b > 0, perfect, rows: full });
    if (s.mode === 'marathon' || s.mode === 'zen') { const lvNew = Math.max(s.startLevel, Math.floor(s.lines / 10) + 1); if (lvNew > s.level) { s.level = Math.min(lvNew, s.mode === 'zen' ? 1 : 20); emit('level', { level: s.level }); } }
    if (s.mode === 'marathon' && s.lines >= MODES.marathon.goal) return finish('goal');
    if (s.mode === 'sprint' && s.lines >= MODES.sprint.goal) return finish('goal');
    s.held = false; spawn();
  }
  function finish(why) { s.phase = 'done'; s.piece = null; emit('done', { why, score: s.score, time: +s.time.toFixed(2), lines: s.lines }); }
  function tick(dt = 1 / 60) {
    if (s.phase !== 'play' || !s.piece) return s;
    s.time += dt;
    if (s.mode === 'ultra' && s.time >= MODES.ultra.seconds) { s.time = MODES.ultra.seconds; return finish('time'), s; }
    // held left or right: wait DAS, then repeat every ARR (0 = straight to the wall)
    if (s.dasDir) { s.dasT += dt; if (s.dasT >= s.das) { if (s.arr <= 0) { while (shift(s.dasDir === 'left' ? -1 : 1)); } else { s.arrT += dt; while (s.arrT >= s.arr) { s.arrT -= s.arr; if (!shift(s.dasDir === 'left' ? -1 : 1)) break; } } } }
    const p = s.piece, rowT = s.mode === 'zen' ? Infinity : secondsPerRow(s.mode === 'sprint' || s.mode === 'ultra' ? 1 : s.level);
    const speed = s.keys.soft ? Math.max(TIMING.soft / Math.min(rowT, 1), 20) : 1 / rowT;
    if (fits(p, p.x, p.y + 1)) {
      s.lockT = 0; s.fall += dt * speed;
      while (s.fall >= 1 && fits(p, p.x, p.y + 1)) { s.fall -= 1; p.y++; s.last = 'drop'; if (s.keys.soft) s.score += 1; if (p.y > s.lowest) { s.lowest = p.y; s.resets = 0; } }
      if (!fits(p, p.x, p.y + 1)) s.fall = 0;
    } else { s.lockT += dt; if (s.lockT >= TIMING.lock || s.resets >= TIMING.resets && s.lockT >= 0.05) lock(); }
    return s;
  }
  s = fresh();
  return g;
}

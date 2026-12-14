// Orbit Arena rules: Verse's head-to-head arena, one game for the duel family of the 1960s and 70s (sources in
// /workspace study: Spacewar! 1962, Computer Space 1971, Tank 1974, Combat 1977). No original code, text or art is used.
// Star Duel: two ships, a star whose gravity pulls ships and torpedoes (inverse square), screen wrap, hyperspace.
// Tank Maze: two tanks in a seeded maze, shells that ricochet, a hit spins the tank (Combat's knockback), the 2:16 clock.
// Pure rules, no page: the page draws state and calls press/release/tick. The Verse pilot drives side 1 when asked.
import { rng, clamp } from '../game-kit.js';

export const SIZE = 800, CELL = 40, N = SIZE / CELL;
export const MODES = {
  duel: { label: 'Star Duel', to: 5 },
  tanks: { label: 'Tank Maze', to: 10, clock: 136 },
};
export const LEVELS = { easy: { aim: 0.35, react: 0.5, turn: 0.7 }, normal: { aim: 0.16, react: 0.25, turn: 0.9 }, hard: { aim: 0.05, react: 0.08, turn: 1 } };
export const PHYS = { gm: 4e6, star: 26, thrust: 230, vmax: 430, turn: 3.6, torp: 380, torpLife: 2.2, ammo: 8, reload: 0.9, cool: 0.25, hyper: 4, ship: 14,
  tank: 140, tankBack: 90, tankTurn: 2.6, shell: 300, bounces: 3, shellLife: 3, tankCool: 0.5, tankR: 15, spin: 1 };
const TAU = Math.PI * 2, wrapA = (a) => ((a % TAU) + TAU + Math.PI) % TAU - Math.PI;
const wrap = (v) => ((v % SIZE) + SIZE) % SIZE;

// a point-symmetric maze of wall blocks; both spawns are open and joined
export function mazeOf(seed) {
  for (let tries = 0; tries < 50; tries++) {
    const r = rng(seed + tries * 7919), grid = Array.from({ length: N }, () => Array(N).fill(0)), walls = [];
    const put = (x, y, w, h) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < N && j < N) grid[j][i] = 1; };
    for (let k = 0; k < 9; k++) {
      const horiz = r() < 0.5, len = 2 + Math.floor(r() * 4), w = horiz ? len : 1, h = horiz ? 1 : len;
      const x = 1 + Math.floor(r() * (N / 2 - w)), y = 1 + Math.floor(r() * (N - 1 - h));
      walls.push({ x, y, w, h }, { x: N - x - w, y: N - y - h, w, h });
    }
    walls.push({ x: N / 2 - 1, y: N / 2 - 1, w: 2, h: 2 });
    for (const b of walls) put(b.x, b.y, b.w, b.h);
    const spawns = [[2, N / 2], [N - 3, N / 2]];
    if (spawns.some(([x, y]) => [-1, 0, 1].some((d) => grid[y + d][x] || grid[y][x + d]))) continue;
    if (!pathOf(grid, spawns[0], spawns[1])) continue;
    return { walls: walls.map((b) => ({ x: b.x * CELL, y: b.y * CELL, w: b.w * CELL, h: b.h * CELL })), grid };
  }
  return { walls: [], grid: Array.from({ length: N }, () => Array(N).fill(0)) };
}
export function pathOf(grid, a, b) {
  const key = (x, y) => y * N + x, prev = new Map([[key(...a), -1]]), q = [a];
  while (q.length) { const [x, y] = q.shift(); if (x === b[0] && y === b[1]) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= N || ny >= N || grid[ny][nx] || prev.has(key(nx, ny))) continue; prev.set(key(nx, ny), key(x, y)); q.push([nx, ny]); } }
  if (!prev.has(key(...b))) return null;
  const out = []; for (let k = key(...b); k !== -1; k = prev.get(k)) out.unshift([k % N, Math.floor(k / N)]); return out;
}
const inWall = (walls, x, y, r = 0) => walls.find((w) => x > w.x - r && x < w.x + w.w + r && y > w.y - r && y < w.y + w.h + r);
export function lineClear(walls, a, b) { const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(d / 10);
  for (let i = 1; i < n; i++) if (inWall(walls, a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n, 3)) return false; return true; }

export function createArena({ mode = 'duel', seed = 1, p2 = 'verse', level = 'normal' } = {}) {
  const M = MODES[mode] || MODES.duel, maze = mode === 'tanks' ? mazeOf(seed) : { walls: [], grid: null }, R = rng(seed ^ 0x5a5a);
  const s = { mode, label: M.label, to: M.to, seed, p2, level, phase: 'play', t: 0, clock: M.clock || 0, pause: 0, round: 1, winner: -1,
    walls: maze.walls, ships: [], shots: [], events: [], keys: [{}, {}], hits: [0, 0], fired: [0, 0] };
  const spawn = (i) => {
    const sh = s.ships[i] || { score: 0 };
    if (mode === 'tanks') Object.assign(sh, { x: i ? SIZE - 2.5 * CELL : 2.5 * CELL, y: SIZE / 2 + CELL / 2, a: i ? Math.PI : 0, vx: 0, vy: 0, spin: 0, cool: 0, alive: true });
    else Object.assign(sh, { x: i ? SIZE * 0.82 : SIZE * 0.18, y: i ? SIZE * 0.18 : SIZE * 0.82, a: i ? Math.PI / 2 : -Math.PI / 2, vx: i ? -120 : 120, vy: 0, ammo: PHYS.ammo, reload: 0, cool: 0, hyper: 0, alive: true, safe: 0.8 });
    sh.side = i; s.ships[i] = sh;
  };
  spawn(0); spawn(1);
  const ev = (e) => { s.events.push(e); if (s.events.length > 40) s.events.shift(); };
  const ai = { t: 0, err: 0, path: null, pathT: 0 };

  function fire(i) {
    const sh = s.ships[i]; if (!sh.alive || sh.cool > 0 || sh.spin > 0) return false;
    if (mode === 'tanks') { if (s.shots.some((o) => o.from === i)) return false;
      s.shots.push({ from: i, x: sh.x + Math.cos(sh.a) * 20, y: sh.y + Math.sin(sh.a) * 20, vx: Math.cos(sh.a) * PHYS.shell, vy: Math.sin(sh.a) * PHYS.shell, life: PHYS.shellLife, b: PHYS.bounces }); sh.cool = PHYS.tankCool; }
    else { if (sh.ammo < 1) return false; sh.ammo--; sh.cool = PHYS.cool;
      s.shots.push({ from: i, x: sh.x + Math.cos(sh.a) * 16, y: sh.y + Math.sin(sh.a) * 16, vx: sh.vx + Math.cos(sh.a) * PHYS.torp, vy: sh.vy + Math.sin(sh.a) * PHYS.torp, life: PHYS.torpLife }); }
    s.fired[i]++; ev({ type: 'fire', side: i }); return true;
  }
  function hyper(i) { const sh = s.ships[i]; if (mode !== 'duel' || !sh.alive || sh.hyper > 0) return false;
    ev({ type: 'hyper', side: i, x: sh.x, y: sh.y }); let x, y; do { x = R() * SIZE; y = R() * SIZE; } while (Math.hypot(x - SIZE / 2, y - SIZE / 2) < 160);
    Object.assign(sh, { x, y, vx: 0, vy: 0, hyper: PHYS.hyper, safe: 0.5 }); return true; }
  function score(i, why, x, y) { const sh = s.ships[i]; sh.score++; s.hits[i]++; ev({ type: 'hit', side: i, why, x, y });
    if (sh.score >= s.to) end(i); else if (mode === 'duel') s.pause = 1.6; }
  function end(w) { s.phase = 'over'; s.winner = w; ev({ type: 'over', winner: w }); }
  function boom(i, why) { const sh = s.ships[i]; if (!sh.alive) return; sh.alive = false; ev({ type: 'boom', side: i, x: sh.x, y: sh.y, why });
    if (why === 'star') { const o = 1 - i; score(o, 'star', sh.x, sh.y); } }

  function think(dt) { // the Verse pilot, side 1
    const L = LEVELS[level] || LEVELS.normal, me = s.ships[1], foe = s.ships[0], k = s.keys[1];
    for (const n of ['left', 'right', 'thrust', 'back', 'fire', 'hyper']) k[n] = false;
    if (!me.alive || s.phase !== 'play') return;
    ai.t -= dt; if (ai.t <= 0) { ai.t = L.react; ai.err = (R() - 0.5) * 2 * L.aim; }
    let want;
    if (mode === 'duel') {
      const dx = foe.x - me.x, dy = foe.y - me.y, d = Math.hypot(dx, dy) || 1, lead = d / PHYS.torp;
      want = Math.atan2(dy + (foe.vy - me.vy) * lead, dx + (foe.vx - me.vx) * lead) + ai.err;
      const rx = me.x - SIZE / 2, ry = me.y - SIZE / 2, cr = Math.hypot(rx, ry) || 1; let px = me.x, py = me.y, pvx = me.vx, pvy = me.vy, close = cr;
      for (let j = 0; j < 45; j++) { const g = pull({ x: px, y: py }); pvx += g[0] / 60; pvy += g[1] / 60; px += pvx / 60; py += pvy / 60; close = Math.min(close, Math.hypot(px - SIZE / 2, py - SIZE / 2)); }
      if (close < 130 || cr < 120) { const turn = Math.sign(rx * me.vy - ry * me.vx) || 1; // swing round the star, slightly outward
        want = Math.atan2(turn * rx / cr + 0.7 * ry / cr, -turn * ry / cr + 0.7 * rx / cr); k.thrust = true; }
      else if (Math.hypot(me.vx, me.vy) < 140 && Math.abs(wrapA(want - me.a)) < 0.6) k.thrust = true;
      const off = wrapA(want - me.a); if (Math.abs(off) > 0.05) k[off > 0 ? 'right' : 'left'] = R() < L.turn;
      if (Math.abs(off) < 0.18 && d < 480 && foe.alive) k.fire = true;
      const danger = s.shots.find((o) => o.from === 0 && Math.hypot(o.x - me.x, o.y - me.y) < 46);
      if (danger && level !== 'easy' && R() < 0.5) k.hyper = true;
    } else {
      const see = foe.alive && lineClear(s.walls, me, foe);
      if (see) { want = Math.atan2(foe.y - me.y, foe.x - me.x) + ai.err; const off = wrapA(want - me.a); if (Math.abs(off) > 0.05) k[off > 0 ? 'right' : 'left'] = true; if (Math.abs(off) < 0.12) k.fire = true; }
      else { ai.pathT -= dt; const cell = (o) => [clamp(Math.floor(o.x / CELL), 0, N - 1), clamp(Math.floor(o.y / CELL), 0, N - 1)];
        if (ai.pathT <= 0 || !ai.path) { ai.path = pathOf(mazeOf(seed).grid, cell(me), cell(foe)) || []; ai.pathT = 0.6; }
        const nxt = ai.path.find(([x, y]) => Math.hypot((x + 0.5) * CELL - me.x, (y + 0.5) * CELL - me.y) > CELL * 0.6);
        if (nxt) { want = Math.atan2((nxt[1] + 0.5) * CELL - me.y, (nxt[0] + 0.5) * CELL - me.x); const off = wrapA(want - me.a);
          if (Math.abs(off) > 0.08) k[off > 0 ? 'right' : 'left'] = true; if (Math.abs(off) < 0.5) k.thrust = true; } }
    }
  }

  function tick(dt) {
    if (s.phase !== 'play') return;
    dt = Math.min(dt, 0.05); s.t += dt;
    if (s.pause > 0) { s.pause -= dt; if (s.pause <= 0) { s.shots = []; spawn(0); spawn(1); s.round++; ev({ type: 'round', round: s.round }); } return; }
    if (mode === 'tanks') { s.clock -= dt; if (s.clock <= 0) { s.clock = 0; const [a, b] = s.ships.map((o) => o.score); end(a === b ? 2 : a > b ? 0 : 1); return; } }
    if (p2 === 'verse') think(dt);
    s.ships.forEach((sh, i) => {
      const k = s.keys[i]; sh.cool = Math.max(0, sh.cool - dt);
      if (!sh.alive) return;
      if (mode === 'duel') {
        sh.safe = Math.max(0, (sh.safe || 0) - dt); sh.hyper = Math.max(0, sh.hyper - dt);
        if (sh.ammo < PHYS.ammo) { sh.reload += dt; if (sh.reload >= PHYS.reload) { sh.reload = 0; sh.ammo++; } }
        if (k.left) sh.a -= PHYS.turn * dt; if (k.right) sh.a += PHYS.turn * dt;
        if (k.thrust) { sh.vx += Math.cos(sh.a) * PHYS.thrust * dt; sh.vy += Math.sin(sh.a) * PHYS.thrust * dt; }
        const g = pull(sh); sh.vx += g[0] * dt; sh.vy += g[1] * dt;
        const v = Math.hypot(sh.vx, sh.vy); if (v > PHYS.vmax) { sh.vx *= PHYS.vmax / v; sh.vy *= PHYS.vmax / v; }
        sh.x = wrap(sh.x + sh.vx * dt); sh.y = wrap(sh.y + sh.vy * dt); sh.thrusting = !!k.thrust;
        if (Math.hypot(sh.x - SIZE / 2, sh.y - SIZE / 2) < PHYS.star + PHYS.ship * 0.6) boom(i, 'star');
        if (k.fire) fire(i); if (k.hyper) hyper(i);
      } else {
        if (sh.spin > 0) { sh.spin -= dt; sh.a += 9 * dt; return; }
        if (k.left) sh.a -= PHYS.tankTurn * dt; if (k.right) sh.a += PHYS.tankTurn * dt;
        const sp = k.thrust ? PHYS.tank : k.back ? -PHYS.tankBack : 0, nx = sh.x + Math.cos(sh.a) * sp * dt, ny = sh.y + Math.sin(sh.a) * sp * dt, r = PHYS.tankR;
        if (!inWall(s.walls, nx, sh.y, r) && nx > r && nx < SIZE - r) sh.x = nx; if (!inWall(s.walls, sh.x, ny, r) && ny > r && ny < SIZE - r) sh.y = ny;
        sh.moving = sp !== 0; if (k.fire) fire(i);
      }
    });
    if (mode === 'duel') { const [a, b] = s.ships; if (a.alive && b.alive && Math.hypot(a.x - b.x, a.y - b.y) < PHYS.ship * 1.6) { boom(0, 'crash'); boom(1, 'crash'); s.pause = 1.6; } }
    for (const o of s.shots) {
      o.life -= dt; const px = o.x, py = o.y;
      if (mode === 'duel') { const g = pull(o); o.vx += g[0] * dt; o.vy += g[1] * dt; o.x = wrap(o.x + o.vx * dt); o.y = wrap(o.y + o.vy * dt);
        if (Math.hypot(o.x - SIZE / 2, o.y - SIZE / 2) < PHYS.star) { o.life = 0; ev({ type: 'swallow', x: o.x, y: o.y }); } }
      else { o.x += o.vx * dt; o.y += o.vy * dt; const w = inWall(s.walls, o.x, o.y) || (o.x < 0 || o.x > SIZE || o.y < 0 || o.y > SIZE ? { edge: 1 } : null);
        if (w) { if (o.b-- <= 0) { o.life = 0; ev({ type: 'spark', x: o.x, y: o.y }); continue; }
          if (w.edge) { if (o.x < 0 || o.x > SIZE) o.vx = -o.vx; else o.vy = -o.vy; }
          else if (px <= w.x || px >= w.x + w.w) o.vx = -o.vx; else o.vy = -o.vy;
          o.x = px; o.y = py; ev({ type: 'bounce', x: o.x, y: o.y }); } }
      if (o.life <= 0) continue;
      s.ships.forEach((sh, i) => {
        if (!sh.alive || o.life <= 0 || (mode === 'tanks' && i === o.from) || (sh.safe > 0) || (sh.spin > 0)) return;
        if (Math.hypot(o.x - sh.x, o.y - sh.y) < (mode === 'tanks' ? PHYS.tankR : PHYS.ship)) { o.life = 0;
          if (mode === 'tanks') { sh.spin = PHYS.spin; ev({ type: 'boom', side: i, x: sh.x, y: sh.y, why: 'shell' }); score(o.from, 'shell', sh.x, sh.y); }
          else { boom(i, 'torp'); score(i === o.from ? 1 - i : o.from, i === o.from ? 'own' : 'torp', sh.x, sh.y); } }
      });
    }
    s.shots = s.shots.filter((o) => o.life > 0);
  }
  function pull(o) { const dx = SIZE / 2 - o.x, dy = SIZE / 2 - o.y, r2 = Math.max(dx * dx + dy * dy, 900), r = Math.sqrt(r2), g = Math.min(PHYS.gm / r2, 900); return [g * dx / r, g * dy / r]; }
  const press = (i, k) => { s.keys[i][k] = true; }, release = (i, k) => { s.keys[i][k] = false; };
  return { state: s, tick, press, release, fire, hyper, pull };
}

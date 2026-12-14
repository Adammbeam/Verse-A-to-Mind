// Verse planets 1-3: Starfall Stacks, Comet Chase and Verse Breaker, each on its own real rules, shortened to one planet.
// Stacks and Comet Chase run the very engines their full games run (lib/starfall, lib/comet-chase); Breaker uses Verse Breaker's own layout and serve.
import { createGame as stacksGame, cellsOf, COLS, HIDDEN } from '../starfall/engine.js';
import { createGame as cometGame, WISPS } from '../comet-chase/engine.js';
import { fieldSpec, launchAngle } from '../../games/void-breaker/rules.js';
import { PAL, gem, comet, wisp, brick, cruiser, debris, star5, glowText, planetBall, rr } from './art.js';

export const NAMES = { shard: 'star shard', wisp: 'wisp', brick: 'crystal', pin: 'pin', ball: 'baseball', seg: 'serpent scale' };
const plural = (n, k) => n + ' ' + (NAMES[k] || 'star') + (n === 1 ? '' : 's');

// ---- Starfall Stacks: the full rules (rotation with kicks, hold, ghost, twists, combos), aim for lines before the clock ----
function stacks(api) {
  const cs = 22, bx = 14, by = 64, sd = (api.rand() * 4294967296) >>> 0;
  const game = stacksGame({ seed: sd, mode: 'marathon', level: Math.min(15, 2 + Math.round((api.speed - 1) * 12)) });
  let seen = 0, smash = null, flash = [], drag = null; const goal = 3 + api.lap;
  const s = () => game.state;
  const height = () => s().board.slice(HIDDEN).findIndex((r) => r !== '.'.repeat(COLS));
  return {
    goal: () => 'Lines ' + Math.min(s().lines, goal) + '/' + goal,
    start(c) {
      const n = c.debris ? Math.min(5, Math.ceil(c.debris / 2)) : 0;
      if (n) { const gap = Math.floor(api.rand() * COLS), rows = Array.from({ length: n }, () => 'G'.repeat(gap) + '.' + 'G'.repeat(COLS - gap - 1)); s().board = s().board.slice(n).concat(rows); }
      if (n && (c.kind === 'pin' || c.kind === 'ball')) smash = { t: -0.4, row: s().board.length - n, x: -1 };
    },
    crossText: (c) => (c.kind === 'pin' || c.kind === 'ball' ? 'Junk rows rise: a bowling ball smashes through' : plural(c.debris, c.kind) + ' arrive: junk rows rise from below'),
    update(dt) {
      game.tick(dt);
      for (const e of s().events) { if (e.n <= seen) continue; seen = e.n;
        if (e.type === 'lock' && e.lines) { api.score(e.gain, bx + 110, by + e.rows[0] * cs - HIDDEN * cs, (e.twist ? 'Twist ' : '') + ['', 'Single', 'Double', 'Triple', 'Quad!'][e.lines]); api.good(0.14 * e.lines + (e.twist ? 0.3 : 0) + (e.combo ? 0.1 : 0));
          for (const r of e.rows) { flash.push({ y: r, t: 0 }); api.burst(bx + 110, by + (r - HIDDEN) * cs + 11, '#fff', 18, 200, 3); } api.beep(520 + e.lines * 120, 0.12);
          if (e.lines === 4 || (e.twist === 'full' && e.lines)) api.star(bx + 110, by + 100); if (e.lines === 4) api.shake(0.3);
          if (s().lines >= goal) api.clear(); }
        else if (e.type === 'lock') { api.beep(180, 0.04); api.good(0.02); }
        else if (e.type === 'topout' || e.type === 'lockout') api.fail('Topped out'); }
      if (smash) { smash.t += dt; if (smash.t > 0) { const x = Math.floor(smash.t * 18); for (; smash.x < Math.min(COLS - 1, x); smash.x++) { const r = s().board[smash.row]; if (r && r[smash.x + 1] !== '.') { s().board[smash.row] = r.slice(0, smash.x + 1) + '.' + r.slice(smash.x + 2); api.burst(bx + (smash.x + 1) * cs + 11, by + (smash.row - HIDDEN) * cs + 11, '#c77dff', 6, 150); api.score(30); } }
        if (smash.t * 18 > COLS + 2) { const b = s().board; if (b[smash.row] === '.'.repeat(COLS)) { b.splice(smash.row, 1); b.unshift('.'.repeat(COLS)); } smash = null; api.shake(0.2); } } }
      flash = flash.filter((f) => (f.t += dt) < 0.3);
    },
    wide: () => (api.viewW || 360) > 360, fit: () => { const vw = api.viewW || 360, k = 536 / (20 * cs + 8), cx = (bx - 4 + bx + COLS * cs + 16 + 62) / 2; return { sx: k, sy: k, ox: vw / 2 - cx * k, oy: 3 - (by - 4) * k }; },
    draw(g) {
      rr(g, bx - 4, by - 4, COLS * cs + 8, 20 * cs + 8, 10); g.fillStyle = 'rgba(8,6,24,.78)'; g.fill(); g.strokeStyle = '#7aa7ff88'; g.lineWidth = 2; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.04)'; g.lineWidth = 1; for (let y = 1; y < 20; y++) { g.beginPath(); g.moveTo(bx, by + y * cs); g.lineTo(bx + COLS * cs, by + y * cs); g.stroke(); }
      const b = s().board; for (let y = HIDDEN; y < b.length; y++) for (let x = 0; x < COLS; x++) { const ch = b[y][x]; if (ch !== '.') gem(g, bx + x * cs, by + (y - HIDDEN) * cs, cs, PAL[ch] || PAL.G); }
      for (const f of flash) { g.fillStyle = 'rgba(255,255,255,' + (1 - f.t / 0.3) + ')'; g.fillRect(bx, by + (f.y - HIDDEN) * cs, COLS * cs, cs); }
      const p = s().piece; if (p) { const gy = game.ghostY(); for (const [x, y] of cellsOf(p.kind, p.rot, p.x, gy)) if (y >= HIDDEN) gem(g, bx + x * cs, by + (y - HIDDEN) * cs, cs, PAL[p.kind], 0.25);
        for (const [x, y] of cellsOf(p.kind, p.rot, p.x, p.y)) if (y >= HIDDEN) gem(g, bx + x * cs, by + (y - HIDDEN) * cs, cs, PAL[p.kind]); }
      if (smash && smash.t > 0) planetBall(g, bx + smash.t * 18 * cs, by + (smash.row - HIDDEN) * cs + 11, 14, smash.t * 12);
      const px = bx + COLS * cs + 16; glowText(g, 'HOLD', px + 30, by + 6, 11, '#b9b3d9'); if (s().hold) mini(g, s().hold, px + 30, by + 34);
      glowText(g, 'NEXT', px + 30, by + 74, 11, '#b9b3d9'); s().queue.slice(0, 4).forEach((k, i) => mini(g, k, px + 30, by + 104 + i * 50));
    },
    press(k) { const m = { left: 'left', right: 'right', up: 'cw', ccw: 'ccw', down: 'soft', act: 'hard', alt: 'hold' }[k]; if (m) game.press(m); },
    release(k) { const m = { left: 'left', right: 'right', down: 'soft' }[k]; if (m) game.release(m); },
    pointer(type, x, y, info) {
      if (type === 'down') { drag = { x, y }; return true; }
      if (type === 'move' && drag) { while (x - drag.x > cs) { game.press('right'); game.release('right'); drag.x += cs; } while (drag.x - x > cs) { game.press('left'); game.release('left'); drag.x -= cs; } return true; }
      if (type === 'up') { drag = null; if (!info.moved && info.dt < 350) game.press('cw'); else if (info.dy > 60 && info.dt < 350) game.press('hard'); return true; }
    },
    usePower() { const b = s().board; let n = 0; for (let i = 0; i < 3; i++) { const j = b.length - 1; if (b[j] !== '.'.repeat(COLS)) { b.splice(j, 1); b.unshift('.'.repeat(COLS)); n++; } } if (n) api.score(300 * n, bx + 110, by + 400); return n > 0; },
    result: () => ({ debris: Math.max(1, 20 - Math.max(0, height() < 0 ? 20 : height())), kind: 'shard' }),
    state: () => ({ lines: s().lines, goal, level: s().level, height: height() < 0 ? 0 : 20 - height(), piece: s().piece && s().piece.kind, phase: s().phase }),
  };
  function mini(g, kind, cx, cy) { const c = cellsOf(kind, 0, 0, 0), q = 12, xs = c.map((v) => v[0]), ys = c.map((v) => v[1]), ox = cx - ((Math.min(...xs) + Math.max(...xs) + 1) * q) / 2, oy = cy - ((Math.min(...ys) + Math.max(...ys) + 1) * q) / 2; for (const [x, y] of c) gem(g, ox + x * q, oy + y * q, q, PAL[kind]); }
}

// ---- Comet Chase: the real maze and the four wisps, each with its own habit; gather stardust before the clock ----
function chase(api) {
  const game = cometGame({ seed: (api.rand() * 4294967296) >>> 0, mode: 'classic' }), s = () => game.state, cs = 18;
  let seen = 0, score0 = 0, extra = [], caughtN = 0, starGiven = false, wallImg = null; const goal = 60 + api.lap * 15;
  const W = 19 * cs, ox = (api.W - W) / 2, oy = 70;
  function reach(st) { const m = st.maze, [sx, sy] = st.start, seen2 = new Set([sx + ',' + sy]), q = [[sx, sy]]; while (q.length) { const [x, y] = q.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = (x + dx + 19) % 19, ny = y + dy, ch = (m[ny] || '')[nx]; if (!ch || '#G-'.includes(ch) || seen2.has(nx + ',' + ny)) continue; seen2.add(nx + ',' + ny); q.push([nx, ny]); } } return seen2.size; }
  return {
    goal: () => 'Dust ' + Math.min(s().dustEaten, goal) + '/' + goal,
    start(c) {
      const st = s(); st.level = Math.min(8, 1 + Math.round((api.speed - 1) * 6)); st.lives = 1; st.phaseT = 0.5; score0 = st.score;
      if (c.debris) { const want = c.debris, before = reach(st); const spots = []; st.maze.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === '.' && Math.hypot(x - st.start[0], y - st.start[1]) > 3 && y > 1 && y < 19) spots.push([x, y]); }));
        for (let k = 0; k < 60 && extra.length < want && spots.length; k++) { const [x, y] = spots.splice(Math.floor(api.rand() * spots.length), 1)[0]; const r0 = st.maze[y]; st.maze[y] = r0.slice(0, x) + '#' + r0.slice(x + 1);
          if (reach(st) === before - 1 - extra.length) { extra.push({ x, y, kind: c.kind, i: extra.length }); st.dustLeft--; } else st.maze[y] = r0; } }
    },
    crossText: (c) => plural(c.debris, c.kind) + ' crash in: they become maze walls',
    update(dt) {
      const st = s(); game.tick(dt);
      if (st.score > score0) { api.score(st.score - score0); score0 = st.score; }
      for (const e of st.events) { if (e.n <= seen) continue; seen = e.n;
        if (e.type === 'caught') { caughtN++; api.good(0.35); api.burst(ox + st.comet.x * cs, oy + st.comet.y * cs, '#4a5bff', 20, 160); api.beep(700 + e.chain * 120, 0.1); if (e.chain >= 2 && !starGiven) { starGiven = true; api.star(ox + st.comet.x * cs, oy + st.comet.y * cs); } }
        else if (e.type === 'power') { api.good(0.2); api.beep(300, 0.2, 'triangle'); }
        else if (e.type === 'hit') { api.burst(ox + st.comet.x * cs, oy + st.comet.y * cs, '#9ff6ff', 30, 200); api.fail('Caught by ' + e.wisp); }
        else if (e.type === 'near') api.say('Close one!', '#9ff6ff'); }
      if (st.phase === 'play' && (dt > 0)) { const d = st.dustEaten; if (d > (this.d0 || 0)) { api.good(0.025 * (d - (this.d0 || 0))); if (d % 4 === 0) api.beep(880, 0.03); this.d0 = d; } }
      if (st.dustEaten >= goal || st.phase === 'cleared') api.clear();
    },
    wide: () => (api.viewW || 360) > 360, fit: () => { const vw = api.viewW || 360, sy = 534 / (21 * cs), sx = Math.min(sy * 1.3, (vw - 12) / W); return { sx, sy, ox: (vw - W * sx) / 2 - ox * sx, oy: 4 - oy * sy }; },
    draw(g) {
      const st = s(), m = st.maze, t = api.t;
      if (!wallImg) { wallImg = document.createElement('canvas'); wallImg.width = W * 2; wallImg.height = 21 * cs * 2; const q = wallImg.getContext('2d'); q.scale(2, 2); q.lineCap = 'round'; const isW = (x, y) => (m[y] || '')[x] === '#' && !extra.some((e) => e.x === x && e.y === y);
        for (const [lw, col] of [[7, 'rgba(122,92,255,.35)'], [3, '#a58bff'], [1, '#e8e0ff']]) { q.strokeStyle = col; q.lineWidth = lw; q.beginPath(); for (let y = 0; y < 21; y++) for (let x = 0; x < 19; x++) if (isW(x, y)) { const cx = x * cs + cs / 2, cy = y * cs + cs / 2; if (isW(x + 1, y)) { q.moveTo(cx, cy); q.lineTo(cx + cs, cy); } if (isW(x, y + 1)) { q.moveTo(cx, cy); q.lineTo(cx, cy + cs); } if (!isW(x + 1, y) && !isW(x - 1, y) && !isW(x, y + 1) && !isW(x, y - 1)) { q.moveTo(cx - 1, cy); q.lineTo(cx + 1, cy); } } q.stroke(); } }
      g.drawImage(wallImg, ox, oy, W, 21 * cs);
      for (let y = 0; y < 21; y++) for (let x = 0; x < 19; x++) { const ch = m[y][x], cx = ox + x * cs + cs / 2, cy = oy + y * cs + cs / 2;
        if (ch === '.') { g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(cx, cy, 2.2, 0, 7); g.fill(); } else if (ch === 'o') { g.shadowColor = '#ffd86b'; g.shadowBlur = 10; star5(g, cx, cy, 6 + Math.sin(t * 6) * 1.5, '#ffd86b', t); g.shadowBlur = 0; } else if (ch === '-') { g.fillStyle = '#ff7ad9'; g.fillRect(cx - cs / 2, cy - 1.5, cs, 3); } }
      for (const e of extra) debris(g, e.kind, ox + e.x * cs + cs / 2, oy + e.y * cs + cs / 2, cs * 0.95, t, e.i);
      const c = st.comet, [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[c.dir];
      st.wisps.forEach((w, i) => { const lx = Math.sign(c.x - w.x), ly = Math.sign(c.y - w.y), mode = w.mode === 'pale' ? (st.paleT < 2 ? 'flash' : 'pale') : w.mode === 'eyes' ? 'eyes' : 'out'; wisp(g, ox + w.x * cs + cs / 2, oy + w.y * cs + cs / 2, cs * 0.55, WISPS[i].color, t, lx, ly, mode, i); });
      if (st.phase !== 'dying' || Math.floor(t * 10) % 2) comet(g, ox + c.x * cs + cs / 2, oy + c.y * cs + cs / 2, cs * 0.5, dx, dy, t);
      if (st.phase === 'ready') glowText(g, 'Ready!', api.W / 2, oy + 12 * cs + cs / 2, 18, '#ffd86b');
    },
    press(k) { if (['up', 'down', 'left', 'right'].includes(k)) game.input(k); },
    usePower() { const st = s(); st.paleT = 6; st.chain = 0; for (const w of st.wisps) if (w.mode === 'out') w.mode = 'pale'; starGiven = false; return true; },
    result: () => ({ debris: 2 + caughtN * 2, kind: 'wisp' }),
    state: () => ({ dust: s().dustEaten, goal, phase: s().phase, walls: extra.length, wisps: s().wisps.map((w) => w.mode), comet: [s().comet.x, s().comet.y] }),
  };
}

// ---- Verse Breaker: the paddle, the serve and the crystal wall; break the goal before the clock ----
function breaker(api) {
  const F = fieldSpec(360, 540), top = 70, bricks = [], balls = [], caps = []; const goal = 18 + api.lap * 4;
  let px = 180, pw = F.PW, held = { left: false, right: false }, broke = 0, fire = 0, wide = 0, lost = false;
  const colors = ['#ff5d73', '#ffb347', '#ffe066', '#5dff9b', '#5ee7ff', '#c77dff'];
  for (let r = 0; r < 5; r++) for (let c = 0; c < F.COLS; c++) bricks.push({ x: 10 + c * (F.BW + F.GAP), y: top + r * (F.BH * 0.75 + F.GAP), w: F.BW, h: F.BH * 0.75, hp: r === 0 && api.lap > 1 ? 2 : 1, color: colors[r] });
  const serve = () => balls.push({ x: px, y: F.PY - 12, vx: 0, vy: 0, stuck: true, trail: [] });
  const go = (b) => { const a = launchAngle(api.rand), v = 300 * api.speed; b.vx = Math.sin(a) * v; b.vy = -Math.cos(a) * v; b.stuck = false; };
  return {
    goal: () => 'Crystals ' + Math.min(broke, goal) + '/' + goal,
    start(c) { serve(); if (c.debris) { const n = c.debris, w = 36; for (let i = 0; i < n; i++) bricks.push({ x: 20 + (i * (340 - w)) / Math.max(1, n - 1), y: top + 5 * (F.BH * 0.75 + F.GAP) + 14, w, h: 26, hp: 1, kind: c.kind, i, drift: c.kind === 'wisp' ? 40 : 0, x0: 0 }); } },
    crossText: (c) => plural(c.debris, c.kind) + ' join the wall: worth double',
    update(dt) {
      const sp = 420; if (held.left) px -= sp * dt; if (held.right) px += sp * dt; const half = (wide > 0 ? F.PW_WIDE : pw) / 2; px = Math.max(half, Math.min(360 - half, px)); fire = Math.max(0, fire - dt); wide = Math.max(0, wide - dt);
      for (const k of bricks) if (k.drift) { k.x0 += dt; k.x += Math.sin(k.x0 * 2 + k.i) * k.drift * dt; }
      for (const b of balls) {
        if (b.stuck) { b.x = px; b.y = F.PY - 12; continue; }
        b.trail.push([b.x, b.y]); if (b.trail.length > 10) b.trail.shift();
        const steps = 3; for (let i = 0; i < steps; i++) { b.x += (b.vx * dt) / steps; b.y += (b.vy * dt) / steps;
          if (b.x < F.R) { b.x = F.R; b.vx = Math.abs(b.vx); } if (b.x > 360 - F.R) { b.x = 360 - F.R; b.vx = -Math.abs(b.vx); } if (b.y < F.R) { b.y = F.R; b.vy = Math.abs(b.vy); }
          if (b.vy > 0 && b.y > F.PY - 8 && b.y < F.PY + 8 && Math.abs(b.x - px) < half + F.R) { const off = (b.x - px) / half, v = Math.hypot(b.vx, b.vy) * 1.01; b.vx = Math.sin(off * 1.05) * v; b.vy = -Math.cos(off * 1.05) * v; api.beep(330, 0.03); }
          for (const k of bricks) { if (k.hp <= 0 || b.x < k.x - F.R || b.x > k.x + k.w + F.R || b.y < k.y - F.R || b.y > k.y + k.h + F.R) continue;
            if (fire <= 0) { const ox2 = Math.min(b.x - (k.x - F.R), k.x + k.w + F.R - b.x), oy2 = Math.min(b.y - (k.y - F.R), k.y + k.h + F.R - b.y); if (ox2 < oy2) b.vx = -b.vx; else b.vy = -b.vy; }
            if (--k.hp <= 0) { broke++; api.score(k.kind ? 200 : 100, k.x + k.w / 2, k.y, k.kind ? '+double' : null); api.good(0.06); api.burst(k.x + k.w / 2, k.y + k.h / 2, k.color || '#fff', 12, 140); api.beep(600 + (broke % 8) * 40, 0.05);
              const r = api.rand(); if (r < 0.05) caps.push({ x: k.x + k.w / 2, y: k.y, t: 'star' }); else if (r < 0.12) caps.push({ x: k.x + k.w / 2, y: k.y, t: 'multi' }); else if (r < 0.18) caps.push({ x: k.x + k.w / 2, y: k.y, t: 'wide' }); }
            if (fire <= 0) break; } }
        if (b.y > 560) b.dead = true;
      }
      for (let i = balls.length - 1; i >= 0; i--) if (balls[i].dead) balls.splice(i, 1);
      if (!balls.length && !lost) { lost = true; api.fail('Ball lost'); }
      for (const c of caps) { c.y += 120 * dt; if (Math.abs(c.x - px) < half + 8 && Math.abs(c.y - F.PY) < 10) { c.got = true; if (c.t === 'star') api.star(c.x, c.y); else if (c.t === 'wide') wide = 10; else { const b0 = balls[0]; if (b0) for (const s2 of [-1, 1]) balls.push({ x: b0.x, y: b0.y, vx: b0.vx * 0.8 + s2 * 120, vy: -Math.abs(b0.vy), trail: [] }); } api.beep(990, 0.1, 'triangle'); } }
      for (let i = caps.length - 1; i >= 0; i--) if (caps[i].got || caps[i].y > 560) caps.splice(i, 1);
      if (broke >= goal || bricks.every((k) => k.hp <= 0)) api.clear();
    },
    wide: () => (api.viewW || 360) > 360, fit: () => ({ sx: (api.viewW || 360) / 360, sy: 1, ox: 0, oy: 0 }),
    draw(g) {
      const t = api.t;
      for (const k of bricks) if (k.hp > 0) { if (k.kind) { g.fillStyle = 'rgba(255,216,107,.15)'; rr(g, k.x - 2, k.y - 2, k.w + 4, k.h + 4, 6); g.fill(); debris(g, k.kind, k.x + k.w / 2, k.y + k.h / 2, 26, t, k.i); } else brick(g, k.x, k.y, k.w, k.h, k.color, t, k.hp); }
      for (const c of caps) { g.shadowColor = '#ffd86b'; g.shadowBlur = 10; if (c.t === 'star') star5(g, c.x, c.y, 9, '#ffd86b', t * 3); else { rr(g, c.x - 14, c.y - 7, 28, 14, 7); g.fillStyle = c.t === 'wide' ? '#5ee7ff' : '#ff7ad9'; g.fill(); glowText(g, c.t === 'wide' ? '⟷' : '×3', c.x, c.y + 1, 10, '#05040c', 'center', 'transparent'); } g.shadowBlur = 0; }
      for (const b of balls) { b.trail.forEach(([x, y], i) => { g.fillStyle = fire > 0 ? 'rgba(255,140,60,' + i / 20 + ')' : 'rgba(150,230,255,' + i / 22 + ')'; g.beginPath(); g.arc(x, y, F.R * (i / 10), 0, 7); g.fill(); });
        const o = g.createRadialGradient(b.x - 2, b.y - 2, 1, b.x, b.y, F.R); o.addColorStop(0, '#fff'); o.addColorStop(1, fire > 0 ? '#ff6a3d' : '#5ee7ff'); g.shadowColor = fire > 0 ? '#ff6a3d' : '#5ee7ff'; g.shadowBlur = 12; g.beginPath(); g.arc(b.x, b.y, F.R, 0, 7); g.fillStyle = o; g.fill(); g.shadowBlur = 0; }
      cruiser(g, px, F.PY, wide > 0 ? F.PW_WIDE : pw, t, fire > 0);
      if (balls.some((b) => b.stuck)) glowText(g, 'Space or tap to launch', 180, F.PY - 50, 13, '#d9d3f7', 'center', 'transparent');
    },
    press(k) { if (k === 'left' || k === 'right') held[k] = true; if (k === 'act' || k === 'up') for (const b of balls) if (b.stuck) go(b); },
    release(k) { if (k in held) held[k] = false; },
    pointer(type, x, y, info) { if (type === 'move' || type === 'down') { px = x; return true; } if (type === 'up') { if (!info.moved) for (const b of balls) if (b.stuck) go(b); return true; } },
    usePower() { fire = 6; const b0 = balls.find((b) => !b.stuck) || balls[0]; if (b0) { if (b0.stuck) go(b0); for (const s2 of [-1, 1]) balls.push({ x: b0.x, y: b0.y, vx: b0.vx + s2 * 140, vy: -Math.abs(b0.vy || 300), trail: [] }); } return true; },
    result: () => ({ debris: Math.ceil(bricks.filter((k) => k.hp > 0).length / 5) + 1, kind: 'brick' }),
    state: () => ({ broke, goal, balls: balls.length, stuck: balls.some((b) => b.stuck), paddle: Math.round(px), bricks: bricks.filter((k) => k.hp > 0).length, crossBricks: bricks.filter((k) => k.kind && k.hp > 0).length }),
  };
}

const icon = (fn) => (g, x, y, t) => fn(g, x, y, t);
export const ZONES = [
  { id: 'stacks', name: 'Starfall Stacks', game: '/games/starfall-stacks/', color: '#c77dff', hue: 275, make: stacks, icon: icon((g, x, y) => { gem(g, x - 12, y - 12, 12, PAL.T); gem(g, x, y - 12, 12, PAL.T); gem(g, x + 12 - 12, y, 12, PAL.T); gem(g, x - 24 + 12, y - 12, 12, PAL.T); }) },
  { id: 'comet', name: 'Comet Chase', game: '/games/comet-chase/', color: '#5ee7ff', hue: 200, make: chase, icon: icon((g, x, y, t) => comet(g, x, y, 11, 1, 0, t)) },
  { id: 'breaker', name: 'Verse Breaker', game: '/games/void-breaker/', color: '#ff7ad9', hue: 320, make: breaker, icon: icon((g, x, y, t) => { brick(g, x - 16, y - 14, 32, 12, '#ff7ad9', t); cruiser(g, x, y + 10, 30, t); }) },
];

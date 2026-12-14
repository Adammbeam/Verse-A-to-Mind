// Verse's last planet, Supernova Medley: every game at once. Verse Breaker's cruiser bats a bowling-ball planet; Starfall shards fall and
// lock into the wall (turn them with up, full rows clear); a Bowling rack stands behind them; Comet Chase wisps drift through and turn pale
// when you gather stardust; time a Baseball swing as the ball meets the cruiser for a piercing hit; and the star serpent is the boss.
import { cellsOf, KINDS } from '../starfall/engine.js';
import { PAL, gem, wisp, cruiser, planetBall, pin, serpent, glowText } from './art.js';

function medley(api) {
  const CW = 28, COLS = 12, ROWS = 8, gx = 12, gy = 96, PY = 500, R = 8;
  const grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  let px = 180, held = { left: false, right: false }, ball = { x: 180, y: PY - 14, vx: 0, vy: 0, stuck: true, trail: [] }, fall = null, fallT = 0, swingT = -9, pierce = 0, dust = [], dustN = 0, pale = 0, chain = 0;
  let pins = [], snake = [], sT = 0, snakeHP = 0, cleared = false, stun = 0, rows = 0;
  const wisps = [0, 1].map((i) => ({ x: 80 + i * 200, y: 300, c: ['#ff5d73', '#39e0c8'][i], t: i * 3 }));
  const rack = () => { pins = [0, 1, 2, 3].flatMap((r) => Array.from({ length: r + 1 }, (_, k) => ({ x: 180 + (k - r / 2) * 22, y: 70 - r * 14, up: true, tilt: 0, vx: 0 }))); };
  rack(); for (let i = 0; i < 16; i++) snake.push([180 - i * 14, 230]); snakeHP = snake.length;
  const spawn = () => { const kind = KINDS[Math.floor(api.rand() * 7)]; fall = { kind, rot: 0, x: 2 + Math.floor(api.rand() * (COLS - 4)), y: 0 }; };
  const fits = (f, x = f.x, y = f.y, rot = f.rot) => cellsOf(f.kind, rot, x, y).every(([cx, cy]) => cx >= 0 && cx < COLS && cy < ROWS && (cy < 0 || !grid[cy][cx]));
  const serve = () => { ball = { x: px, y: PY - 14, vx: 0, vy: 0, stuck: true, trail: [] }; };
  const go = () => { const v = 320 * Math.min(1.4, api.speed); ball.vx = (api.rand() - 0.5) * v; ball.vy = -v; ball.stuck = false; };
  function lockFall() { for (const [x, y] of cellsOf(fall.kind, fall.rot, fall.x, fall.y)) if (y >= 0) grid[y][x] = fall.kind; fall = null;
    for (let y = ROWS - 1; y >= 0; y--) if (grid[y].every(Boolean)) { grid.splice(y, 1); grid.unshift(Array(COLS).fill(null)); rows++; y++; api.score(800, 180, gy + y * CW, 'Line!'); api.good(0.3); api.burst(180, gy + y * CW, '#fff', 24, 220); } }
  function hitSnake(i) { const [x, y] = snake[i]; if (i === 0) { snake.splice(-2, 2); api.score(600, x, y, 'Head!'); api.shake(0.2); } else { snake.pop(); api.score(150, x, y); } api.burst(x, y, '#5dff9b', 14, 160); api.good(0.15); api.beep(500, 0.06);
    if (snake.length <= 1 && !cleared) { cleared = true; api.score(5000, 180, 220, 'Serpent down!'); api.clear(); } }
  return {
    goal: () => 'Serpent ' + Math.max(0, snake.length - 1) + '/' + (snakeHP - 1),
    start(c) { spawn(); for (let i = 0; i < Math.min(16, (c.debris || 0) * 2); i++) { const y = ROWS - 1 - Math.floor(i / COLS), x = i % COLS; if ((x + y) % 3) grid[y][x] = 'G'; } },
    crossText: (c) => 'Everything at once: the ' + (c.debris || 0) + ' pieces you brought build the wall',
    update(dt) {
      const sp = 430; if (stun <= 0) { if (held.left) px -= sp * dt; if (held.right) px += sp * dt; } stun -= dt; px = Math.max(44, Math.min(316, px)); pierce = Math.max(0, pierce - dt); pale = Math.max(0, pale - dt);
      fallT += dt; if (!fall) spawn(); if (fallT > 0.55 / api.speed) { fallT = 0; if (fits(fall, fall.x, fall.y + 1)) fall.y++; else lockFall(); }
      sT += dt; for (let i = snake.length - 1; i > 0; i--) { snake[i][0] += (snake[i - 1][0] - snake[i][0]) * Math.min(1, dt * 9); snake[i][1] += (snake[i - 1][1] - snake[i][1]) * Math.min(1, dt * 9); }
      if (snake.length) { snake[0][0] = 180 + Math.sin(sT * 0.9) * 150; snake[0][1] = 200 + Math.sin(sT * 1.7) * 90; }
      for (const w of wisps) { w.t += dt; const tx = pale > 0 ? 180 + Math.sin(w.t) * 160 : px + Math.sin(w.t * 1.3) * 60, ty = pale > 0 ? 160 : 380 + Math.sin(w.t * 2) * 40; w.x += (tx - w.x) * dt * 0.8; w.y += (ty - w.y) * dt * 0.8;
        if (pale <= 0 && Math.abs(w.x - px) < 46 && Math.abs(w.y - PY) < 16 && stun <= 0) { stun = 0.8; api.say('Wisp tag!', '#ff5d73'); api.good(-0.2); }
        if (!ball.stuck && Math.hypot(w.x - ball.x, w.y - ball.y) < 18) { if (pale > 0) { chain++; api.score(200 * 2 ** Math.min(chain, 4), w.x, w.y); api.burst(w.x, w.y, '#4a5bff', 18, 180); w.x = 180; w.y = -40; } else if (ball.vy < 0) ball.vy = Math.abs(ball.vy); } }
      if (dust.length < 10 && api.rand() < dt * 3) dust.push({ x: 20 + api.rand() * 320, y: 300 + api.rand() * 150 });
      for (const p of pins) { if (!p.up) { p.tilt += p.vx * dt * 4; p.y += 30 * dt; } }
      if (ball.stuck) { ball.x = px; ball.y = PY - 14; return; }
      ball.trail.push([ball.x, ball.y]); if (ball.trail.length > 12) ball.trail.shift();
      for (let k = 0; k < 3; k++) { const ox = ball.x, oy = ball.y; ball.x += (ball.vx * dt) / 3; ball.y += (ball.vy * dt) / 3;
        if (ball.x < R || ball.x > 360 - R) { ball.vx = -ball.vx; ball.x = Math.max(R, Math.min(360 - R, ball.x)); } if (ball.y < R) { ball.vy = Math.abs(ball.vy); }
        const cx = Math.floor((ball.x - gx) / CW), cy = Math.floor((ball.y - gy) / CW);
        if (cx >= 0 && cx < COLS && cy >= 0 && cy < ROWS && grid[cy][cx]) { const was = grid[cy][cx]; grid[cy][cx] = null; api.score(50); api.burst(gx + cx * CW + 14, gy + cy * CW + 14, PAL[was] || '#c77dff', 8, 120); if (pierce <= 0) { const pcx = Math.floor((ox - gx) / CW); if (pcx !== cx) ball.vx = -ball.vx; else ball.vy = -ball.vy; } }
        for (const p of pins) if (p.up && Math.hypot(p.x - ball.x, p.y - ball.y) < 12) topple(p, Math.sign(ball.vx) || 1);
        for (let i = 0; i < snake.length; i++) if (Math.hypot(snake[i][0] - ball.x, snake[i][1] - ball.y) < (i ? 11 : 15)) { hitSnake(i); if (pierce <= 0) ball.vy = -ball.vy; break; }
        for (let i = dust.length - 1; i >= 0; i--) if (Math.hypot(dust[i].x - ball.x, dust[i].y - ball.y) < 14) { dust.splice(i, 1); dustN++; api.score(10); api.good(0.03); if (dustN % 12 === 0) { pale = 6; chain = 0; api.say('Wisps go pale!', '#9ff6ff'); } }
        if (ball.vy > 0 && ball.y > PY - 10 && ball.y < PY + 8 && Math.abs(ball.x - px) < 46) { const off = (ball.x - px) / 46, v = Math.hypot(ball.vx, ball.vy); ball.vx = Math.sin(off) * v; ball.vy = -Math.cos(off) * v; ball.y = PY - 10;
          if (Math.abs(api.t - swingT) < 0.16) { pierce = 2.5; api.score(400, ball.x, PY - 30, 'Swing!'); api.good(0.3); api.beep(1100, 0.15, 'triangle'); ball.vx *= 1.15; ball.vy *= 1.15; } else api.beep(330, 0.03); } }
      if (pins.length && pins.every((p) => !p.up)) { api.score(2000, 180, 60, 'STRIKE!'); api.star(180, 60); rack(); }
      if (ball.y > 560) { api.hurt('Ball lost'); serve(); }
    },
    draw(g) {
      const t = api.t;
      for (const p of pins) pin(g, p.x, p.y, 16, p.tilt, !p.up);
      g.fillStyle = 'rgba(122,92,255,.08)'; g.fillRect(gx, gy, COLS * CW, ROWS * CW);
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (grid[y][x]) gem(g, gx + x * CW, gy + y * CW, CW, PAL[grid[y][x]]);
      if (fall) for (const [x, y] of cellsOf(fall.kind, fall.rot, fall.x, fall.y)) if (y >= 0) gem(g, gx + x * CW, gy + y * CW, CW, PAL[fall.kind], 0.85);
      if (snake.length > 1) serpent(g, snake, 22, t);
      for (const d of dust) { g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(d.x, d.y, 2.5 + Math.sin(t * 5 + d.x) * 0.8, 0, 7); g.fill(); }
      for (const [i, w] of wisps.entries()) wisp(g, w.x, w.y, 13, w.c, t, Math.sign(px - w.x), 1, pale > 0 ? (pale < 2 ? 'flash' : 'pale') : 'out', i);
      ball.trail.forEach(([x, y], i) => { g.fillStyle = pierce > 0 ? 'rgba(255,140,60,' + i / 18 + ')' : 'rgba(200,160,255,' + i / 24 + ')'; g.beginPath(); g.arc(x, y, R * (i / 12), 0, 7); g.fill(); });
      planetBall(g, ball.x, ball.y, R + 1, t * 6, pierce > 0 ? 20 : 265);
      const near = !ball.stuck && ball.vy > 0 && ball.y > PY - 80; if (near) { g.strokeStyle = 'rgba(93,255,155,' + (1 - (PY - ball.y) / 80) + ')'; g.lineWidth = 2; g.beginPath(); g.arc(px, PY, 30 + (PY - ball.y) * 0.4, Math.PI, 0); g.stroke(); }
      cruiser(g, px, PY, 92, t, pierce > 0 || api.t - swingT < 0.2); if (stun > 0) glowText(g, '✦', px, PY - 22, 16, '#ff5d73');
      if (ball.stuck) glowText(g, 'Space or tap to launch', 180, PY - 50, 13, '#d9d3f7', 'center', 'transparent');
    },
    press(k) { if (k === 'left' || k === 'right') held[k] = true; else if (k === 'up' && fall) { const r = (fall.rot + 1) % 4; if (fits(fall, fall.x, fall.y, r)) fall.rot = r; } else if (k === 'alt' && fall && fits(fall, fall.x + 1)) fall.x++; else if (k === 'ccw' && fall && fits(fall, fall.x - 1)) fall.x--; else if (k === 'act') { if (ball.stuck) go(); else swingT = api.t; } },
    release(k) { if (k in held) held[k] = false; },
    pointer(type, x, y, info) { if (type === 'down' || type === 'move') { px = x; return true; } if (type === 'up') { if (!info.moved) this.press('act'); return true; } },
    usePower() { pale = 7; chain = 0; pierce = 4; for (let y = ROWS - 1; y >= ROWS - 2; y--) grid[y].fill(null); return true; },
    result: () => ({ debris: Math.ceil(grid.flat().filter(Boolean).length / 6), kind: 'shard' }),
    state: () => ({ serpent: snake.length - 1, pinsUp: pins.filter((p) => p.up).length, rows, stuck: ball.stuck, pale: pale > 0, pierce: pierce > 0, cells: grid.flat().filter(Boolean).length }),
  };
  function topple(p, dir) { p.up = false; p.vx = dir * (0.5 + api.rand()); api.score(100, p.x, p.y); api.beep(420, 0.04); for (const q of pins) if (q.up && Math.hypot(q.x - p.x, q.y - p.y) < 26 && api.rand() < 0.6) setTimeout(() => q.up && topple(q, dir), 90); }
}

export const FINALE = { id: 'finale', name: 'Supernova Medley', game: '/arcade/', color: '#ffd86b', hue: 45, make: medley };

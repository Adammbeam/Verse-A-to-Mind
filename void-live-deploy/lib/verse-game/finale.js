// Verse's last planet, Supernova Medley: every game at once. Verse Breaker's cruiser bats a bowling-ball planet; Starfall shards fall and
// lock into the wall (turn them with up, full rows clear); a Bowling rack stands behind them; Comet Chase wisps drift through and turn pale
// when you gather stardust; time a Baseball swing as the ball meets the cruiser for a piercing hit; and the star serpent is the boss.
// Later planets join in: Orbit Arena's star bends the ball (slingshot past it), Memory Pairs cards hang by the rack (hit two that match),
// and Beacon Keeper narrates on a green screen: clear a line and a brass key falls; catch it to light the Beacon. The puzzle planets too:
// Starcode's lock opens when you break gems in its colour order, Null Sweep's nulls hide in the wall and blow out what is round them,
// and Merge Verse's orbs drift about: knock one into its twin and they merge into the next world up. The tap worlds too: Star Tap's stars twinkle
// and fade in the sky (touch one with the ball), Color Match names an ink and a crystal of that colour pays triple, Number Climb's holds 1-2-3 must be hit in order. The flyers too: a row of Sky Garden critters marches across the middle and speeds up as it thins
// (the ball pops them), and a Skyway fuel tank drifts down now and then: catch it with the cruiser for a burst of piercing.
// Courts joins too: a paddle waits on each side wall and slides up and down; the ball bouncing off one counts a rally hit.
// Orbit Catch joins too: falling stars drift down to the cruiser (catch one for points); Verse Climb joins too: a ladder stands by the right wall and a climber goes up it, and the ball knocking the climber off scores.
import { cellsOf, KINDS } from '../starfall/engine.js';
import { PAL, gem, wisp, cruiser, planetBall, pin, serpent, glowText, rr, star5 } from './art.js';
import { sun, card, FACES, brassKey } from './art-more.js';
import { orb, voidOrb } from './art-puzzle.js';
const LOCK = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'], INKN = { I: 'CYAN', J: 'BLUE', L: 'ORANGE', O: 'YELLOW', S: 'GREEN', T: 'PURPLE', Z: 'RED' };
const WX = 180, WY = 405, TELL = { line: 'You clear a line. A brass key falls.', head: 'You strike the serpent on the head. It hisses.', pair: 'The two cards match. They fade, pleased.', sling: 'The star swings you round.', strike: 'Every pin falls. Somewhere, a crowd cheers.', key: 'You catch the key. The Beacon blazes!', lost: 'The ball is lost in the dark.', lock: 'The lock clicks open. Treasure!', null: 'A null! The wall around it is gone.', merge: 'Two orbs become one, bigger and brighter.', tap: 'You tap a star before it fades.', ink: 'The ink matches. Triple!', climb: 'You reach the summit, one hold at a time.', march: 'The critters march faster as they thin.', fuel: 'Fuel! The ball burns right through.', rally: 'Off the Courts paddle. Rally!' };

function medley(api) {
  const CW = 28, COLS = 12, ROWS = 8, gx = 12, gy = 96, PY = 500, R = 8;
  const grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  let px = 180, held = { left: false, right: false }, ball = { x: 180, y: PY - 14, vx: 0, vy: 0, stuck: true, trail: [] }, fall = null, fallT = 0, swingT = -9, pierce = 0, dust = [], dustN = 0, pale = 0, chain = 0;
  let pins = [], snake = [], sT = 0, snakeHP = 0, cleared = false, stun = 0, rows = 0, keys = [], tell = 'You are in the Supernova Medley. Everything is here.', freeze = 0, lit = 0, slung = false, flips = [], cards = [], lock = [], step = 0, orbs = [], twinkle = [], twT = 1, inkK = 'S', inkT = 0, holds = 0, march = [], marchDir = 1, marchT = 0, tank = null, tankT = 6, pads = [{ x: 9, y: 400, d: 1 }, { x: 351, y: 440, d: -1 }], rally = 0, drops = [], dropT = 3, caughtN = 0, lad = { y: 470, d: -1, cool: 0 }, hop = { i: 0, k: 0, cool: 0, painted: 0 };
  const newRow = () => { march = Array.from({ length: 7 }, (_, i) => ({ x: 60 + i * 40, y: 338, alive: true })); marchDir = 1; }; newRow();
  const newLock = () => { lock = [0, 1, 2, 3].map(() => LOCK[Math.floor(api.rand() * 7)]); step = 0; }; const twins = (v) => { orbs = [{ x: 40, y: 300, vx: 0, vy: 0, v }, { x: 320, y: 300, vx: 0, vy: 0, v }]; }; newLock(); twins(2);
  const deal = () => { const f = [Math.floor(api.rand() * FACES.length), 0]; f[1] = (f[0] + 1 + Math.floor(api.rand() * 10)) % FACES.length; const d = [f[0], f[0], f[1], f[1]].sort(() => api.rand() - 0.5); cards = d.map((face, i) => ({ face, x: [22, 60, 274, 312][i], y: 34, up: 0, want: 0, gone: false })); };
  const say = (k) => { tell = TELL[k] || k; }; deal();
  const wisps = [0, 1].map((i) => ({ x: 80 + i * 200, y: 300, c: ['#ff5d73', '#39e0c8'][i], t: i * 3 }));
  const rack = () => { pins = [0, 1, 2, 3].flatMap((r) => Array.from({ length: r + 1 }, (_, k) => ({ x: 180 + (k - r / 2) * 22, y: 70 - r * 14, up: true, tilt: 0, vx: 0 }))); };
  rack(); for (let i = 0; i < 16; i++) snake.push([180 - i * 14, 230]); snakeHP = snake.length;
  const spawn = () => { const kind = KINDS[Math.floor(api.rand() * 7)]; fall = { kind, rot: 0, x: 2 + Math.floor(api.rand() * (COLS - 4)), y: 0 }; };
  const fits = (f, x = f.x, y = f.y, rot = f.rot) => cellsOf(f.kind, rot, x, y).every(([cx, cy]) => cx >= 0 && cx < COLS && cy < ROWS && (cy < 0 || !grid[cy][cx]));
  const serve = () => { ball = { x: px, y: PY - 14, vx: 0, vy: 0, stuck: true, trail: [] }; };
  const go = () => { const v = 320 * Math.min(1.4, api.speed); ball.vx = (api.rand() - 0.5) * v; ball.vy = -v; ball.stuck = false; };
  function lockFall() { for (const [x, y] of cellsOf(fall.kind, fall.rot, fall.x, fall.y)) if (y >= 0) grid[y][x] = fall.kind; fall = null;
    for (let y = ROWS - 1; y >= 0; y--) if (grid[y].every(Boolean)) { grid.splice(y, 1); grid.unshift(Array(COLS).fill(null)); rows++; y++; api.score(800, 180, gy + y * CW, 'Line!'); keys.push({ x: 40 + api.rand() * 280, y: gy + y * CW, vy: 60 }); say('line'); api.good(0.3); api.burst(180, gy + y * CW, '#fff', 24, 220); } }
  function hitSnake(i) { const [x, y] = snake[i]; if (i === 0) { snake.splice(-2, 2); api.score(600, x, y, 'Head!'); api.shake(0.2); say('head'); } else { snake.pop(); api.score(150, x, y); } api.burst(x, y, '#5dff9b', 14, 160); api.good(0.15); api.beep(500, 0.06);
    if (snake.length <= 1 && !cleared) { cleared = true; api.score(5000, 180, 220, 'Serpent down!'); api.clear(); } }
  return {
    goal: () => 'Serpent ' + Math.max(0, snake.length - 1) + '/' + (snakeHP - 1),
    start(c) { for (let k = 0; k < 3; k++) grid[Math.floor(api.rand() * 4)][Math.floor(api.rand() * COLS)] = 'N'; spawn(); for (let i = 0; i < Math.min(16, (c.debris || 0) * 2); i++) { const y = ROWS - 1 - Math.floor(i / COLS), x = i % COLS; if ((x + y) % 3) grid[y][x] = 'G'; } },
    crossText: (c) => 'Everything at once: the ' + (c.debris || 0) + ' pieces you brought build the wall',
    update(dt) {
      const sp = 430; if (stun <= 0) { if (held.left) px -= sp * dt; if (held.right) px += sp * dt; } stun -= dt; px = Math.max(44, Math.min(316, px)); pierce = Math.max(0, pierce - dt); pale = Math.max(0, pale - dt);
      fallT += dt; if (!fall) spawn(); if (fallT > 0.55 / api.speed) { fallT = 0; if (fits(fall, fall.x, fall.y + 1)) fall.y++; else lockFall(); }
      sT += dt; for (let i = snake.length - 1; i > 0; i--) { snake[i][0] += (snake[i - 1][0] - snake[i][0]) * Math.min(1, dt * 9); snake[i][1] += (snake[i - 1][1] - snake[i][1]) * Math.min(1, dt * 9); }
      if (freeze > 0) { freeze -= dt; } else if (snake.length) { snake[0][0] = 180 + Math.sin(sT * 0.9) * 150; snake[0][1] = 200 + Math.sin(sT * 1.7) * 90; }
      for (const w of wisps) { w.t += dt; const tx = pale > 0 ? 180 + Math.sin(w.t) * 160 : px + Math.sin(w.t * 1.3) * 60, ty = pale > 0 ? 160 : 380 + Math.sin(w.t * 2) * 40; w.x += (tx - w.x) * dt * 0.8; w.y += (ty - w.y) * dt * 0.8;
        if (pale <= 0 && Math.abs(w.x - px) < 46 && Math.abs(w.y - PY) < 16 && stun <= 0) { stun = 0.8; api.say('Wisp tag!', '#ff5d73'); api.good(-0.2); }
        if (!ball.stuck && Math.hypot(w.x - ball.x, w.y - ball.y) < 18) { if (pale > 0) { chain++; api.score(200 * 2 ** Math.min(chain, 4), w.x, w.y); api.burst(w.x, w.y, '#4a5bff', 18, 180); w.x = 180; w.y = -40; } else if (ball.vy < 0) ball.vy = Math.abs(ball.vy); } }
      if (dust.length < 10 && api.rand() < dt * 3) dust.push({ x: 20 + api.rand() * 320, y: 300 + api.rand() * 150 });
      for (const p of pins) { if (!p.up) { p.tilt += p.vx * dt * 4; p.y += 30 * dt; } }
      lit = Math.max(0, lit - dt); for (const c of cards) c.up += Math.sign((c.want || c.gone ? 1 : 0) - c.up) * Math.min(Math.abs((c.want || c.gone ? 1 : 0) - c.up), dt * 6);
      if (flips.length === 2 && (flips.t -= dt) <= 0) { flips.forEach((c) => { c.want = 0; }); flips = []; } if (cards.every((c) => c.gone)) deal();
      for (const k of keys) { k.y += k.vy * dt; k.vy += 40 * dt; if (k.y > PY - 12 && k.y < PY + 12 && Math.abs(k.x - px) < 48) { k.got = true; lit = 6; pale = 6; chain = 0; freeze = 3; api.score(1000, k.x, k.y, 'Beacon lit!'); api.good(0.3); api.beep(1300, 0.25, 'triangle'); say('key'); } }
      keys = keys.filter((k) => !k.got && k.y < 560);
            const alive = march.filter((m) => m.alive); marchT += dt; if (alive.length && marchT > 0.05 + alive.length * 0.04) { marchT = 0; const edge = alive.some((m) => m.x + marchDir * 8 > 340 || m.x + marchDir * 8 < 20); for (const m of march) { if (edge) m.y += 10; else m.x += marchDir * 8; } if (edge) { marchDir = -marchDir; if (march[0].y > 400) newRow(); } } if (!alive.length) { api.score(1200, 180, 340, 'Row cleared!'); api.good(0.2); newRow(); }
      if (!ball.stuck) for (const m of march) if (m.alive && Math.hypot(m.x - ball.x, m.y - ball.y) < 14) { m.alive = false; api.score(120, m.x, m.y); api.good(0.04); api.burst(m.x, m.y, '#ff8fc4', 8, 110); say('march'); }
      for (const p of pads) { p.y += p.d * 70 * dt; if (p.y < 370 || p.y > 480) p.d = -p.d; if (!ball.stuck && Math.abs(ball.x - p.x) < 14 && Math.abs(ball.y - p.y) < 30 && Math.sign(ball.vx) === Math.sign(p.x - 180)) { ball.vx = -ball.vx; ball.x = p.x + Math.sign(180 - p.x) * 15; rally++; api.score(60 + rally * 10, p.x, p.y); api.good(0.04); api.beep(420 + rally * 18, 0.04); if (rally % 4 === 0) say('rally'); } }
      dropT -= dt; if (dropT <= 0 && drops.length < 3) { dropT = 2.2; drops.push({ x: 40 + api.rand() * 280, y: 300 }); }
      for (const f of drops) { f.y += 80 * dt; if (f.y > PY - 12 && f.y < PY + 14 && Math.abs(f.x - px) < 46) { f.got = true; caughtN++; api.score(150 + caughtN * 10, f.x, f.y, 'Caught!'); api.good(0.1); api.burst(f.x, f.y, '#ffe08a', 10, 120); api.beep(820, 0.06, 'triangle'); if (caughtN % 3 === 0) say('Three falling stars caught in the Medley.'); } }
      drops = drops.filter((f) => !f.got && f.y < 560);
      lad.cool = Math.max(0, lad.cool - dt); lad.y += lad.d * 26 * dt; if (lad.y < 350 || lad.y > 470) lad.d = -lad.d;
      if (!ball.stuck && lad.cool <= 0 && Math.hypot(ball.x - 330, ball.y - lad.y) < 18) { lad.cool = 1.5; api.score(300, 330, lad.y, 'Climber!'); api.good(0.12); api.burst(330, lad.y, '#ffb347', 12, 140); ball.vx = -Math.abs(ball.vx); say('The ball knocks the climber off the ladder.'); }
      hop.cool = Math.max(0, hop.cool - dt); hop.k += dt * 1.6; if (hop.k >= 1) { hop.k = 0; hop.i = (hop.i + 1) % 3; hop.painted = (hop.painted + 1) % 3; }
      if (!ball.stuck && hop.cool <= 0 && Math.hypot(ball.x - 30, ball.y - hopY()) < 18) { hop.cool = 1.5; api.score(250, 30, hopY(), 'Cube hop!'); api.good(0.1); api.burst(30, hopY(), '#ff7ab8', 12, 140); ball.vx = Math.abs(ball.vx); say('The ball bounces off the cube hopper.'); }
      tankT -= dt; if (!tank && tankT <= 0) { tank = { x: 40 + api.rand() * 280, y: 0 }; tankT = 9; } if (tank) { tank.y += 90 * dt; if (tank.y > PY - 12 && tank.y < PY + 14 && Math.abs(tank.x - px) < 48) { pierce = 3.5; api.score(500, tank.x, tank.y, 'Fuel!'); api.good(0.25); api.beep(700, 0.2, 'triangle'); say('fuel'); tank = null; } else if (tank.y > 560) tank = null; }
      inkT -= dt; if (inkT <= 0) { inkT = 5; inkK = LOCK[Math.floor(api.rand() * 7)]; } twT -= dt; if (twT <= 0 && twinkle.length < 3) { twT = 1.6; twinkle.push({ x: 30 + api.rand() * 300, y: 330 + api.rand() * 130, t: 0 }); }
      for (const q of twinkle) { q.t += dt; if (!ball.stuck && Math.hypot(q.x - ball.x, q.y - ball.y) < 18) { q.t = 9; api.score(150, q.x, q.y, 'Star tap!'); api.good(0.1); api.burst(q.x, q.y, '#ffe08a', 12, 120); say('tap'); } } twinkle = twinkle.filter((q) => q.t < 2.2);
      for (const o of orbs) { o.x += o.vx * dt; o.y += o.vy * dt; o.vx *= 1 - dt * 0.6; o.vy *= 1 - dt * 0.6; if (o.x < 20 || o.x > 340) o.vx = -o.vx; if (o.y < 330 || o.y > 470) o.vy = -o.vy; o.x = Math.max(20, Math.min(340, o.x)); o.y = Math.max(330, Math.min(470, o.y)); }
      if (orbs.length === 2 && Math.hypot(orbs[0].x - orbs[1].x, orbs[0].y - orbs[1].y) < 26) { const v = orbs[0].v * 2; api.score(v * 40, orbs[0].x, orbs[0].y, String(v)); api.good(0.2); api.burst(orbs[0].x, orbs[0].y, '#5ec8ff', 20, 160); say('merge'); if (v >= 64) { api.star(orbs[0].x, orbs[0].y); twins(2); } else twins(v); }
      if (ball.stuck) { ball.x = px; ball.y = PY - 14; return; }
      ball.trail.push([ball.x, ball.y]); if (ball.trail.length > 12) ball.trail.shift();
      for (let k = 0; k < 3; k++) { const ox = ball.x, oy = ball.y; ball.x += (ball.vx * dt) / 3; ball.y += (ball.vy * dt) / 3;
        { const dx = WX - ball.x, dy = WY - ball.y, r2 = Math.max(dx * dx + dy * dy, 400), a = Math.min(9e5 / r2, 1400) * dt / 3, r = Math.sqrt(r2); ball.vx += a * dx / r; ball.vy += a * dy / r;
          if (r < 34 && !slung) { slung = true; api.score(150, ball.x, ball.y, 'Slingshot'); api.good(0.08); say('sling'); } else if (r > 60) slung = false; }
        for (const c of cards) if (!c.gone && !c.want && Math.abs(ball.x - c.x - 13) < 16 && Math.abs(ball.y - c.y - 17) < 20) { c.want = 1; ball.vy = Math.abs(ball.vy); api.beep(600, 0.04); flips.push(c); flips.t = 0.9;
          if (flips.length === 2) { if (flips[0].face === flips[1].face) { flips.forEach((q) => { q.gone = true; }); flips = []; api.score(1500, c.x, c.y, 'Pair!'); api.good(0.3); api.burst(c.x + 13, c.y + 17, '#ffd86b', 20, 160); say('pair'); } } else if (flips.length > 2) { flips.shift().want = 0; } }
        if (ball.x < R || ball.x > 360 - R) { ball.vx = -ball.vx; ball.x = Math.max(R, Math.min(360 - R, ball.x)); } if (ball.y < R) { ball.vy = Math.abs(ball.vy); }
        const cx = Math.floor((ball.x - gx) / CW), cy = Math.floor((ball.y - gy) / CW);
        if (cx >= 0 && cx < COLS && cy >= 0 && cy < ROWS && grid[cy][cx]) { const was = grid[cy][cx]; grid[cy][cx] = null; if (was === 'N') { for (let j = cy - 1; j <= cy + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) if (grid[j] && grid[j][i]) { grid[j][i] = null; api.score(60); } api.burst(gx + cx * CW + 14, gy + cy * CW + 14, '#c77dff', 30, 220); api.shake(0.2); say('null'); }
          if (was === lock[step]) { step++; api.beep(700 + step * 120, 0.06); if (step === 4) { api.score(3000, 300, 90, 'Unlocked!'); api.star(300, 90); say('lock'); newLock(); } } api.score(was === inkK ? 150 : 50); if (was === inkK) { api.good(0.15); say('ink'); } api.burst(gx + cx * CW + 14, gy + cy * CW + 14, PAL[was] || '#c77dff', 8, 120); if (pierce <= 0) { const pcx = Math.floor((ox - gx) / CW); if (pcx !== cx) ball.vx = -ball.vx; else ball.vy = -ball.vy; } }
        for (const p of pins) if (p.up && Math.hypot(p.x - ball.x, p.y - ball.y) < 12) topple(p, Math.sign(ball.vx) || 1);
        for (const [i, x] of [70, 180, 290].entries()) if (!ball.stuck && Math.hypot(x - ball.x, 452 - ball.y) < 16 && holds <= i) { if (holds === i) { holds++; api.beep(500 + holds * 150, 0.06); if (holds === 3) { holds = 0; api.score(2500, x, 452, 'Summit!'); api.star(x, 452); say('climb'); } } else holds = 0; }
        for (const o of orbs) if (Math.hypot(o.x - ball.x, o.y - ball.y) < 16) { o.vx = ball.vx * 0.8; o.vy = ball.vy * 0.8; ball.vy = -ball.vy; ball.y += ball.vy * 0.02; api.beep(380, 0.03); }
        for (let i = 0; i < snake.length; i++) if (Math.hypot(snake[i][0] - ball.x, snake[i][1] - ball.y) < (i ? 11 : 15)) { hitSnake(i); if (pierce <= 0) ball.vy = -ball.vy; break; }
        for (let i = dust.length - 1; i >= 0; i--) if (Math.hypot(dust[i].x - ball.x, dust[i].y - ball.y) < 14) { dust.splice(i, 1); dustN++; api.score(10); api.good(0.03); if (dustN % 12 === 0) { pale = 6; chain = 0; api.say('Wisps go pale!', '#9ff6ff'); } }
        if (ball.vy > 0 && ball.y > PY - 10 && ball.y < PY + 8 && Math.abs(ball.x - px) < 46) { const off = (ball.x - px) / 46, v = Math.hypot(ball.vx, ball.vy); ball.vx = Math.sin(off) * v; ball.vy = -Math.cos(off) * v; ball.y = PY - 10;
          if (Math.abs(api.t - swingT) < 0.16) { pierce = 2.5; api.score(400, ball.x, PY - 30, 'Swing!'); api.good(0.3); api.beep(1100, 0.15, 'triangle'); ball.vx *= 1.15; ball.vy *= 1.15; } else api.beep(330, 0.03); } }
      if (pins.length && pins.every((p) => !p.up)) { say('strike'); api.score(2000, 180, 60, 'STRIKE!'); api.star(180, 60); rack(); }
      if (ball.y > 560) { api.hurt('Ball lost'); say('lost'); serve(); }
    },
    wide: () => (api.viewW || 360) > 360, fit: () => ({ sx: (api.viewW || 360) / 360, sy: 1, ox: 0, oy: 0 }),
    draw(g) {
      const t = api.t; sun(g, WX, WY, 8, t);
            for (const p of pads) { rr(g, p.x - 5, p.y - 26, 10, 52, 5); g.fillStyle = p.x < 180 ? '#4fd8ff' : '#ff7ab8'; g.shadowColor = g.fillStyle; g.shadowBlur = 12; g.fill(); g.shadowBlur = 0; }
      for (const f of drops) { star5(g, f.x, f.y, 8, '#ffe680', t * 2 + f.x); }
      for (let i = 0; i < 3; i++) { const cx = 30, cy = 478 - i * 22, top = ['#c9b6ff', '#ffd35a', '#ff7ab8'][(i + hop.painted) % 3]; g.fillStyle = '#5a4aa0'; g.beginPath(); g.moveTo(cx - 13, cy); g.lineTo(cx, cy + 7); g.lineTo(cx, cy + 19); g.lineTo(cx - 13, cy + 12); g.fill(); g.fillStyle = '#7a68c0'; g.beginPath(); g.moveTo(cx + 13, cy); g.lineTo(cx, cy + 7); g.lineTo(cx, cy + 19); g.lineTo(cx + 13, cy + 12); g.fill(); g.fillStyle = top; g.beginPath(); g.moveTo(cx - 13, cy); g.lineTo(cx, cy - 7); g.lineTo(cx + 13, cy); g.lineTo(cx, cy + 7); g.fill(); }
      { const hy = hopY(); g.globalAlpha = hop.cool > 0 ? 0.4 : 1; g.fillStyle = '#ff8a3d'; g.beginPath(); g.arc(30, hy - 12, 7, 0, 7); g.fill(); g.fillStyle = '#ffb36b'; g.beginPath(); g.ellipse(30, hy - 9, 4.5, 4, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(28, hy - 14, 1.8, 0, 7); g.arc(33, hy - 14, 1.8, 0, 7); g.fill(); g.fillStyle = '#1a1420'; g.beginPath(); g.arc(28.5, hy - 14, 0.9, 0, 7); g.arc(33.5, hy - 14, 0.9, 0, 7); g.fill(); g.globalAlpha = 1; }
      g.strokeStyle = '#d8a35c'; g.lineWidth = 2; g.beginPath(); g.moveTo(322, 340); g.lineTo(322, 480); g.moveTo(338, 340); g.lineTo(338, 480); g.stroke(); g.lineWidth = 1.5; for (let y = 346; y < 480; y += 12) { g.beginPath(); g.moveTo(322, y); g.lineTo(338, y); g.stroke(); }
      g.globalAlpha = lad.cool > 0 ? 0.35 : 1; g.fillStyle = '#ff8a5a'; g.beginPath(); g.arc(330, lad.y, 6, 0, 7); g.fill(); g.fillStyle = '#ffd8b0'; g.beginPath(); g.arc(330, lad.y - 7, 4, 0, 7); g.fill(); g.globalAlpha = 1;
      for (const m of march) if (m.alive) { g.fillStyle = '#ff8fc4'; g.beginPath(); g.arc(m.x, m.y, 8, Math.PI, 0); g.lineTo(m.x + 8, m.y + 6); for (let k = 3; k >= -3; k -= 2) g.lineTo(m.x + k * 2.4, m.y + 6 + (Math.floor(t * 6 + k) % 2) * 3); g.lineTo(m.x - 8, m.y + 6); g.fill(); g.fillStyle = '#fff'; g.fillRect(m.x - 4, m.y - 3, 2, 3); g.fillRect(m.x + 2, m.y - 3, 2, 3); }
      if (tank) { rr(g, tank.x - 9, tank.y - 12, 18, 24, 4); g.fillStyle = '#ff4d6d'; g.fill(); g.fillStyle = '#fff'; g.fillRect(tank.x - 9, tank.y - 4, 18, 5); glowText(g, 'F', tank.x, tank.y + 1, 9, '#ff4d6d', 'center', 'transparent'); }
      for (const q of twinkle) { g.globalAlpha = Math.max(0, 1 - q.t / 2.2); star5(g, q.x, q.y, 9 + Math.sin(t * 10) * 1.5, '#ffe08a', t); g.globalAlpha = 1; }
      [70, 180, 290].forEach((x, i) => { g.fillStyle = i < holds ? '#9ff6ff' : 'rgba(141,143,168,.9)'; g.beginPath(); g.arc(x, 452, 11, 0, 7); g.fill(); glowText(g, String(i + 1), x, 453, 12, i < holds ? '#12141f' : '#fff', 'center', 'transparent'); });
      glowText(g, 'INK ' + INKN[inkK === 'I' ? 'S' : inkK === 'S' ? 'Z' : 'I'], 180, 352, 13, PAL[inkK], 'center', PAL[inkK]);
      for (const p of pins) pin(g, p.x, p.y, 16, p.tilt, !p.up);
      for (const c of cards) { g.globalAlpha = c.gone ? Math.max(0, 1 - c.up * 0.7) : 1; card(g, c.x, c.y, 26, 34, c.up, (q, a, b, w, tt) => FACES[c.face](q, a, b, w * 1.3, tt), t, c.gone ? 1 : 0); g.globalAlpha = 1; }
      for (const k of keys) brassKey(g, k.x, k.y, 12, t);
      g.save(); g.translate(16, 72); g.fillStyle = '#e8e2d0'; g.fillRect(-4, -2, 8, 22); g.fillStyle = lit ? '#fff6c8' : '#4a4a3a'; g.shadowColor = '#ffd86b'; g.shadowBlur = lit ? 18 : 0; g.beginPath(); g.arc(0, -5, 5, 0, 7); g.fill(); g.restore();
      rr(g, 8, 528, 344, 14, 4); g.fillStyle = 'rgba(2,14,6,.85)'; g.fill(); g.font = '10px ui-monospace, Menlo, Consolas, monospace'; g.textAlign = 'left'; g.fillStyle = '#4dff7a'; g.fillText('> ' + tell.toUpperCase().slice(0, 52), 14, 538);
      g.fillStyle = 'rgba(122,92,255,.08)'; g.fillRect(gx, gy, COLS * CW, ROWS * CW);
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (grid[y][x] === 'N') voidOrb(g, gx + x * CW + 14, gy + y * CW + 14, 9, t); else if (grid[y][x]) gem(g, gx + x * CW, gy + y * CW, CW, PAL[grid[y][x]]);
      lock.forEach((k, i) => gem(g, 262 + i * 22, 78, 18, PAL[k], i < step ? 1 : 0.35)); for (const o of orbs) orb(g, o.x, o.y, 12 + Math.log2(o.v) * 1.5, o.v, t);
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
    state: () => ({ cubeHop: hop.i, caughtN, climber: Math.round(lad.y), rally, row: march.filter((m) => m.alive).length, tank: !!tank, ink: inkK, holds, twinkle: twinkle.length, lock: step, orbs: orbs.map((o) => o.v), nulls: grid.flat().filter((c) => c === 'N').length, cards: cards.filter((c) => !c.gone).length, keys: keys.length, lit: lit > 0, tell, serpent: snake.length - 1, pinsUp: pins.filter((p) => p.up).length, rows, stuck: ball.stuck, pale: pale > 0, pierce: pierce > 0, cells: grid.flat().filter(Boolean).length }),
  };
  function hopY() { return 470 - hop.i * 22 - Math.sin(Math.min(1, hop.k) * Math.PI) * 10; }
  function topple(p, dir) { p.up = false; p.vx = dir * (0.5 + api.rand()); api.score(100, p.x, p.y); api.beep(420, 0.04); for (const q of pins) if (q.up && Math.hypot(q.x - p.x, q.y - p.y) < 26 && api.rand() < 0.6) setTimeout(() => q.up && topple(q, dir), 90); }
}

export const FINALE = { id: 'finale', name: 'Supernova Medley', game: '/arcade/', color: '#ffd86b', hue: 45, make: medley };

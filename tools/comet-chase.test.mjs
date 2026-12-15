// Comet Chase engine (void-live-deploy/lib/comet-chase/engine.js): the mazes are sound, each wisp keeps its own habit, a power star
// makes them catchable, side tunnels wrap, lives and levels move on, a turn pressed early is kept, and a save restores the exact game.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, MAZES, WISPS, RUSH, DASH, DRIFT, DIRS, mazeOrder, dailySeed, speeds, TICK } from '../void-live-deploy/lib/comet-chase/engine.js';

const run = (g, sec) => { for (let i = 0; i < Math.round(sec / TICK); i++) g.tick(); };
const play = (g) => { for (let i = 0; i < 1000 && g.state.phase !== 'play'; i++) g.tick(); };
const parkWisps = (s) => s.wisps.forEach((w) => { w.mode = 'pen'; w.wait = 1e9; });

test('three original mazes: same size, every lane reachable, no dead ends, a pen with one door, tunnels on both sides', () => {
  assert.ok(MAZES.length >= 3);
  for (const m of MAZES) {
    const H = m.rows.length, W = m.rows[0].length, at = (x, y) => (y < 0 || y >= H ? '#' : m.rows[y][((x % W) + W) % W]);
    assert.ok(m.rows.every((r) => r.length === W), m.name);
    const open = (x, y) => !'#-G'.includes(at(x, y));
    const P = m.rows.flatMap((r, y) => [...r].map((c, x) => (c === 'P' ? [x, y] : null))).find(Boolean);
    const seen = new Set([String(P)]), q = [P];
    while (q.length) { const [x, y] = q.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = ((x + dx) % W + W) % W, ny = y + dy; if (open(nx, ny) && !seen.has(nx + ',' + ny)) { seen.add(nx + ',' + ny); q.push([nx, ny]); } } }
    let dust = 0, stars = 0;
    m.rows.forEach((r, y) => [...r].forEach((c, x) => {
      if (!open(x, y)) return;
      assert.ok(seen.has(x + ',' + y), m.name + ' cut-off lane at ' + x + ',' + y);
      assert.ok([[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => open(x + dx, y + dy)).length >= 2, m.name + ' dead end at ' + x + ',' + y);
      if (c === '.') dust++; if (c === 'o') stars++;
    }));
    assert.equal(stars, 4, m.name); assert.ok(dust > 150, m.name);
    assert.ok(m.rows.some((r) => r.startsWith('t') && r.endsWith('t')), m.name + ' side tunnel');
    assert.equal(m.rows.join('').split('-').length - 1, 1, m.name + ' one pen door');
  }
});

test('a seed fixes the maze order, every maze comes once before any repeats, and the daily seed is the date', () => {
  assert.deepEqual(mazeOrder(7), mazeOrder(7));
  assert.deepEqual([...mazeOrder(7)].sort(), [0, 1, 2]);
  assert.equal(dailySeed(new Date(2026, 11, 14)), 20261214);
  const a = createGame({ seed: 7 }), b = createGame({ seed: 7 });
  for (let i = 0; i < 900; i++) { a.tick(); b.tick(); }
  assert.equal(a.save(), b.save());
});

test('the comet moves, reversing is instant, and a turn pressed before the corner is kept until it can be taken', () => {
  const g = createGame({ seed: 1 }); play(g); parkWisps(g.state);
  const s = g.state, x0 = s.comet.x;
  run(g, 0.3); assert.ok(s.comet.x < x0, 'moving left');
  g.input('right'); g.tick(); assert.equal(s.comet.dir, 'right');
  g.input('up'); let turned = false;
  for (let i = 0; i < 240 && !turned; i++) { g.tick(); turned = s.comet.dir === 'up'; }
  assert.ok(turned, 'the early "up" was taken at the next opening');
});

test('each wisp has its own name, look and habit, and they leave the pen on their own', () => {
  assert.deepEqual(WISPS.map((w) => w.name), ['Nova', 'Lure', 'Echo', 'Mote']);
  assert.equal(new Set(WISPS.map((w) => w.shape)).size, 4);
  assert.equal(new Set(WISPS.map((w) => w.habit)).size, 4);
  const g = createGame({ seed: 3 }); play(g); g.state.lives = 99; let most = 0;
  for (let i = 0; i < 60 * 14; i++) { g.tick(); g.state.comet.x = g.state.start[0]; most = Math.max(most, g.state.wisps.filter((w) => w.mode === 'out').length); }
  assert.ok(most >= 3, 'wisps leave the pen: ' + most);
});

function teleport(s, ch) { for (let y = 0; y < s.maze.length; y++) { const x = s.maze[y].indexOf(ch); if (x >= 0) { s.comet.x = x; s.comet.y = y; return [x, y]; } } }

test('a power star turns the wisps pale; pale wisps are caught for 200 then 400 and fly home as eyes', () => {
  const g = createGame({ seed: 2 }); play(g); run(g, 4);
  const s = g.state; s.wisps.forEach((w, i) => { w.mode = 'out'; w.x = 1 + i; w.y = 6; w.dir = 'right'; });
  teleport(s, 'o'); g.tick();
  assert.ok(s.paleT > 0); assert.equal(s.wisps.filter((w) => w.mode === 'pale').length, 4);
  const before = s.score, [a, b] = s.wisps;
  a.x = s.comet.x; a.y = s.comet.y; g.tick(); assert.equal(a.mode, 'eyes'); assert.equal(s.score - before, 200);
  b.x = s.comet.x; b.y = s.comet.y; g.tick(); assert.equal(s.score - before, 600);
  s.lives = 99; run(g, 12); assert.equal(s.paleT, 0); assert.ok(s.wisps.every((w) => w.mode !== 'pale'));
});

test('touching a hunting wisp costs a life, the round restarts, and the game ends at zero lives', () => {
  const g = createGame({ seed: 4 }); play(g);
  const s = g.state, w = s.wisps[0];
  w.mode = 'out'; w.x = s.comet.x; w.y = s.comet.y; g.tick();
  assert.equal(s.lives, 2); assert.equal(s.phase, 'dying');
  run(g, 2); assert.equal(s.phase, 'ready'); assert.deepEqual([s.comet.x, s.comet.y], s.start);
  s.lives = 1; play(g); const v = s.wisps[0]; v.mode = 'out'; v.x = s.comet.x; v.y = s.comet.y; g.tick(); run(g, 2);
  assert.equal(s.phase, 'over'); assert.equal(s.lives, 0);
});

test('the last grain of stardust clears the level and brings the next maze; the bonus comet appears and pays', () => {
  const g = createGame({ seed: 5 }); play(g);
  const s = g.state, first = s.mazeName; parkWisps(s);
  s.maze = s.maze.map((r) => r.replace(/[.o]/g, '_'));
  const [cx, cy] = [Math.round(s.comet.x) - 1, Math.round(s.comet.y)]; s.maze[cy] = s.maze[cy].slice(0, cx) + '.' + s.maze[cy].slice(cx + 1);
  s.dustLeft = 2; s.dustEaten = 59; s.maze[cy] = s.maze[cy].slice(0, cx - 1) + '.' + s.maze[cy].slice(cx);
  run(g, 0.2); assert.ok(s.bonus, 'bonus comet out at 60 grains');
  const before = s.score; s.comet.x = s.bonus.x; s.comet.y = s.bonus.y; g.tick(); assert.ok(s.score - before >= 100, 'bonus paid');
  s.comet.x = cx - 1; s.comet.y = cy; g.tick(); assert.equal(s.phase, 'cleared');
  run(g, 4); assert.equal(s.level, 2); assert.notEqual(s.mazeName, first); assert.equal(s.phase, 'play');
});

test('side tunnels wrap the comet to the other edge', () => {
  const g = createGame({ seed: 6 }); play(g);
  const s = g.state, y = s.maze.findIndex((r) => r.startsWith('t')); parkWisps(s);
  s.comet.x = 1; s.comet.y = y; s.comet.dir = s.comet.want = 'left'; run(g, 0.5);
  assert.ok(s.comet.x > s.maze[0].length / 2, 'came out on the right: ' + s.comet.x);
});

test('relaxed speed is gentler, and a save restores the exact game', () => {
  assert.ok(speeds(1, true).wisp < speeds(1, false).wisp); assert.ok(speeds(1, true).paleFor > speeds(1, false).paleFor);
  const g = createGame({ seed: 8 }); play(g); g.state.lives = 99; run(g, 5); g.input('up'); run(g, 2);
  const h = createGame({ seed: 1 }).load(g.save());
  run(g, 3); run(h, 3); assert.equal(g.save(), h.save());
  assert.throws(() => createGame().load('{"v":9}'));
});

test('an autopilot heading for the nearest stardust clears level 1', () => {
  let cleared = 0;
  for (const seed of [11, 12, 13]) {
    const g = createGame({ seed }), s = g.state; s.lives = 99;
    for (let i = 0; i < 60 * 400 && s.level === 1 && s.phase !== 'over'; i++) { if (i % 4 === 0 && Math.abs(s.comet.x - Math.round(s.comet.x)) + Math.abs(s.comet.y - Math.round(s.comet.y)) < 0.2) g.input(towardDust(s)); g.tick(); }
    if (s.level >= 2) cleared++;
  }
  assert.ok(cleared >= 2, 'cleared ' + cleared + ' of 3');
});
// breadth-first to the nearest grain, avoiding lanes next to a hunting wisp
export function towardDust(s) {
  const W = s.maze[0].length, H = s.maze.length, sx = Math.round(s.comet.x), sy = Math.round(s.comet.y), home = sx + ',' + sy;
  const bad = new Set(s.wisps.filter((w) => w.mode === 'out').flatMap((w) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]].map(([a, b]) => (((Math.round(w.x) + a) % W + W) % W) + ',' + (Math.round(w.y) + b))));
  const at = (x, y) => (y < 0 || y >= H ? '#' : s.maze[y][((x % W) + W) % W]);
  const prev = new Map([[home, null]]), q = [[sx, sy]];
  const D = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  for (let h = 0; h < q.length; h++) {
    const [x, y] = q[h], k = x + ',' + y;
    if ((at(x, y) === '.' || at(x, y) === 'o') && k !== home) { let c = k; while (prev.get(c)[0] !== home) c = prev.get(c)[0]; return prev.get(c)[1]; }
    for (const [d, [dx, dy]] of Object.entries(D)) { const nx = ((x + dx) % W + W) % W, ny = y + dy, nk = nx + ',' + ny; if ('#-G'.includes(at(nx, ny)) || prev.has(nk) || bad.has(nk)) continue; prev.set(nk, [k, d]); q.push([nx, ny]); }
  }
  return s.comet.want;
}

test('the arcade lists Comet Chase once, Maze Dash asks and links land on its Dash mode', async () => {
  const { readFileSync } = await import('node:fs');
  const { GAMES } = await import('../void-live-deploy/lib/arcade-list.js'), { verseGameOf } = await import('../void-live-deploy/skills/verse-game.js');
  const ids = GAMES.map((x) => x.id); assert.equal(ids.includes('maze-dash'), false, 'Maze Dash is a mode of Comet Chase now, not its own entry');
  assert.equal(GAMES.find((x) => x.id === 'comet-chase').where, '/games/comet-chase/');
  assert.equal(verseGameOf('play comet chase')?.id, 'comet-chase');
  for (const page of ['arcade/index.html']) assert.match(readFileSync(new URL('../void-live-deploy/' + page, import.meta.url), 'utf8'), /\/games\/comet-chase\//, page);
  assert.ok(JSON.parse(readFileSync(new URL('../data/game-manifest.json', import.meta.url), 'utf8')).games['comet-chase']);
  const ask = verseGameOf('play maze dash'); assert.equal(ask?.id, 'comet-chase'); assert.equal(ask.where, '/games/comet-chase/?mode=dash');
  assert.match(readFileSync(new URL('../void-live-deploy/games/maze-dash/index.html', import.meta.url), 'utf8'), /location\.replace\('\/games\/comet-chase\/\?mode=dash'/);
});

test('rush: a five-minute run that heats up as you score, cools after a hit, and ends when time runs out', () => {
  const g = createGame({ seed: 9, mode: 'rush' }); play(g); const s = g.state; parkWisps(s);
  assert.equal(s.play, 'rush'); assert.ok(s.timeLeft > 299);
  s.heatPts = RUSH.heatStep * 3 - 10; s.heat = 2; teleport(s, '.'); g.tick(); assert.equal(s.heat, 3, 'heat climbs with points');
  const w = s.wisps[0]; w.mode = 'out'; w.x = s.comet.x; w.y = s.comet.y; g.tick(); assert.equal(s.heat, 1, 'a hit cools it by two');
  play(g); s.timeLeft = 0.01; g.tick(); g.tick(); assert.equal(s.phase, 'over'); assert.ok(s.events.some((e) => e.type === 'time-up'));
});

test('rush: an emptied half calls a bonus comet to the other half, and catching it refills the half with dozing wisps', () => {
  const g = createGame({ seed: 10, mode: 'rush' }); play(g); const s = g.state; parkWisps(s);
  s.maze = s.maze.map((r) => [...r].map((ch, x) => (x <= 9 && (ch === '.' || ch === 'o') ? '_' : ch)).join(''));
  g.tick(); assert.equal(s.bonus?.refill, 'left'); assert.ok(s.bonus.x > 9, 'bonus waits on the right');
  s.comet.x = s.bonus.x; s.comet.y = s.bonus.y; g.tick();
  assert.ok(s.maze.some((r) => r.slice(0, 9).includes('.')), 'left half refilled'); assert.equal(s.sleepers.length, RUSH.sleepers);
  assert.ok(s.sleepers.every((z) => z.x <= 9 && z.state === 'doze')); assert.equal(s.phase, 'play');
});

test('dozing wisps wake as the comet passes, trail behind it, and after a power star are caught as a chain worth more each time', () => {
  const g = createGame({ seed: 12, mode: 'rush' }); play(g); const s = g.state; parkWisps(s);
  for (let i = 0; i < 200; i++) g.tick();
  s.sleepers = [{ x: Math.round(s.comet.x), y: Math.round(s.comet.y), state: 'doze', id: 0 }];
  g.tick(); assert.equal(s.sleepers[0].state, 'trail');
  for (let i = 0; i < 30; i++) g.tick(); const z = s.sleepers[0];
  assert.ok(Math.abs(z.x - s.comet.x) + Math.abs(z.y - s.comet.y) >= 1, 'it keeps a gap behind');
  s.paleT = 5; for (const q of s.sleepers) q.state = 'pale';
  const before = s.score; s.chain = 4; z.x = s.comet.x; z.y = s.comet.y; g.tick();
  assert.equal(z.state, 'gone'); assert.ok(s.score - before >= 3200, 'the fifth catch in a chain is worth 3200 or more');
  assert.ok(s.bestChain >= 5);
});

test('a Nova Burst sends hunting wisps home (two per run), and a close call slows time for a moment', () => {
  const g = createGame({ seed: 13 }); play(g); const s = g.state;
  for (const w of s.wisps) { w.mode = 'out'; w.x = 1; w.y = 1; }
  assert.equal(g.burst(), true); assert.ok(s.wisps.every((w) => w.mode === 'eyes')); assert.equal(g.burst(), true); assert.equal(g.burst(), false);
  const h = createGame({ seed: 13 }); play(h); const t2 = h.state; parkWisps(t2);
  const w = t2.wisps[0]; w.mode = 'out'; w.x = t2.comet.x + 1.2; w.y = t2.comet.y; w.dir = 'right'; h.tick();
  assert.ok(t2.slowT > 0 || t2.events.some((e) => e.type === 'near'));
});

test('duel: a second person steers Nova, and the catches Nova makes are counted', () => {
  const g = createGame({ seed: 14, duel: true }); play(g); const s = g.state;
  g.inputNova('right'); for (let i = 0; i < 20; i++) g.tick();
  assert.equal(s.wisps[0].dir, 'right'); g.inputNova('left'); for (let i = 0; i < 40; i++) g.tick(); assert.equal(s.wisps[0].dir, 'left');
  const n = s.wisps[0]; n.x = s.comet.x; n.y = s.comet.y; n.mode = 'out'; g.tick(); assert.equal(s.novaCatches, 1);
});

test('rush is tuned to last: six lives, lives back at 7,500 then each x1.6 (at most 9), and scatter keeps coming back', () => {
  const g = createGame({ seed: 30, mode: 'rush' }); play(g); const s = g.state; parkWisps(s);
  assert.equal(s.lives, RUSH.lives); assert.equal(RUSH.lives, 6);
  s.score = 7490; teleport(s, '.'); g.tick(); assert.equal(s.lives, 7); assert.equal(s.nextLife, 12000);
  s.lives = 9; s.score = 11995; teleport(s, '.'); g.tick(); assert.equal(s.lives, 9, 'never more than nine');
  s.wave = 6; s.waveT = 0.01; g.tick(); g.tick(); assert.ok(Number.isFinite(s.waveT), 'the waves loop in rush'); 
  const c = createGame({ seed: 30 }); play(c); c.state.wave = 6; c.state.waveT = 0.01; c.state.lives = 99; c.tick(); c.tick(); assert.equal(c.state.waveT, Infinity, 'classic ends in chase as before');
});

test('dash (Maze Dash folded in): a beacon at the far end, twenty beacons with hunters from the eleventh, a new maze every five, a par-time medal', () => {
  const g = createGame({ seed: 4, mode: 'dash' }), s = g.state; assert.equal(s.wisps.length, 0); assert.ok(s.goal && s.goal.steps > 10); const seen = new Set();
  const route = () => { const c = s.comet, w = s.maze[0].length, sx = Math.round(c.x), sy = Math.round(c.y), prev = new Map([[sx + ',' + sy, null]]), q = [[sx, sy]];
    while (q.length) { const [x, y] = q.shift(); if (x === s.goal.x && y === s.goal.y) { let k = x + ',' + y, d = null; while (prev.get(k)) [k, d] = prev.get(k); return d; }
      for (const [d, [dx, dy]] of Object.entries(DIRS)) { const nx = ((x + dx) % w + w) % w, ny = y + dy, ch = (s.maze[ny] || '')[nx]; if (!ch || '#-G'.includes(ch) || prev.has(nx + ',' + ny)) continue; prev.set(nx + ',' + ny, [x + ',' + y, d]); q.push([nx, ny]); } } };
  for (let n = 0; s.phase !== 'over' && n < 60 * 400; n++) { if (s.phase === 'play' && s.goal) { const d = route(); if (d) g.input(d); } g.tick(); seen.add(s.beacons + ':' + s.wisps.length); }
  assert.equal(s.phase, 'over'); assert.equal(s.beacons, DASH.beacons); assert.equal(s.level, 4); assert.ok(seen.has('10:1') && seen.has('15:2') && seen.has('5:0'), [...seen].join()); assert.ok(s.score >= DASH.beacons * DASH.floor && s.dashTotal > 10);
  assert.equal(s.events.filter((e) => e.type === 'beacon').length >= 1, true);
});

test('drift: endless, no clock, the maze refills instead of ending, three lives, and 60 grains in a row send the hunters home', () => {
  const g = createGame({ seed: 8, mode: 'drift' }), s = g.state; assert.equal(s.timeLeft, null); assert.equal(s.lives, DRIFT.lives); assert.equal(s.nextLife, DRIFT.lifeEvery);
  for (let n = 0; n < 60 * 120; n++) g.tick(); // two minutes: no time-up
  assert.ok(!s.events.some((e) => e.type === 'time-up'));
  const h = createGame({ seed: 8, mode: 'drift' }), t = h.state; for (let n = 0; n < 120; n++) h.tick(); t.maze = t.maze.map((r) => r.replace(/[.o]/g, '_')); t.dustLeft = 0; h.tick(); h.tick();
  assert.notEqual(t.phase, 'cleared'); assert.ok(t.maze.join('').includes('.') || t.bonus, 'an emptied maze calls the refill');
  const w = createGame({ seed: 8, mode: 'drift' }), u = w.state; u.streak = DRIFT.waveEvery - 1; for (let n = 0; n < 200 && !u.events.some((e) => e.type === 'surge'); n++) { w.input('left'); w.tick(); }
  assert.ok(u.events.some((e) => e.type === 'surge'), 'a drift wave');
});

test('dash medals: par-time ladder, and drift heat climbs with the clock; tower speed flattens', async () => {
  const { medalOf } = await import('../void-live-deploy/lib/comet-chase/engine.js'), { speedAt } = await import('../void-live-deploy/lib/starfall/tower.js');
  assert.equal(medalOf(100, 100), 'Gold'); assert.equal(medalOf(140, 100), 'Silver'); assert.equal(medalOf(180, 100), 'Bronze'); assert.equal(medalOf(300, 100), 'Finisher');
  const g = createGame({ seed: 9, mode: 'drift' }), s = g.state; for (let i = 0; i < 60 * 41; i++) { g.tick(); if (s.phase === 'dying') { s.phase = 'play'; } } assert.ok(s.heat >= 2, 'heat from the clock: ' + s.heat);
  assert.ok(speedAt(0) === 4 && speedAt(40) < 8 && speedAt(1000) < 9.01 && speedAt(60) - speedAt(40) < speedAt(20) - speedAt(0));
});

test('Mouse Maze: you draw up to six walls before the run (never cutting off a lane), then the mouse runs the maze for cheese', () => {
  const g = createGame({ seed: 5, mode: 'mouse' }), s = g.state; assert.equal(s.drawing, true); const t0 = s.t; g.tick(); assert.equal(s.t, t0, 'the clock waits while you draw');
  let placed = 0; for (let y = 0; y < s.maze.length; y++) for (let x = 0; x < s.maze[y].length; x++) if (g.pen(x, y)) placed++; assert.equal(placed, 6); assert.equal(s.penLeft, 0); assert.ok(s.dustLeft > 0);
  const [x0, y0] = Object.keys(s.penned)[0].split(',').map(Number); assert.equal(g.pen(x0, y0), true); assert.equal(s.penLeft, 1); assert.equal(g.pen(x0, y0), true); assert.equal(s.penLeft, 0);
  assert.equal(g.release(), true); assert.equal(s.drawing, false); assert.equal(g.release(), false);
  for (let i = 0; i < 60 * 40 && s.phase !== 'over'; i++) { g.tick(); if (s.phase === 'dying') s.phase = 'play'; }
  assert.ok(s.cheese > 5, 'the mouse found cheese: ' + s.cheese); assert.ok(s.score >= s.cheese * 10);
});

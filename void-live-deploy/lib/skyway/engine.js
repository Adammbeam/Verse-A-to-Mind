// Verse Skyway: the rules for the Scrolling Flight Shooters family (River Raid 1982, Scramble 1981, Defender 1981, Vanguard 1981, Sea Wolf-style subs).
// One scrolling flyer for river, sky and reef: the course narrows and widens, fuel runs down and a depot fills it, a bridge closes each stretch,
// boats, copters and jets (fish and subs on the reef) cross your path, rescues give points. Pure and seeded: no DOM, so node tests run it.
import { rng, clamp } from '../game-kit.js';

export const W = 480, H = 720, PY = 600, ROW = 8, STRETCH = 140; // a stretch is 140 rows (1120 px) and ends at a bridge
export const MODES = { raid: { label: 'Raid', fuel: true }, calm: { label: 'Calm', fuel: false }, daily: { label: 'Daily', fuel: true } };
export const WORLDS = ['river', 'sky', 'reef'];
export const TUNE = { side: 230, slow: 90, cruise: 150, fast: 260, shot: 700, cool: 0.16, burn: 0.055, fill: 0.45, lives: 3 };
export const dailySeed = (d = new Date()) => d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();

export function createRun({ mode = 'raid', seed = 1 } = {}) {
  const M = MODES[mode] || MODES.raid, R = rng(seed);
  const s = { mode, label: M.label, phase: 'play', t: 0, dist: 0, speed: TUNE.cruise, score: 0, lives: TUNE.lives, fuel: 1, stretch: 0, world: 'river',
    player: { x: W / 2, alive: true, safe: 2, cool: 0, respawn: 0, tilt: 0 }, rows: [], foes: [], shots: [], bombs: [], fx: [], keys: {}, target: null, events: [], stats: { shots: 0, hits: 0, bridges: 0, rescues: 0, refuels: 0 } };
  const ev = (e) => { s.events.push(e); if (s.events.length > 60) s.events.shift(); };
  // the course: each row has left and right banks; stretches wind, pinch and sometimes split around an island
  let half = 150, mid = W / 2, goal = 150, goalMid = W / 2;
  function makeStretch(n) {
    const world = WORLDS[Math.floor(n / 2) % 3], base = n * STRETCH;
    for (let i = 0; i < STRETCH; i++) {
      const row = base + i, end = i >= STRETCH - 8, start = i < 10;
      if (i % 22 === 0) { goal = 70 + R() * (110 - Math.min(40, n * 4)) + (R() < 0.3 ? 50 : 0); goalMid = W / 2 + (R() - 0.5) * (W - 2 * goal - 60); }
      const want = start || end ? 74 : goal, wantMid = start || end ? W / 2 : goalMid;
      half += clamp(want - half, -2.2, 2.2); mid += clamp(wantMid - mid, -2.4, 2.4);
      const island = !start && !end && half > 150 && i % 44 > 14 && i % 44 < 34 ? Math.max(0, Math.min(half - 80, (i % 44 - 14) * 3, (34 - i % 44) * 3)) : 0;
      s.rows[row] = { l: clamp(mid - half, 16, W - 120), r: clamp(mid + half, 120, W - 16), island, world, bridge: i === STRETCH - 4 };
    }
    // the stretch's traffic, placed on open water
    const kinds = world === 'reef' ? ['fish', 'sub', 'eel'] : world === 'sky' ? ['copter', 'jet', 'balloon'] : ['boat', 'copter', 'jet'];
    for (let i = 14; i < STRETCH - 12; i += 6 + Math.floor(R() * 7)) {
      const row = base + i, rw = s.rows[row], k = R() < 0.14 ? 'fuel' : R() < 0.1 ? 'rescue' : kinds[Math.floor(R() * (n === 0 ? 2 : 3))];
      const x = rw.l + 24 + R() * Math.max(10, rw.r - rw.l - 48); if (rw.island && Math.abs(x - (rw.l + rw.r) / 2) < rw.island + 16) continue;
      s.foes.push({ kind: k, x, wy: row * ROW, vx: k === 'fuel' || k === 'rescue' ? 0 : (R() < 0.5 ? -1 : 1) * (k === 'jet' ? 160 : 50 + R() * 40), moving: k === 'jet', wake: R() * 6, hp: k === 'sub' ? 2 : 1 });
    }
    s.foes.push({ kind: 'bridge', x: W / 2, wy: (base + STRETCH - 4) * ROW, vx: 0, hp: 3, wake: 0 });
  }
  makeStretch(0); makeStretch(1);
  const rowAt = (wy) => s.rows[Math.max(0, Math.floor(wy / ROW))];
  const sy = (wy) => PY - (wy - s.dist); // screen y of a world height
  function crash(why) { const p = s.player; if (!p.alive || p.safe > 0) return; p.alive = false; s.lives--; ev({ type: 'crash', x: p.x, y: PY, why });
    if (s.lives < 0) { s.lives = 0; s.phase = 'over'; ev({ type: 'over', score: s.score }); } else p.respawn = 1.8; }
  function add(n, x, y) { s.score += n; ev({ type: 'pts', n, x, y }); }
  function fire() { const p = s.player; if (!p.alive || p.cool > 0 || s.shots.length >= 3) return false; p.cool = TUNE.cool; s.stats.shots++; s.shots.push({ x: p.x, y: PY - 26 }); ev({ type: 'fire', x: p.x }); return true; }
  function tick(dt) {
    if (s.phase !== 'play') return; dt = Math.min(dt, 0.05); s.t += dt; const p = s.player, k = s.keys;
    if (!p.alive) { p.respawn -= dt; if (p.respawn <= 0) { // back at the start of this stretch, with a full tank
      p.alive = true; p.safe = 2; s.fuel = 1; s.dist = Math.max(0, s.stretch * STRETCH * ROW + 40); p.x = W / 2; s.shots = []; s.bombs = []; } return; }
    let vx = (k.right ? 1 : 0) - (k.left ? 1 : 0); if (s.target != null && !vx) { const d = s.target - p.x; vx = Math.abs(d) < 3 ? 0 : Math.sign(d) * Math.min(1, Math.abs(d) / 28); }
    p.x = clamp(p.x + vx * TUNE.side * dt, 8, W - 8); p.tilt += (vx - p.tilt) * Math.min(1, dt * 10);
    const want = k.up ? TUNE.fast : k.down ? TUNE.slow : TUNE.cruise; s.speed += clamp(want - s.speed, -300 * dt, 300 * dt);
    s.dist += s.speed * dt; p.cool -= dt; p.safe -= dt; if (k.fire) fire();
    const stretch = Math.floor(s.dist / ROW / STRETCH); if (stretch !== s.stretch) { s.stretch = stretch; }
    for (let n = stretch; n <= stretch + 2; n++) if (!s.rows[n * STRETCH]) makeStretch(n);
    const here = rowAt(s.dist); if (here && here.world !== s.world) { s.world = here.world; ev({ type: 'world', world: s.world }); }
    if (M.fuel) { s.fuel -= TUNE.burn * dt * (s.speed / TUNE.cruise); if (s.fuel <= 0) { s.fuel = 0; crash('fuel'); } }
    // banks and islands
    if (here && p.safe <= 0) { const c = (here.l + here.r) / 2; if (p.x < here.l + 6 || p.x > here.r - 6 || (here.island && Math.abs(p.x - c) < here.island - 2)) crash('bank'); }
    for (const f of s.foes) { if (f.dead) continue; const y = sy(f.wy); if (y < -60 || y > H + 60) continue; f.wake += dt;
      if (f.vx && (f.moving || y > 40)) { f.x += f.vx * dt; const r = rowAt(f.wy); if (r && f.kind !== 'jet') { if (f.x < r.l + 16 || f.x > r.r - 16) f.vx = -f.vx; } if (f.kind === 'jet' && (f.x < -40 || f.x > W + 40)) f.dead = true; }
      if (f.kind === 'sub' && y > 80 && y < 420 && !f.fired && Math.abs(f.x - p.x) < 140) { f.fired = true; s.bombs.push({ x: f.x, y, vx: (p.x - f.x) * 0.25, vy: 170 }); }
      if (f.kind === 'copter' && y > 60 && y < 380 && R() < dt * 0.5) s.bombs.push({ x: f.x, y, vx: 0, vy: 220 + s.speed * 0.5 });
      const hitW = f.kind === 'bridge' ? 0 : f.kind === 'fuel' ? 18 : 16;
      if (f.kind === 'fuel' && Math.abs(f.x - p.x) < 22 && Math.abs(y - PY) < 30) { if (M.fuel && s.fuel < 1) { s.fuel = Math.min(1, s.fuel + TUNE.fill * dt); if (!f.filling) { f.filling = true; s.stats.refuels++; ev({ type: 'refuel' }); } } }
      else if (f.kind === 'rescue' && Math.abs(f.x - p.x) < 22 && Math.abs(y - PY) < 26) { f.dead = true; s.stats.rescues++; add(250, f.x, y); ev({ type: 'rescue', x: f.x, y }); }
      else if (f.kind === 'bridge' && Math.abs(y - PY) < 12) crash('bridge');
      else if (hitW && Math.abs(f.x - p.x) < hitW && Math.abs(y - PY) < 18) { f.dead = true; ev({ type: 'boom', x: f.x, y, kind: f.kind }); crash('hit'); } }
    for (const b of s.bombs) { b.x += b.vx * dt; b.y += b.vy * dt; if (Math.abs(b.x - p.x) < 10 && Math.abs(b.y - PY) < 14) { b.y = H + 99; crash('shot'); } }
    s.bombs = s.bombs.filter((b) => b.y < H + 20);
    for (const o of s.shots) { o.y -= TUNE.shot * dt;
      for (const f of s.foes) { if (f.dead || o.y < -20) continue; const y = sy(f.wy), w = f.kind === 'bridge' ? 120 : f.kind === 'fuel' ? 18 : 16;
        if (f.kind === 'rescue') continue; if (Math.abs(o.x - f.x) < w && Math.abs(o.y - y) < 16) { o.y = -99; s.stats.hits++; if (--f.hp > 0) { ev({ type: 'chip', x: o.x, y }); continue; }
          f.dead = true; const pts = { bridge: 500, fuel: 80, jet: 100, copter: 60, boat: 30, balloon: 40, fish: 30, sub: 120, eel: 60 }[f.kind] || 30; add(pts, f.x, y); ev({ type: 'boom', x: f.x, y, kind: f.kind });
          if (f.kind === 'bridge') { s.stats.bridges++; ev({ type: 'bridge', n: s.stats.bridges }); if (s.stats.bridges % 4 === 0) { s.lives++; ev({ type: 'life' }); } } } } }
    s.shots = s.shots.filter((o) => o.y > -20);
    s.foes = s.foes.filter((f) => !f.dead && f.wy > s.dist - 200);
    for (const row of Object.keys(s.rows)) if (+row < s.stretch * STRETCH - 10) delete s.rows[row];
  }
  return { state: s, tick, fire, rowAt, sy, press: (n) => { s.keys[n] = true; }, release: (n) => { s.keys[n] = false; }, aim: (x) => { s.target = x == null ? null : clamp(x, 8, W - 8); } };
}

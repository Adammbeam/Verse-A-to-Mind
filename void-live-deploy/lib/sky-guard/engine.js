// Sky Garden Guard rules: one fixed-shooter for the whole family (Space Invaders 1978, Galaxian 1979, Phoenix 1980, Demon Attack 1982,
// Centipede 1981). No original code, text or art is used. The formation marches and speeds up as it thins (Invaders), single critters
// peel off and dive in curves (Galaxian), shelters erode cell by cell, a big bird with a shield band comes every fourth wave (Phoenix),
// some critters split in two when hit (Demon Attack), and a bonus flyer crosses the top. Pure rules; the page draws state.
import { rng, clamp } from '../game-kit.js';

export const W = 480, H = 640, PY = 592;
export const MODES = { waves: { label: 'Waves', dives: true }, classic: { label: 'March', dives: false }, daily: { label: 'Daily', dives: true } };
export const TUNE = { speed: 260, shot: 620, maxShots: 2, cool: 0.22, lives: 3, extra: 10000, foeShot: 210, cols: 8, rows: 5, gap: 44 };

export function createGame({ mode = 'waves', seed = 1 } = {}) {
  const M = MODES[mode] || MODES.waves, R = rng(seed);
  const s = { mode, label: M.label, phase: 'play', t: 0, score: 0, lives: TUNE.lives, wave: 0, nextLife: TUNE.extra, player: { x: W / 2, alive: true, safe: 1.5, cool: 0, power: 0, bubble: 0, respawn: 0 },
    foes: [], shots: [], bombs: [], shelters: [], drops: [], flyer: null, boss: null, march: { dir: 1, step: 0, t: 0 }, keys: {}, target: null, events: [], stats: { shots: 0, hits: 0, dives: 0 } };
  const ev = (e) => { s.events.push(e); if (s.events.length > 60) s.events.shift(); };
  function shelters() { s.shelters = []; for (let k = 0; k < 4; k++) { const x0 = 50 + k * 110; for (let y = 0; y < 4; y++) for (let x = 0; x < 7; x++) if (!(y === 3 && x > 1 && x < 5)) s.shelters.push({ x: x0 + x * 8, y: 520 + y * 8, hp: 2 }); } }
  function wave() {
    s.wave++; s.foes = []; s.bombs = []; s.march = { dir: 1, t: 0 };
    if (s.wave % 4 === 0) { s.boss = { x: W / 2, y: 150, hp: 30, max: 30, band: Array.from({ length: 12 }, () => 2), t: 0, vx: 70 }; ev({ type: 'boss' }); }
    else { s.boss = null; const kinds = ['jelly', 'puff', 'puff', 'beetle', 'beetle'];
      for (let r = 0; r < TUNE.rows; r++) for (let c = 0; c < TUNE.cols; c++) s.foes.push({ kind: kinds[r], hx: 70 + c * TUNE.gap, hy: 90 + r * 38, x: 0, y: 0, alive: true, dive: null, split: r === 0 && R() < 0.5, small: false, flap: R() * 6, pts: [50, 30, 30, 20, 20][r] });
      for (const f of s.foes) { f.x = f.hx; f.y = f.hy; } }
    if (s.wave === 1 || s.wave % 4 === 1) shelters(); ev({ type: 'wave', wave: s.wave });
  }
  wave();
  const formation = () => s.foes.filter((f) => f.alive && !f.dive);
  function hitPlayer() { const p = s.player; if (!p.alive || p.safe > 0) return; if (p.bubble > 0) { p.bubble = 0; p.safe = 0.6; ev({ type: 'pop' }); return; }
    p.alive = false; s.lives--; ev({ type: 'down', x: p.x, y: PY }); if (s.lives < 0) { s.lives = 0; s.phase = 'over'; ev({ type: 'over', score: s.score }); } else p.respawn = 1.6; }
  function add(n, x, y) { s.score += n; ev({ type: 'pts', n, x, y }); if (s.score >= s.nextLife) { s.lives++; s.nextLife += TUNE.extra; ev({ type: 'life' }); } }
  function fire() { const p = s.player; if (!p.alive || p.cool > 0 || s.shots.length >= TUNE.maxShots + (p.power > 0 ? 2 : 0)) return false;
    p.cool = TUNE.cool; s.stats.shots++; if (p.power > 0) { s.shots.push({ x: p.x - 9, y: PY - 18 }, { x: p.x + 9, y: PY - 18 }); } else s.shots.push({ x: p.x, y: PY - 20 }); ev({ type: 'fire', x: p.x }); return true; }
  function tick(dt) {
    if (s.phase !== 'play') return; dt = Math.min(dt, 0.05); s.t += dt; const p = s.player, k = s.keys;
    if (!p.alive) { p.respawn -= dt; if (p.respawn <= 0) { p.alive = true; p.safe = 1.6; p.x = W / 2; } }
    else { let vx = (k.right ? 1 : 0) - (k.left ? 1 : 0); if (s.target != null && !vx) { const d = s.target - p.x; vx = Math.abs(d) < 3 ? 0 : Math.sign(d) * Math.min(1, Math.abs(d) / 30); }
      p.x = clamp(p.x + vx * TUNE.speed * dt, 20, W - 20); p.cool -= dt; p.safe -= dt; p.power -= dt; p.bubble -= dt; if (k.fire) fire(); }
    // the march: fewer critters left means a faster beat (Invaders' speed-up)
    const left = formation().length, beat = 0.06 + 0.6 * left / (TUNE.cols * TUNE.rows); s.march.t += dt;
    if (s.march.t >= beat && left) { s.march.t = 0; const xs = formation().map((f) => f.hx); const edge = s.march.dir > 0 ? Math.max(...xs) > W - 30 : Math.min(...xs) < 30;
      for (const f of s.foes) { if (edge) f.hy += 14; else f.hx += s.march.dir * 7; } if (edge) s.march.dir *= -1; ev({ type: 'beat' }); }
    for (const f of s.foes) { if (!f.alive) continue; f.flap += dt * 6;
      if (f.dive) { const d = f.dive; d.t += dt; const a = d.t * 1.6; f.x = d.x0 + Math.sin(a) * d.w + (d.tx - d.x0) * Math.min(1, d.t / 2.2); f.y = d.y0 + d.t * 190;
        if (!d.shot && f.y > 300) { d.shot = true; s.bombs.push({ x: f.x, y: f.y, vx: (p.x - f.x) * 0.12, vy: TUNE.foeShot * 1.1 }); }
        if (Math.abs(f.x - p.x) < 20 && Math.abs(f.y - PY) < 18 && p.alive) { hitPlayer(); f.alive = false; ev({ type: 'pop', x: f.x, y: f.y }); }
        if (f.y > H + 20) { f.dive = null; f.x = f.hx; f.y = f.hy - 0; } }
      else { f.x += (f.hx - f.x) * Math.min(1, dt * 8); f.y += (f.hy - f.y) * Math.min(1, dt * 8); }
      if (f.hy > 500 && !f.dive) { p.safe = 0; hitPlayer(); if (s.phase === 'play') { for (const g of s.foes) g.hy -= 120; } } }
    if (M.dives && left > 2 && R() < dt * (0.14 + s.wave * 0.03)) { const cand = formation(); const f = cand[Math.floor(R() * cand.length)]; f.dive = { t: 0, x0: f.x, y0: f.y, tx: p.x, w: 60 + R() * 80, shot: false }; s.stats.dives++; ev({ type: 'dive', x: f.x, y: f.y }); }
    if (left && R() < dt * (0.5 + s.wave * 0.1)) { const cols = formation(); const f = cols[Math.floor(R() * cols.length)]; s.bombs.push({ x: f.x, y: f.y + 12, vx: 0, vy: TUNE.foeShot }); }
    if (!s.flyer && !s.boss && R() < dt * 0.06) s.flyer = { x: -30, dir: 1, t: 0 }; if (s.flyer) { s.flyer.x += 110 * dt * s.flyer.dir; s.flyer.t += dt; if (s.flyer.x > W + 40) s.flyer = null; }
    if (s.boss) { const b = s.boss; b.t += dt; b.x += b.vx * dt; if (b.x < 90 || b.x > W - 90) b.vx = -b.vx; b.y = 150 + Math.sin(b.t) * 30; if (R() < dt * 2.2) s.bombs.push({ x: b.x + (R() - 0.5) * 60, y: b.y + 40, vx: (p.x - b.x) * 0.2, vy: TUNE.foeShot }); }
    for (const o of s.shots) { o.y -= TUNE.shot * dt;
      for (const f of s.foes) { if (!f.alive || o.y < -10) continue; const r = f.small ? 10 : 16; if (Math.abs(o.x - f.x) < r && Math.abs(o.y - f.y) < r) { o.y = -99; s.stats.hits++;
        if (f.split && !f.small) { f.small = true; f.split = false; s.foes.push({ ...f, x: f.x + 12, hx: f.hx + 12, dive: f.dive ? { ...f.dive, x0: f.dive.x0 + 20 } : null }); ev({ type: 'split', x: f.x, y: f.y }); add(f.pts, f.x, f.y); continue; }
        f.alive = false; add(f.dive ? f.pts * 3 : f.pts, f.x, f.y); ev({ type: 'pop', x: f.x, y: f.y, kind: f.kind }); if (R() < 0.06) s.drops.push({ x: f.x, y: f.y, kind: R() < 0.5 ? 'power' : 'bubble' }); } }
      if (s.flyer && o.y > 0 && Math.abs(o.x - s.flyer.x) < 22 && Math.abs(o.y - 50) < 14) { const n = [100, 150, 300][Math.floor(R() * 3)]; add(n, s.flyer.x, 50); ev({ type: 'flyer', x: s.flyer.x, n }); s.flyer = null; o.y = -99; }
      if (s.boss && o.y > 0) { const b = s.boss, i = Math.floor((o.x - (b.x - 72)) / 12);
        if (o.y < b.y + 46 && o.y > b.y + 30 && i >= 0 && i < 12 && b.band[i] > 0) { b.band[i]--; o.y = -99; ev({ type: 'chip', x: o.x, y: o.y + 40 }); }
        else if (Math.abs(o.x - b.x) < 20 && Math.abs(o.y - b.y) < 26) { b.hp--; o.y = -99; ev({ type: 'bosshit', x: o.x, y: b.y }); if (b.hp <= 0) { add(2000 + s.wave * 200, b.x, b.y); ev({ type: 'bossdown', x: b.x, y: b.y }); s.boss = null; } } }
      for (const c of s.shelters) if (c.hp > 0 && Math.abs(o.x - c.x - 4) < 5 && Math.abs(o.y - c.y - 4) < 6) { c.hp--; o.y = -99; } }
    s.shots = s.shots.filter((o) => o.y > -20);
    for (const b of s.bombs) { b.x += b.vx * dt; b.y += b.vy * dt;
      for (const c of s.shelters) if (c.hp > 0 && Math.abs(b.x - c.x - 4) < 5 && Math.abs(b.y - c.y - 4) < 6) { c.hp--; b.y = H + 99; ev({ type: 'crumble', x: b.x, y: b.y - H - 99 + c.y }); }
      if (p.alive && Math.abs(b.x - p.x) < 16 && Math.abs(b.y - PY) < 12) { b.y = H + 99; hitPlayer(); } }
    s.bombs = s.bombs.filter((b) => b.y < H + 10);
    for (const d of s.drops) { d.y += 120 * dt; if (p.alive && Math.abs(d.x - p.x) < 22 && Math.abs(d.y - PY) < 18) { d.y = H + 99; if (d.kind === 'power') p.power = 10; else p.bubble = 30; ev({ type: 'got', kind: d.kind }); } }
    s.drops = s.drops.filter((d) => d.y < H + 10);
    for (const f of s.foes) if (f.alive && f.dive && f.y > H) f.dive = null;
    if (s.phase === 'play' && !s.boss && !s.foes.some((f) => f.alive) && s.wave % 4 !== 0) { add(500, W / 2, 200); wave(); }
    else if (s.phase === 'play' && s.wave % 4 === 0 && !s.boss) { wave(); }
  }
  const press = (n) => { s.keys[n] = true; }, release = (n) => { s.keys[n] = false; }, aim = (x) => { s.target = x == null ? null : clamp(x, 20, W - 20); };
  return { state: s, tick, press, release, aim, fire };
}
export const dailySeed = (d = new Date()) => d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();

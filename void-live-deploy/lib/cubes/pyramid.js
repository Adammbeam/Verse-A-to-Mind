// Verse Cubes, Pyramid: hop a fuzzy explorer over a pyramid of cubes until every top is the target colour (Q*bert 1982, Cube Quest-style rounds).
// Jelly balls bounce down, the Coil snake hunts you, Slush un-paints cubes (catch it for points), side discs carry you to the top and drop the Coil. Pure, seeded, no DOM.
import { rng } from '../game-kit.js';
export const W = 480, H = 640, N = 7, DX = 58, DY = 56, X0 = 240, Y0 = 150, HOP = 0.22;
export const DIRS = { ul: [-1, -1], ur: [-1, 0], dl: [1, 0], dr: [1, 1] };
export const pos = (r, c) => ({ x: X0 + (c - r / 2) * DX, y: Y0 + r * DY });
const ok = (r, c) => r >= 0 && r < N && c >= 0 && c <= r;
const TARGET = (stage) => (stage >= 3 ? 2 : 1);

export function createPyramid({ seed = 1, stage = 1, lives = 3, score = 0 } = {}) {
  const R = rng(seed + stage * 77), s = { game: 'pyramid', phase: 'play', t: 0, stage, lives, score, target: TARGET(stage), keys: {}, events: [], stats: { hops: 0, caught: 0, coils: 0, clears: 0 }, flash: 0 };
  const ev = (e) => { s.events.push(e); if (s.events.length > 60) s.events.shift(); };
  s.cubes = Array.from({ length: N }, (_, r) => Array.from({ length: r + 1 }, () => 0));
  s.discs = [{ side: 'l', r: 2 + Math.floor(R() * 3), used: false }, { side: 'r', r: 2 + Math.floor(R() * 3), used: false }];
  const hero = () => ({ r: 0, c: 0, from: null, to: null, p: 1, fall: 0, ride: 0, face: 'dr' });
  s.hero = hero(); s.foes = []; s.spawn = 2.0; s.coilOut = false; s.invuln = 1;
  const left = () => s.cubes.flat().filter((v) => v < s.target).length;
  const lose = (why) => { if (s.phase !== 'play') return; s.phase = 'dead'; s.deadT = 1.1; ev({ type: 'down', why, r: s.hero.r, c: s.hero.c }); };
  function land(a) { // an actor settles on the cube it hopped to
    if (a === s.hero) { const cell = s.cubes[a.r][a.c]; if (cell < s.target) { s.cubes[a.r][a.c] = cell + 1; s.score += 25; ev({ type: 'paint', r: a.r, c: a.c }); } else if (s.target === 2 && cell > s.target) { /* never */ }
      s.stats.hops++; if (!left()) { s.phase = 'clear'; s.clearT = 1.6; s.score += 500 + s.discs.filter((d) => !d.used).length * 100 + s.stage * 100; s.stats.clears++; s.foes = []; ev({ type: 'clear' }); } }
    else if (a.kind === 'slush') { if (s.cubes[a.r][a.c] > 0) { s.cubes[a.r][a.c]--; ev({ type: 'slush', r: a.r, c: a.c }); } } }
  function hop(a, dir) { const [dr, dc] = DIRS[dir], r = a.r + dr, c = a.c + dc; a.face = dir;
    if (ok(r, c)) { a.from = { r: a.r, c: a.c }; a.to = { r, c }; a.p = 0; return true; }
    if (a === s.hero) { const side = dir === 'ul' ? 'l' : dir === 'ur' ? 'r' : null, d = side && s.discs.find((x) => x.side === side && x.r === a.r && !x.used && (side === 'l' ? a.c === 0 : a.c === a.r));
      if (d) { d.used = true; a.ride = 1.0; a.disc = d; s.score += 100; ev({ type: 'disc' }); const coil = s.foes.find((f) => f.kind === 'coil'); if (coil) { coil.fall = 1; s.score += 500; s.stats.coils++; ev({ type: 'coilfall', r: coil.r, c: coil.c }); } return true; }
      a.fall = 1; a.from = { r: a.r, c: a.c }; a.to = null; lose('fell'); return true; }
    return false; }
  const foe = (kind) => ({ kind, r: 0, c: 0, from: null, to: null, p: 1, wait: 0.3 + R() * 0.3, fall: 0, face: 'dl', t: 0 });
  function think(f, dt) { if (f.fall) { f.fall += dt * 2; if (f.fall > 3) f.dead = true; return; }
    if (f.to) { f.p += dt / (f.kind === 'coil' ? Math.max(0.3, 0.5 - s.stage * 0.02) : 0.5); if (f.p >= 1) { f.r = f.to.r; f.c = f.to.c; f.to = null; f.from = null; f.p = 1; land(f); f.wait = f.kind === 'puff' ? 0.04 : 0.08; if (f.kind === 'puff' && f.r === N - 1) { f.kind = 'ball'; ev({ type: 'pop', r: f.r, c: f.c }); } } return; }
    f.wait -= dt; if (f.wait > 0) return;
    if (f.kind === 'coil' && f.r === N - 1 && !f.snake) { f.snake = true; ev({ type: 'hatch' }); }
    if (f.kind === 'coil' && f.snake) { const h = s.hero, tp = pos(h.to ? h.to.r : h.r, h.to ? h.to.c : h.c); let best = null, bd = 1e9; for (const d of Object.keys(DIRS)) { const r = f.r + DIRS[d][0], c = f.c + DIRS[d][1]; if (!ok(r, c)) continue; const p = pos(r, c), q = (p.x - tp.x) ** 2 + (p.y - tp.y) ** 2; if (q < bd) { bd = q; best = d; } } if (best) hop(f, best); }
    else if (f.kind === 'spring') { // a bouncy green jelly: hops down, then turns and climbs back up before leaving
      if (f.r === N - 1 && !f.up) { f.up = true; f.left2 = 3 + Math.floor(R() * 3); }
      if (f.up) { if (f.left2-- <= 0) { f.dead = true; return; } const opts = ['ul', 'ur'].filter((d) => ok(f.r + DIRS[d][0], f.c + DIRS[d][1])); if (!opts.length) { f.dead = true; return; } hop(f, opts[Math.floor(R() * opts.length)]); return; }
      const opts = ['dl', 'dr'].filter((d) => ok(f.r + DIRS[d][0], f.c + DIRS[d][1])); hop(f, opts[Math.floor(R() * opts.length)]); }
    else { const opts = ['dl', 'dr'].filter((d) => ok(f.r + DIRS[d][0], f.c + DIRS[d][1])); if (!opts.length) { f.dead = true; return; } hop(f, opts[Math.floor(R() * opts.length)]); } }
  function tick(dt) { dt = Math.min(dt, 0.04); s.t += dt; s.flash = Math.max(0, s.flash - dt); s.invuln = Math.max(0, s.invuln - dt);
    if (s.phase === 'dead') { s.deadT -= dt; if (s.deadT <= 0) { s.lives--; if (s.lives <= 0) { s.phase = 'over'; ev({ type: 'over' }); } else { s.hero = hero(); s.foes = []; s.phase = 'play'; s.invuln = 1.5; s.spawn = 2; } } return; }
    if (s.phase === 'clear') { s.clearT -= dt; return; }
    if (s.phase !== 'play') return; const h = s.hero;
    if (h.ride > 0) { h.ride -= dt; if (h.ride <= 0) { h.r = 0; h.c = 0; h.disc = null; land(h); } }
    else if (h.to) { h.p += dt / HOP; if (h.p >= 1) { h.r = h.to.r; h.c = h.to.c; h.to = null; h.from = null; h.p = 1; land(h); } }
    else if (!h.fall) { const q = s.queued; if (q) { s.queued = null; hop(h, q); } else for (const d of Object.keys(DIRS)) if (s.keys[d]) { hop(h, d); break; } }
    s.spawn -= dt; if (s.spawn <= 0 && s.foes.length < 3 + Math.floor(s.stage / 2)) { s.spawn = Math.max(1.6, 3.2 - s.stage * 0.2) + R() * 1.5; const coilNow = !s.foes.some((f) => f.kind === 'coil') && R() < 0.4, slush = !coilNow && s.stage >= 2 && R() < 0.35, roll = R(); const kind = coilNow ? 'coil' : slush ? 'slush' : s.stage >= 2 && roll < 0.25 ? 'spring' : s.stage >= 3 && roll < 0.5 ? 'puff' : 'ball'; s.foes.push(foe(kind)); }
    for (const f of s.foes) think(f, dt);
    for (const f of s.foes) if (!f.fall && !f.to && !h.to && h.ride <= 0 && !h.fall && f.r === h.r && f.c === h.c) { if (f.kind === 'slush') { f.dead = true; s.score += 300; s.stats.caught++; ev({ type: 'catch', r: f.r, c: f.c }); } else if (!s.invuln) lose('caught'); }
    s.foes = s.foes.filter((f) => !f.dead); }
  return { state: s, tick, press: (n) => { if (DIRS[n]) { s.keys[n] = true; s.queued = n; } }, release: (n) => { s.keys[n] = false; }, hopTo: (dir) => { s.queued = dir; }, left };
}

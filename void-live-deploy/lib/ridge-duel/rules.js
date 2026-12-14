// Ridge Duel rules: a turn-based cannon duel across rolling hills, Verse's answer to the artillery games of the Wang 2200 (Artillery Game, 1975).
// Pure and seeded. World is 1000 x 600 units, y down. Each side has a cannon on the ridge, 100 hull, and takes turns choosing angle and power.
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const seedOf = (text) => { let h = 2166136261; for (const c of String(text)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
export const W = 1000, H = 600, G = 150;

export function makeTerrain(r) {
  const t = new Float64Array(W + 1), a1 = 30 + r() * 50, a2 = 15 + r() * 30, a3 = 8 + r() * 14, p1 = r() * 6.28, p2 = r() * 6.28, p3 = r() * 6.28, f1 = 1 + r() * 1.5, f2 = 2.5 + r() * 2, f3 = 5 + r() * 3;
  for (let x = 0; x <= W; x++) { const u = x / W; t[x] = 400 + a1 * Math.sin(u * 6.283 * f1 + p1) + a2 * Math.sin(u * 6.283 * f2 + p2) + a3 * Math.sin(u * 6.283 * f3 + p3); }
  // flatten a pad under each cannon
  for (const cx of [110, 890]) { const y = t[cx]; for (let x = cx - 34; x <= cx + 34; x++) t[x] = y; for (let k = 1; k <= 14; k++) { t[cx - 34 - k] = t[cx - 34 - k] * (k / 14) + y * (1 - k / 14); t[cx + 34 + k] = t[cx + 34 + k] * (k / 14) + y * (1 - k / 14); } }
  return t;
}
export const groundAt = (t, x) => t[Math.max(0, Math.min(W, Math.round(x)))];

export function createGame(seed = 1, level = 1) {
  const r = rng(seed), s = { seed, level, terrain: makeTerrain(r), wind: Math.round((r() * 2 - 1) * 40), turn: 0, phase: 'aim', round: 1, score: [0, 0], wins: [0, 0], shot: null, trail: [], events: [], evN: 0, lastHit: null, shots: 0, time: 0 };
  s.tanks = [0, 1].map((i) => ({ x: i ? 890 : 110, hp: 100, angle: i ? 135 : 45, power: 60 }));
  s.tanks.forEach((k) => { k.y = groundAt(s.terrain, k.x); });
  return s;
}
const emit = (s, type, extra) => { s.events.push({ n: ++s.evN, type, ...extra }); if (s.events.length > 30) s.events.shift(); };

export function fire(s, angle, power) {
  if (s.phase !== 'aim') return false; const k = s.tanks[s.turn]; k.angle = angle; k.power = power;
  const a = angle * Math.PI / 180, v = 60 + power * 4.2; s.shot = { x: k.x + Math.cos(a) * 30, y: k.y - 14 - Math.sin(a) * 30, vx: Math.cos(a) * v, vy: -Math.sin(a) * v, by: s.turn };
  s.trail = []; s.phase = 'fly'; s.shots++; emit(s, 'fire', { by: s.turn }); return true;
}
function explode(s, x, y) {
  const radius = 46; s.shot = null; s.lastHit = { x, y, radius };
  for (let i = Math.max(0, Math.floor(x - radius)); i <= Math.min(W, Math.ceil(x + radius)); i++) { const d = Math.abs(i - x), cut = Math.sqrt(Math.max(0, radius * radius - d * d)) * 0.8; if (y + cut > s.terrain[i] - 4) s.terrain[i] = Math.min(H - 8, Math.max(s.terrain[i], y + cut * 0.55)); }
  let hit = null;
  s.tanks.forEach((k, i) => { k.y = groundAt(s.terrain, k.x); const d = Math.hypot(k.x - x, k.y - 10 - y); if (d < radius + 16) { const dmg = Math.round(45 * (1 - d / (radius + 16)) + 5); k.hp = Math.max(0, k.hp - dmg); hit = { i, dmg }; } });
  emit(s, 'boom', { x, y, hit });
  const dead = s.tanks.findIndex((k) => k.hp <= 0);
  if (dead >= 0) { const winner = dead === 0 ? 1 : 0; s.wins[winner]++; s.phase = 'roundover'; s.winner = winner; emit(s, 'roundover', { winner }); return; }
  s.turn = 1 - s.turn; s.phase = 'aim'; emit(s, 'turn', { turn: s.turn });
}
export function step(s, dt) {
  s.time += dt; if (s.phase !== 'fly' || !s.shot) return s;
  const p = s.shot, n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
  for (let k = 0; k < n; k++) {
    p.vy += G * h; p.vx += s.wind * 0.35 * h; p.x += p.vx * h; p.y += p.vy * h;
    if (s.trail.length === 0 || Math.hypot(p.x - s.trail[s.trail.length - 1][0], p.y - s.trail[s.trail.length - 1][1]) > 6) { s.trail.push([p.x, p.y]); if (s.trail.length > 90) s.trail.shift(); }
    if (p.x < -40 || p.x > W + 40 || p.y > H + 40) { s.shot = null; s.phase = 'aim'; s.turn = 1 - s.turn; emit(s, 'miss', {}); emit(s, 'turn', { turn: s.turn }); return s; }
    for (let i = 0; i < 2; i++) { const t = s.tanks[i]; if (i !== p.by || s.trail.length > 6) if (Math.hypot(t.x - p.x, t.y - 12 - p.y) < 20) { explode(s, p.x, p.y); return s; } }
    if (p.y >= groundAt(s.terrain, p.x)) { explode(s, p.x, Math.min(p.y, groundAt(s.terrain, p.x))); return s; }
  }
  return s;
}
export function nextRound(s) {
  const seed = (s.seed + s.round * 7919) >>> 0, keep = { wins: s.wins, level: s.level, round: s.round + 1 }; const n = createGame(seed, s.level); Object.assign(s, n, keep); s.turn = s.round % 2; emit(s, 'round', { round: s.round }); return s;
}
// Verse's gunner: simulate shots, pick the closest, then add aim error that shrinks with the level and grows after a miss
export function aiChoose(s, r = Math.random) {
  const me = s.tanks[1], foe = s.tanks[0]; let best = null;
  for (let ang = 95; ang <= 170; ang += 2) for (let pw = 15; pw <= 100; pw += 2) {
    const c = R_clone(s); fire(c, ang, pw); let guard = 0; while (c.phase === 'fly' && guard++ < 3000) step(c, 0.02);
    const lx = c.lastHit ? c.lastHit.x : null; if (lx === null) continue; const d = Math.abs(lx - foe.x) + (c.lastHit.hit && c.lastHit.hit.i === 0 ? -200 : 0);
    if (!best || d < best.d) best = { ang, pw, d };
  }
  if (!best) best = { ang: 135, pw: 60, d: 0 };
  const err = [7, 4.5, 2.2][Math.min(2, s.level - 1)] ?? 3;
  return { angle: best.ang + (r() * 2 - 1) * err, power: Math.max(10, Math.min(100, best.pw + (r() * 2 - 1) * err * 1.4)) };
}
function R_clone(s) { return { ...s, terrain: s.terrain.slice(), tanks: s.tanks.map((k) => ({ ...k })), events: [], trail: [], shot: null, phase: 'aim', turn: 1, wins: s.wins.slice(), score: s.score.slice() }; } // copies, so simulated shots never change the real round wins

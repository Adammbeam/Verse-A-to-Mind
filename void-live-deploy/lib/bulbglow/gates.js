// Latchfold: Verse's flock-and-gates level for Bulbglow. Sheep walk toward a fence with several gates; you open the gate they will reach. Wind bends their paths.
// Rules with no page attached, so a test can play every level in node. Pure and seeded.
import { rng } from '../quick-hands/rules.js';
export const GATE_NAMES = ['Easy', 'Fair', 'Sharp', 'Storm'];
const DUR = [7, 5.6, 4.6, 4.2], PREV = [1, 0.5, 0.3, 0.3], WAVES = 10, HOLD = 1.3, GAP = 0.9, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const xAt = (s, y) => clamp(s.x0 + s.a * (Math.sin(6.283 * s.f * y + s.ph) - Math.sin(s.ph)) + (y > s.gy ? (s.gust * (y - s.gy)) / (1 - s.gy) : 0), 0.03, 0.97);
export const gateOf = (x, n) => Math.min(n - 1, Math.floor(x * n));
export const waveSize = (w) => Math.min(5, 2 + Math.floor(w / 3));
// level 0 Easy: the whole path is drawn and slow. 1 Fair: half of it. 2 Sharp: a short stretch, faster. 3 Storm: a short stretch and a gust bends the path late.
export function createFlock(o = {}) {
  const level = clamp(o.level ?? 2, 0, 3), n = [2, 3, 4, 5].includes(o.gates) ? o.gates : 2, r = rng(o.seed ?? 1); let total = 0, id = 0, n2 = 0;
  for (let w = 0; w < WAVES; w++) total += waveSize(w);
  const G = { game: 'flock', gates: n, n, turn: 1, phase: 'play', winner: null, events: [], wave: 0, waves: WAVES, flock: [], queue: [], open: -1, openT: 0, home: 0, lost: 0, total, prev: PREV[level], msg: '', wait: 1.2, t: 0, line: null, check: false };
  const push = (e) => G.events.push({ n: ++n2, ...e });
  const say = () => { G.msg = 'Wave ' + Math.min(G.wave, WAVES) + ' of ' + WAVES + ' · home ' + G.home + ' · lost ' + G.lost; };
  const spawn = () => { const k = waveSize(G.wave); for (let i = 0; i < k; i++) G.queue.push({ due: i * GAP, s: { id: ++id, y: 0, x0: 0.1 + r() * 0.8, a: 0.06 + r() * 0.16, f: 0.7 + r() * 0.9, ph: r() * 6.283, gy: 0.55, gust: level === 3 ? (r() < 0.5 ? -1 : 1) * (0.12 + r() * 0.14) : 0 } }); G.wave++; push({ type: 'wave', wave: G.wave }); say(); };
  const finish = () => { G.phase = 'over'; G.winner = G.home >= Math.ceil(total * 0.7) ? 1 : 2; push({ type: 'over', winner: G.winner }); };
  say();
  return { state: G, level,
    open(g) { if (G.phase !== 'play' || g < 0 || g >= n) return false; G.open = g; G.openT = HOLD; push({ type: 'gate', gate: g }); return true; },
    tick(dt) { if (G.phase !== 'play') return; G.t += dt; if (G.openT > 0) { G.openT -= dt; if (G.openT <= 0) G.open = -1; }
      for (const q of G.queue) q.due -= dt; while (G.queue.length && G.queue[0].due <= 0) G.flock.push(G.queue.shift().s);
      for (const s of G.flock) s.y += dt / DUR[level];
      for (const s of G.flock.filter((x) => x.y >= 1)) { const g = gateOf(xAt(s, 1), n), ok = G.open === g && G.openT > 0; if (ok) { G.home++; push({ type: 'home', gate: g, x: xAt(s, 1) }); } else { G.lost++; push({ type: 'lost', gate: g, x: xAt(s, 1) }); } say(); }
      G.flock = G.flock.filter((x) => x.y < 1); if (G.lost > Math.floor(total * 0.3)) return finish();
      if (!G.flock.length && !G.queue.length) { G.wait -= dt; if (G.wait <= 0) { G.wait = 1.2; if (G.wave >= WAVES) finish(); else spawn(); } } },
    aiPlay: () => false }; }

// Verse Cubes, Claim: draw fences from your claimed edge into the meadow and close them to keep the side without the wisps (Qix 1981).
// Wisps drift inside and pop a fence they touch; Pips (sparks) run your claimed edge; claim enough of the meadow to clear the stage. Pure, seeded, no DOM.
import { rng } from '../game-kit.js';
export const GW = 40, GH = 52, CELL = 12, W = 480, H = 640, OY = 8;
const GOAL = (stage) => Math.min(85, 72 + stage * 3);

export function createClaim({ seed = 1, stage = 1, lives = 3, score = 0 } = {}) {
  const R = rng(seed + stage * 131), s = { game: 'claim', phase: 'play', t: 0, stage, lives, score, goal: GOAL(stage), keys: {}, events: [], stats: { claims: 0, best: 0, pops: 0, clears: 0 }, invuln: 1.2 };
  const ev = (e) => { s.events.push(e); if (s.events.length > 60) s.events.shift(); };
  const g = new Uint8Array(GW * GH); s.g = g; const I = (x, y) => y * GW + x;
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if (!x || !y || x === GW - 1 || y === GH - 1) g[I(x, y)] = 1;
  s.inner = (GW - 2) * (GH - 2); s.p = { x: GW >> 1, y: GH - 1, drawing: false, sx: 0, sy: 0, acc: 0, face: 'u' }; s.trail = [];
  const nW = Math.min(3, 1 + Math.floor((stage - 1) / 2)); s.wisps = Array.from({ length: nW }, (_, i) => { const a = R() * 6.28; return { x: 10 + R() * 20, y: 10 + R() * 20, vx: Math.cos(a), vy: Math.sin(a), sp: 11 + stage * 1.2 + i }; });
  s.pips = Array.from({ length: stage < 2 ? 0 : stage < 4 ? 1 : 2 }, (_, i) => ({ x: i ? GW - 1 : 0, y: 0, dir: i ? 1 : -1, acc: 0 })); // pips walk the outer rim
  const pct = () => { let n = 0; for (let i = 0; i < g.length; i++) if (g[i] === 1) n++; return Math.round((n - (2 * GW + 2 * GH - 4)) / s.inner * 100); };
  s.pct = 0;
  function seal() { // trail becomes fence; every empty pocket without a wisp is claimed
    for (const t of s.trail) g[I(t[0], t[1])] = 1; const keep = new Set(); const seen = new Uint8Array(g.length);
    const fill = (sx, sy, mark) => { const st = [[sx, sy]], cells = []; seen[I(sx, sy)] = 1; while (st.length) { const [x, y] = st.pop(); cells.push(I(x, y)); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue; const k = I(nx, ny); if (!seen[k] && g[k] === 0) { seen[k] = 1; st.push([nx, ny]); } } } return cells; };
    const regions = []; for (const w of s.wisps) { const k = I(Math.floor(w.x), Math.floor(w.y)); if (g[k] === 0 && !seen[k]) regions.push(fill(Math.floor(w.x), Math.floor(w.y))); }
    let gained = s.trail.length; for (let y = 1; y < GH - 1; y++) for (let x = 1; x < GW - 1; x++) if (g[I(x, y)] === 0 && !seen[I(x, y)]) { const cells = fill(x, y); for (const k of cells) g[k] = 1; gained += cells.length; }
    s.trail = []; s.p.drawing = false; s.stats.claims++; const add = gained * 10 + (gained > 300 ? gained * 5 : 0); s.score += add; s.stats.best = Math.max(s.stats.best, gained); s.pct = pct(); ev({ type: 'claim', n: gained, add });
    if (s.pct >= s.goal) { s.phase = 'clear'; s.clearT = 1.8; s.score += 1000 + s.stage * 200 + s.lives * 300; s.stats.clears++; ev({ type: 'clear' }); } }
  function pop(why) { if (s.invuln > 0 || s.phase !== 'play') return; for (const t of s.trail) g[I(t[0], t[1])] = 0; s.trail = []; s.p.x = s.p.drawing ? s.p.sx : s.p.x; s.p.y = s.p.drawing ? s.p.sy : s.p.y; s.p.drawing = false; s.lives--; s.stats.pops++; s.invuln = 1.6; ev({ type: 'pop', why, x: s.p.x, y: s.p.y }); if (s.lives <= 0) { s.phase = 'over'; ev({ type: 'over' }); } }
  function step(dx, dy) { const p = s.p, nx = p.x + dx, ny = p.y + dy; if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) return false; const k = I(nx, ny), v = g[k];
    if (v === 2) return false;
    if (v === 0) { if (!p.drawing) { if (g[I(p.x, p.y)] !== 1) return false; p.drawing = true; p.sx = p.x; p.sy = p.y; } g[k] = 2; s.trail.push([nx, ny]); p.x = nx; p.y = ny; return true; }
    p.x = nx; p.y = ny; if (p.drawing) seal(); return true; }
  function tick(dt) { dt = Math.min(dt, 0.04); s.t += dt; s.invuln = Math.max(0, s.invuln - dt);
    if (s.phase === 'clear') { s.clearT -= dt; return; }
    if (s.phase !== 'play') return; const p = s.p, k = s.keys, d = k.left ? [-1, 0, 'l'] : k.right ? [1, 0, 'r'] : k.up ? [0, -1, 'u'] : k.down ? [0, 1, 'd'] : null;
    if (d) { p.face = d[2]; p.acc += dt * (p.drawing ? 30 : 46); while (p.acc >= 1 && s.phase === 'play') { p.acc -= 1; if (!step(d[0], d[1])) { p.acc = 0; break; } } } else p.acc = 0;
    for (const w of s.wisps) { let nx = w.x + w.vx * w.sp * dt, ny = w.y + w.vy * w.sp * dt; const kx = g[I(Math.floor(nx), Math.floor(w.y))], ky = g[I(Math.floor(w.x), Math.floor(ny))], kd = g[I(Math.floor(nx), Math.floor(ny))];
      if (kx === 2 || ky === 2 || kd === 2) { pop('wisp'); }
      if (kx !== 0) { w.vx = -w.vx; nx = w.x; w.vy += (R() - 0.5) * 0.4; } if (ky !== 0) { w.vy = -w.vy; ny = w.y; w.vx += (R() - 0.5) * 0.4; } if (kd !== 0 && kx === 0 && ky === 0) { w.vx = -w.vx; w.vy = -w.vy; nx = w.x; ny = w.y; }
      const m = Math.hypot(w.vx, w.vy) || 1; w.vx /= m; w.vy /= m; w.x = nx; w.y = ny; }
    for (const q of s.pips) { q.acc += dt * (6 + s.stage); while (q.acc >= 1) { q.acc -= 1; const ring = 2 * (GW - 1) + 2 * (GH - 1); q.i = (((q.i ?? (q.dir > 0 ? 0 : ring / 2)) + q.dir) % ring + ring) % ring; const a = q.i, top = GW - 1, side = GH - 1; if (a < top) { q.x = a; q.y = 0; } else if (a < top + side) { q.x = top; q.y = a - top; } else if (a < 2 * top + side) { q.x = top - (a - top - side); q.y = side; } else { q.x = 0; q.y = side - (a - 2 * top - side); } }
      if (Math.abs(q.x - p.x) + Math.abs(q.y - p.y) < 1.2 && s.invuln <= 0 && p.drawing === false && s.phase === 'play' && (p.x === 0 || p.y === 0 || p.x === GW - 1 || p.y === GH - 1)) pop('pip'); } }
  s.pct = 0; return { state: s, tick, press: (n) => { s.keys[n] = true; }, release: (n) => { s.keys[n] = false; }, pct };
}

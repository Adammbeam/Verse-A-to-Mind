// Verse Speedway: the rules for the Driving & Racing family (Gran Trak 10 1974, Sprint 2 1976, Night Driver 1976, Enduro 1983, Pole Position 1982, Spy Hunter 1983).
// One car model on two kinds of road: Circuit (a seaside track seen from above, three laps against three Verse drivers, boost pads and oil) and
// Highway (an endless scrolling road through day, sunset, night and snow, pass enough cars each day to keep going). Pure and seeded: no DOM.
import { rng, clamp } from '../game-kit.js';

export const W = 480, H = 640, CAR = { accel: 240, brake: 420, drag: 0.6, top: 300, grass: 0.35, turn: 2.8, grip: 6 };
export const MODES = { circuit: { label: 'Circuit', road: 'circuit', laps: 3 }, highway: { label: 'Highway', road: 'highway' }, daily: { label: 'Daily', road: 'circuit', laps: 3 } };
export const TRACKS = [ // control points of each closed track, inside the 480 x 640 field
  [[90, 560], [390, 560], [430, 460], [330, 380], [420, 280], [400, 110], [250, 80], [110, 140], [170, 300], [70, 420]],
  [[240, 580], [420, 520], [400, 360], [300, 320], [420, 200], [330, 70], [150, 70], [60, 200], [180, 320], [60, 470]],
  [[100, 590], [400, 590], [420, 420], [250, 440], [250, 300], [420, 300], [400, 80], [80, 80], [60, 300], [150, 430]] ];
export const dailySeed = (d = new Date()) => d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
export const DAYS = ['day', 'sunset', 'night', 'snow'];

export function spline(pts, n = 24) { // a smooth closed centerline through the control points (Catmull-Rom)
  const out = []; for (let i = 0; i < pts.length; i++) { const p0 = pts[(i - 1 + pts.length) % pts.length], p1 = pts[i], p2 = pts[(i + 1) % pts.length], p3 = pts[(i + 2) % pts.length];
    for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; out.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3))); } }
  return out; }
export function nearest(line, x, y, from = -1, span = 30) { let bi = 0, bd = 1e9; const N = line.length;
  for (let k = from < 0 ? 0 : -span; k < (from < 0 ? N : span); k++) { const i = from < 0 ? k : (from + k + N) % N, d = (line[i][0] - x) ** 2 + (line[i][1] - y) ** 2; if (d < bd) { bd = d; bi = i; } } return { i: bi, d: Math.sqrt(bd) }; }

export function createRace({ mode = 'circuit', seed = 1, track = null } = {}) {
  const M = MODES[mode] || MODES.circuit, R = rng(seed);
  const s = { mode, label: M.label, road: M.road, phase: 'count', t: 0, count: 3, score: 0, keys: {}, events: [], stats: { boosts: 0, spins: 0, passed: 0, bumps: 0 }, fx: [] };
  const ev = (e) => { s.events.push(e); if (s.events.length > 60) s.events.shift(); };
  const car = (x, y, a, who, col) => ({ x, y, a, v: 0, who, col, lap: 0, idx: 0, prog: 0, spin: 0, boost: 0, done: false, place: 0, skill: 0.9 + R() * 0.1, wob: R() * 6 });
  if (M.road === 'circuit') {
    s.track = track ?? (mode === 'daily' ? seed % 3 : Math.floor(R() * 3)); s.line = spline(TRACKS[s.track]); s.half = 34; s.laps = M.laps;
    const [x0, y0] = s.line[0], [x1, y1] = s.line[2], a = Math.atan2(y1 - y0, x1 - x0), nx = -Math.sin(a), ny = Math.cos(a);
    s.cars = [car(x0 - nx * 12 - Math.cos(a) * 26, y0 - ny * 12 - Math.sin(a) * 26, a, 'you', '#ff6a3d')];
    ['#4fc3ff', '#ffd35a', '#a979ff'].forEach((c, i) => s.cars.push(car(x0 + nx * (i % 2 ? -12 : 12) - Math.cos(a) * (i * 26 + (i ? 0 : -26)), y0 + ny * (i % 2 ? -12 : 12) - Math.sin(a) * (i * 26 + (i ? 0 : -26)), a, 'verse', c)));
    const N = s.line.length; s.pads = [Math.floor(N * 0.3), Math.floor(N * 0.72)].map((i) => ({ i, x: s.line[i][0], y: s.line[i][1] }));
    s.oil = [Math.floor(N * 0.5 + R() * N * 0.1)].map((i) => { const [x, y] = s.line[i], o = (R() - 0.5) * 30; return { x: x + o, y: y + o }; });
  } else { s.phase = 'play'; s.count = 0; s.dist = 0; s.day = 1; s.dayT = 0; s.need = 30; s.lanes = [150, 210, 270, 330]; s.cars = [car(240, 520, -Math.PI / 2, 'you', '#ff6a3d')]; s.traffic = []; s.spawn = 0.5; s.cars[0].v = 120; }
  const me = () => s.cars[0];
  function drive(c, dt, gas, brk, steer) {
    if (c.spin > 0) { c.spin -= dt; c.a += dt * 9; c.v *= Math.pow(0.3, dt); steer = 0; gas = 0; }
    const off = s.road === 'circuit' ? nearest(s.line, c.x, c.y, c.idx).d > s.half : (c.x < 120 || c.x > 360);
    const top = CAR.top * (off ? CAR.grass : 1) * (c.boost > 0 ? 1.35 : 1) * (c.who === 'verse' ? c.skill : 1);
    c.v += (gas ? CAR.accel : 0) * dt - (brk ? CAR.brake : 0) * dt; c.v -= c.v * CAR.drag * dt * (gas ? 0.4 : 1); if (c.v > top) c.v += (top - c.v) * Math.min(1, dt * 4); c.v = clamp(c.v, -60, 420);
    c.a += steer * CAR.turn * dt * clamp(c.v / 120, -1, 1); c.boost -= dt; c.off = off;
    c.x += Math.cos(c.a) * c.v * dt; c.y += Math.sin(c.a) * c.v * dt; c.x = clamp(c.x, 8, W - 8); c.y = clamp(c.y, 8, H - 8); }
  function tick(dt) {
    if (s.phase === 'over') return; dt = Math.min(dt, 0.04); s.t += dt; const k = s.keys, p = me();
    if (s.phase === 'count') { s.count -= dt; if (Math.ceil(s.count) !== Math.ceil(s.count + dt)) ev({ type: 'beep', n: Math.ceil(s.count) }); if (s.count <= 0) { s.phase = 'play'; ev({ type: 'go' }); } return; }
    const steer = (k.right ? 1 : 0) - (k.left ? 1 : 0) + (s.steerTo != null ? clamp(s.steerTo, -1, 1) : 0);
    if (s.road === 'circuit') { const N = s.line.length;
      if (!p.done) drive(p, dt, k.gas || s.auto, k.brake, clamp(steer, -1, 1)); else drive(p, dt, 0, 1, 0);
      for (const c of s.cars.slice(1)) { if (c.done) { drive(c, dt, 0, 1, 0); continue; } const look = s.line[(c.idx + 7) % N], want = Math.atan2(look[1] - c.y, look[0] - c.x);
        let d = want - c.a; d = Math.atan2(Math.sin(d), Math.cos(d)); const bend = Math.abs(Math.atan2(Math.sin(want - Math.atan2(s.line[(c.idx + 16) % N][1] - look[1], s.line[(c.idx + 16) % N][0] - look[0])), 1));
        drive(c, dt, c.v < CAR.top * (1 - bend * 0.25), c.v > CAR.top * (1 - bend * 0.35) + 30, clamp(d * 3, -1, 1)); }
      for (const c of s.cars) { const n = nearest(s.line, c.x, c.y, c.idx); const step = (n.i - c.idx + N) % N;
        if (step > 0 && step < N / 2) { if (c.idx + step >= N) { if (c.cp) { c.lap++; c.cp = false; ev({ type: 'lap', who: c.who, lap: c.lap }); if (c.lap >= s.laps && !c.done) { c.done = true; c.place = s.cars.filter((o) => o.done).length; ev({ type: 'finish', who: c.who, place: c.place }); } } }
          c.idx = n.i; if (c.idx > N / 2 && c.idx < N * 0.6) c.cp = true; }
        c.prog = c.lap * N + c.idx + (c.cp && c.idx < N / 2 ? N : 0) * 0;
        for (const pad of s.pads) if (Math.hypot(pad.x - c.x, pad.y - c.y) < 18 && c.boost < 0.5) { c.boost = 1.2; if (c.who === 'you') { s.stats.boosts++; ev({ type: 'boost' }); } }
        for (const o of s.oil) if (Math.hypot(o.x - c.x, o.y - c.y) < 14 && c.spin <= 0 && c.v > 80) { c.spin = 0.8; if (c.who === 'you') { s.stats.spins++; ev({ type: 'spin' }); } } }
      for (let i = 0; i < s.cars.length; i++) for (let j = i + 1; j < s.cars.length; j++) { const a = s.cars[i], b = s.cars[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d < 18 && d > 0) { const push = (18 - d) / 2 + 0.5; a.x -= dx / d * push; a.y -= dy / d * push; b.x += dx / d * push; b.y += dy / d * push; if (!a.hit) { a.v *= 0.9; b.v *= 0.9; } a.hit = 0.3; if (i === 0 && !s.bumpT) { s.bumpT = 0.4; s.stats.bumps++; ev({ type: 'bump', x: a.x, y: a.y }); } } }
      for (const c of s.cars) c.hit = Math.max(0, (c.hit || 0) - dt); s.bumpT = Math.max(0, (s.bumpT || 0) - dt);
      const order = [...s.cars].sort((a, b) => (b.done ? 1e6 - b.place : b.lap * N + b.idx) - (a.done ? 1e6 - a.place : a.lap * N + a.idx)); s.place = order.indexOf(p) + 1;
      if (p.done && !s.ended) { s.ended = true; s.score = [3000, 2000, 1200, 600][p.place - 1] + Math.max(0, Math.round(3000 - s.t * 15)) + s.stats.boosts * 50; s.final = p.place; ev({ type: 'over', place: p.place, score: s.score }); s.phase = 'over'; } }
    else { // the highway: the road scrolls past at your speed; pass cars before the day ends
      drive(p, dt, k.gas || s.auto, k.brake, 0); p.a = -Math.PI / 2; p.x = clamp(p.x + clamp(steer, -1, 1) * 200 * dt, 128, 352); p.y = 520; const v = Math.max(0, p.v);
      s.dist += v * dt; s.dayT += dt; s.score = Math.round(s.dist / 10); s.spawn -= dt;
      if (s.spawn <= 0) { s.spawn = Math.max(0.35, 1.0 - s.day * 0.08) + R() * 0.5; const lane = s.lanes[Math.floor(R() * 4)]; s.traffic.push({ x: lane, y: -40, v: 90 + R() * 70, col: ['#4fc3ff', '#ffd35a', '#a979ff', '#6ee36e', '#ff8fc4'][Math.floor(R() * 5)], passed: false, truck: R() < 0.15 }); }
      for (const c of s.traffic) { c.y += (v - c.v) * dt; if (!c.passed && c.y > p.y + 30) { c.passed = true; s.stats.passed++; s.need--; if (s.need === 0) ev({ type: 'quota' }); }
        if (c.passed && c.y < p.y - 30 && c.v > v) { c.passed = false; s.stats.passed--; s.need++; }
        const len = c.truck ? 34 : 22; if (Math.abs(c.x - p.x) < 20 && Math.abs(c.y - p.y) < len && p.spin <= 0) { p.spin = 0.6; p.v *= 0.4; c.y -= 30; s.stats.bumps++; ev({ type: 'bump', x: p.x, y: p.y - 20 }); } }
      s.traffic = s.traffic.filter((c) => c.y < H + 60 && c.y > -200);
      if (s.dayT >= 45) { if (s.need > 0) { s.phase = 'over'; ev({ type: 'over', day: s.day, score: s.score }); } else { s.day++; s.dayT = 0; s.need = 30 + s.day * 8; ev({ type: 'day', day: s.day }); } } }
  }
  return { state: s, tick, press: (n) => { s.keys[n] = true; }, release: (n) => { s.keys[n] = false; }, steerTo: (v) => { s.steerTo = v; } };
}
export const weather = (s) => s.road === 'highway' ? DAYS[Math.floor((s.dayT / 45) * 4) % 4] : 'day';

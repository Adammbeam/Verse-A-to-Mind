// The lane: a ball and ten pins as discs on a flat plan, in inches (a lane is 41.5 wide; pin spots are 12 apart). The ball is a little bigger than a real one
// (10 across, not 8.5) and the pins a little fatter, so a thumb on a phone can find the pocket: the strike window is about four inches wide.
// A fixed small step, moved in pieces so nothing tunnels, with the same reflect-and-keep-the-speed handling Verse Breaker uses for its ball.
// Spin makes the ball hook late, where the oil ends, the way a real one does; a slow ball hooks more. Deterministic: same throw, same pins.
// A pin is down once it has been hit hard; a fallen pin still slides and can take others down; nothing here uses a clock or Math.random.

export const LANE = { width: 41.5, head: 720, spacing: 12, rowGap: 10.39, ball: 5, pin: 3, oilEnd: 300, gutter: 23.5, back: 790 };
const E_BALL = 0.7, E_PIN = 0.9, M_BALL = 7, M_PIN = 1, DT = 1 / 240, HIT = 12, HOOK = 45;

/** Pin spots 1 to 10 as the bowler sees them: 1 at the front, 2 and 3 behind it, then 4 5 6, then 7 8 9 10 (7 far left, 10 far right). */
export const SPOTS = [0, 1, 2, 3].flatMap((r) => Array.from({ length: r + 1 }, (_, k) => ({ x: (k - r / 2) * LANE.spacing, y: LANE.head + r * LANE.rowGap })));

/**
 * One throw. standing: ten booleans. throw: { x (inches from the middle at the foul line), angle (radians, positive toward the right),
 * speed (inches a second, 240 to 420), spin (-1 hooks left, 1 hooks right) }. opts.bumpers keeps the ball out of the gutters.
 * Returns { knocked: [pin numbers 1-10 felled by this ball], standing, path: [[x, y]], track: [{t, ball, pins}], gutter, pocket }.
 */
export function roll(standing, throwing, opts = {}) {
  const ball = { x: throwing.x, y: 0, r: LANE.ball, m: M_BALL };
  const v0 = clamp(throwing.speed ?? 330, 150, 480), a0 = clamp(throwing.angle ?? 0, -0.12, 0.12), spin = clamp(throwing.spin ?? 0, -1, 1);
  ball.vx = Math.sin(a0) * v0; ball.vy = Math.cos(a0) * v0;
  const pins = SPOTS.map((p, i) => ({ n: i + 1, x: p.x, y: p.y, vx: 0, vy: 0, r: LANE.pin, m: M_PIN, up: !!standing[i], fell: false, out: false, since: 0 }));
  const path = [], track = []; let gutter = 0, t = 0, hitHead = null, quiet = 0, arrive = null;
  const half = LANE.width / 2;
  for (let step = 0; step < 240 * 9; step++) {
    t += DT;
    // the ball: hook late, keep the speed, stay in the lane (or fall into a gutter)
    if (!gutter) {
      const ramp = clamp((ball.y - LANE.oilEnd) / (LANE.head - LANE.oilEnd), 0, 1.2);
      ball.vx += spin * HOOK * (330 / v0) * ramp * DT;
      const sp = Math.hypot(ball.vx, ball.vy) || 1; ball.vx *= v0 / sp; ball.vy *= v0 / sp;
      if (opts.bumpers && ball.x > half - 1) { ball.x = half - 1; ball.vx = -Math.abs(ball.vx) * 0.9; }
      else if (opts.bumpers && ball.x < -half + 1) { ball.x = -half + 1; ball.vx = Math.abs(ball.vx) * 0.9; }
      else if (Math.abs(ball.x) > half && ball.y < LANE.head - 30) { gutter = Math.sign(ball.x); ball.vx = 0; ball.vy = v0 * 0.96; }
    } else ball.x = gutter * LANE.gutter;
    ball.x += ball.vx * DT; ball.y += ball.vy * DT;
    if (arrive === null && ball.y >= LANE.head - LANE.ball) arrive = +ball.x.toFixed(2);
    for (const p of pins) {
      if (!p.up && !p.fell) continue;
      p.x += p.vx * DT; p.y += p.vy * DT;
      const damp = p.fell ? 0.992 : 0.9; p.vx *= damp; p.vy *= damp;
      if (p.fell) { p.since += DT; if (p.since > 1.1) { p.fell = false; p.up = false; p.vx = p.vy = 0; } }
      if (p.y > LANE.back || Math.abs(p.x) > half + 5) { if (p.up) { p.up = false; p.fell = false; } p.out = true; p.vx = p.vy = 0; }
    }
    // ball against pins, pins against pins
    if (!gutter) for (const p of pins) if ((p.up || p.fell) && !p.out) { const hit = bump(ball, p, E_BALL); if (hit > 0 && hit > HIT / 2 && p.up) { p.up = false; p.fell = true; p.since = 0; if (hitHead === null) hitHead = p.n; } else if (hit > 0 && p.up && hit > 4) { p.up = false; p.fell = true; p.since = 0; } }
    for (let i = 0; i < 10; i++) for (let j = i + 1; j < 10; j++) {
      const a = pins[i], b = pins[j]; if ((!a.up && !a.fell) || (!b.up && !b.fell) || a.out || b.out) continue;
      const hit = bump(a, b, E_PIN);
      if (hit > HIT) { if (a.up) { a.up = false; a.fell = true; a.since = 0; } if (b.up) { b.up = false; b.fell = true; b.since = 0; } }
    }
    if (step % 8 === 0) { path.push([+ball.x.toFixed(1), +ball.y.toFixed(1)]); }
    if (step % 8 === 0) track.push({ t: +t.toFixed(3), ball: [+ball.x.toFixed(1), +ball.y.toFixed(1)], pins: pins.map((p) => [+p.x.toFixed(1), +p.y.toFixed(1), p.up ? 1 : p.fell ? 2 : 0]) });
    const moving = pins.some((p) => p.fell || (p.up && Math.hypot(p.vx, p.vy) > 2));
    if (ball.y > LANE.back + 20 && !moving) { if (++quiet > 20) break; } else quiet = 0;
    if (ball.y > LANE.head + 160 && !moving) break;
  }
  const knocked = pins.filter((p, i) => standing[i] && !p.up).map((p) => p.n);
  return { knocked, standing: pins.map((p) => p.up), path, track, gutter: !!gutter, arrive, pocket: hitHead === 1 };
}
// two discs: push them apart, then trade speed along the line between them; returns how hard they met (inches a second)
function bump(a, b, e) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), min = a.r + b.r;
  if (d >= min || d === 0) return 0;
  const nx = dx / d, ny = dy / d, rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  const push = min - d, ma = a.m / (a.m + b.m), mb = b.m / (a.m + b.m);
  if (a.m !== M_BALL) { a.x -= nx * push * mb; a.y -= ny * push * mb; } b.x += nx * push * ma; b.y += ny * push * ma; if (a.m === M_BALL) { /* the ball is not nudged */ }
  if (rel <= 0) return 0;
  const j = ((1 + e) * rel) / (1 / a.m + 1 / b.m);
  a.vx -= (j / a.m) * nx; a.vy -= (j / a.m) * ny; b.vx += (j / b.m) * nx; b.vy += (j / b.m) * ny;
  return rel;
}
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

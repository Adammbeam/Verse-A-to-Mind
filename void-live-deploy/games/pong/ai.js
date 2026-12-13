// Verse's paddle on the full-screen table. It reads the ball through the walls, then aims a little off
// once the rally is going, so it returns the ball and can still be beaten.

export function catchY(bx, by, vx, vy, H) {
  let x = bx, y = by, v = vy;
  if (!(vx > 0)) return y;
  const step = Math.abs(vx);
  const lo = 4, hi = H - 8;
  for (let i = 0; i < 90 && x < 304; i++) {
    x += step;
    y += v;
    if (y < lo) { y = lo + (lo - y); v = Math.abs(v); }
    else if (y > hi) { y = hi - (y - hi); v = -Math.abs(v); }
  }
  return y;
}

/** ey is the top of Verse's paddle. The paddle is 20px tall and meets the ball around ey + 8. */
export function aiY(ey, ball, H, rally) {
  const aim = catchY(ball.x, ball.y, ball.vx, ball.vy, H);
  const slip = rally >= 4 ? (rally % 2 === 0 ? 12 : -10) : 0;
  const goal = aim - 8 + slip;
  const next = ey + Math.max(-4.4, Math.min(4.4, goal - ey));
  return Math.max(6, Math.min(H - 22, next));
}

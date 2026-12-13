// Pure layout, launch, and telemetry helpers for Verse Breaker (imported by app.js and unit-tested without DOM).

/** Responsive logical playfield dimensions and brick sizing for desktop (wide) and phone (filled portrait). */
export function fieldSpec(vw = 360, vh = 640) {
  const wide = vw > vh * 1.05;
  if (wide) {
    const W = 720, H = 460, COLS = 13, GAP = 5;
    return {
      wide: true,
      W,
      H,
      PY: H - 34,
      PH: 13,
      R: 8,
      COLS,
      GAP,
      BW: (W - 28 - (COLS - 1) * GAP) / COLS,
      BH: 24,
      TOP: 26,
      rows0: 7,
      PW: 118,
      PW_WIDE: 176,
      topPad: 58,
      botPad: 14,
    };
  }
  const W = 360, H = 540, COLS = 8, GAP = 5;
  return {
    wide: false,
    W,
    H,
    PY: H - 36,
    PH: 13,
    R: 7.5,
    COLS,
    GAP,
    BW: (W - 20 - (COLS - 1) * GAP) / COLS,
    BH: 26,
    TOP: 22,
    rows0: 8,
    PW: 88,
    PW_WIDE: 132,
    topPad: 96,
    botPad: 56,
  };
}

/** Deterministic diagonal opening angle (radians from -Y): never dead-vertical into a brick seam. */
export function launchAngle(rand = Math.random) {
  const sign = rand() < 0.5 ? -1 : 1;
  return sign * (0.42 + rand() * 0.24);
}

/** Normalize paddle X onto 0..360 regardless of logical playfield width (expected by tools/real-pages.mjs). */
export function normalizedPaddle(px, W) {
  return Math.round((px / (W || 360)) * 360);
}

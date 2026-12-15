// Pure bowling rules for Verse Bowling (imported by app.js and unit-tested without DOM).

/** Standard 10-pin triangle. Pin 1 at the head, rows 1-2-3-4. */
export const PIN_LAYOUT = [
  { id: 1, x: 0.5, y: 0.18 },
  { id: 2, x: 0.42, y: 0.28 }, { id: 3, x: 0.58, y: 0.28 },
  { id: 4, x: 0.34, y: 0.38 }, { id: 5, x: 0.5, y: 0.38 }, { id: 6, x: 0.66, y: 0.38 },
  { id: 7, x: 0.26, y: 0.48 }, { id: 8, x: 0.42, y: 0.48 }, { id: 9, x: 0.58, y: 0.48 }, { id: 10, x: 0.74, y: 0.48 }
];

/** A frame score: strike = 10 + next 2 balls, spare = 10 + next ball, else pin total. */
export function frameScore(rolls, frameIndex) {
  const r = rolls.slice();
  let i = 0;
  for (let f = 0; f < 10; f++) {
    if (r[i] === 10) {
      const v = 10 + (r[i + 1] || 0) + (r[i + 2] || 0);
      if (f === frameIndex) return v;
      i += 1;
    } else if ((r[i] || 0) + (r[i + 1] || 0) === 10) {
      const v = 10 + (r[i + 2] || 0);
      if (f === frameIndex) return v;
      i += 2;
    } else {
      const v = (r[i] || 0) + (r[i + 1] || 0);
      if (f === frameIndex) return v;
      i += 2;
    }
  }
  return 0;
}

/** Running total after each of the 10 frames; null until a frame is complete. */
export function runningTotals(rolls) {
  const out = [];
  let i = 0, total = 0;
  for (let f = 0; f < 10; f++) {
    if (rolls[i] === 10) {
      if (rolls[i + 1] === undefined || rolls[i + 2] === undefined) { out.push(null); break; }
      total += 10 + rolls[i + 1] + rolls[i + 2];
      out.push(total); i += 1;
    } else if (rolls[i] !== undefined && rolls[i + 1] !== undefined && rolls[i] + rolls[i + 1] === 10) {
      if (rolls[i + 2] === undefined) { out.push(null); break; }
      total += 10 + rolls[i + 2];
      out.push(total); i += 2;
    } else if (rolls[i] !== undefined && rolls[i + 1] !== undefined) {
      total += rolls[i] + rolls[i + 1];
      out.push(total); i += 2;
    } else { out.push(null); break; }
  }
  return out;
}

/** Knocked pins from a ball line: ball x 0..1, spin -1..1, per-pin offset jitter-less. Pure and deterministic. */
export function knockedPins(ballX, spin, pinsStanding) {
  const knocked = [];
  for (const p of pinsStanding) {
    const dx = Math.abs(p.x - ballX);
    // the ball sweeps a cone: wider near the pins, pushed by spin
    const reach = 0.16 + Math.abs(spin) * 0.06;
    if (dx < reach) knocked.push(p.id);
  }
  return knocked;
}

/** Spare challenge layouts: each leaves a set pin configuration. */
export const SPARE_CHALLENGES = [
  { name: '7-10 split', standing: [7, 10] },
  { name: '6-7-10', standing: [6, 7, 10] },
  { name: 'Head pin + 7', standing: [1, 7] },
  { name: 'Bucket', standing: [2, 3, 4, 5, 6] },
  { name: 'Baby split', standing: [3, 6] }
];

// Pure baseball rules for Verse Baseball (imported by app.js and tested without DOM).

export const PITCHES = {
  fastball: { name: 'Fastball', speedMul: 1.0, break: 0 },
  curve: { name: 'Curve', speedMul: 1.25, break: -0.12 },
  change: { name: 'Change-up', speedMul: 1.4, break: 0.08 }
};

export const DIFFICULTY = {
  easy: { name: 'Easy', zone: [0.45, 0.85], speed: 1200, hitWindow: 0.1 },
  normal: { name: 'Normal', zone: [0.52, 0.78], speed: 900, hitWindow: 0.075 },
  hard: { name: 'Hard', zone: [0.58, 0.72], speed: 650, hitWindow: 0.05 }
};

/** move runners for a hit (1..4). bases: [1st, 2nd, 3rd]. Returns { bases, runs }. Pure. */
export function advanceRunners(bases, hits) {
  if (hits >= 4) return { bases: [false, false, false], runs: bases.filter(Boolean).length + 1 };
  const nb = [false, false, false];
  let runs = 0;
  for (let i = 2; i >= 0; i--) {
    if (bases[i]) {
      const ni = i + hits;
      if (ni >= 3) runs++;
      else nb[ni] = true;
    }
  }
  if (hits >= 1) nb[hits - 1] = true;
  return { bases: nb, runs };
}

/** hit quality from timing: progress 0..1, zone [lo,hi], hitWindow. 4=HR, 3=triple, 2=double, 1=single, 0=miss. */
export function hitQuality(progress, zone, hitWindow) {
  const [lo, hi] = zone;
  if (progress < lo || progress > hi) return 0;
  const center = (lo + hi) / 2;
  const dist = Math.abs(progress - center);
  if (dist < hitWindow * 0.25) return 4;
  if (dist < hitWindow * 0.6) return 3;
  if (dist < hitWindow) return 2;
  return 1;
}

/** one team's inning line as runs, or null when it has not batted. */
export function inningRuns(line, inning) {
  return line[inning - 1] ?? null;
}

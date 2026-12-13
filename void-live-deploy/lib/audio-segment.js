// lib/audio-segment.js: find the separate sounds in a recording. Pure (no DOM, no Web Audio), so node tests and the page run the same code.
// An energy detector with hysteresis: the noise floor is a low percentile of the frame loudness; a sound starts when 3 frames in a row are above
// floor x 3 (about +9.5 dB) and ends after 250 ms below floor x 2 (the hangover). Used by /echo-rooms/ (offline, on a finished take) and by anything
// that needs the same 20 ms frames (the cat translator's live mode uses the same numbers: section 5a of its spec).
export const SEG = Object.freeze({ frameS: 0.02, k: 3, endK: 2, startFrames: 3, hangS: 0.25, preS: 0.15, minS: 0.12, mergeGapS: 0.12, maxS: 8, floorPct: 0.2 });

/** RMS of each whole frame of frameS seconds. */
export function frameRms(x, rate, frameS = SEG.frameS) {
  const n = Math.round(rate * frameS), m = Math.floor(x.length / n), out = new Float32Array(m);
  for (let f = 0; f < m; f++) { let s = 0; const o = f * n; for (let i = 0; i < n; i++) { const v = x[o + i]; s += v * v; } out[f] = Math.sqrt(s / n); }
  return out;
}
/** the noise floor: the pct-th value (nearest rank) of the frame loudness, never below 1e-5 */
export function noiseFloor(rms, pct = SEG.floorPct) {
  if (!rms.length) return 1e-5;
  const s = Float32Array.from(rms).sort();
  return Math.max(s[Math.floor(pct * (s.length - 1))], 1e-5);
}
/** merge [t0,t1] spans that overlap or lie within gap seconds of each other; returns new sorted arrays */
export function mergeSpans(spans, gap = 0) {
  const a = spans.map((s) => [s[0], s[1]]).sort((p, q) => p[0] - q[0]), out = [];
  for (const s of a) { const l = out[out.length - 1]; if (l && s[0] - l[1] <= gap) l[1] = Math.max(l[1], s[1]); else out.push(s); }
  return out;
}
/** the parts of [0,total] that are not inside any span */
export function complement(spans, total) {
  const out = []; let t = 0;
  for (const [a, b] of mergeSpans(spans)) { if (a > t) out.push([t, a]); t = Math.max(t, b); }
  if (t < total) out.push([t, total]);
  return out;
}
/** x: mono Float32Array at rate Hz -> [{ t0, t1 }] in seconds, sorted, each at least minS long and at most maxS long */
export function segmentEvents(x, rate, o = {}) {
  const c = { ...SEG, ...o }, rms = frameRms(x, rate, c.frameS), fl = noiseFloor(rms, c.floorPct), hi = fl * c.k, lo = fl * c.endK;
  const hang = Math.round(c.hangS / c.frameS), raw = []; let run = 0, start = -1, below = 0;
  for (let f = 0; f < rms.length; f++) {
    if (start < 0) { if (rms[f] > hi) { run++; if (run >= c.startFrames) { start = f - run + 1; below = 0; } } else run = 0; }
    else if (rms[f] < lo) { below++; if (below >= hang) { raw.push([start, f - below + 1]); start = -1; run = 0; } } else below = 0;
  }
  if (start >= 0) raw.push([start, rms.length]);
  let spans = raw.map(([a, b]) => [Math.max(0, a * c.frameS - c.preS), b * c.frameS]);
  spans = mergeSpans(spans, c.mergeGapS).filter((s) => s[1] - s[0] >= c.minS);
  const out = [];
  for (const [a, b] of spans) for (let t = a; t < b; t += c.maxS) out.push([t, Math.min(b, t + c.maxS)]);
  return out.map(([a, b]) => ({ t0: Math.round(a * 1000) / 1000, t1: Math.round(b * 1000) / 1000 }));
}

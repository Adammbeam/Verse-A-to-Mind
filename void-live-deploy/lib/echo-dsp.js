// lib/echo-dsp.js: Echo Rooms' sound maths. Pure: no DOM, no Web Audio, no unseeded randomness (the seeded generator below is the only randomness anywhere in lib/echo-*.js).
// Order: mulberry32, xfade, ncc, rmsDb, bedSpans, stitch, buildBed, makeLoop, seamReport.
import { complement, mergeSpans } from './audio-segment.js';

export class EchoError extends Error { constructor(code) { super(code); this.code = code; } } // codes: 'busy' | 'short' | 'silent'
export const DSP = Object.freeze({ padBeforeS: 0.08, padAfterS: 0.25, minPieceS: 0.4, minBedS: 3, joinS: 0.15, joinSearchS: 0.1, loopXfadeMaxS: 1, loopSearchMaxS: 2, minTakeS: 4 });

/** seeded generator (mulberry32): the same seed always gives the same numbers in [0,1) */
export function mulberry32(a) {
  return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** equal-power crossfade of two equal-length arrays: a fades out with cos, b fades in with sin (cos^2 + sin^2 = 1) */
export function xfade(a, b, n = a.length) {
  const o = new Float32Array(n);
  for (let i = 0; i < n; i++) { const g = ((i + 0.5) / n) * Math.PI / 2; o[i] = a[i] * Math.cos(g) + b[i] * Math.sin(g); }
  return o;
}
/** normalised cross-correlation of x[i..i+n) with x[j..j+n), reading every stride-th sample; -1..1 */
export function ncc(x, i, j, n, stride = 1) {
  let sxy = 0, sxx = 0, syy = 0;
  for (let k = 0; k < n; k += stride) { const a = x[i + k], b = x[j + k]; sxy += a * b; sxx += a * a; syy += b * b; }
  return sxy / Math.sqrt(sxx * syy + 1e-12);
}
/** same, between two different arrays */
export function nccAB(a, ai, b, bi, n, stride = 1) {
  let sxy = 0, sxx = 0, syy = 0;
  for (let k = 0; k < n; k += stride) { const p = a[ai + k], q = b[bi + k]; sxy += p * q; sxx += p * p; syy += q * q; }
  return sxy / Math.sqrt(sxx * syy + 1e-12);
}
export function rmsDb(x, i = 0, n = x.length - i) { let s = 0; for (let k = 0; k < n; k++) s += x[i + k] * x[i + k]; return 20 * Math.log10(Math.sqrt(s / n) + 1e-9); }

/** event spans [{t0,t1}] -> the pieces of the take that are bed: padded events removed, pieces under minPieceS dropped; [[t0,t1]] in seconds */
export function bedSpans(total, events, d = DSP) {
  const pad = events.map((e) => [Math.max(0, e.t0 - d.padBeforeS), Math.min(total, e.t1 + d.padAfterS)]);
  return complement(mergeSpans(pad), total).filter((s) => s[1] - s[0] >= d.minPieceS);
}
/** join pieces of x (spans in seconds) into one continuous bed: each join is an equal-power crossfade of joinS at the offset (0..joinSearchS) where the two sides correlate best */
export function stitch(x, rate, spans, d = DSP) {
  const J = Math.round(d.joinS * rate), S = Math.round(d.joinSearchS * rate);
  const piece = ([a, b]) => x.subarray(Math.round(a * rate), Math.round(b * rate));
  const first = piece(spans[0]); let total = 0; for (const s of spans) total += piece(s).length;
  const out = new Float32Array(total); out.set(first); let w = first.length;
  for (let p = 1; p < spans.length; p++) {
    const B = piece(spans[p]), tail = out.slice(w - J, w);
    let best = -2, bd = 0;
    for (let dd = 0; dd <= S; dd += 4) { const v = nccAB(tail, 0, B, dd, J, 4); if (v > best) { best = v; bd = dd; } }
    for (let dd = Math.max(0, bd - 3); dd <= Math.min(S, bd + 3); dd++) { const v = nccAB(tail, 0, B, dd, J, 1); if (v > best) { best = v; bd = dd; } }
    out.set(xfade(tail, B.subarray(bd, bd + J), J), w - J);
    const rest = B.subarray(bd + J); out.set(rest, w); w += rest.length;
  }
  return out.slice(0, w);
}
/** x: the take, events: [{t0,t1}] (energy events plus labelled events) -> { bed, spans, seconds }; throws EchoError('short') under 4 s, EchoError('busy') when under 3 s of bed is left */
export function buildBed(x, rate, events, d = DSP) {
  const total = x.length / rate;
  if (total < d.minTakeS) throw new EchoError('short');
  const spans = bedSpans(total, events, d), got = spans.reduce((a, s) => a + s[1] - s[0], 0);
  if (!spans.length || got < d.minBedS) throw new EchoError('busy');
  const bed = stitch(x, rate, spans, d);
  return { bed, spans: spans.map((s) => [Math.round(s[0] * 1000) / 1000, Math.round(s[1] * 1000) / 1000]), seconds: bed.length / rate };
}
/** the v1 loop of a bed: the last n samples are crossfaded onto the n samples before the loop start, the start chosen (coarse then fine) where they correlate best.
 *  Play the result with AudioBufferSourceNode.loop = true and no loopStart/loopEnd. Returns { loop, start, ncc } */
export function makeLoop(x, rate, d = DSP) {
  const e = x.length, n = Math.min(Math.round(d.loopXfadeMaxS * rate), Math.floor(e / 4)), search = Math.min(Math.round(d.loopSearchMaxS * rate), e - 3 * n);
  let best = -2, s = n;
  for (let c = n; c <= n + search; c += 16) { const v = ncc(x, e - n, c - n, n, 8); if (v > best) { best = v; s = c; } }
  const lo = Math.max(n, s - 16), hi = Math.min(n + search, s + 16); best = -2;
  for (let c = lo; c <= hi; c++) { const v = ncc(x, e - n, c - n, n, 1); if (v > best) { best = v; s = c; } }
  const body = x.slice(s, e - n), tail = xfade(x.subarray(e - n, e), x.subarray(s - n, s), n);
  const loop = new Float32Array(body.length + n); loop.set(body); loop.set(tail, body.length);
  return { loop, start: s, ncc: best };
}
/** seam check of a loop (or any buffer that will wrap): compares the wrap point with the loop's own interior, in win-sample windows.
 *  stepOk: the jump from the last sample to the first is no bigger than the 99th percentile of the interior's sample-to-sample jumps.
 *  envOk: the level change across the wrap (win before vs win after) is no bigger than the 95th percentile of the interior's window-to-window level changes. */
export function seamReport(L, win) {
  const n = L.length, d = new Float32Array(n - 1);
  for (let i = 1; i < n; i++) d[i - 1] = Math.abs(L[i] - L[i - 1]);
  const sorted = Float32Array.from(d).sort(), p99 = sorted[Math.floor(0.99 * (sorted.length - 1))], step = Math.abs(L[0] - L[n - 1]);
  const dd = []; for (let i = win; i + 2 * win <= n; i += win) dd.push(Math.abs(rmsDb(L, i + win, win) - rmsDb(L, i, win)));
  dd.sort((a, b) => a - b); const p95 = dd[Math.floor(0.95 * (dd.length - 1))];
  const D = new Float32Array(2 * n); D.set(L); D.set(L, n);
  const seamDb = Math.abs(rmsDb(D, n, win) - rmsDb(D, n - win, win));
  return { stepOk: step <= p99, step, p99, seamDb, p95Db: p95, envOk: seamDb <= p95 };
}

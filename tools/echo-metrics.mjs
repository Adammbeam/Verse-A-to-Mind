// tools/echo-metrics.mjs: how repetitive is a sound? 32 log-spaced band energies every 50 ms (Hann window 2048, lib/rap-fft.js), each frame centred and unit length;
// S(lag) = mean cosine similarity between frames lag apart, for lags 2 s to 40 s; prominence = max S - median S. A pure loop of period T has a sharp peak at T, a bed
// that does not repeat has none. Node only.
import { fft } from '../void-live-deploy/lib/rap-fft.js';
export function bandFrames(x, rate) {
  const N = 2048, hop = Math.round(rate * 0.05), nb = 32, lo = 100, hi = Math.min(7000, rate * 0.45), edges = [];
  for (let b = 0; b <= nb; b++) edges.push(Math.round(lo * Math.pow(hi / lo, b / nb) * N / rate));
  const win = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)), frames = [];
  for (let o = 0; o + N <= x.length; o += hop) {
    const re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < N; i++) re[i] = x[o + i] * win[i]; fft(re, im);
    const v = new Float64Array(nb); for (let b = 0; b < nb; b++) { let e = 0; for (let k = edges[b]; k <= Math.max(edges[b], edges[b + 1] - 1); k++) e += re[k] * re[k] + im[k] * im[k]; v[b] = Math.log(e + 1e-12); }
    frames.push(v);
  }
  const mean = new Float64Array(nb); for (const f of frames) for (let b = 0; b < nb; b++) mean[b] += f[b] / frames.length;
  for (const f of frames) { let n = 0; for (let b = 0; b < nb; b++) { f[b] -= mean[b]; n += f[b] * f[b]; } n = Math.sqrt(n) + 1e-12; for (let b = 0; b < nb; b++) f[b] /= n; }
  return frames;
}
export function repetitionProminence(x, rate, minLagS = 2, maxLagS = 40) {
  const F = bandFrames(x, rate), S = [], l0 = Math.round(minLagS / 0.05), l1 = Math.min(Math.round(maxLagS / 0.05), F.length - 10);
  for (let l = l0; l <= l1; l++) { let s = 0, c = 0; for (let i = 0; i + l < F.length; i++) { let d = 0; const a = F[i], b = F[i + l]; for (let k = 0; k < a.length; k++) d += a[k] * b[k]; s += d; c++; } S.push(s / c); }
  const sorted = [...S].sort((a, b) => a - b), med = sorted[Math.floor(S.length / 2)], max = Math.max(...S);
  return { prom: max - med, lagS: (l0 + S.indexOf(max)) * 0.05 };
}
/** the same bed played as a plain loop for seconds (what a bare loop sounds like) */
export function repeatTo(loop, rate, seconds) { const out = new Float32Array(Math.round(seconds * rate)); for (let i = 0; i < out.length; i += loop.length) out.set(loop.subarray(0, Math.min(loop.length, out.length - i)), i); return out; }

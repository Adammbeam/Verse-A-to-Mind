// cat-audio.js — feature extraction for Verse Cat Translator. Pure (no DOM), deterministic, no Math.random.
// One pass at about 16-22 kHz: per-frame RMS, YIN pitch + periodicity, FFT flatness/centroid/low-band share, ZCR,
// then clip features: calls, voiced time, pitch contour, noisiness, and purr (a 20-35 Hz pulse train in the envelope).

const FRAME = 1024, HOP = 256;

function rmsOf(buf) {
  let s = 0;
  for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
  return Math.sqrt(s / buf.length);
}

function toMono(audioBuffer) {
  if (audioBuffer.numberOfChannels === 1) return audioBuffer.getChannelData(0);
  const n = audioBuffer.length, out = new Float32Array(n);
  for (let c = 0; c < audioBuffer.numberOfChannels; c++) { const ch = audioBuffer.getChannelData(c); for (let i = 0; i < n; i++) out[i] += ch[i]; }
  for (let i = 0; i < n; i++) out[i] /= audioBuffer.numberOfChannels;
  return out;
}

// Block-average decimation to about 16-22 kHz (cheap anti-alias). Returns { data, sr }.
// Every browser decodes at its own rate (44.1 or 48 kHz): bring all audio to 22.05 kHz by area averaging so the same clip reads the same everywhere.
function decimate(data, sr) {
  const T = 22050;
  if (sr <= T * 1.05) return { data, sr };
  const r = sr / T, n = Math.floor(data.length / r), cum = new Float64Array(data.length + 1);
  for (let i = 0; i < data.length; i++) cum[i + 1] = cum[i] + data[i];
  const C = (x) => { const i = Math.floor(x); return cum[i] + (x - i) * (i < data.length ? data[i] : 0); };
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = (C((i + 1) * r) - C(i * r)) / r;
  return { data: out, sr: T };
}

const HANN = new Float32Array(FRAME).map((_, i) => 0.5 * (1 - Math.cos((2 * Math.PI * i) / (FRAME - 1))));
function fftInPlace(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2, xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}
function magSpectrum(frame) {
  const re = new Float32Array(FRAME), im = new Float32Array(FRAME);
  for (let i = 0; i < FRAME; i++) re[i] = (frame[i] || 0) * HANN[i];
  fftInPlace(re, im);
  const mag = new Float32Array(FRAME / 2);
  for (let k = 0; k < FRAME / 2; k++) mag[k] = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
  return mag;
}

export function spectralCentroid(mag, sr) {
  let num = 0, den = 0;
  const binHz = sr / (mag.length * 2);
  for (let k = 0; k < mag.length; k++) { num += k * binHz * mag[k]; den += mag[k]; }
  return den > 0 ? num / den : 0;
}
export function spectralFlatness(mag) {
  let logSum = 0, arith = 0;
  for (let k = 0; k < mag.length; k++) { const v = mag[k] + 1e-12; logSum += Math.log(v); arith += v; }
  const aMean = arith / mag.length;
  return aMean > 0 ? Math.exp(logSum / mag.length) / aMean : 0;
}
export function zcr(frame) {
  let z = 0;
  for (let i = 1; i < frame.length; i++) if ((frame[i] >= 0) !== (frame[i - 1] >= 0)) z++;
  return z / frame.length;
}

// YIN on one frame. Returns f0 in Hz or 0 if unvoiced. With { detail: true } returns { f0, clarity } (clarity = 1 - d'(tau), 0..1).
export function yin(frame, sr, { threshold = 0.12, fMin = 80, fMax = 1500, detail = false } = {}) {
  const N = frame.length, tauMin = Math.floor(sr / fMax), tauMax = Math.min(Math.floor(sr / fMin), N - 2);
  const none = detail ? { f0: 0, clarity: 0 } : 0;
  if (tauMax <= tauMin) return none;
  const d = new Float32Array(tauMax + 1);
  for (let tau = 1; tau <= tauMax; tau++) { let sum = 0; for (let i = 0; i < N - tau; i++) { const x = frame[i] - frame[i + tau]; sum += x * x; } d[tau] = sum; }
  const dp = new Float32Array(tauMax + 1); dp[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= tauMax; tau++) { running += d[tau]; dp[tau] = running > 0 ? (d[tau] * tau) / running : 1; }
  let tau = tauMin;
  while (tau <= tauMax) { if (dp[tau] < threshold) { while (tau + 1 <= tauMax && dp[tau + 1] < dp[tau]) tau++; break; } tau++; }
  if (tau > tauMax) { let mv = Infinity, mt = tauMin; for (let t = tauMin; t <= tauMax; t++) if (dp[t] < mv) { mv = dp[t]; mt = t; } tau = mt; }
  const a = dp[Math.max(tauMin, tau - 1)], b = dp[tau], c = dp[Math.min(tauMax, tau + 1)], den = 2 * (a - 2 * b + c);
  const f0 = sr / (tau + (den !== 0 ? (a - c) / den : 0)), clarity = Math.max(0, 1 - b);
  if (f0 < fMin || f0 > fMax || b > 0.5) return none;
  return detail ? { f0, clarity } : f0;
}

const pct = (arr, p) => { if (!arr.length) return 0; const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const median = (arr) => pct(arr, 0.5);
const mean = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
const toSemitones = (f0) => 12 * Math.log2(f0 / 440);

// Runs of active frames, split by gaps over 120 ms, calls under 60 ms dropped. -> [{ start, end, dur }] in seconds.
export function segmentActive(active, hopS) {
  const segs = []; let start = -1, gap = 0;
  for (let i = 0; i <= active.length; i++) {
    const on = i < active.length && active[i];
    if (on) { if (start < 0) start = i; gap = 0; }
    else if (start >= 0) { gap += hopS; if (gap > 0.12 || i === active.length) { const end = (i - Math.round(gap / hopS) + 1) * hopS; const s = start * hopS; if (end - s >= 0.06) segs.push({ start: s, end, dur: end - s }); start = -1; } }
  }
  return segs;
}
export function segmentVoiced(data, sr) {
  const hop = Math.floor(sr * 0.02), act = [];
  let peak = 0; for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  for (let s = 0; s < data.length; s += hop) { let e = 0; for (let i = s; i < Math.min(s + hop, data.length); i++) e = Math.max(e, Math.abs(data[i])); act.push(e > peak * 0.25); }
  return segmentActive(act, hop / sr);
}

// Purr: a 20-30 Hz pulse train in the amplitude of the low-mid band. Band-pass 40-700 Hz (one-pole HP and LP), take the log RMS
// envelope at ~440 Hz, remove its 150 ms moving mean (so syllables, meows and breathing cannot count), FFT it, and compare the
// biggest peak in 20-35 Hz with the median of 5-80 Hz. peakDb = how far the peak stands above that floor; frac = the peak's
// share of all 3-80 Hz modulation energy. Speech, music and machines stay under about 12 dB; real purrs sit at 14-25 dB.
export function purrBand(data, sr, lo = 40, hi = 700) {
  const none = { hz: 0, peakDb: 0, frac: 0 };
  const band = new Float32Array(data.length), aL = Math.exp((-2 * Math.PI * hi) / sr), aH = Math.exp((-2 * Math.PI * lo) / sr);
  let lp = 0, px = 0, py = 0;
  for (let i = 0; i < data.length; i++) { lp = aL * lp + (1 - aL) * data[i]; py = aH * (py + lp - px); px = lp; band[i] = py; }
  const hop = Math.max(1, Math.round(sr / 440)), env = [];
  for (let s = 0; s + hop <= band.length; s += hop) { let e = 0; for (let i = s; i < s + hop; i++) e += band[i] * band[i]; env.push(Math.log(Math.sqrt(e / hop) + 1e-5)); }
  const es = sr / hop; if (env.length < es) return none;
  let n = 1024; while (n < env.length) n <<= 1; n = Math.min(n, 16384);
  const L = Math.min(env.length, n), re = new Float32Array(n), im = new Float32Array(n), w = Math.round(es * 0.15);
  for (let i = 0; i < L; i++) { let s = 0, c = 0; for (let k = Math.max(0, i - w); k <= Math.min(L - 1, i + w); k++) { s += env[k]; c++; } re[i] = (env[i] - s / c) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (L - 1))); }
  fftInPlace(re, im);
  const hz = es / n, P = new Float32Array(n / 2); for (let k = 0; k < n / 2; k++) P[k] = re[k] * re[k] + im[k] * im[k];
  let best = 0, bk = 0; for (let k = Math.ceil(20 / hz); k <= Math.floor(35 / hz); k++) if (P[k] > best) { best = P[k]; bk = k; }
  const ref = []; for (let k = Math.ceil(5 / hz); k <= Math.floor(80 / hz); k++) ref.push(P[k]);
  ref.sort((x, y) => x - y); const floor = ref[ref.length >> 1] + 1e-12;
  let tot = 0; for (let k = Math.ceil(3 / hz); k <= Math.floor(80 / hz); k++) tot += P[k];
  let bandE = 0; for (let k = Math.max(1, bk - Math.round(3 / hz)); k <= bk + Math.round(3 / hz); k++) bandE += P[k];
  return { hz: bk * hz, peakDb: 10 * Math.log10(best / floor), frac: tot > 0 ? bandE / tot : 0 };
}

export function analyzeBuffer(audioBuffer) {
  const raw = toMono(audioBuffer);
  let peak = 0;
  for (let i = 0; i < raw.length; i++) peak = Math.max(peak, Math.abs(raw[i]));
  if (peak < 0.02) throw new Error('too quiet');
  const { data, sr } = decimate(raw, audioBuffer.sampleRate);
  if (data.length < FRAME * 2) throw new Error('too short');
  const dur = audioBuffer.duration, hopS = HOP / sr;
  const rms = [], flat = [], cent = [], zc = [], low = [], hi = [], f0 = [], clar = [];
  for (let s = 0; s + FRAME <= data.length; s += HOP) {
    const fr = data.subarray(s, s + FRAME);
    rms.push(rmsOf(fr));
  }
  const floor = pct(rms, 0.1), pk = Math.max(...rms), thr = Math.min(Math.max(floor * 2.5, pk * 0.1), pk * 0.5);
  const active = rms.map((r) => r > thr);
  const idx = []; for (let i = 0; i < active.length; i++) if (active[i]) idx.push(i);
  for (const i of idx) {
    const fr = data.subarray(i * HOP, i * HOP + FRAME), mag = magSpectrum(fr), band = mag.subarray(3, Math.floor(FRAME / 2 * 0.9));
    flat.push(spectralFlatness(band)); cent.push(spectralCentroid(mag, sr)); zc.push(zcr(fr));
    let lo = 0, hh = 0, all = 0; const kLo = Math.floor(500 / (sr / FRAME)), kHi = Math.floor(2000 / (sr / FRAME));
    for (let k = 1; k < mag.length; k++) { const p = mag[k] * mag[k]; all += p; if (k <= kLo) lo += p; if (k >= kHi) hh += p; }
    low.push(all > 0 ? lo / all : 0); hi.push(all > 0 ? hh / all : 0);
    const y = yin(fr, sr, { detail: true }); f0.push(y.f0); clar.push(y.clarity);
  }
  const segs = segmentActive(active, hopS);
  const voiced = segs.reduce((a, s) => a + s.dur, 0), calls = Math.max(1, segs.length);
  const gaps = []; for (let i = 1; i < segs.length; i++) gaps.push(segs[i].start - segs[i - 1].end);
  const periodic = f0.filter((v, i) => v > 0 && clar[i] > 0.6), pitched = f0.filter((v) => v > 0);
  const f0s = periodic.length >= 3 ? periodic : pitched;
  const f0Med = f0s.length ? median(f0s) : 0, f0Min = f0s.length ? pct(f0s, 0.05) : 0, f0Max = f0s.length ? pct(f0s, 0.95) : 0;
  const f0RangeSt = f0Min > 0 && f0Max > 0 ? 12 * Math.log2(f0Max / f0Min) : 0;
  let slope = 0, shape = 'flat';
  if (f0s.length >= 3) {
    const ys = f0s.map(toSemitones), m = ys.length; let sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (let i = 0; i < m; i++) { sx += i; sy += ys[i]; sxx += i * i; sxy += i * ys[i]; }
    const den = m * sxx - sx * sx; slope = den !== 0 ? ((m * sxy - sx * sy) / den) / hopS : 0;
    if (Math.abs(slope) < 0.5) shape = 'flat'; else if (slope > 0) shape = ys[m - 1] > ys[0] + 1 ? 'rising' : 'arch'; else shape = ys[m - 1] < ys[0] - 1 ? 'falling' : 'arch';
  }
  const pm = purrBand(data, sr);
  const rmsDb = 20 * Math.log10(mean(idx.map((i) => rms[i])) + 1e-9);
  const lowShare = median(low), periodicShare = idx.length ? periodic.length / idx.length : 0;
  const act = idx.map((i) => rms[i]), rmsMean = mean(act), rmsCv = rmsMean > 0 ? Math.sqrt(mean(act.map((v) => (v - rmsMean) ** 2))) / rmsMean : 0;
  const purr = (voiced >= 0.8 || (pm.peakDb >= 17 && periodicShare <= 0.1)) && pm.hz >= 21 && pm.hz <= 30 && ((pm.peakDb >= 14 && pm.frac >= 0.15) || (pm.peakDb >= 11.5 && lowShare >= 0.95));
  return {
    calls, voiced, voicedShare: dur > 0 ? voiced / dur : 0, meanCallS: voiced / calls, maxCallS: segs.reduce((a, s) => Math.max(a, s.dur), 0), gapS: mean(gaps),
    rmsDb, peak, peakDb: 20 * Math.log10(peak + 1e-9), crestDb: 20 * Math.log10(peak + 1e-9) - rmsDb,
    f0Med, f0Min, f0Max, f0RangeSt, slopeStPerSec: slope, shape, periodicShare,
    centroidHz: median(cent), flatness: median(flat), zcr: mean(zc), lowShare,
    hiShare: median(hi), rmsCv, clarityMed: median(idx.map((_, j) => clar[j])),
    purrHz: pm.hz, purrPeakDb: pm.peakDb, purrFrac: pm.frac, purr, duration: dur
  };
}
export function analyzeAudioBuffer(audioBuffer) { return analyzeBuffer(audioBuffer); }
// For tests and the eval harness: a Float32Array plus its sample rate.
export function analyzeSamples(data, sr) {
  return analyzeBuffer({ numberOfChannels: 1, length: data.length, sampleRate: sr, duration: data.length / sr, getChannelData: () => data });
}

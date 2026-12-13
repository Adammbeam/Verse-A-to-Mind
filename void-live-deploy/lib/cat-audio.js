// cat-audio.js — feature extraction for Verse Cat Translator. Pure (no DOM).
// YIN pitch per frame, RMS, spectral centroid/flatness, ZCR, purr modulation, segmentation.

function hann(N) {
  const w = new Float32Array(N);
  for (let i = 0; i < N; i++) w[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (N - 1)));
  return w;
}

function rmsOf(buf) {
  let s = 0;
  for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
  return Math.sqrt(s / buf.length);
}

function toMono(audioBuffer) {
  if (audioBuffer.numberOfChannels === 1) return audioBuffer.getChannelData(0);
  const n = audioBuffer.length;
  const out = new Float32Array(n);
  for (let c = 0; c < audioBuffer.numberOfChannels; c++) {
    const ch = audioBuffer.getChannelData(c);
    for (let i = 0; i < n; i++) out[i] += ch[i];
  }
  for (let i = 0; i < n; i++) out[i] /= audioBuffer.numberOfChannels;
  return out;
}

// YIN on a single frame (Float32Array). Returns f0 in Hz or 0 if unvoiced.
export function yin(frame, sr, { threshold = 0.12, fMin = 80, fMax = 1500 } = {}) {
  const N = frame.length;
  const tauMin = Math.floor(sr / fMax);
  const tauMax = Math.min(Math.floor(sr / fMin), N - 2);
  if (tauMax <= tauMin) return 0;
  const d = new Float32Array(tauMax + 1);
  for (let tau = 0; tau <= tauMax; tau++) {
    let sum = 0;
    for (let i = 0; i < N - tau; i++) {
      const diff = frame[i] - frame[i + tau];
      sum += diff * diff;
    }
    d[tau] = sum;
  }
  // cumulative mean normalized difference
  const dPrime = new Float32Array(tauMax + 1);
  dPrime[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= tauMax; tau++) {
    running += d[tau];
    dPrime[tau] = d[tau] / (running / tau);
  }
  // absolute threshold
  let tau = tauMin;
  while (tau <= tauMax) {
    if (dPrime[tau] < threshold) {
      // find local min
      while (tau + 1 <= tauMax && dPrime[tau + 1] < dPrime[tau]) tau++;
      break;
    }
    tau++;
  }
  if (tau > tauMax) {
    // global min
    let minVal = Infinity, minTau = tauMin;
    for (let t = tauMin; t <= tauMax; t++) if (dPrime[t] < minVal) { minVal = dPrime[t]; minTau = t; }
    tau = minTau;
  }
  if (tau < tauMin || tau > tauMax) return 0;
  // parabolic interpolation
  const t0 = Math.max(tauMin, tau - 1);
  const t1 = tau;
  const t2 = Math.min(tauMax, tau + 1);
  const a = dPrime[t0], b = dPrime[t1], c = dPrime[t2];
  const denom = 2 * (a - 2 * b + c);
  const shift = denom !== 0 ? (a - c) / denom : 0;
  const tauStar = t1 + shift;
  const f0 = sr / tauStar;
  if (f0 < fMin || f0 > fMax) return 0;
  if (dPrime[tau] > 0.5) return 0; // aperiodic
  return f0;
}

function fftMag(frame, N) {
  // simple DFT magnitude (N small, 1024). Use Hann window.
  const win = hann(N);
  const re = new Float32Array(N);
  const im = new Float32Array(N);
  for (let k = 0; k < N; k++) {
    let r = 0, i = 0;
    for (let n = 0; n < N; n++) {
      const w = win[n] * frame[n];
      const ang = (2 * Math.PI * k * n) / N;
      r += w * Math.cos(ang);
      i -= w * Math.sin(ang);
    }
    re[k] = r; im[k] = i;
  }
  const mag = new Float32Array(N / 2);
  for (let k = 0; k < N / 2; k++) mag[k] = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
  return mag;
}

export function spectralCentroid(mag, sr) {
  let num = 0, den = 0;
  const binHz = sr / (mag.length * 2);
  for (let k = 0; k < mag.length; k++) {
    num += (k * binHz) * mag[k];
    den += mag[k];
  }
  return den > 0 ? num / den : 0;
}

export function spectralFlatness(mag) {
  const n = mag.length;
  let logSum = 0, arith = 0, count = 0;
  for (let k = 0; k < n; k++) {
    const v = mag[k] + 1e-12;
    logSum += Math.log(v);
    arith += v;
    count++;
  }
  const geo = Math.exp(logSum / count);
  const aMean = arith / count;
  return aMean > 0 ? geo / aMean : 0;
}

export function zcr(frame) {
  let z = 0;
  for (let i = 1; i < frame.length; i++) if ((frame[i] >= 0) !== (frame[i - 1] >= 0)) z++;
  return z / frame.length;
}

// Segment voiced regions.
export function segmentVoiced(data, sr) {
  const win = Math.floor(sr * 0.02);
  let peak = 0;
  for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  const floor = peak * 0.25;
  const noiseFloor = 0; // simplified
  const thresh = Math.max(floor, noiseFloor * 3);
  const segs = [];
  let inCall = false, start = 0, gap = 0, gapStart = 0;
  for (let s = 0; s < data.length; s += win) {
    let e = 0;
    for (let i = s; i < Math.min(s + win, data.length); i++) e = Math.max(e, Math.abs(data[i]));
    const voiced = e > thresh;
    const t = s / sr;
    if (voiced) {
      if (!inCall) { if (gap > 0.12 && segs.length) { /* split */ } start = t; inCall = true; }
      gap = 0;
    } else {
      gap += win / sr;
      if (inCall && gap > 0.12) {
        const end = t;
        if (end - start >= 0.06) segs.push({ start, end, dur: end - start });
        inCall = false;
      }
    }
  }
  if (inCall) {
    const end = data.length / sr;
    if (end - start >= 0.06) segs.push({ start, end, dur: end - start });
  }
  return segs;
}

function toSemitones(f0) { return 12 * Math.log2(f0 / 440); }

export function analyzeBuffer(audioBuffer) {
  const data = toMono(audioBuffer);
  const sr = audioBuffer.sampleRate;
  const dur = audioBuffer.duration;
  let peak = 0;
  for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  if (peak < 0.02) throw new Error('too quiet');

  const segs = segmentVoiced(data, sr);
  const voiced = segs.reduce((a, s) => a + s.dur, 0);
  const calls = Math.max(1, segs.length);
  const meanCallS = voiced / calls;
  const gaps = [];
  for (let i = 1; i < segs.length; i++) gaps.push(segs[i].start - segs[i - 1].end);
  const gapS = gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 0;

  // RMS over voiced frames
  const frameSize = Math.floor(sr * 0.04);
  const hop = Math.floor(sr * 0.01);
  const f0s = [];
  const centroids = [];
  const flatnesses = [];
  const zcrs = [];
  const rmsDbFrames = [];
  let rmsSum = 0, rmsN = 0;
  for (let s = 0; s + frameSize <= data.length; s += hop) {
    const frame = data.subarray(s, s + frameSize);
    const r = rmsOf(frame);
    const rDb = 20 * Math.log10(r + 1e-9);
    // only voiced frames (above threshold)
    if (r < peak * 0.25 * 0.5) continue;
    rmsDbFrames.push(rDb);
    rmsSum += r; rmsN++;
    const f0 = yin(frame, sr);
    if (f0 > 0) f0s.push(f0);
    const mag = fftMag(frame, frameSize);
    centroids.push(spectralCentroid(mag, sr));
    flatnesses.push(spectralFlatness(mag));
    zcrs.push(zcr(frame));
  }
  const rmsDb = rmsN > 0 ? 20 * Math.log10(rmsSum / rmsN + 1e-9) : -Infinity;
  const peakDb = 20 * Math.log10(peak + 1e-9);

  // loudness trend
  let loudTrend = 'flat';
  if (rmsDbFrames.length >= 3) {
    const first = rmsDbFrames.slice(0, Math.floor(rmsDbFrames.length / 3)).reduce((a, b) => a + b, 0) / Math.floor(rmsDbFrames.length / 3);
    const last = rmsDbFrames.slice(-Math.floor(rmsDbFrames.length / 3)).reduce((a, b) => a + b, 0) / Math.floor(rmsDbFrames.length / 3);
    if (last - first > 2) loudTrend = 'rising';
    else if (first - last > 2) loudTrend = 'falling';
  }

  const f0Med = f0s.length ? median(f0s) : 0;
  const f0Min = f0s.length ? Math.min(...f0s) : 0;
  const f0Max = f0s.length ? Math.max(...f0s) : 0;
  const f0RangeSt = f0Min > 0 && f0Max > 0 ? 12 * Math.log2(f0Max / f0Min) : 0;

  // contour slope
  let slope = 0, shape = 'flat';
  if (f0s.length >= 3) {
    // linear fit over f0s (in semitones) vs frame index
    const ys = f0s.map(toSemitones);
    const n = ys.length;
    let sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (let i = 0; i < n; i++) { sx += i; sy += ys[i]; sxx += i * i; sxy += i * ys[i]; }
    const denom = n * sxx - sx * sx;
    slope = denom !== 0 ? (n * sxy - sx * sy) / denom : 0;
    // frames per second for slope: hop 10ms => 100 fps, but f0s only voiced; approximate
    slope = slope * 100;
    if (Math.abs(slope) < 0.5) shape = 'flat';
    else if (slope > 0) shape = ys[ys.length - 1] > ys[0] + 1 ? 'rising' : 'arch';
    else shape = ys[ys.length - 1] < ys[0] - 1 ? 'falling' : 'arch';
  }

  const centroidHz = centroids.length ? centroids.reduce((a, b) => a + b, 0) / centroids.length : 0;
  const flatness = flatnesses.length ? flatnesses.reduce((a, b) => a + b, 0) / flatnesses.length : 0;
  const zcrAvg = zcrs.length ? zcrs.reduce((a, b) => a + b, 0) / zcrs.length : 0;

  // purr: amplitude modulation 20-35 Hz. Use a finer 5ms envelope.
  let purrHz = 0, purrStrength = 0;
  const envHop = Math.floor(sr * 0.005);
  const envFrames = [];
  for (let s = 0; s + envHop <= data.length; s += envHop) {
    const frame = data.subarray(s, s + envHop);
    envFrames.push(rmsOf(frame));
  }
  if (envFrames.length > 20) {
    const srEnv = 1 / 0.005; // 200 fps
    let bestCorr = 0, bestLag = 0;
    const minLag = Math.floor(srEnv / 35);
    const maxLag = Math.floor(srEnv / 20);
    // normalize
    const mean = envFrames.reduce((a,b)=>a+b,0)/envFrames.length;
    const norm = envFrames.map(v => v - mean);
    for (let lag = minLag; lag <= maxLag && lag < norm.length; lag++) {
      let corr = 0, n = 0, denomA=0, denomB=0;
      for (let i = 0; i + lag < norm.length; i++) {
        corr += norm[i]*norm[i+lag];
        denomA += norm[i]*norm[i];
        denomB += norm[i+lag]*norm[i+lag];
        n++;
      }
      const denom = Math.sqrt(denomA*denomB);
      const r = denom > 0 ? corr/denom : 0;
      if (r > bestCorr) { bestCorr = r; bestLag = lag; }
    }
    if (bestLag > 0) {
      purrHz = srEnv / bestLag;
      purrStrength = bestCorr;
    }
  }
  const purrDetected = purrStrength > 0.5 && voiced > 0.5 && purrHz >= 18 && purrHz <= 38;

  return {
    calls, voiced, meanCallS, gapS, rmsDb, peakDb, loudTrend,
    f0Med, f0Min, f0Max, f0RangeSt, slopeStPerSec: slope, shape,
    centroidHz, flatness, zcr: zcrAvg,
    purrHz, purrStrength, purr: purrDetected,
    duration: dur
  };
}

export function analyzeAudioBuffer(audioBuffer) {
  return analyzeBuffer(audioBuffer);
}

function median(arr) {
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// For tests without AudioBuffer: accept a Float32Array + sampleRate
export function analyzeSamples(data, sr) {
  const fakeBuf = { numberOfChannels: 1, length: data.length, sampleRate: sr, duration: data.length / sr, getChannelData: () => data };
  return analyzeBuffer(fakeBuf);
}

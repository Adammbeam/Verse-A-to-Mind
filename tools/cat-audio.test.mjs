import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeSamples, yin, spectralCentroid, spectralFlatness, zcr } from '../void-live-deploy/lib/cat-audio.js';

function sine(freq, dur, sr = 44100) {
  const n = Math.floor(sr * dur);
  const d = new Float32Array(n);
  for (let i = 0; i < n; i++) d[i] = 0.5 * Math.sin(2 * Math.PI * freq * i / sr);
  return { data: d, sr };
}

test('sine 440 Hz -> f0 ~440', () => {
  const { data, sr } = sine(440, 1.0);
  const f = analyzeSamples(data, sr);
  assert.ok(Math.abs(f.f0Med - 440) < 5, 'f0Med=' + f.f0Med);
});

test('sine sweep 300->700 rising shape', () => {
  const sr = 44100, dur = 1.0, n = Math.floor(sr * dur);
  const d = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const freq = 300 + 400 * t;
    d[i] = 0.5 * Math.sin(2 * Math.PI * (300 * t + 200 * t * t));
  }
  const f = analyzeSamples(d, sr);
  assert.equal(f.shape, 'rising');
});

test('white noise -> high flatness', () => {
  const sr = 44100, n = sr;
  const d = new Float32Array(n);
  let seed = 1;
  for (let i = 0; i < n; i++) { seed = (seed * 9301 + 49297) % 233280; d[i] = (seed / 233280 - 0.5) * 0.5; }
  const f = analyzeSamples(d, sr);
  assert.ok(f.flatness > 0.3, 'flatness=' + f.flatness);
});

test('3 tone bursts -> calls=3', () => {
  const sr = 44100;
  const d = new Float32Array(sr * 2);
  const bursts = [[0, 0.3], [0.7, 0.3], [1.4, 0.3]];
  for (const [start, len] of bursts) {
    for (let i = 0; i < len * sr; i++) {
      d[Math.floor(start * sr) + i] = 0.5 * Math.sin(2 * Math.PI * 500 * (start + i / sr));
    }
  }
  const f = analyzeSamples(d, sr);
  assert.equal(f.calls, 3);
});

test('AM tone at 26 Hz -> purr detected', () => {
  const sr = 44100, dur = 1.5, n = Math.floor(sr * dur);
  const d = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const env = 0.5 + 0.5 * Math.sin(2 * Math.PI * 26 * t);
    d[i] = env * 0.5 * Math.sin(2 * Math.PI * 200 * t);
  }
  const f = analyzeSamples(d, sr);
  assert.equal(f.purr, true);
});

test('silence -> throws too quiet', () => {
  const d = new Float32Array(44100);
  assert.throws(() => analyzeSamples(d, 44100), /too quiet/);
});

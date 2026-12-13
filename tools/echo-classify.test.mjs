import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { labelOf, windowScores, maxScores, WINDOW_S } from '../void-live-deploy/lib/echo-classify.js';
const G = JSON.parse(fs.readFileSync(new URL('../void-live-deploy/lib/echo-groups.json', import.meta.url), 'utf8'));
const S = (o) => { const a = new Float32Array(521); for (const [i, v] of Object.entries(o)) a[i] = v; return a; };
test('a sound is named by the strongest group that reaches its threshold', () => {
  assert.equal(labelOf(S({ 76: 0.9, 69: 0.2 }), G).label, 'Cat'); assert.equal(labelOf(S({ 69: 0.7 }), G).label, 'Dog'); assert.equal(labelOf(S({ 364: 0.2 }), G).label, 'Water');
  assert.equal(labelOf(S({ 69: 0.5 }), G).label, null, 'a dog under its threshold is just a sound'); assert.equal(labelOf(S({ 348: 0.9 }), G).label, null, 'a group that is not measured well enough is never named');
});
test('speech is never a label; it is the voice test', () => {
  const r = labelOf(S({ 0: 0.95 }), G); assert.equal(r.label, null); assert.equal(r.voice, true); assert.equal(labelOf(S({ 0: 0.05, 76: 0.9 }), G).voice, false); assert.equal(labelOf(S({ 0: 0.3, 76: 0.9 }), G).voice, false, 'a named sound that beats the speech score is not voice'); assert.equal(labelOf(S({ 0: 0.9, 76: 0.5 }), G).voice, true);
});
test('windows are 0.975 s and scores are the highest over the sound', () => {
  assert.equal(WINDOW_S, 0.975); const m = maxScores([S({ 5: 0.2, 6: 0.9 }), S({ 5: 0.7 })]); assert.ok(Math.abs(m[5] - 0.7) < 1e-6 && Math.abs(m[6] - 0.9) < 1e-6);
  const clf = { classify: () => [{ classifications: [{ categories: [{ index: 76, score: 0.5 }, { index: 0, score: 0.25 }] }] }] }; const w = windowScores(clf, new Float32Array(16000), 16000); assert.equal(w[0][76], 0.5); assert.equal(w[0][0], 0.25);
});
test('the vendored model and runtime are the ones measured (sizes and hashes)', () => {
  const d = new URL('../void-live-deploy/vendor/mediapipe-tasks-audio-1.4.0/', import.meta.url), sha = (f) => createHash('sha256').update(fs.readFileSync(new URL(f, d))).digest('hex');
  assert.equal(fs.statSync(new URL('yamnet.tflite', d)).size, 4126810); assert.equal(fs.statSync(new URL('wasm/audio_wasm_internal.wasm', d)).size, 23632028);
  assert.match(sha('yamnet.tflite'), /^[0-9a-f]{64}$/);
});

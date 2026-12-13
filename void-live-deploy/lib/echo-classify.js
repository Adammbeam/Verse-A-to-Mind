// lib/echo-classify.js: what is that sound? YAMNet (521 sound classes, Apache-2.0) run on the device by MediaPipe's audio classifier, both served from /vendor/mediapipe-tasks-audio-1.4.0/
// (nothing is fetched from another site). A sound is named only when its group's score reaches the threshold measured in lib/echo-groups.json (tools/echo-eval.mjs measures them);
// otherwise it is just a sound. Speech is never named: it is the voice test. A sound that reaches voiceScrub is kept out of what is shared, unless it is named and scores higher than the speech (a cat that also sounds a little like talking).
import { resample } from './echo-room.js';
export const BASE = '/vendor/mediapipe-tasks-audio-1.4.0';
export const WINDOW_S = 15600 / 16000; // the classifier looks at 0.975 s at a time, back to back

/** scores: the highest score of each of the 521 classes over the sound (array or Float32Array); G: lib/echo-groups.json -> { label, group, score, voice, speech } */
export function labelOf(scores, G) {
  const top = (g) => G.groups[g].reduce((m, i) => Math.max(m, scores[i] || 0), 0);
  let group = null, score = 0;
  for (const g of Object.keys(G.thresholds)) { const s = top(g); if (s > score || group === null) { group = g; score = s; } }
  const named = group !== null && score >= G.thresholds[group], speech = scores[0] || 0;
  return { group: named ? group : null, label: named ? G.names[group] : null, score: Math.round(score * 1e4) / 1e4, speech: Math.round(speech * 1e4) / 1e4, voice: speech >= G.voiceScrub && !(named && score > speech) };
}
let loading = null;
/** the classifier, made once; rejects when the files cannot be loaded (the caller says so: never silent) */
export function loadClassifier(base = BASE) {
  if (!loading) loading = (async () => {
    const { AudioClassifier, FilesetResolver } = await import(base + '/audio_bundle.mjs');
    return AudioClassifier.createFromOptions(await FilesetResolver.forAudioTasks(base + '/wasm'), { baseOptions: { modelAssetPath: base + '/yamnet.tflite' }, maxResults: -1, scoreThreshold: 0 });
  })().catch((e) => { loading = null; throw e; });
  return loading;
}
/** the scores of every 0.975 s window of x: an array of arrays of 521 */
export function windowScores(clf, x, rate) {
  const out = []; for (const r of clf.classify(resample(x, rate, 16000), 16000)) { const a = new Float32Array(521); for (const c of r.classifications[0].categories) a[c.index] = c.score; out.push(a); }
  return out;
}
/** the highest score of each class over all windows */
export function maxScores(windows) { const m = new Float32Array(521); for (const w of windows) for (let i = 0; i < 521; i++) if (w[i] > m[i]) m[i] = w[i]; return m; }
export async function groupsOf(base = '') { const r = await fetch(base + '/lib/echo-groups.json'); if (!r.ok) throw new Error('groups'); return r.json(); }

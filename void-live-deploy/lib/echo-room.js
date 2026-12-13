// lib/echo-room.js: a take becomes a room. Pure (no DOM, no Web Audio). Order: resample, seedOf, buildRoom, objectsOf, errorText.
import { segmentEvents } from './audio-segment.js';
import { buildBed, EchoError } from './echo-dsp.js';

/** linear resample of a mono Float32Array; the same array back when the rates match */
export function resample(x, from, to) {
  if (from === to) return x;
  const n = Math.floor(x.length * to / from), o = new Float32Array(n), k = from / to;
  for (let i = 0; i < n; i++) { const p = i * k, a = Math.floor(p), f = p - a; o[i] = x[a] * (1 - f) + (x[Math.min(a + 1, x.length - 1)]) * f; }
  return o;
}
/** a seed from the sound itself (32 samples spread over the take), so the same take always sounds the same */
export function seedOf(x) {
  let h = 2166136261; const step = Math.max(1, Math.floor(x.length / 32));
  for (let i = 0; i < x.length; i += step) h = Math.imul(h ^ Math.round(x[i] * 32767), 16777619) >>> 0;
  return h >>> 0;
}
/** the sounds that stand out, in the order they happened, at most 8 (the loudest): { t0, t1, peak, clip } where clip is the sound with 0.1 s before and 0.25 s after */
export function objectsOf(x, rate, events) {
  return events.map((e) => { let p = 0; for (let i = Math.round(e.t0 * rate); i < Math.min(x.length, Math.round(e.t1 * rate)); i++) p = Math.max(p, Math.abs(x[i])); return { t0: e.t0, t1: e.t1, peak: Math.round(p * 1000) / 1000, clip: x.slice(Math.max(0, Math.round((e.t0 - 0.1) * rate)), Math.min(x.length, Math.round((e.t1 + 0.25) * rate))) }; })
    .sort((a, b) => b.peak - a.peak).slice(0, 8).sort((a, b) => a.t0 - b.t0);
}
/** x: the take at rate, hour: the hour the take was made (0..23.99) -> { rate, seconds, bed, spans, objects, seed, hour }; throws EchoError('short' | 'busy') */
export function buildRoom(x, rate, hour = 12) {
  const events = segmentEvents(x, rate), { bed, spans, seconds } = buildBed(x, rate, events);
  return { rate, seconds, bed, spans, objects: objectsOf(x, rate, events), seed: seedOf(x), hour };
}
export const ERRORS = {
  unsupported: 'This browser cannot record sound.', blocked: 'Mic blocked.', nomic: 'No microphone found.', failed: 'Recording failed.',
  short: 'Too short: record at least 4 seconds.', busy: 'Too busy: one loud sound fills the take. Record a calmer moment.',
};
export const errorText = (e) => ERRORS[e && e.code] || ERRORS.failed;
export { EchoError };

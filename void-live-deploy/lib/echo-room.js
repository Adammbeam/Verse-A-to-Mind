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
/** a sound with 0.1 s before and 0.25 s after */
export const clipOf = (x, rate, e) => x.slice(Math.max(0, Math.round((e.t0 - 0.1) * rate)), Math.min(x.length, Math.round((e.t1 + 0.25) * rate)));
/** the sounds that stand out, in the order they happened, at most 8 (the loudest): { t0, t1, peak, clip } where clip is the sound with 0.1 s before and 0.25 s after */
export function objectsOf(x, rate, events) {
  return events.map((e) => { let p = 0; for (let i = Math.round(e.t0 * rate); i < Math.min(x.length, Math.round(e.t1 * rate)); i++) p = Math.max(p, Math.abs(x[i])); return { t0: e.t0, t1: e.t1, peak: Math.round(p * 1000) / 1000, clip: clipOf(x, rate, e) }; })
    .sort((a, b) => b.peak - a.peak).slice(0, 8).sort((a, b) => a.t0 - b.t0);
}
/** x: the take at rate, hour: the hour the take was made (0..23.99), voice: [[t0,t1]] seconds where someone is talking (lib/echo-classify.js)
 *  -> { rate, seconds, bed, spans, objects, seed, hour, voice, voices }. Talking is cut out of the bed and is never an object; when that leaves too little bed the bed is built with it
 *  and voices is true (the room then stays on this device). Throws EchoError('short' | 'busy'). */
export function buildRoom(x, rate, hour = 12, voice = []) {
  const events = segmentEvents(x, rate), talk = voice.map(([t0, t1]) => ({ t0, t1 })), heard = (e) => talk.some((v) => e.t0 < v.t1 && e.t1 > v.t0);
  let built, voices = false;
  try { built = buildBed(x, rate, events.concat(talk)); } catch (e) { if (e.code === 'busy' && talk.length) { built = buildBed(x, rate, events); voices = true; } else throw e; }
  return { rate, seconds: built.seconds, bed: built.bed, spans: built.spans, objects: objectsOf(x, rate, events.filter((e) => !heard(e))), seed: seedOf(x), hour, voice, voices };
}
export const ERRORS = {
  unsupported: 'This browser cannot record sound.', blocked: 'Mic blocked.', nomic: 'No microphone found.', failed: 'Recording failed.',
  short: 'Too short: record at least 4 seconds.', busy: 'Too busy: one loud sound fills the take. Record a calmer moment.', names: 'Sound naming could not load: sounds stay unnamed.', voices: 'Voices could not be removed: this room stays on this device.',
};
export const errorText = (e) => ERRORS[e && e.code] || ERRORS.failed;
export { EchoError };

// lib/echo-share.js: an Echo Room as one small file that a link can open (/echo-rooms/?s=<id>). The bed and each sound are brought down to 16 kHz and kept as 8-bit
// mu-law (about 1 byte a sample: a 59 s room is under 1 MB), with the same recipe the saved rooms use (seed, hour, where each sound stands and what it is named).
// encodeRoom/decodeRoom are pure; decodeRoom is the one door every shared file passes through, on the server before it is stored and in the page before it is played,
// so a hostile file is refused, never played. Tests: tools/echo-share.test.mjs. Route: functions/api/echo-share.js.
export const MAGIC = 'ER1', SHARE_RATE = 16000, LOW_RATE = 8000, MAX_BYTES = 2.3e6, MAX_THINGS = 64, MAX_HEADER = 24000, ID_RE = /^[a-z2-7]{10}$/, KEY_RE = /^[0-9a-f]{32}$/;
const MU = 255, LN = Math.log(1 + MU);
export const toMu = (f) => { const o = new Uint8Array(f.length); for (let i = 0; i < f.length; i++) { const v = Math.max(-1, Math.min(1, f[i])), q = Math.round(Math.log(1 + MU * Math.abs(v)) / LN * 127); o[i] = (v < 0 ? 128 : 0) | q; } return o; };
export const fromMu = (b) => { const o = new Float32Array(b.length); for (let i = 0; i < b.length; i++) { const a = (Math.pow(1 + MU, (b[i] & 127) / 127) - 1) / MU; o[i] = b[i] & 128 ? -a : a; } return o; };
/** x at `from` Hz down to `to` Hz by averaging each stretch of samples (a box filter, so nothing folds back as a whistle); the same array when it is already low enough */
export function downTo(x, from, to) {
  if (from <= to) return x; const k = from / to, n = Math.floor(x.length / k), o = new Float32Array(n);
  for (let i = 0; i < n; i++) { const a = Math.floor(i * k), b = Math.max(a + 1, Math.min(x.length, Math.floor((i + 1) * k))); let s = 0; for (let j = a; j < b; j++) s += x[j]; o[i] = s / (b - a); }
  return o;
}
const clean = (s) => (typeof s === 'string' ? s.replace(/[^A-Za-z0-9 \-]/g, '').trim().slice(0, 24) : '') || null;
const num = (v, lo, hi, d = 0) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
/** a room (the shape lib/echo-store.js unpack gives) -> Uint8Array, or null when even 8 kHz is over MAX_BYTES */
export function encodeRoom(room, rate = SHARE_RATE) {
  const r = Math.min(rate, room.rate), bed = toMu(downTo(room.bed, room.rate, r)), clips = room.things.slice(0, MAX_THINGS).map((o) => toMu(downTo(o.clip, room.rate, r)));
  const head = { v: 1, rate: r, seconds: room.seconds, seed: room.seed >>> 0, hour: room.hour, voice: room.voice, voices: !!room.voices, spans: room.spans, bed: bed.length,
    things: room.things.slice(0, MAX_THINGS).map((o, i) => ({ t0: o.t0, t1: o.t1, peak: o.peak, label: o.label || null, x: o.x, z: o.z, n: clips[i].length })) };
  const h = new TextEncoder().encode(JSON.stringify(head)), total = 7 + h.length + bed.length + clips.reduce((a, c) => a + c.length, 0);
  if (total > MAX_BYTES) return r > LOW_RATE ? encodeRoom(room, LOW_RATE) : null;
  const out = new Uint8Array(total); out.set(new TextEncoder().encode(MAGIC), 0); new DataView(out.buffer).setUint32(3, h.length); out.set(h, 7); let at = 7 + h.length; out.set(bed, at); at += bed.length;
  for (const c of clips) { out.set(c, at); at += c.length; }
  return out;
}
/** bytes -> a playable room, or null for anything that is not exactly an Echo Room file (wrong marker, lengths that do not add up, absurd numbers) */
export function decodeRoom(bytes) {
  try {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (b.length < 20 || b.length > MAX_BYTES + MAX_HEADER || new TextDecoder().decode(b.subarray(0, 3)) !== MAGIC) return null;
    const hl = new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(3); if (hl < 2 || hl > MAX_HEADER || 7 + hl > b.length) return null;
    const h = JSON.parse(new TextDecoder().decode(b.subarray(7, 7 + hl)));
    if (!h || h.v !== 1 || !Number.isInteger(h.rate) || h.rate < 4000 || h.rate > 48000 || !Number.isInteger(h.bed) || h.bed < h.rate || !Array.isArray(h.things) || h.things.length > MAX_THINGS) return null;
    let at = 7 + hl; const take = (n) => { if (!Number.isInteger(n) || n < 1 || at + n > b.length) throw new Error('length'); const s = b.subarray(at, at + n); at += n; return fromMu(s); };
    const bed = take(h.bed), things = h.things.map((o) => ({ t0: num(o.t0, 0, 120), t1: num(o.t1, 0, 120), peak: num(o.peak, 0, 1), label: clean(o.label), x: num(o.x, -30, 30), z: num(o.z, 0, 30), clip: take(o.n) }));
    if (at !== b.length) return null;
    const pairs = (a) => (Array.isArray(a) ? a.filter((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)).slice(0, 200).map((p) => [p[0], p[1]]) : []);
    return { rate: h.rate, seconds: num(h.seconds, 0, 120), seed: h.seed >>> 0, hour: num(h.hour, 0, 24, 12), voice: pairs(h.voice), voices: !!h.voices, spans: pairs(h.spans), bed, things };
  } catch (_) { return null; }
}

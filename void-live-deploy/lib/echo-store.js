// lib/echo-store.js: rooms kept on this device (IndexedDB 'echo-rooms'), asked to be kept for good (navigator.storage.persist). A room is its recipe: the bed and the sounds as 16-bit numbers
// plus where each stands and what it is named; the page rebuilds the same room from it (the bed's seed is stored, so it sounds the same). The free plan keeps 1 room, MultiVerse keeps any number.
export const FREE_ROOMS = 1;
const toPcm = (f) => { const o = new Int16Array(f.length); for (let i = 0; i < f.length; i++) o[i] = Math.max(-32768, Math.min(32767, Math.round(f[i] * 32767))); return o; };
const fromPcm = (p) => { const o = new Float32Array(p.length); for (let i = 0; i < p.length; i++) o[i] = p[i] / 32767; return o; };
export const canSave = (count, paid) => !!paid || count < FREE_ROOMS;
/** a room as plain storable data */
export function pack(room, id, now = Date.now()) {
  return { id, v: 1, saved: now, rate: room.rate, seconds: room.seconds, seed: room.seed, hour: room.hour, voice: room.voice, voices: room.voices, spans: room.spans, bed: toPcm(room.bed),
    things: room.things.map((o) => ({ t0: o.t0, t1: o.t1, peak: o.peak, label: o.label || null, x: o.x, z: o.z, clip: toPcm(o.clip) })) };
}
export function unpack(rec) {
  return { rate: rec.rate, seconds: rec.seconds, seed: rec.seed, hour: rec.hour, voice: rec.voice, voices: rec.voices, spans: rec.spans, bed: fromPcm(rec.bed),
    things: rec.things.map((o) => ({ t0: o.t0, t1: o.t1, peak: o.peak, label: o.label, x: o.x, z: o.z, clip: fromPcm(o.clip) })) };
}
const open = () => new Promise((res, rej) => { const q = indexedDB.open('echo-rooms', 1); q.onupgradeneeded = () => q.result.createObjectStore('rooms', { keyPath: 'id' }); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
const run = async (mode, f) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction('rooms', mode), r = f(t.objectStore('rooms')); t.oncomplete = () => { db.close(); res(r.result); }; t.onerror = t.onabort = () => { db.close(); rej(t.error); }; }); };
export const listRooms = async () => (await run('readonly', (s) => s.getAll())).map((r) => ({ id: r.id, saved: r.saved, seconds: r.seconds, count: r.things.length, names: r.things.map((o) => o.label).filter(Boolean) })).sort((a, b) => b.saved - a.saved);
export const loadRoom = async (id) => { const r = await run('readonly', (s) => s.get(id)); if (!r) throw new Error('missing'); return unpack(r); };
export const saveRoom = (room, id = 'r' + Date.now().toString(36)) => run('readwrite', (s) => s.put(pack(room, id))).then(() => id);
export const deleteRoom = (id) => run('readwrite', (s) => s.delete(id));
/** asks the browser to keep the rooms for good; true when it will */
export const keepForGood = async () => { try { return !!(navigator.storage && navigator.storage.persist && await navigator.storage.persist()); } catch (_) { return false; } };
/** is this browser signed in to a paid Verse? Any failure is 'no': it never counts as paid by accident */
export async function isPaid() {
  try {
    const rec = JSON.parse(localStorage.getItem('a2m.void.me.v1') || 'null'); /* void-review: ok (inside try/catch) */ if (!rec || !rec.token) return false;
    const r = await fetch('/api/passkey', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + rec.token }, body: JSON.stringify({ step: 'tier' }), cache: 'no-store' });
    return r.ok && (await r.json()).tier === 'paid';
  } catch (_) { return false; }
}

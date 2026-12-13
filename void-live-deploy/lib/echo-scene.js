// lib/echo-scene.js: where the sounds of a room stand and where you stand. Pure geometry, no DOM: the page draws from it and the panner nodes read it.
// The room is 6 m wide and 4 m deep, seen from its front edge: x runs left to right (metres from the middle), z runs away from you (0..4 metres).
import { mulberry32 } from './echo-dsp.js';
export const ROOM = Object.freeze({ w: 6, d: 4, floorTop: 0.55 }); // floorTop: the floor starts this far down the picture (0..1)

/** n spots for the sounds, the same for the same seed, kept 0.9 m apart where there is room for it */
export function place(seed, n) {
  const r = mulberry32((seed ^ 0x51ed270b) >>> 0), out = [];
  for (let i = 0; i < n; i++) {
    let best = null, bestGap = -1;
    for (let k = 0; k < 12; k++) {
      const p = { x: Math.round((r() * 2 - 1) * ROOM.w * 0.42 * 100) / 100, z: Math.round((0.7 + r() * (ROOM.d - 1.1)) * 100) / 100 };
      const gap = out.length ? Math.min(...out.map((q) => Math.hypot(p.x - q.x, p.z - q.z))) : 99;
      if (gap > bestGap) { best = p; bestGap = gap; } if (gap >= 0.9) break;
    }
    out.push(best);
  }
  return out;
}
/** a spot in the room -> a pixel in a picture W wide and H high */
export function toPixel(p, W, H) { return { x: (p.x / ROOM.w + 0.5) * W, y: H * (ROOM.floorTop + (1 - ROOM.floorTop) * 0.92 * (p.z / ROOM.d)) }; }
/** a pixel -> a spot in the room, kept inside it */
export function fromPixel(px, py, W, H) {
  const x = (px / W - 0.5) * ROOM.w, z = ((py / H - ROOM.floorTop) / ((1 - ROOM.floorTop) * 0.92)) * ROOM.d;
  return { x: Math.max(-ROOM.w / 2, Math.min(ROOM.w / 2, Math.round(x * 100) / 100)), z: Math.max(0, Math.min(ROOM.d, Math.round(z * 100) / 100)) };
}
/** the index of the spot nearest a pixel, if it is within r pixels; else -1 */
export function nearest(spots, px, py, W, H, r = 30) {
  let bi = -1, bd = r;
  spots.forEach((p, i) => { const q = toPixel(p, W, H), d = Math.hypot(q.x - px, q.y - py); if (d <= bd) { bd = d; bi = i; } });
  return bi;
}
/** one step of walking (dx, dz in metres), kept inside the room */
export function walk(p, dx, dz) { return { x: Math.max(-ROOM.w / 2, Math.min(ROOM.w / 2, Math.round((p.x + dx) * 100) / 100)), z: Math.max(0, Math.min(ROOM.d, Math.round((p.z + dz) * 100) / 100)) }; }

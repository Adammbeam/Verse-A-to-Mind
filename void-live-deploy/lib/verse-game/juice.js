// Verse juice helper (all-ages kit): hit-stop, decaying shake and small particles, all off or softened when reduced motion is on.
// Reduced motion follows the device setting unless the player flips it: setReducedMotion(true|false). Pure logic; draw() needs a 2D context.
export const REDUCED_KEY = 'a2m.verse.reducedmotion.v1';
export function reducedMotion() {
  try { const v = localStorage.getItem(REDUCED_KEY); if (v === '1') return true; if (v === '0') return false; } catch (_) {}
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
export function setReducedMotion(on) { try { localStorage.setItem(REDUCED_KEY, on ? '1' : '0'); } catch (_) {} }
/** createJuice({ reduced }) -> { hitStop, shake, emit, step, offset, draw }. Hit-stop is 2-4 frames (about 33-66 ms) and never longer than 120 ms. */
export function createJuice({ reduced = reducedMotion, rand = Math.random } = {}) {
  let stop = 0, shk = 0; const ps = [];
  return {
    hitStop(ms = 50) { if (!reduced()) stop = Math.max(stop, Math.min(ms, 120) / 1000); },
    shake(a = 0.5) { if (!reduced()) shk = Math.min(1, Math.max(shk, a)); },
    /** small directional sparks with gravity and fade: no confetti, no rainbow bursts */
    emit(x, y, n = 8, o = {}) {
      const k = reduced() ? 0.3 : 1, cols = o.colors || ['#f2c777'], dir = o.dir ?? -Math.PI / 2, spread = o.spread ?? 1.6;
      for (let i = 0; i < Math.round(n * k); i++) { const a = dir + (rand() - 0.5) * spread, v = (o.speed ?? 90) * (0.4 + rand() * 0.6); ps.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: (o.life ?? 0.45) * (0.6 + rand() * 0.6), c: cols[i % cols.length], r: o.size ?? 1.6, g: o.gravity ?? 220 }); }
    },
    /** call once per frame with the real dt; returns the dt the game should use (0 while frozen by hit-stop) */
    step(dt) {
      shk = Math.max(0, shk - dt * 4);
      for (let i = ps.length - 1; i >= 0; i--) { const p = ps[i]; p.age += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.age >= p.life) ps.splice(i, 1); }
      if (stop > 0) { stop = Math.max(0, stop - dt); return 0; }
      return dt;
    },
    offset() { const m = shk * shk * 5; return m > 0.05 ? { x: (rand() * 2 - 1) * m, y: (rand() * 2 - 1) * m } : { x: 0, y: 0 }; },
    draw(x) { for (const p of ps) { x.globalAlpha = Math.max(0, 1 - p.age / p.life); x.fillStyle = p.c; x.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r); } x.globalAlpha = 1; },
    get count() { return ps.length; },
  };
}

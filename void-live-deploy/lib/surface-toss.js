// Toss & settle for playable surfaces (playable surfaces #303): a thrown card/die/token flies across a felt or field
// backdrop, bounces off rails, loses speed to friction, and settles into a named zone. Pure: velocity (normalizeThrow),
// one step of flight (stepToss), settle detection (hasSettled) and the stage-thing update (settleOnSurface, which reuses
// field-surface's settleThing). The page drives the requestAnimationFrame loop and calls save()/render() on settle.
// Reuses bindDrag's velocity (vx, vy in px/ms), stepCard's single-piece motion and stepBed's collision response from
// lib/brain-grains.js; no new physics engine. Reduced motion snaps to the settled position.
import { clampToBounds, reflectOffRail, isSettled, settleThing, zoneFor, yardLineFor } from './field-surface.js';

export const GRAVITY = 0.0016; // px per ms^2, matches the existing toss in void.html
export const DEFAULT_FRICTION = 0.995; // matches tossFriction() default
export const SETTLE_SPEED = 0.3; // px/ms: below this the piece is considered at rest

/** normalize a raw throw velocity into a usable toss. Pure. */
export function normalizeThrow(vx, vy, { minSpeed = 0.1 } = {}) {
  const speed = Math.hypot(vx || 0, vy || 0);
  if (speed < minSpeed) return { vx: 0, vy: 0, speed: 0, thrown: false };
  return { vx: vx || 0, vy: vy || 0, speed, thrown: true };
}

/** one step of flight: apply friction and gravity, bounce off rails, clamp to bounds. Pure. Returns a new state. */
export function stepToss(state, dt, surface, { friction = DEFAULT_FRICTION, gravity = GRAVITY } = {}) {
  if (!state) return state;
  let { x, y, vx, vy, spin = 0 } = state;
  vx *= Math.pow(friction, dt);
  vy += gravity * dt;
  spin += vx * dt * 0.4;
  x += vx * dt;
  y += vy * dt;
  // bounce off rails
  if (surface && Array.isArray(surface.rails)) {
    for (const rail of surface.rails) {
      const dx = rail.x2 - rail.x1, dy = rail.y2 - rail.y1;
      const len2 = dx * dx + dy * dy;
      if (!len2) continue;
      // closest point on rail segment to (x, y)
      const t = Math.max(0, Math.min(1, ((x - rail.x1) * dx + (y - rail.y1) * dy) / len2));
      const cx = rail.x1 + t * dx, cy = rail.y1 + t * dy;
      const dist = Math.hypot(x - cx, y - cy);
      if (dist < 4) {
        const r = reflectOffRail(vx, vy, rail);
        vx = r.vx * 0.6; vy = r.vy * 0.6;
        x = cx + (x - cx) * 0.5; y = cy + (y - cy) * 0.5;
      }
    }
  }
  // clamp to bounds
  if (surface && surface.bounds) {
    const b = surface.bounds;
    if (x < b.x) { x = b.x; vx = Math.abs(vx) * 0.5; }
    if (x > b.x + b.w) { x = b.x + b.w; vx = -Math.abs(vx) * 0.5; }
    if (y < b.y) { y = b.y; vy = Math.abs(vy) * 0.5; }
    if (y > b.y + b.h) { y = b.y + b.h; vy = -Math.abs(vy) * 0.5; }
  }
  return { x, y, vx, vy, spin, t: (state.t || 0) + dt };
}

/** whether a toss has settled (speed below threshold and inside a zone). Pure. */
export function hasSettled(state, surface) {
  if (!state) return false;
  const speed = Math.hypot(state.vx || 0, state.vy || 0);
  if (speed > SETTLE_SPEED) return false;
  return isSettled(surface, state, state);
}

/** the stage thing after a settle, with zone fields written. Pure. */
export function settleOnSurface(surface, thing, state) {
  return settleThing(surface, thing, state);
}

/** whether a toss has left the surface (off-screen). Pure. */
export function isGone(state, surface) {
  if (!state || !surface || !surface.bounds) return false;
  const b = surface.bounds;
  const w = state.w || 40, h = state.h || 40;
  return state.x + w < b.x || state.y + h < b.y || state.x > b.x + b.w || state.y > b.y + b.h;
}

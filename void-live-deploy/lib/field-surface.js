// Playable surfaces (owner, 2026-11-30: "toss pieces onto a field or felt tabletop"): a backdrop that opts in carries a
// surface record (bounds, rails, zones) so a thrown card, die or token can bounce, settle and report where it landed.
// Pure: the record (surfaceRecord, parseSurface), bounds clamping (clampToBounds), rail reflection (reflectOffRail),
// zone lookup (zoneFor) and settle detection (isSettled). No DOM, no physics engine: the page drives motion with the
// helpers it already has (bindDrag, stepCard, stepBed). The dark starfield void stays the default: no surface loads unasked.
export const STORE_KEY = 'a2m.void.surface.v1';
export const KINDS = ['felt', 'field'];

/** a valid surface record, or null when the input is not one. Pure. */
export function surfaceRecord({ kind = '', bounds = null, rails = [], zones = {} } = {}) {
  if (!KINDS.includes(kind)) return null;
  if (!bounds || typeof bounds !== 'object') return null;
  const { x = 0, y = 0, w = 0, h = 0 } = bounds;
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
  const cleanBounds = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
  const cleanRails = (Array.isArray(rails) ? rails : []).map((r) => {
    if (!r || typeof r !== 'object') return null;
    const { x1 = 0, y1 = 0, x2 = 0, y2 = 0 } = r;
    if (![x1, y1, x2, y2].every(Number.isFinite)) return null;
    return { x1: Math.round(x1), y1: Math.round(y1), x2: Math.round(x2), y2: Math.round(y2) };
  }).filter(Boolean);
  const cleanZones = {};
  if (zones && typeof zones === 'object') {
    for (const [name, z] of Object.entries(zones)) {
      if (!name || typeof name !== 'string') continue;
      if (typeof z === 'number') { if (!Number.isFinite(z)) continue; cleanZones[name] = Math.round(z); }
      else if (z && typeof z === 'object') {
        const { x: zx = 0, y: zy = 0, w: zw = 0, h: zh = 0, r: zr } = z;
        if (![zx, zy].every(Number.isFinite)) continue;
        const zone = { x: Math.round(zx), y: Math.round(zy) };
        if (Number.isFinite(zw) && zw > 0) zone.w = Math.round(zw);
        if (Number.isFinite(zh) && zh > 0) zone.h = Math.round(zh);
        if (Number.isFinite(zr) && zr > 0) zone.r = Math.round(zr);
        cleanZones[name] = zone;
      }
    }
  }
  return { v: 1, kind, bounds: cleanBounds, rails: cleanRails, zones: cleanZones };
}

/** the kept record, or null when there is none or it is not ours. Pure. */
export function parseSurface(raw) {
  try { const j = JSON.parse(raw || 'null'); if (!j || j.v !== 1) return null; return surfaceRecord(j); } catch (_) { return null; }
}

/** clamp a point into the surface's bounds. Pure. */
export function clampToBounds(point, bounds) {
  if (!bounds || !point) return point || { x: 0, y: 0 };
  const x = Math.max(bounds.x, Math.min(bounds.x + bounds.w, point.x));
  const y = Math.max(bounds.y, Math.min(bounds.y + bounds.h, point.y));
  return { x: Math.round(x), y: Math.round(y) };
}

/** reflect a velocity vector off a rail segment. Returns { vx, vy }. Pure. */
export function reflectOffRail(vx, vy, rail) {
  if (!rail) return { vx, vy };
  const dx = rail.x2 - rail.x1, dy = rail.y2 - rail.y1;
  const len2 = dx * dx + dy * dy;
  if (!len2) return { vx, vy };
  // normal to the rail
  const nx = -dy, ny = dx;
  const dot = (vx * nx + vy * ny) / (nx * nx + ny * ny);
  return { vx: vx - 2 * dot * nx, vy: vy - 2 * dot * ny };
}

/** the name of the zone containing (x, y), or null. Pure. */
export function zoneFor(surface, point) {
  if (!surface || !surface.zones || !point) return null;
  for (const [name, z] of Object.entries(surface.zones)) {
    if (typeof z === 'number') continue; // scalar zones (yardLine) are not regions
    if (z.r) {
      const dx = point.x - z.x, dy = point.y - z.y;
      if (dx * dx + dy * dy <= z.r * z.r) return name;
    } else if (z.w && z.h) {
      if (point.x >= z.x && point.x <= z.x + z.w && point.y >= z.y && point.y <= z.y + z.h) return name;
    }
  }
  return null;
}

/** the yard-line value for a point (nearest scalar zone named yardLine), or null. Pure. */
export function yardLineFor(surface, point) {
  if (!surface || !surface.zones) return null;
  const z = surface.zones.yardLine;
  if (typeof z === 'number') return z;
  if (z && typeof z === 'object' && Number.isFinite(z.y)) return z.y;
  return null;
}

/** whether a point has settled inside a zone (not on a rail, within bounds). Pure. */
export function isSettled(surface, point, velocity = { vx: 0, vy: 0 }) {
  if (!surface || !point) return false;
  const { vx = 0, vy = 0 } = velocity;
  if (Math.abs(vx) > 0.5 || Math.abs(vy) > 0.5) return false;
  const b = surface.bounds;
  if (point.x < b.x || point.x > b.x + b.w || point.y < b.y || point.y > b.y + b.h) return false;
  return zoneFor(surface, point) !== null;
}

/** write settled zone fields onto a stage thing. Pure (returns a new object). */
export function settleThing(surface, thing, point) {
  const zone = zoneFor(surface, point);
  const yl = yardLineFor(surface, point);
  return { ...thing, x: Math.round(point.x), y: Math.round(point.y),
    base: zone || thing.base || null,
    yardLine: yl != null ? yl : thing.yardLine || null,
    roll: { x: Math.round(point.x), y: Math.round(point.y) } };
}

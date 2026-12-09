// Star registry — the wiring that makes the home star field Verse itself
// (first landing, 2026-12-03). This is the lib file the CR adds as
// void-live-deploy/lib/star-registry.js, and the registry data it loads
// is void-live-deploy/skills/universe.json (a copy of
// verse-builds/starfield-evolves/universe.json, 505 stars, built from
// the live tools.json).
//
// What was there before: seedStars() in void.html builds three layers
// of anonymous stars with Math.random() on every visit — dust (~540),
// mid (~185), fore (~30). Same sky every time in shape, different stars
// every time in fact. No star is a thing. No star is anywhere in
// particular. The field is decoration.
//
// What this does instead: every star is a real thing in Verse at its
// real vector (starfield.mjs vectorOf: a stable hash into a radius-1000
// sphere — same id, same vector, every time). The field is the site:
// 505 stars, one per tools.json entry, at their registry vectors,
// projected onto the screen. A star's layer follows its vector's
// radius, its look follows its brightness — the brightest stars are
// the proven/best ones. The drift and twinkle are derived from the
// id's hash, not Math.random(), so the same star looks the same on
// every visit and every device. Nothing here is random; nothing is
// a label, a link, or a word — the vector is the link, and a star
// reveals its card only on arrival (see starfield.mjs arrive()).
//
// The name star-registry.js is chosen because lib/universe.js already
// exists in the store (the Versus tower's measurement file) — this is
// a different thing and must not collide with it.
//
// Pure apart from loadRegistry (one fetch, injected fetchFn in tests).
// No DOM. The void.html patch calls layersOf() from seedStars() and
// falls back to the old random seeding when the registry has not
// loaded yet (first paint, or offline) — the page never breaks for
// want of the registry.

export const RADIUS = 1000;
export const REGISTRY_URL = '/skills/universe.json';

/** FNV-1a hash, same as starfield.mjs hashOf — mirrored here so this
 * lib stands alone in the store without importing the build folder. */
export function hashOf(id) {
  let h = 0x811c9dc5;
  for (let i = 0; i < String(id).length; i++) {
    h ^= String(id).charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Deterministic fractions in [0,1) from an id, for drift/twinkle/colour
 * choices that used to be Math.random(). Same id, same fractions. */
export function hashFracs(id, n = 4) {
  const h = hashOf(id);
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push(((Math.imul(h ^ (0x9e3779b9 + i * 0x85ebca6b), 0x165667b1) >>> 0) / 4294967296));
  }
  return out;
}

/**
 * Project a registry vector onto the screen: the vector's x/y are
 * -1000..1000 in the Universe, the screen is 0..W / 0..H. z is depth,
 * not position — it decides the layer, not where the star lands.
 * Rounded to 2 decimals: a screen position is an address too.
 */
export function projectStar(vector, W, H) {
  const round = (v) => Math.round(v * 100) / 100;
  return {
    x: round(((Number(vector.x) / RADIUS + 1) / 2) * Number(W)),
    y: round(((Number(vector.y) / RADIUS + 1) / 2) * Number(H)),
  };
}

/**
 * Which layer a star draws in, from its vector's radius — the same
 * three layers seedStars() already draws, with the same look:
 *  - fore: the 30 nearest stars (smallest radius) — the big warm
 *    gold/cyan stars with halos, the ones you notice first.
 *  - mid: the rest of radius < 850 — cool blue-white field stars.
 *  - dust: radius >= 850 — distant micro-dust on the far canvas.
 * The brightest stars (bright 1, the proven/best) are forced to
 * fore: a best version is a bright star wherever its vector sits.
 * Counts on the live registry: fore 45, mid 222, dust 238.
 */
export function layerOf(star, foreIds) {
  if (star && Number(star.bright) >= 1) return 'fore';
  if (foreIds && foreIds.has(String(star && star.id))) return 'fore';
  const r = Number((star && star.radius) || 0);
  return r >= 850 ? 'dust' : 'mid';
}

/** The 30 nearest star ids of a registry — the fore layer's members. */
export function foreIdsOf(stars = []) {
  return new Set(
    [...(stars || [])]
      .sort((a, b) => Number(a.radius) - Number(b.radius))
      .slice(0, 30)
      .map((s) => String(s.id)),
  );
}

/**
 * The three layers seedStars() draws, from a registry — the wiring.
 * Returns { dustStars, midStars, foreStars } in the exact shape
 * drawStars() already reads. Deterministic: same registry, same
 * screen size, same layers, every time. A registry star keeps its
 * id and vector on the drawn star, so a tap that arrives at a
 * position can look the star up again (placeAt by vector).
 */
export function layersOf(registry, W, H) {
  const stars = (registry && registry.stars) || [];
  const fore = foreIdsOf(stars);
  const dustStars = [], midStars = [], foreStars = [];
  for (const star of stars) {
    const layer = layerOf(star, fore);
    const styled = styleForLayer(star, layer, W, H);
    if (layer === 'dust') dustStars.push(styled);
    else if (layer === 'fore') foreStars.push(styled);
    else midStars.push(styled);
  }
  return { dustStars, midStars, foreStars };
}

/** The draw shape of one registry star in the layer the caller assigned. */
export function styleForLayer(star, layer, W, H) {
  // The style follows the layer the caller assigned, not a
  // re-derived guess: a mid star with a far radius still draws mid.
  const { x, y } = projectStar(star.vector, W, H);
  const [f1, f2, f3, f4] = hashFracs(star.id, 4);
  const base = { id: star.id, vector: star.vector, x, y };
  if (layer === 'dust') {
    return {
      ...base, r: Math.round((f1 * 0.55 + 0.15) * 100) / 100,
      vx: Math.round((f2 - 0.5) * 0.03 * 1000) / 1000,
      vy: Math.round((f3 - 0.5) * 0.03 * 1000) / 1000,
      a: Math.round((0.18 + f4 * 0.35) * 100) / 100,
      c: f1 < 0.7 ? '210,220,255' : '235,240,255', tw: 0, ph: Math.round(f2 * 6.3 * 100) / 100,
    };
  }
  if (layer === 'fore') {
    const warm = f1 < 0.55, gold = f2 < 0.5;
    return {
      ...base, r: Math.round((f3 * 1.1 + 1.2) * 100) / 100,
      vx: Math.round((f1 - 0.5) * 0.14 * 1000) / 1000,
      vy: Math.round((f2 - 0.5) * 0.14 * 1000) / 1000,
      a: Math.round((0.72 + f4 * 0.28) * 100) / 100,
      c: warm ? (gold ? '255,226,170' : '255,210,150') : (gold ? '170,240,255' : '150,255,235'),
      tw: f3 < 0.55 ? Math.round((0.5 + f4 * 1.2) * 100) / 100 : 0,
      ph: Math.round(f1 * 6.3 * 100) / 100, halo: true,
    };
  }
  return {
    ...base, r: Math.round(((f1 < 0.1 ? f2 * 1.0 + 1.1 : f3 * 0.9 + 0.45)) * 100) / 100,
    vx: Math.round((f1 - 0.5) * 0.08 * 1000) / 1000,
    vy: Math.round((f2 - 0.5) * 0.08 * 1000) / 1000,
    a: Math.round((0.5 + f4 * 0.45) * 100) / 100,
    c: f1 < 0.85 ? (f2 < 0.5 ? '220,232,255' : '245,248,255') : '200,220,255',
    tw: f3 < 0.16 ? Math.round((0.6 + f4 * 1.4) * 100) / 100 : 0,
    ph: Math.round(f2 * 6.3 * 100) / 100,
  };
}

/**
 * Load the registry from the site. Returns the parsed registry, or
 * null on any failure — the caller falls back to the old random
 * seeding, so a missing registry never breaks the page. fetchFn is
 * injected for tests; in the page it is the global fetch.
 */
export async function loadRegistry(fetchFn = fetch, url = REGISTRY_URL) {
  try {
    const r = await fetchFn(url);
    if (!r || !r.ok) return null;
    const j = await r.json();
    if (!j || !Array.isArray(j.stars) || !j.stars.length) return null;
    return j;
  } catch (_) {
    return null;
  }
}

/** The regression guard. */
export function suite() {
  const p1 = projectStar({ x: 0, y: 0, z: 0 }, 1000, 800);
  if (p1.x !== 500 || p1.y !== 400) return { ok: false, got: 'the centre of the Universe must project to the centre of the screen' };
  const p2 = projectStar({ x: 1000, y: -1000, z: 0 }, 1000, 800);
  if (p2.x !== 1000 || p2.y !== 0) return { ok: false, got: 'the corners of the Universe must project to the corners of the screen' };
  if (hashOf('news') !== hashOf('news')) return { ok: false, got: 'hashOf must be deterministic' };
  const f = hashFracs('news', 4);
  if (f.length !== 4 || f.some((v) => !(v >= 0 && v < 1))) return { ok: false, got: 'hashFracs must return fractions in [0,1)' };
  if (hashFracs('news', 4).join(',') !== f.join(',')) return { ok: false, got: 'hashFracs must be deterministic' };
  const fore = foreIdsOf([{ id: 'a', radius: 10 }, { id: 'b', radius: 20 }, { id: 'c', radius: 30 }]);
  if (fore.size !== 3) return { ok: false, got: 'foreIdsOf must take the nearest stars' };
  if (layerOf({ id: 'x', radius: 900, bright: 0.5 }, new Set()) !== 'dust') return { ok: false, got: 'a far star must be dust' };
  if (layerOf({ id: 'x', radius: 700, bright: 0.5 }, new Set()) !== 'mid') return { ok: false, got: 'a middle star must be mid' };
  if (layerOf({ id: 'x', radius: 900, bright: 1 }, new Set()) !== 'fore') return { ok: false, got: 'a brightest star must be fore wherever its vector sits' };
  if (layerOf({ id: 'x', radius: 700, bright: 0.5 }, new Set(['x'])) !== 'fore') return { ok: false, got: 'a nearest-30 star must be fore' };
  // 30 filler stars nearer than 'news', so 'news' is not in the
  // nearest-30 fore set and stays mid; 'video' is fore by brightness.
  const fillers = Array.from({ length: 30 }, (_, i) => ({ id: 'fill-' + i, vector: { x: i, y: i, z: i }, radius: 100 + i, bright: 0.5 }));
  const reg = { stars: [{ id: 'news', vector: { x: 100, y: -200, z: 300 }, radius: 700, bright: 0.5 }, { id: 'video', vector: { x: -900, y: 100, z: 100 }, radius: 911, bright: 1 }, ...fillers] };
  const L = layersOf(reg, 1000, 800);
  if (!L.foreStars.some((s) => s.id === 'video')) return { ok: false, got: 'layersOf must put the brightest star in fore' };
  if (L.midStars.length !== 1 || L.midStars[0].id !== 'news') return { ok: false, got: 'layersOf must put the near star in mid' };
  if (L.dustStars.length !== 0) return { ok: false, got: 'layersOf must not invent dust' };
  const L2 = layersOf(reg, 1000, 800);
  if (JSON.stringify(L) !== JSON.stringify(L2)) return { ok: false, got: 'layersOf must be deterministic: same registry, same layers' };
  const s = L.midStars[0];
  if (typeof s.x !== 'number' || typeof s.y !== 'number' || typeof s.r !== 'number' || typeof s.a !== 'number' || typeof s.c !== 'string' || s.id !== 'news' || !s.vector) return { ok: false, got: 'a drawn star must carry everything drawStars reads, plus its id and vector' };
  if (s.x < 0 || s.x > 1000 || s.y < 0 || s.y > 800) return { ok: false, got: 'a projected star must land on the screen' };
  return { ok: true, got: 'all pass' };
}

export default { RADIUS, REGISTRY_URL, hashOf, hashFracs, projectStar, layerOf, foreIdsOf, styleForLayer, layersOf, loadRegistry, suite };

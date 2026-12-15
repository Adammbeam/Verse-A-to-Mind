// Quick Hands rules: Verse's one home for the four quick tap games that used to be four bare pages (Star Tap, Number Climb, Color Match, Memory Pairs).
// Every game is pure and seeded (a daily seed gives everyone the same board), has the same small shape: state, tick(dt), tap(i), save/load, and keeps the old scoring
// so the bests players already have still mean the same thing (Star Tap: stars, Number Climb: 60 minus seconds, Color Match: right answers, Memory Pairs: 30 minus tries).
export const BEST_KEYS = { star: 'a2m.star-tap.best.v1', climb: 'a2m.number-climb.best.v1', color: 'a2m.color-match.best.v1', memory: 'a2m.memory-pairs.best.v1', beam: 'a2m.quick-hands.beam.best.v1' };
export const INK = [['red', '#ff5a6e'], ['blue', '#5aa7ff'], ['green', '#4be39a'], ['gold', '#ffd75a'], ['violet', '#b48bff'], ['orange', '#ff9a4d']];
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function shuffled(list, r) { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export const seedOf = (text) => { let h = 2166136261; for (const c of String(text)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

// ---- Star Tap: stars blink on in a 4x4 grid and fade; tap them first. Gold stars are worth 3 and fade faster; a streak of hits lifts the multiplier (x1 to x3); a star that fades breaks it.
export function createStarTap(seed = 1) {
  const r = rng(seed), s = { game: 'star', phase: 'play', time: 30, score: 0, hits: 0, misses: 0, streak: 0, mult: 1, cells: Array(16).fill(null), events: [], evN: 0, nextAt: 0.5, clock: 0 };
  const emit = (type, extra) => { s.events.push({ n: ++s.evN, type, ...extra }); if (s.events.length > 24) s.events.shift(); };
  return {
    get state() { return s; },
    tick(dt) {
      if (s.phase !== 'play') return s; s.clock += dt; s.time = Math.max(0, 30 - s.clock);
      for (let i = 0; i < 16; i++) { const c = s.cells[i]; if (c && (c.age += dt) >= c.life) { s.cells[i] = null; s.misses++; if (s.streak) emit('lost', { cell: i }); s.streak = 0; s.mult = 1; } }
      if (s.clock >= s.nextAt) { const free = [...Array(16).keys()].filter((i) => !s.cells[i]); if (free.length) { const i = free[Math.floor(r() * free.length)], gold = r() < 0.12, k = Math.min(1, s.clock / 30);
          s.cells[i] = { gold, age: 0, life: (gold ? 0.8 : 1.35) - 0.4 * k }; emit('star', { cell: i, gold }); } s.nextAt = s.clock + 0.72 - 0.3 * Math.min(1, s.clock / 30); }
      if (s.time <= 0) { s.phase = 'over'; emit('over', { score: s.score }); } return s;
    },
    tap(i) { const c = s.cells[i]; if (s.phase !== 'play' || !c) return null; s.cells[i] = null; s.hits++; s.streak++; s.mult = Math.min(3, 1 + Math.floor(s.streak / 5)); const v = (c.gold ? 3 : 1) * s.mult; s.score += v; emit('hit', { cell: i, value: v, gold: c.gold, streak: s.streak }); return v; },
    save: () => JSON.stringify({ s, r: null }), load(t) { Object.assign(s, JSON.parse(t).s); return this; },
  };
}
// ---- Number Climb: tap 1 to 16 in order. A wrong tap costs one second. Score = 60 minus the seconds (never below 0), as the old page did.
export function createClimb(seed = 1, size = 16) {
  const r = rng(seed), s = { game: 'climb', phase: 'play', size, order: shuffled([...Array(size).keys()].map((i) => i + 1), r), next: 1, time: 0, penalty: 0, wrong: 0, score: 0, events: [], evN: 0 };
  const emit = (type, extra) => { s.events.push({ n: ++s.evN, type, ...extra }); if (s.events.length > 24) s.events.shift(); };
  return {
    get state() { return s; },
    tick(dt) { if (s.phase === 'play') s.time += dt; return s; },
    tap(i) { if (s.phase !== 'play') return null; const n = s.order[i]; if (n !== s.next) { s.penalty += 1; s.wrong++; emit('wrong', { cell: i, wanted: s.next }); return false; }
      emit('right', { cell: i, n }); s.next++; if (s.next > size) { s.phase = 'over'; s.score = Math.max(0, 60 - Math.round(s.time + s.penalty)); emit('over', { score: s.score, secs: +(s.time + s.penalty).toFixed(1) }); } return true; },
    save: () => JSON.stringify({ s }), load(t) { Object.assign(s, JSON.parse(t).s); return this; },
  };
}
// ---- Color Match: a colour word is printed in a different ink; tap the INK. Thirty seconds. Right +1 (+1 more on every fifth in a row), wrong -1 and the run resets.
export function createColorMatch(seed = 1) {
  const r = rng(seed), s = { game: 'color', phase: 'play', time: 30, score: 0, right: 0, wrong: 0, streak: 0, word: 0, ink: 0, clock: 0, events: [], evN: 0 };
  const emit = (type, extra) => { s.events.push({ n: ++s.evN, type, ...extra }); if (s.events.length > 24) s.events.shift(); };
  const round = () => { s.word = Math.floor(r() * INK.length); s.ink = r() < 0.8 ? (s.word + 1 + Math.floor(r() * (INK.length - 1))) % INK.length : s.word; }; round();
  return {
    get state() { return s; },
    tick(dt) { if (s.phase !== 'play') return s; s.clock += dt; s.time = Math.max(0, 30 - s.clock); if (s.time <= 0) { s.phase = 'over'; emit('over', { score: s.score }); } return s; },
    tap(i) { if (s.phase !== 'play') return null; const ok = i === s.ink; if (ok) { s.right++; s.streak++; s.score += s.streak % 5 === 0 ? 2 : 1; } else { s.wrong++; s.streak = 0; s.score = Math.max(0, s.score - 1); }
      emit(ok ? 'right' : 'wrong', { pick: i, ink: s.ink, streak: s.streak }); round(); return ok; },
    save: () => JSON.stringify({ s }), load(t) { Object.assign(s, JSON.parse(t).s); return this; },
  };
}
// ---- Memory Pairs: find every pair. Score = 30 minus the number of tries (a try is two flips). Hard has eight pairs and 40 minus tries.
export function createMemory(seed = 1, pairs = 6) {
  const r = rng(seed), deck = shuffled([...Array(pairs).keys(), ...Array(pairs).keys()], r), base = pairs > 6 ? 40 : 30;
  const s = { game: 'memory', phase: 'play', pairs, n: pairs * 2, faces: Array(pairs * 2).fill(-1), done: Array(pairs * 2).fill(false), open: [], tries: 0, matched: 0, time: 0, score: 0, events: [], evN: 0, lock: 0 };
  const emit = (type, extra) => { s.events.push({ n: ++s.evN, type, ...extra }); if (s.events.length > 24) s.events.shift(); };
  return {
    get state() { return s; },
    tick(dt) { if (s.phase !== 'play') return s; s.time += dt; if (s.lock > 0 && (s.lock -= dt) <= 0) { for (const i of s.open) s.faces[i] = -1; s.open = []; s.lock = 0; } return s; },
    tap(i) { if (s.phase !== 'play' || s.lock > 0 || s.done[i] || s.faces[i] >= 0) return null; s.faces[i] = deck[i]; s.open.push(i); emit('flip', { cell: i, face: deck[i] });
      if (s.open.length === 2) { s.tries++; const [a, b] = s.open; if (deck[a] === deck[b]) { s.done[a] = s.done[b] = true; s.matched++; s.open = []; emit('pair', { a, b, face: deck[a] }); if (s.matched === pairs) { s.phase = 'over'; s.score = Math.max(0, base - s.tries); emit('over', { score: s.score, tries: s.tries }); } } else { s.lock = 0.7; emit('miss', { a, b }); } }
      return true; },
    reveal: () => deck.slice(),
    save: () => JSON.stringify({ s, deck }), load(t) { const o = JSON.parse(t); Object.assign(s, o.s); deck.splice(0, deck.length, ...o.deck); return this; },
  };
}
// ---- Beam Gallery: a nod to the 1947 cathode-ray tube amusement device (a glowing beam dot, painted targets on an overlay, defocus the beam on a target to burst it).
// The 1947 device had no score, no timer feedback and was never built; this one scores, counts streaks and gives a bullseye bonus. The dot lives on a 4 x 3 glass; eleven painted spots light up and fade.
export const BEAM = { W: 4, H: 3, R: 0.3, BULL: 0.1, SPOTS: [[0.6, 0.55], [1.55, 0.45], [2.5, 0.6], [3.4, 0.5], [0.85, 1.5], [2, 1.45], [3.15, 1.55], [0.6, 2.45], [1.6, 2.55], [2.65, 2.45], [3.4, 2.5]] };
export function createBeamGallery(seed = 1) {
  const r = rng(seed), n = BEAM.SPOTS.length, s = { game: 'beam', phase: 'play', time: 30, score: 0, hits: 0, shots: 0, misses: 0, streak: 0, mult: 1, dot: { x: 2, y: 1.5 }, cool: 0, kinds: BEAM.SPOTS.map(() => Math.floor(r() * 3)), cells: Array(n).fill(null), events: [], evN: 0, nextAt: 0.5, clock: 0 };
  const emit = (type, extra) => { s.events.push({ n: ++s.evN, type, ...extra }); if (s.events.length > 24) s.events.shift(); };
  return {
    get state() { return s; },
    aim(x, y) { s.dot.x = Math.min(BEAM.W - 0.1, Math.max(0.1, x)); s.dot.y = Math.min(BEAM.H - 0.1, Math.max(0.1, y)); },
    tick(dt) {
      if (s.phase !== 'play') return s; s.clock += dt; s.time = Math.max(0, 30 - s.clock); s.cool = Math.max(0, s.cool - dt);
      for (let i = 0; i < n; i++) { const c = s.cells[i]; if (c && (c.age += dt) >= c.life) { s.cells[i] = null; s.misses++; if (s.streak) emit('lost', { cell: i }); s.streak = 0; s.mult = 1; } }
      if (s.clock >= s.nextAt) { const free = [...Array(n).keys()].filter((i) => !s.cells[i]); if (free.length) { const i = free[Math.floor(r() * free.length)], gold = r() < 0.12, k = Math.min(1, s.clock / 30); s.cells[i] = { gold, age: 0, life: (gold ? 1.2 : 1.8) - 0.5 * k }; emit('star', { cell: i, gold }); } s.nextAt = s.clock + 0.8 - 0.3 * Math.min(1, s.clock / 30); }
      if (s.time <= 0) { s.phase = 'over'; emit('over', { score: s.score }); } return s;
    },
    fire() {
      if (s.phase !== 'play' || s.cool > 0) return null; s.cool = 0.35; s.shots++; const { x, y } = s.dot; emit('fire', { x, y });
      let best = -1, bd = 1e9; s.cells.forEach((c, i) => { if (!c) return; const d = Math.hypot(BEAM.SPOTS[i][0] - x, BEAM.SPOTS[i][1] - y); if (d < bd) { bd = d; best = i; } });
      if (best < 0 || bd > BEAM.R) { s.streak = 0; s.mult = 1; emit('miss', { x, y }); return 0; }
      const c = s.cells[best], bull = bd <= BEAM.BULL; s.cells[best] = null; s.hits++; s.streak++; s.mult = Math.min(3, 1 + Math.floor(s.streak / 5));
      const v = ((c.gold ? 3 : 1) + (bull ? 1 : 0)) * s.mult; s.score += v; emit('hit', { cell: best, value: v, gold: c.gold, bull, streak: s.streak }); return v;
    },
    tap() { return this.fire(); },
    save: () => JSON.stringify({ s }), load(t) { Object.assign(s, JSON.parse(t).s); return this; },
  };
}
export const MAKERS = { star: (seed) => createStarTap(seed), climb: (seed) => createClimb(seed), color: (seed) => createColorMatch(seed), memory: (seed) => createMemory(seed), 'memory-hard': (seed) => createMemory(seed, 8), beam: (seed) => createBeamGallery(seed) };

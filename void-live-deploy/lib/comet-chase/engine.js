// Comet Chase, Verse's maze chase (the answer to Wang VS PAKMAN): the rules with no page attached, so a test can play it in node.
// You steer a comet through star lanes, gather stardust and dodge four void wisps that each keep their own habit. A power star
// turns them pale for a while, and then they can be caught. The page (games/comet-chase/) only draws this state and feeds it input.
// Mazes: # wall  . stardust  o power star  - pen door  G inside the pen  t side tunnel (no dust, wisps slow)  P comet start  _ open, no dust.
// Each maze is written as its left half plus the middle column; the right half is the mirror, so every lane is fair both ways.
export const HALVES = [
  { name: 'Orion Lanes', half: [
    '##########',
    '#o...#....',
    '#.##.#.##.',
    '#.##...##.',
    '#....#....',
    '##.###.###',
    '#.........',
    '#.##.#.###',
    '#....#____',
    '###.##_##-',
    'ttt..._#GG',
    '###.##_###',
    '#...#.____',
    '#.#.#.###.',
    '#.........',
    '##.##.##.#',
    '#o.#.....P',
    '#.##.#.#.#',
    '#.##.#.#..',
    '#....#...#',
    '##########',
  ] },
  { name: 'Lyra Spiral', half: [
    '##########',
    '#....#....',
    '#.##.#.###',
    '#o#......#',
    '#.#.##.#.#',
    '#...#..#..',
    '###.#.##.#',
    '#.....____',
    '#.##.#_##-',
    'ttt..#_#GG',
    '###.##_###',
    '#...#.____',
    '#.#.#.####',
    '#.#......#',
    '#...####.#',
    '###.#....P',
    '#o..#.##.#',
    '#.#......#',
    '#.#.###...',
    '#.......##',
    '##########',
  ] },
  { name: 'Draco Weave', half: [
    '##########',
    '#........#',
    '#.###.##.#',
    '#o#.......',
    '#.#.##.##.',
    '#.........',
    '#.##.#.###',
    '#....#____',
    '####.#_##-',
    'tttt.._#GG',
    '####.#_###',
    '#....#____',
    '#.##.#.###',
    '#........#',
    '#.##.###.#',
    '#..#.#...P',
    '##.#.#.#.#',
    '#.........',
    '#.#####.##',
    '#o......##',
    '##########',
  ] },
];
const mirror = (half) => half.map((h) => h + [...h.slice(0, 9)].reverse().join(''));
export const MAZES = HALVES.map((m) => ({ name: m.name, rows: mirror(m.half) }));

export const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const ORDER = ['up', 'left', 'down', 'right'];
const BACK = { up: 'down', down: 'up', left: 'right', right: 'left' };
// The four wisps. Each one's chase habit is a rule you can learn (the classic four-personality idea, written fresh for Verse):
//   Nova heads straight for the comet. Lure aims four lanes ahead of where the comet is going. Echo aims past the comet from Nova's
//   side, so the two close in like pincers. Mote chases only while far away; within eight lanes it loses its nerve and drifts home.
export const WISPS = [
  { name: 'Nova', habit: 'chases you directly', color: '#ff5d73', shape: 'triangle', corner: [17, -2], release: 0 },
  { name: 'Lure', habit: 'aims four lanes ahead of you', color: '#ff7ad9', shape: 'diamond', corner: [1, -2], release: 2.5 },
  { name: 'Echo', habit: 'closes in from the other side of Nova', color: '#39e0c8', shape: 'square', corner: [18, 22], release: 6 },
  { name: 'Mote', habit: 'chases from far off, shies away up close', color: '#ffb347', shape: 'hexagon', corner: [0, 22], release: 10 },
];
// scatter (wisps go to their corners) and chase take turns; after the last scatter they chase for good
const WAVES = [7, 20, 7, 20, 5, 20, 5];
export const POINTS = { dust: 10, star: 50, wisp: [200, 400, 800, 1600], bonus: [100, 300, 500, 700, 1000, 2000, 3000, 5000], extraLife: 10000 };
export const TICK = 1 / 60;

// a small seeded generator (mulberry32), so the same seed deals the same maze order and the same pale-wisp wandering
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const dailySeed = (d = new Date()) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
// the maze order for a seed: every maze once before any repeats
export function mazeOrder(seed) { const r = rng(seed ^ 0x5eed), o = MAZES.map((_, i) => i); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; }

export function speeds(level, relaxed) {
  const k = relaxed ? 0.72 : 1, l = Math.min(level, 8) - 1;
  return { comet: (7.6 + l * 0.15) * k, cometPale: (8.2 + l * 0.1) * k, wisp: (6.9 + l * 0.22) * k, pale: 4.2 * k, tunnel: 3.6 * k, eyes: 14, pen: 3 * k,
    paleFor: Math.max(relaxed ? 4 : 1.5, (relaxed ? 9 : 7) - l * 0.7), bonusFor: 9.5 };
}

export function createGame({ seed = 1, relaxed = false, daily = false } = {}) {
  let s;
  const g = {
    get state() { return s; },
    newGame(o = {}) { seed = o.seed ?? seed; relaxed = o.relaxed ?? relaxed; daily = o.daily ?? daily; s = fresh(); return g; },
    input(dir) { if (DIRS[dir] && s) s.comet.want = dir; },
    setRelaxed(v) { s.relaxed = !!v; },
    tick, save: () => JSON.stringify(s), load(text) { const o = JSON.parse(text); if (!o || o.v !== 1) throw new Error('not a Comet Chase save'); s = o; return g; },
  };
  function fresh() {
    const st = { v: 1, seed, daily, relaxed, order: mazeOrder(seed), level: 1, score: 0, lives: 3, extraGiven: false, rngState: seed >>> 0, t: 0,
      phase: 'ready', phaseT: 1.6, maze: null, mazeName: '', dustLeft: 0, dustEaten: 0, comet: null, wisps: [], wave: 0, waveT: WAVES[0],
      mode: 'scatter', paleT: 0, chain: 0, bonus: null, bonusShown: 0, events: [] };
    loadMaze(st); return st;
  }
  function loadMaze(st) {
    const m = MAZES[st.order[(st.level - 1) % MAZES.length]];
    st.maze = m.rows.slice(); st.mazeName = m.name; st.dustLeft = st.maze.join('').replace(/[^.o]/g, '').length; st.dustEaten = 0; st.bonusShown = 0; st.bonus = null;
    placeActors(st);
  }
  function find(st, ch) { for (let y = 0; y < st.maze.length; y++) { const x = st.maze[y].indexOf(ch); if (x >= 0) return [x, y]; } return null; }
  function placeActors(st) {
    const [px, py] = find(st, 'P'), [dx, dy] = find(st, '-');
    st.door = [dx, dy]; st.start = [px, py];
    st.comet = { x: px, y: py, dir: 'left', want: 'left', moving: true };
    st.wisps = WISPS.map((w, i) => ({ name: w.name, x: i === 0 ? dx : dx - 1 + ((i - 1) % 3), y: i === 0 ? dy - 1 : dy + 1, dir: 'left', mode: i === 0 ? 'out' : 'pen', wait: w.release * (st.relaxed ? 1.4 : 1) }));
    st.wave = 0; st.waveT = WAVES[0]; st.mode = 'scatter'; st.paleT = 0; st.chain = 0;
  }
  const W = () => s.maze[0].length, H = () => s.maze.length;
  const cell = (x, y) => (y < 0 || y >= H() ? '#' : s.maze[y][((x % W()) + W()) % W()]);
  // where a mover may go: the comet never through the door; a wisp through it only on its way out or home
  const open = (x, y, door) => { const c = cell(x, y); return c !== '#' && c !== 'G' && (c !== '-' || door); };
  const rand = () => { s.rngState = (s.rngState + 0x6d2b79f5) >>> 0; let t = s.rngState; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const at = (e) => Math.abs(e.x - Math.round(e.x)) < 1e-6 && Math.abs(e.y - Math.round(e.y)) < 1e-6;
  const emit = (type, extra = {}) => { s.evN = (s.evN || 0) + 1; s.events.push({ n: s.evN, type, t: +s.t.toFixed(2), ...extra }); if (s.events.length > 30) s.events.shift(); };

  // move one mover along its lane by dist tiles, letting decide() pick a turn at each tile centre it reaches
  function advance(e, dist, decide, door) {
    let guard = 8;
    while (dist > 1e-9 && guard--) {
      if (at(e)) { e.x = Math.round(e.x); e.y = Math.round(e.y); if (e.x < 0 || e.x >= W()) e.x = ((e.x % W()) + W()) % W(); if (decide(e)) return; const [dx, dy] = DIRS[e.dir]; if (!open(e.x + dx, e.y + dy, door)) { e.moving = false; return; } }
      e.moving = true;
      const [dx, dy] = DIRS[e.dir], horiz = dx !== 0, pos = horiz ? e.x : e.y, sg = dx || dy;
      const next = sg > 0 ? Math.floor(pos + 1e-6) + 1 : Math.ceil(pos - 1e-6) - 1, step = Math.min(Math.abs(next - pos), dist);
      if (horiz) e.x += sg * step; else e.y += sg * step;
      dist -= step;
    }
    if (e.x < -0.5) e.x += W(); if (e.x > W() - 0.5) e.x -= W();
  }
  function steerComet(c) {
    const [wx, wy] = DIRS[c.want];
    if (open(c.x + wx, c.y + wy)) c.dir = c.want; // a turn pressed early waits here until the lane opens (buffered)
  }
  function target(w, i) {
    const c = s.comet, cx = Math.round(c.x), cy = Math.round(c.y), [fx, fy] = DIRS[c.dir];
    if (s.mode === 'scatter') return WISPS[i].corner;
    if (i === 0) return [cx, cy];
    if (i === 1) return [cx + 4 * fx, cy + 4 * fy];
    if (i === 2) { const n = s.wisps[0], vx = cx + 2 * fx, vy = cy + 2 * fy; return [2 * vx - Math.round(n.x), 2 * vy - Math.round(n.y)]; }
    return Math.hypot(cx - w.x, cy - w.y) > 8 ? [cx, cy] : WISPS[3].corner;
  }
  function steerWisp(w, i) {
    const door = w.mode === 'eyes', x = w.x, y = w.y;
    if (door && x === s.door[0] && y === s.door[1] - 1) { w.mode = 'home'; return true; } // home: float down through the door
    let opts = ORDER.filter((d) => d !== BACK[w.dir] && open(x + DIRS[d][0], y + DIRS[d][1], door));
    if (!opts.length) opts = [BACK[w.dir]];
    if (w.mode === 'pale') { w.dir = opts[Math.floor(rand() * opts.length)]; return; }
    const [tx, ty] = w.mode === 'eyes' ? [s.door[0], s.door[1] - 1] : target(w, i);
    let best = opts[0], bd = Infinity;
    for (const d of opts) { const dd = (x + DIRS[d][0] - tx) ** 2 + (y + DIRS[d][1] - ty) ** 2; if (dd < bd - 1e-9) { bd = dd; best = d; } }
    w.dir = best;
  }
  // inside the pen a wisp bobs until its release time, then floats to the door and out
  function penMove(w, dt, sp) {
    const [dx, dy] = s.door;
    if (w.mode === 'pen') { w.wait -= dt; w.y = dy + 1 + Math.sin(s.t * 5 + w.x) * 0.15; if (w.wait <= 0) w.mode = 'leave'; return; }
    if (w.mode === 'leave') {
      if (Math.abs(w.x - dx) > 1e-6) { const m = Math.min(Math.abs(dx - w.x), sp.pen * dt); w.x += Math.sign(dx - w.x) * m; w.y = dy + 1; return; }
      w.y -= sp.pen * 1.6 * dt; if (w.y <= dy - 1) { w.y = dy - 1; w.mode = 'out'; w.dir = 'left'; } return;
    }
    if (w.mode === 'home') { w.y += sp.eyes * 0.5 * dt; if (w.y >= dy + 1) { w.y = dy + 1; w.mode = 'pen'; w.wait = 1; } }
  }
  function tick(dt = TICK) {
    s.t += dt;
    if (s.phase === 'ready' || s.phase === 'dying' || s.phase === 'cleared') {
      s.phaseT -= dt; if (s.phaseT > 0) return s;
      if (s.phase === 'ready') { s.phase = 'play'; return s; }
      if (s.phase === 'dying') { if (s.lives <= 0) { s.phase = 'over'; emit('over', { score: s.score }); return s; } placeActors(s); }
      else { s.level++; loadMaze(s); emit('level', { level: s.level, maze: s.mazeName }); }
      s.phase = 'ready'; s.phaseT = 1.6; return s;
    }
    if (s.phase !== 'play') return s;
    const sp = speeds(s.level, s.relaxed);
    if (s.paleT > 0) { s.paleT -= dt; if (s.paleT <= 0) { s.paleT = 0; for (const w of s.wisps) if (w.mode === 'pale') w.mode = 'out'; } }
    else { s.waveT -= dt; if (s.waveT <= 0 && s.wave < WAVES.length) { s.wave++; s.mode = s.wave % 2 ? 'chase' : 'scatter'; s.waveT = WAVES[s.wave] ?? Infinity; for (const w of s.wisps) if (w.mode === 'out') w.dir = BACK[w.dir]; } }
    const c = s.comet;
    if (BACK[c.dir] === c.want) c.dir = c.want; // reversing works at once, anywhere in a lane
    advance(c, (s.paleT > 0 ? sp.cometPale : sp.comet) * dt, steerComet, false);
    eat();
    s.wisps.forEach((w, i) => {
      if (w.mode === 'pen' || w.mode === 'leave' || w.mode === 'home') return penMove(w, dt, sp);
      const inTunnel = cell(Math.round(w.x), Math.round(w.y)) === 't';
      const v = w.mode === 'eyes' ? sp.eyes : w.mode === 'pale' ? sp.pale : inTunnel ? sp.tunnel : sp.wisp;
      advance(w, v * dt, (e) => steerWisp(e, i), w.mode === 'eyes');
    });
    hits();
    if (s.bonus) { s.bonus.t -= dt; if (s.bonus.t <= 0) s.bonus = null; }
    return s;
  }
  function eat() {
    const c = s.comet, x = ((Math.round(c.x) % W()) + W()) % W(), y = Math.round(c.y), ch = cell(x, y);
    if (Math.abs(c.x - Math.round(c.x)) + Math.abs(c.y - Math.round(c.y)) > 0.35) return;
    if (ch === '.' || ch === 'o') {
      s.maze[y] = s.maze[y].slice(0, x) + '_' + s.maze[y].slice(x + 1); s.dustLeft--; s.dustEaten++;
      if (ch === '.') add(POINTS.dust); else { add(POINTS.star); power(); }
      if ((s.dustEaten === 60 || s.dustEaten === 140) && !s.bonus) { const [bx, by] = s.start; s.bonus = { x: bx, y: by, t: speeds(s.level, s.relaxed).bonusFor, value: POINTS.bonus[Math.min(s.level - 1, POINTS.bonus.length - 1)] }; s.bonusShown++; emit('bonus-appears', { value: s.bonus.value }); }
      if (s.dustLeft === 0) { s.phase = 'cleared'; s.phaseT = 1.8; emit('cleared', { level: s.level }); }
    }
    if (s.bonus && Math.round(c.x) === s.bonus.x && Math.round(c.y) === s.bonus.y) { add(s.bonus.value); emit('bonus', { value: s.bonus.value }); s.bonus = null; }
  }
  function power() {
    s.paleT = speeds(s.level, s.relaxed).paleFor; s.chain = 0; emit('power');
    for (const w of s.wisps) if (w.mode === 'out' || w.mode === 'pale') { if (w.mode === 'out') w.dir = BACK[w.dir]; w.mode = 'pale'; }
  }
  function hits() {
    if (s.phase !== 'play') return;
    const c = s.comet;
    for (const w of s.wisps) {
      if (w.mode !== 'out' && w.mode !== 'pale') continue;
      let dx = Math.abs(w.x - c.x); dx = Math.min(dx, W() - dx);
      if (dx + Math.abs(w.y - c.y) > 0.7) continue;
      if (w.mode === 'pale') { const v = POINTS.wisp[Math.min(s.chain, 3)]; s.chain++; add(v); w.mode = 'eyes'; emit('caught', { wisp: w.name, value: v }); continue; }
      s.lives--; s.phase = 'dying'; s.phaseT = 1.6; s.bonus = null; emit('hit', { wisp: w.name, lives: s.lives }); return;
    }
  }
  function add(v) { s.score += v; if (!s.extraGiven && s.score >= POINTS.extraLife) { s.extraGiven = true; s.lives++; emit('extra-life'); } }
  s = fresh();
  return g;
}

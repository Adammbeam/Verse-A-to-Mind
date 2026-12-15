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

const mirrorWide = (half) => half.map((h) => h + [...h.slice(0, 15)].reverse().join(''));
// wide screens (landscape, 16:10 and wider) play their own mazes, 31 lanes across and 17 down, so the maze fills a wide window
export const WIDE_HALVES = [
  { name: 'Vega Span', half: [
    '################',
    '#o....#....#...#',
    '#.###.#.##.#.#.#',
    '#.#............#',
    '#.#.###.##.###.#',
    '#...#......#...#',
    '###.#.####.#.#.#',
    '#.....#...____.#',
    '#.###.#.#.#__##-',
    'tttt....#.#GGGGG',
    '#.###.###.#GGGGG',
    '#o..#.....#__###',
    '#.#.#.###.#....#',
    '#.#...#...#.##.#',
    '#.###.#.###.##.#',
    '#.....#........P',
    '################',
  ] },
  { name: 'Altair Reach', half: [
    '################',
    '#.....#...#...o#',
    '#.###.#.#.#.##.#',
    '#.#...#.#......#',
    '#.#.###.#.####.#',
    '#...#...#....#.#',
    '###.#.#.####.#.#',
    '#.....#...____.#',
    '#.###.###.#__##-',
    'tttt..#...#GGGGG',
    '####..#.###GGGGG',
    '#.....#.....__##',
    '#.###.#.##.##.##',
    '#o#...#..#....##',
    '#.#.#.#..####..#',
    '#.....#........P',
    '################',
  ] },
  { name: 'Rigel Crossing', half: [
    '################',
    '#o..#.....#....#',
    '#.#.#.###.#.##.#',
    '#.#...#...#....#',
    '#.###.#.#.####.#',
    '#.....#.#......#',
    '###.###.#.####.#',
    '#.......#..___..',
    '#.#####.#.#__##-',
    'tttt..#...#GGGGG',
    '####..###.#GGGGG',
    '#o....#...#__###',
    '#.###.#.#.#....#',
    '#...#...#...##.#',
    '#.#.#.#####.##.#',
    '#...#..........P',
    '################',
  ] },
];
export const WIDE_MAZES = WIDE_HALVES.map((m) => ({ name: m.name, rows: mirrorWide(m.half) }));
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
export function mazeOrder(seed, n = MAZES.length) { const r = rng(seed ^ 0x5eed), o = Array.from({ length: n }, (_, i) => i); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; }

export function speeds(level, relaxed) {
  const k = relaxed ? 0.72 : 1, l = Math.min(level, 8) - 1;
  return { comet: (7.6 + l * 0.15) * k, cometPale: (8.2 + l * 0.1) * k, wisp: (6.9 + l * 0.22) * k, pale: 4.2 * k, tunnel: 3.6 * k, eyes: 14, pen: 3 * k,
    paleFor: Math.max(relaxed ? 4 : 1.5, (relaxed ? 9 : 7) - l * 0.7), bonusFor: 9.5 };
}

// Modes. classic: clear each maze, lives and levels. rush: five minutes for the biggest score; the game heats up as you score and cools
// after a hit, an emptied half of the maze refills when you catch the bonus comet, and dozing wisps wake and trail you (a train you can
// turn and catch after a power star). Both have Nova Bursts (send the hunters home, cools the heat), a near-miss slow-down, and a surge
// that clears the hunters after 150 grains in a row without a hit. duel: a second person steers Nova (inputNova).
// Rush is tuned so a steady player sees the whole five minutes (tested with a careful autopilot over eight seeds): six lives,
// a life back at 7,500 points and then at each ×1.6 of that (most 9), wisps a touch slower at the start, and scatter and chase keep taking turns instead of ending in all-out chase.
// dash (Maze Dash, folded in): no wisps; a beacon star waits at the far end of the lanes from the start. Reach it quickly: each beacon is
// worth 1,000 less 20 a second (at least 100); the next one lights at the tile farthest from where you stand, a new maze comes every five, stardust on the way still counts, and ten beacons end the run. Best time to all five is kept.
// Longer now: twenty beacons over four mazes (hunters join from the eleventh: Nova from beacon 11, Nova and Lure from 16), and a par-time medal ladder:
// each beacon has a par (its route length at the comet's pace); the run's total time against the total par earns Gold (within 15%), Silver (45%), Bronze (90%) or Finisher.
export const DASH = { beacons: 20, perMaze: 5, base: 1000, perSecond: 20, floor: 100, medals: [['Gold', 1.15], ['Silver', 1.45], ['Bronze', 1.9]] };
export const medalOf = (total, par) => (par > 0 ? (DASH.medals.find(([, k]) => total <= par * k) || ['Finisher'])[0] : 'Finisher');
// drift (endless): Rush's living maze (emptied halves refill, dozing wisps, heat that speeds things up and multiplies points) with no clock,
// three lives, a life back at 10,000 and each ×1.6 after, a gentler heat climb, and a drift wave every 60 grains in a row that sends the hunters home.
// The clock raises Drift's heat every 20 seconds whatever you score (and a hit can no longer cool it below that), the hunters speed up faster than the comet does,
// and a drift wave needs 90 grains in a row now, so a careful loop of one lane no longer carries a run.
export const DRIFT = { lives: 3, lifeEvery: 15000, heatStep: 9000, waveEvery: 90, rampEvery: 20, wispPerHeat: 0.08, cometPerHeat: 0.025 };
export const RUSH = { seconds: 300, heatStep: 6000, heatMax: 8, surgeEvery: 150, bursts: 2, sleepers: 6, lives: 6, lifeEvery: 7500, wispStart: 0.85 };
export function createGame({ seed = 1, relaxed = false, daily = false, mode = 'classic', duel = false, layout = 'tall' } = {}) {
  let s;
  const g = {
    get state() { return s; },
    newGame(o = {}) { layout = o.layout ?? layout; seed = o.seed ?? seed; relaxed = o.relaxed ?? relaxed; daily = o.daily ?? daily; mode = o.mode ?? mode; duel = o.duel ?? duel; s = fresh(); return g; },
    input(dir) { if (DIRS[dir] && s) s.comet.want = dir; },
    inputNova(dir) { if (DIRS[dir] && s) s.novaWant = dir; },
    burst() { if (s.phase !== 'play' || s.bursts <= 0) return false; s.bursts--; s.heatPts = Math.max(0, s.heatPts - RUSH.heatStep); sendHome('burst'); return true; },
    pen(x, y) { return penTile(x, y); }, release() { return releaseMouse(); },
    setRelaxed(v) { s.relaxed = !!v; },
    tick, save: () => JSON.stringify(s), load(text) { const o = JSON.parse(text); if (!o || o.v !== 1) throw new Error('not a Comet Chase save'); const x = extras(); for (const k of Object.keys(x)) if (!(k in o)) o[k] = x[k]; if (!o.layout) o.layout = 'tall'; s = o; return g; },
  };
  function fresh() {
    const st = { v: 1, seed, daily, relaxed, order: mazeOrder(seed), layout, level: 1, score: 0, lives: 3, extraGiven: false, rngState: seed >>> 0, t: 0,
      phase: 'ready', phaseT: 1.6, maze: null, mazeName: '', dustLeft: 0, dustEaten: 0, comet: null, wisps: [], wave: 0, waveT: WAVES[0],
      mode: 'scatter', paleT: 0, chain: 0, bonus: null, bonusShown: 0, events: [], ...extras() };
    if (mode === 'rush') st.lives = RUSH.lives; if (mode === 'drift') st.lives = DRIFT.lives;
    loadMaze(st); return st;
  }
  function extras() { return { drawing: false, penLeft: 0, penned: {}, mouse: null, cheese: 0, dashT: 0, dashTotal: 0, dashPar: 0, beacons: 0, goal: null, medal: null, nextLife: mode === 'rush' ? RUSH.lifeEvery : mode === 'drift' ? DRIFT.lifeEvery : null, play: mode, duel, timeLeft: mode === 'rush' ? RUSH.seconds : null, heatPts: 0, heat: 0, bursts: RUSH.bursts, slowT: 0, slowCd: 0, sleepers: [], hist: [], streak: 0, caught: 0, bestChain: 0, novaWant: null, novaCatches: 0 }; }
  function loadMaze(st) {
    const set = st.layout === 'wide' ? WIDE_MAZES : MAZES;
    const m = set[st.order[(st.level - 1) % set.length]];
    st.maze = m.rows.slice(); st.mazeName = m.name; st.mazeIndex = st.order[(st.level - 1) % MAZES.length]; st.sleepers = []; st.dustLeft = st.maze.join('').replace(/[^.o]/g, '').length; st.dustEaten = 0; st.bonusShown = 0; st.bonus = null;
    placeActors(st);
    if (mode === 'mouse') { st.drawing = true; st.penLeft = 6; st.penned = {}; st.mouse = null; } // Mouse Maze: you draw walls first, then the mouse is let loose
  }
  function find(st, ch) { for (let y = 0; y < st.maze.length; y++) { const x = st.maze[y].indexOf(ch); if (x >= 0) return [x, y]; } return null; }
  function placeActors(st) {
    const [px, py] = find(st, 'P'), [dx, dy] = find(st, '-');
    st.door = [dx, dy]; st.start = [px, py];
    st.comet = { x: px, y: py, dir: 'left', want: 'left', moving: true };
    st.wisps = WISPS.map((w, i) => ({ name: w.name, x: i === 0 ? dx : dx - 1 + ((i - 1) % 3), y: i === 0 ? dy - 1 : dy + 1, dir: 'left', mode: i === 0 ? 'out' : 'pen', wait: w.release * (st.relaxed ? 1.4 : 1) }));
    if (st.play === 'dash') { st.wisps = st.wisps.slice(0, st.beacons >= 15 ? 2 : st.beacons >= 10 ? 1 : 0); st.goal = farthest(st, px, py); st.dashT = 0; st.dashPar0 = st.goal.steps / speeds(st.level, st.relaxed).comet; }
    st.wave = 0; st.waveT = WAVES[0]; st.mode = 'scatter'; st.paleT = 0; st.chain = 0; st.hist = []; st.slowT = 0;
    for (const z of st.sleepers || []) if (z.state !== 'gone') z.state = 'doze';
  }
  // the open tile the most steps away from the start: where a Dash beacon goes
  function farthest(st, x0, y0) {
    const w = st.maze[0].length, seen = new Map([[x0 + ',' + y0, 0]]), q = [[x0, y0]]; let far = [x0, y0], fd = 0;
    while (q.length) { const [x, y] = q.shift(), d = seen.get(x + ',' + y); if (d > fd) { fd = d; far = [x, y]; }
      for (const [dx, dy] of Object.values(DIRS)) { const nx = ((x + dx) % w + w) % w, ny = y + dy, ch = (st.maze[ny] || '')[nx]; if (!ch || '#-G'.includes(ch) || seen.has(nx + ',' + ny)) continue; seen.set(nx + ',' + ny, d + 1); q.push([nx, ny]); } }
    return { x: far[0], y: far[1], steps: fd };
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
    if (i === 0 && s.duel && (w.mode === 'out' || w.mode === 'pale')) { // a person steers Nova: their turn is kept until the lane opens
      const nw = s.novaWant;
      if (nw && open(x + DIRS[nw][0], y + DIRS[nw][1], false)) w.dir = nw; else if (!open(x + DIRS[w.dir][0], y + DIRS[w.dir][1], false)) w.dir = opts[0];
      return;
    }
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
    if (s.drawing) return s; // Mouse Maze: the clock waits while you draw
    s.t += dt;
    if (s.phase === 'ready' || s.phase === 'dying' || s.phase === 'cleared') {
      s.phaseT -= dt; if (s.phaseT > 0) return s;
      if (s.phase === 'ready') { s.phase = 'play'; return s; }
      if (s.phase === 'dying') { if (s.lives <= 0) { s.phase = 'over'; emit('over', { score: s.score }); return s; } placeActors(s); }
      else { s.level++; loadMaze(s); emit('level', { level: s.level, maze: s.mazeName }); }
      s.phase = 'ready'; s.phaseT = 1.6; return s;
    }
    if (s.phase !== 'play') return s;
    if (s.play === 'drift') { const th = Math.min(RUSH.heatMax, Math.floor(s.t / DRIFT.rampEvery)); if (th > s.heat) { s.heat = th; s.heatPts = Math.max(s.heatPts, th * DRIFT.heatStep); } }
    const sp = speeds(s.level, s.relaxed), slow = s.slowT > 0 ? 0.4 : 1, drift = s.play === 'drift', hot = 1 + s.heat * (drift ? DRIFT.cometPerHeat : 0.05), wispHot = drift ? RUSH.wispStart + s.heat * DRIFT.wispPerHeat : s.play === 'rush' ? RUSH.wispStart + s.heat * 0.04 : 1;
    if (s.timeLeft !== null) { s.timeLeft -= dt; if (s.timeLeft <= 0) { s.timeLeft = 0; s.phase = 'over'; emit('time-up', { score: s.score }); emit('over', { score: s.score }); return s; } }
    if (s.slowT > 0) s.slowT -= dt; if (s.slowCd > 0) s.slowCd -= dt;
    if (s.paleT > 0) { s.paleT -= dt; if (s.paleT <= 0) { s.paleT = 0; for (const w of s.wisps) if (w.mode === 'pale') w.mode = 'out'; for (const z of s.sleepers) if (z.state === 'pale') z.state = 'doze'; } }
    else { s.waveT -= dt; if (s.waveT <= 0 && s.wave < WAVES.length) { s.wave++; s.mode = s.wave % 2 ? 'chase' : 'scatter'; s.waveT = WAVES[s.wave] ?? (s.play === 'rush' || s.play === 'drift' ? (s.wave = 3, WAVES[3]) : Infinity); for (const w of s.wisps) if (w.mode === 'out') w.dir = BACK[w.dir]; } }
    const c = s.comet;
    if (BACK[c.dir] === c.want) c.dir = c.want; // reversing works at once, anywhere in a lane
    const cx0 = c.x, cy0 = c.y;
    advance(c, (s.paleT > 0 ? sp.cometPale : sp.comet) * dt * slow * hot, steerComet, false);
    if (c.x !== cx0 || c.y !== cy0) { s.hist.push([c.x, c.y]); if (s.hist.length > 900) s.hist.shift(); }
    eat(); train(sp.comet * TICK * hot); mouseStep(dt);
    if (s.play === 'dash' && s.goal) { s.dashT += dt; if (Math.round(c.x) === s.goal.x && Math.round(c.y) === s.goal.y && Math.abs(c.x - s.goal.x) + Math.abs(c.y - s.goal.y) < 0.4) {
      const v = Math.max(DASH.floor, Math.round(DASH.base - s.dashT * DASH.perSecond)); add(v); s.beacons++; s.dashTotal += s.dashT; s.dashPar += s.dashPar0; s.goal = null;
      emit('beacon', { value: v, time: +s.dashT.toFixed(2), par: +s.dashPar0.toFixed(2), beacons: s.beacons });
      if (s.beacons >= DASH.beacons) { s.medal = medalOf(s.dashTotal, s.dashPar); s.phase = 'over'; emit('over', { score: s.score, time: +s.dashTotal.toFixed(2), medal: s.medal }); return s; }
      if (s.beacons % DASH.perMaze === 0) { s.phase = 'cleared'; s.phaseT = 1.2; emit('cleared', { level: s.level }); return s; }
      s.goal = farthest(s, Math.round(c.x), Math.round(c.y)); s.dashT = 0; s.dashPar0 = s.goal.steps / speeds(s.level, s.relaxed).comet; } }
    s.wisps.forEach((w, i) => {
      if (w.mode === 'pen' || w.mode === 'leave' || w.mode === 'home') return penMove(w, dt, sp);
      const inTunnel = cell(Math.round(w.x), Math.round(w.y)) === 't';
      const v = w.mode === 'eyes' ? sp.eyes : w.mode === 'pale' ? sp.pale : inTunnel ? sp.tunnel : sp.wisp;
      advance(w, v * dt * (w.mode === 'eyes' ? 1 : slow * wispHot), (e) => steerWisp(e, i), w.mode === 'eyes');
    });
    hits(); nearMiss();
    if (s.bonus) { s.bonus.t -= dt; if (s.bonus.t <= 0) s.bonus = null; }
    return s;
  }
  // ---- Mouse Maze (a themed level for the 1959 TX-0 'Mouse in the Maze'): draw up to six walls with the pointer as a light pen (never cutting off a lane), then the mouse runs the maze for cheese, and you chase it too.
  function lanesConnected() {
    const w = W(), seen = new Set([s.start.join()]), q = [s.start.slice()];
    while (q.length) { const [x, y] = q.pop(); for (const [dx, dy] of Object.values(DIRS)) { const nx = ((x + dx) % w + w) % w, ny = y + dy, ch = (s.maze[ny] || '')[nx], k = nx + ',' + ny; if (!ch || '#-G'.includes(ch) || seen.has(k)) continue; seen.add(k); q.push([nx, ny]); } }
    return s.maze.every((r, y) => [...r].every((ch, x) => (ch !== '.' && ch !== 'o') || seen.has(x + ',' + y)));
  }
  const setCh = (x, y, ch) => { s.maze[y] = s.maze[y].slice(0, x) + ch + s.maze[y].slice(x + 1); };
  const recount = () => { s.dustLeft = s.maze.join('').replace(/[^.o]/g, '').length; };
  function penTile(x, y) {
    if (!s || !s.drawing || y < 0 || y >= H() || x < 0 || x >= W()) return false; const k = x + ',' + y, ch = s.maze[y][x];
    if (s.penned[k]) { setCh(x, y, s.penned[k]); delete s.penned[k]; s.penLeft++; recount(); emit('pen', { x, y, on: false }); return true; }
    if (s.penLeft <= 0 || (ch !== '.' && ch !== '_') || Math.abs(x - s.start[0]) + Math.abs(y - s.start[1]) < 2) return false;
    setCh(x, y, '#'); if (!lanesConnected()) { setCh(x, y, ch); emit('pen', { x, y, on: false, refused: true }); return false; }
    s.penned[k] = ch; s.penLeft--; recount(); emit('pen', { x, y, on: true }); return true;
  }
  function releaseMouse() { if (!s || !s.drawing) return false; s.drawing = false; s.phase = 'ready'; s.phaseT = 1.6; s.mouse = { x: s.start[0], y: s.start[1], fx: s.start[0], fy: s.start[1], to: null, p: 0, freeze: 0, dx: 1 }; emit('release', { walls: Object.keys(s.penned).length }); return true; }
  function mouseNext(m) { // the nearest cheese by lane (no tunnels), as the first step to take
    const prev = new Map([[m.x + ',' + m.y, null]]), q = [[m.x, m.y]];
    while (q.length) { const [x, y] = q.shift(); if ((x !== m.x || y !== m.y) && s.maze[y][x] === '.') { let k = x + ',' + y, step = [x, y]; while (prev.get(k)) { step = k.split(',').map(Number); k = prev.get(k); } return step; }
      for (const [dx, dy] of Object.values(DIRS)) { const nx = x + dx, ny = y + dy, ch = (s.maze[ny] || '')[nx], k = nx + ',' + ny; if (!ch || '#-G'.includes(ch) || prev.has(k)) continue; prev.set(k, x + ',' + y); q.push([nx, ny]); } }
    return null;
  }
  function mouseStep(dt) {
    const m = s.mouse; if (!m || s.phase !== 'play') return; if (m.freeze > 0) { m.freeze -= dt; return; }
    for (const w of s.wisps) if (w.mode === 'out' && Math.abs(w.x - m.fx) + Math.abs(w.y - m.fy) < 0.8) { m.freeze = 1.6; emit('squeak', {}); return; }
    let left = 0.8 * speeds(s.level, s.relaxed).comet * dt;
    while (left > 0 && s.phase === 'play') {
      if (!m.to) { m.to = mouseNext(m); m.p = 0; if (!m.to) break; }
      const len = 1 - m.p; if (left < len) { m.p += left; left = 0; } else { left -= len; m.x = m.to[0]; m.y = m.to[1]; m.to = null; m.p = 0; if (s.maze[m.y][m.x] === '.') { setCh(m.x, m.y, '_'); s.dustLeft--; s.dustEaten++; s.cheese++; add(POINTS.dust); emit('cheese', { x: m.x, y: m.y }); if (s.dustLeft === 0) { s.phase = 'cleared'; s.phaseT = 1.8; emit('cleared', { level: s.level }); } } }
    }
    m.fx = m.x + (m.to ? (m.to[0] - m.x) * m.p : 0); m.fy = m.y + (m.to ? (m.to[1] - m.y) * m.p : 0); if (m.to && m.to[0] !== m.x) m.dx = Math.sign(m.to[0] - m.x);
  }
  function eat() {
    const c = s.comet, x = ((Math.round(c.x) % W()) + W()) % W(), y = Math.round(c.y), ch = cell(x, y);
    if (Math.abs(c.x - Math.round(c.x)) + Math.abs(c.y - Math.round(c.y)) > 0.35) return;
    if (ch === '.' || ch === 'o') {
      s.maze[y] = s.maze[y].slice(0, x) + '_' + s.maze[y].slice(x + 1); s.dustLeft--; s.dustEaten++;
      if (ch === '.') add(POINTS.dust); else { add(POINTS.star); power(); }
      if (++s.streak % (s.play === 'drift' ? DRIFT.waveEvery : RUSH.surgeEvery) === 0) sendHome('surge');
      if ((s.dustEaten === 60 || s.dustEaten === 140) && !s.bonus) { const [bx, by] = s.start; s.bonus = { x: bx, y: by, t: speeds(s.level, s.relaxed).bonusFor, value: POINTS.bonus[Math.min(s.level - 1, POINTS.bonus.length - 1)] }; s.bonusShown++; emit('bonus-appears', { value: s.bonus.value }); }
      if (s.dustLeft === 0 && s.play !== 'rush' && s.play !== 'dash' && s.play !== 'drift') { s.phase = 'cleared'; s.phaseT = 1.8; emit('cleared', { level: s.level }); }
    }
    if (s.play === 'rush' || s.play === 'drift') halves();
    if (s.bonus && Math.round(c.x) === s.bonus.x && Math.round(c.y) === s.bonus.y) { add(s.bonus.value); emit('bonus', { value: s.bonus.value }); if (s.bonus.refill) refill(s.bonus.refill); s.bonus = null; }
  }
  // rush: a half with no stardust left calls a bonus comet to the other half; catching it refills the empty half and drops in dozing wisps
  const sideOf = (x) => (x <= (s.maze[0].length >> 1) ? 'left' : 'right'); // the middle lane counts as left, as it always did on the 19-wide mazes
  function halves() {
    const left = { left: 0, right: 0 };
    s.maze.forEach((r) => [...r].forEach((ch, x) => { if (ch === '.' || ch === 'o') left[sideOf(x)]++; }));
    for (const side of ['left', 'right']) {
      if (left[side] || (s.bonus && s.bonus.refill === side)) continue;
      if (!left.left && !left.right) { refill('left'); refill('right'); return; }
      const other = side === 'left' ? 'right' : 'left', spots = lanes((x, y) => sideOf(x) === other && Math.hypot(x - s.comet.x, y - s.comet.y) > 5);
      const [bx, by] = spots[Math.floor(rand() * spots.length)] || s.start;
      s.bonus = { x: bx, y: by, t: 14, value: 500, refill: side }; emit('bonus-appears', { value: 500, refill: side });
    }
  }
  function lanes(ok) { const out = []; s.maze.forEach((r, y) => [...r].forEach((ch, x) => { if ((ch === '_' || ch === '.') && ok(x, y)) out.push([x, y]); })); return out; }
  function refill(side) {
    const base = (s.layout === 'wide' ? WIDE_MAZES : MAZES)[s.mazeIndex].rows;
    s.maze = s.maze.map((r, y) => [...r].map((ch, x) => (sideOf(x) === side && ch === '_' && (base[y][x] === '.' || base[y][x] === 'o') ? base[y][x] : ch)).join(''));
    s.dustLeft = s.maze.join('').replace(/[^.o]/g, '').length;
    const spots = lanes((x, y) => sideOf(x) === side && Math.hypot(x - s.comet.x, y - s.comet.y) > 6 && y !== s.door[1] - 1);
    for (let k = 0; k < RUSH.sleepers && spots.length; k++) { const [x, y] = spots.splice(Math.floor(rand() * spots.length), 1)[0]; s.sleepers.push({ x, y, state: 'doze', id: s.sleepers.length }); }
    emit('refill', { side });
  }
  // dozing wisps: harmless until the comet passes close, then they fall in behind it as a train that is deadly to turn back into
  function train(stepPerTick) {
    const gap = Math.max(1, Math.ceil(1.25 / Math.max(0.01, stepPerTick)));
    let k = s.sleepers.filter((z) => z.state === 'trail').length;
    for (const z of s.sleepers) if (z.state === 'doze' && s.hist.length > (k + 1) * gap && Math.abs(z.x - s.comet.x) + Math.abs(z.y - s.comet.y) < 1) { z.state = 'trail'; z.k = ++k; emit('woke', { train: k }); }
    for (const z of s.sleepers) if (z.state === 'trail') { const p = s.hist[s.hist.length - 1 - z.k * gap]; if (p) { z.x = p[0]; z.y = p[1]; } }
  }
  function sendHome(why) {
    for (const w of s.wisps) if (w.mode === 'out') w.mode = 'eyes';
    for (const z of s.sleepers) if (z.state === 'trail') z.state = 'doze';
    emit(why);
  }
  function nearMiss() {
    if (s.phase !== 'play' || s.slowCd > 0) return;
    const c = s.comet, d = Math.min(9, ...s.wisps.filter((w) => w.mode === 'out').map((w) => Math.abs(w.x - c.x) + Math.abs(w.y - c.y)));
    if (d < 1.6) { s.slowT = 0.45; s.slowCd = 4; emit('near'); }
  }
  function power() {
    s.paleT = speeds(s.level, s.relaxed).paleFor; s.chain = 0; emit('power');
    for (const z of s.sleepers) if (z.state === 'trail' || z.state === 'doze') z.state = 'pale';
    for (const w of s.wisps) if (w.mode === 'out' || w.mode === 'pale') { if (w.mode === 'out') w.dir = BACK[w.dir]; w.mode = 'pale'; }
  }
  function hits() {
    if (s.phase !== 'play') return;
    const c = s.comet;
    for (const w of s.wisps) {
      if (w.mode !== 'out' && w.mode !== 'pale') continue;
      let dx = Math.abs(w.x - c.x); dx = Math.min(dx, W() - dx);
      if (dx + Math.abs(w.y - c.y) > 0.7) continue;
      if (w.mode === 'pale') { const v = chainValue(); add(v); w.mode = 'eyes'; if (i0(w) === 0 && s.duel) s.novaWant = null; emit('caught', { wisp: w.name, value: v, chain: s.chain }); continue; }
      return lose(w.name);
    }
    for (const z of s.sleepers) {
      if (z.state !== 'trail' && z.state !== 'pale') continue;
      if (Math.abs(z.x - c.x) + Math.abs(z.y - c.y) > 0.6) continue;
      if (z.state === 'pale') { z.state = 'gone'; const v = chainValue(); add(v); emit('caught', { wisp: 'dozer', value: v, chain: s.chain }); }
      else return lose('the train');
    }
  }
  const i0 = (w) => s.wisps.indexOf(w);
  function chainValue() { const v = 200 * 2 ** Math.min(s.chain, 4); s.chain++; s.caught++; s.bestChain = Math.max(s.bestChain, s.chain); return v; }
  function lose(by) {
    s.lives--; s.phase = 'dying'; s.phaseT = 1.6; s.bonus = null; s.streak = 0; s.heatPts = Math.max(0, s.heatPts - 2 * RUSH.heatStep); s.heat = Math.min(RUSH.heatMax, Math.floor(s.heatPts / RUSH.heatStep));
    if (by === 'Nova' && s.duel) s.novaCatches++;
    emit('hit', { wisp: by, lives: s.lives });
  }
  function add(v) { if (s.play === 'rush' || s.play === 'drift') { v = Math.round(v * (1 + s.heat * (s.play === 'drift' ? 0.12 : 0.25))); s.heatPts += v; s.heat = Math.min(RUSH.heatMax, Math.floor(s.heatPts / (s.play === 'drift' ? DRIFT.heatStep : RUSH.heatStep))); } s.score += v; if (s.nextLife) { if (s.score >= s.nextLife) { s.nextLife = Math.round(s.nextLife * 1.6); s.lives = Math.min(9, s.lives + 1); emit('extra-life'); } } else if (!s.extraGiven && s.score >= POINTS.extraLife) { s.extraGiven = true; s.lives++; emit('extra-life'); } }
  s = fresh();
  return g;
}

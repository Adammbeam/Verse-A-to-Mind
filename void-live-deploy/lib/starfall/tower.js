// Starfall Stacks · Tower mode: Stack Tower folded into Starfall. A shard slides back and forth above the tower; drop it, and any part hanging
// past the shard below is cut off. Verse's take beats the old page: a drop within a tenth of a cell is perfect (it snaps in place and scores
// double), three perfect drops in a row grow the shard back by one cell, the slide speeds up as the tower climbs, and the best is kept per device.
// Pure: no DOM, no clock. Widths and positions are in well cells (the well is 10 wide).
// speed climbs quickly at first and then flattens (4 cells a second, 9 at the very top, about 7 at height 40), so the high floors stay readable instead of blurring
export const TOWER = { cols: 10, start: 4, speed: 4, maxSpeed: 9, ease: 40, perfect: 0.1, growEvery: 3 };
export const speedAt = (height) => TOWER.speed + (TOWER.maxSpeed - TOWER.speed) * (1 - Math.exp(-height / TOWER.ease));
export function createTower() {
  let s;
  const g = {
    get state() { return s; },
    newGame() { s = { v: 1, phase: 'play', tower: [{ x: 3, w: TOWER.start }], cur: { x: 0, w: TOWER.start, dir: 1 }, score: 0, height: 0, perfects: 0, streak: 0, bestStreak: 0, time: 0, events: [], evN: 0 }; return g; },
    tick(dt = 1 / 60) {
      if (s.phase !== 'play') return s; s.time += dt;
      const c = s.cur, v = speedAt(s.height);
      c.x += c.dir * v * dt;
      if (c.x <= 0) { c.x = 0; c.dir = 1; } if (c.x + c.w >= TOWER.cols) { c.x = TOWER.cols - c.w; c.dir = -1; }
      return s;
    },
    drop() {
      if (s.phase !== 'play') return null;
      const top = s.tower[s.tower.length - 1], c = s.cur;
      let left = Math.max(c.x, top.x), right = Math.min(c.x + c.w, top.x + top.w);
      const perfect = Math.abs(c.x - top.x) <= TOWER.perfect;
      if (perfect) { left = top.x; right = top.x + Math.min(c.w, top.w); }
      const w = right - left;
      if (w <= 0.05) { s.phase = 'over'; emit('over', { height: s.height, score: s.score }); return 'miss'; }
      let nw = w;
      if (perfect) { s.perfects++; s.streak++; s.bestStreak = Math.max(s.bestStreak, s.streak); if (s.streak % TOWER.growEvery === 0) nw = Math.min(TOWER.start, w + 1); } else s.streak = 0;
      const nx = Math.min(left, TOWER.cols - nw);
      s.tower.push({ x: nx, w: nw }); s.height++;
      const gain = perfect ? 2 : 1; s.score += gain;
      emit('drop', { perfect, cut: +(c.w - w).toFixed(2), width: +nw.toFixed(2), gain, streak: s.streak, grew: nw > w });
      s.cur = { x: s.height % 2 ? TOWER.cols - nw : 0, w: nw, dir: s.height % 2 ? -1 : 1 };
      return perfect ? 'perfect' : 'cut';
    },
    save: () => JSON.stringify(s),
    load(text) { const o = JSON.parse(text); if (!o || o.v !== 1 || !Array.isArray(o.tower)) throw new Error('not a Tower save'); s = o; return g; },
  };
  function emit(type, extra) { s.evN++; s.events.push({ n: s.evN, type, ...extra }); if (s.events.length > 20) s.events.shift(); }
  return g.newGame();
}

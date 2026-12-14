// Verse planets 7-8: Orbit Arena's Star Duel and Memory Pairs. The duel flies on Orbit Arena's own rules (lib/orbit-arena/engine.js):
// the star's inverse-square pull on ships and torpedoes, wrap-around space, eight torpedoes that reload, hyperspace, and the Verse pilot.
// Memory Pairs keeps the classic rule (turn two cards; a match stays up, a miss turns back) on a bigger board whose faces are Verse sprites.
import { createArena, SIZE, PHYS } from '../orbit-arena/engine.js';
import { ship, sun, torp, card, FACES } from './art-more.js';
import { debris, glowText, rr } from './art.js';
import { NAMES } from './zones-a.js';
Object.assign(NAMES, { torp: 'photon bolt', card: 'card', key: 'brass key' });
const plural = (n, k) => n + ' ' + (NAMES[k] || 'star') + (n === 1 ? '' : 's');

// ---- Orbit Arena: land hits on the Verse pilot before it lands three on you; mind the star ----
function duel(api) {
  const A = createArena({ mode: 'duel', seed: (api.rand() * 4294967296) >>> 0, level: api.lap > 1 ? 'normal' : 'easy' }), s = A.state; s.to = 99;
  const K = 360 / SIZE, OY = 30, goal = 1 + api.lap; let mine = 0, theirs = 0, aim = null, junk = [], shot = 0, slow = 0;
  const P = (x, y) => [x * K, OY + y * K];
  const keyOf = { left: 'left', right: 'right', up: 'thrust', act: 'fire', down: 'hyper', alt: 'hyper' };
  return {
    goal: () => 'Hits ' + Math.min(mine, goal) + '/' + goal + ' · Verse ' + theirs + '/3',
    start(c) { for (let i = 0; i < c.debris; i++) { const a = (i / c.debris) * 6.283, r = 170 + (i % 3) * 50; junk.push({ x: SIZE / 2 + Math.cos(a) * r, y: SIZE / 2 + Math.sin(a) * r, vx: -Math.sin(a) * 150, vy: Math.cos(a) * 150, kind: c.kind, i }); } },
    crossText: (c) => plural(c.debris, c.kind) + ' fall into orbit: shoot them for points',
    update(dt) {
      if (aim) { const me = s.ships[0], want = Math.atan2(aim.y - me.y, aim.x - me.x), off = Math.atan2(Math.sin(want - me.a), Math.cos(want - me.a));
        s.keys[0].left = off < -0.1; s.keys[0].right = off > 0.1; s.keys[0].thrust = Math.abs(off) < 0.7 && Math.hypot(aim.x - me.x, aim.y - me.y) > 90; }
      slow = Math.max(0, slow - dt); A.tick(dt * (0.85 + api.speed * 0.15));
      if (slow > 0) s.ships[1].cool = Math.max(s.ships[1].cool, 0.4);
      for (const j of junk) { const g = A.pull(j); j.vx += g[0] * dt; j.vy += g[1] * dt; j.x = (j.x + j.vx * dt + SIZE) % SIZE; j.y = (j.y + j.vy * dt + SIZE) % SIZE; if (Math.hypot(j.x - SIZE / 2, j.y - SIZE / 2) < PHYS.star + 6) j.dead = true;
        for (const o of s.shots) if (o.from === 0 && o.life > 0 && Math.hypot(o.x - j.x, o.y - j.y) < 22) { j.dead = true; o.life = 0; shot++; const [px, py] = P(j.x, j.y); api.score(250, px, py); api.good(0.15); api.burst(px, py, '#ffd86b', 16, 140); api.beep(900, 0.06); } }
      junk = junk.filter((j) => !j.dead);
      for (const e of s.events.splice(0)) {
        if (e.type === 'hit') { const [px, py] = P(e.x || 400, e.y || 400); if (e.side === 0) { mine++; api.score(e.why === 'star' ? 900 : 1200, px, py, e.why === 'star' ? 'Into the star!' : 'Hit!'); api.good(0.4); api.shake(0.25); api.beep(1000, 0.2, 'triangle'); if (mine >= goal) return api.clear(); }
          else { theirs++; api.say(e.why === 'star' ? 'The star got you' : 'Verse hit you', '#ff5d73'); api.shake(0.3); api.beep(160, 0.3, 'sawtooth'); if (theirs >= 3) return api.fail('The Verse pilot won the duel'); } }
        else if (e.type === 'boom') { const [px, py] = P(e.x, e.y); api.burst(px, py, e.side ? '#ff7ad9' : '#5ee7ff', 30, 200); }
        else if (e.type === 'hyper') { const [px, py] = P(e.x, e.y); api.burst(px, py, '#c9b8ff', 12, 90); }
        else if (e.type === 'fire' && e.side === 0) api.beep(700, 0.03); }
    },
    draw(g) {
      const t = api.t; g.strokeStyle = 'rgba(122,167,255,.25)'; g.lineWidth = 1; rr(g, 0.5, OY + 0.5, 359, 359, 10); g.stroke();
      const [sx, sy] = P(SIZE / 2, SIZE / 2); sun(g, sx, sy, PHYS.star * K * 1.1, t);
      for (const j of junk) { const [x, y] = P(j.x, j.y); debris(g, j.kind, x, y, 20, t, j.i); }
      for (const o of s.shots) { const [x, y] = P(o.x, o.y); torp(g, x, y, 2.4, o.from ? '#ff7ad9' : '#5ee7ff', t); }
      s.ships.forEach((sh, i) => { if (!sh.alive) return; const [x, y] = P(sh.x, sh.y); if (sh.safe > 0 && Math.sin(t * 30) > 0) return; ship(g, x, y, sh.a, 12, i, sh.thrusting, t); });
      const me = s.ships[0]; for (let i = 0; i < PHYS.ammo; i++) { g.fillStyle = i < me.ammo ? '#5ee7ff' : 'rgba(255,255,255,.12)'; rr(g, 20 + i * 14, OY + 372, 10, 5, 2); g.fill(); }
      glowText(g, me.hyper > 0 ? 'hyperspace ' + me.hyper.toFixed(1) : 'hyperspace ready', 340, OY + 376, 11, me.hyper > 0 ? '#8a84b8' : '#c9b8ff', 'right', 'transparent');
      glowText(g, '← → turn · ↑ thrust · Space fires · ↓ hyperspace', 180, OY + 400, 11, '#d9d3f7', 'center', 'transparent');
      glowText(g, 'or hold a finger where to fly, tap to fire', 180, OY + 418, 11, '#8a84b8', 'center', 'transparent');
      for (let i = 0; i < 3; i++) { g.fillStyle = i < theirs ? '#ff7ad9' : 'rgba(255,122,217,.15)'; g.beginPath(); g.arc(180 - 16 + i * 16, OY + 446, 5, 0, 7); g.fill(); }
    },
    press(k) { if (keyOf[k]) A.press(0, keyOf[k]); },
    release(k) { if (keyOf[k]) A.release(0, keyOf[k]); },
    pointer(type, x, y, info) { const p = { x: x / K, y: (y - OY) / K };
      if (type === 'down') { aim = p; return true; } if (type === 'move') { if (aim) aim = p; return true; }
      if (type === 'up') { aim = null; for (const k of ['left', 'right', 'thrust']) A.release(0, k); if (!info.moved) { A.press(0, 'fire'); setTimeout(() => A.release(0, 'fire'), 40); } return true; } },
    usePower() { const me = s.ships[0]; me.ammo = PHYS.ammo; me.safe = 4; slow = 4; return true; },
    result: () => ({ debris: mine * 2 + shot, kind: 'torp' }),
    state: () => ({ mine, theirs, goal, junk: junk.length, ammo: s.ships[0].ammo, alive: s.ships.map((o) => o.alive), me: [Math.round(s.ships[0].x), Math.round(s.ships[0].y)] }),
  };
}

// ---- Memory Pairs: turn two cards, keep the pairs; a run of matches climbs the combo, carried pieces make the golden pairs ----
function pairs(api) {
  const COLS = 4, ROWS = api.lap > 1 ? 5 : 4, N = COLS * ROWS, CW = 72, CH = 92, GX = (360 - COLS * (CW + 10) + 10) / 2, GY = 30;
  let cards = [], cur = 0, open = [], back = 0, found = 0, streak = 0, misses = 0, peek = 0, done = false, gold = 0;
  return {
    goal: () => 'Pairs ' + found + '/' + N / 2,
    start(c) { gold = Math.min(2, Math.max(1, Math.ceil(c.debris / 3)));
      const faces = []; for (let i = 0; i < N / 2; i++) faces.push(i < gold ? { kind: c.kind, i } : { f: (i * 5 + Math.floor(api.rand() * 12)) % FACES.length });
      const ids = new Set(); faces.forEach((f, i) => { if (f.f !== undefined) { while (ids.has(f.f)) f.f = (f.f + 1) % FACES.length; ids.add(f.f); } });
      cards = faces.flatMap((f, i) => [0, 1].map(() => ({ pair: i, face: f, up: 0, want: 0, gone: false, gold: f.kind !== undefined })));
      for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(api.rand() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; } },
    crossText: (c) => plural(c.debris, c.kind) + ' hide on golden pairs: worth double',
    update(dt) {
      peek = Math.max(0, peek - dt); for (const cd of cards) { const w = cd.gone || cd.want || peek > 0 ? 1 : 0; cd.up += Math.sign(w - cd.up) * Math.min(Math.abs(w - cd.up), dt * 6); }
      if (back > 0) { back -= dt; if (back <= 0) { for (const i of open) cards[i].want = 0; open = []; } }
    },
    draw(g) {
      const t = api.t;
      cards.forEach((cd, i) => { const x = GX + (i % COLS) * (CW + 10), y = GY + Math.floor(i / COLS) * (CH + 10);
        if (cd.gone && cd.up >= 1) { g.globalAlpha = 0.55; }
        const face = cd.face.kind !== undefined ? (q, a, b, w, tt) => debris(q, cd.face.kind, a, b, w * 0.55, tt, cd.face.i) : (q, a, b, w, tt) => FACES[cd.face.f](q, a, b, w, tt);
        card(g, x, y, CW, CH, cd.up, face, t, cd.gone ? 0.6 + 0.4 * Math.sin(t * 3 + i) : cd.gold && cd.up > 0.5 ? 1 : 0, i === cur ? 0.6 + 0.4 * Math.sin(t * 6) : 0);
        g.globalAlpha = 1; if (i === cur && !cd.gone) { g.strokeStyle = '#ffd86b'; g.lineWidth = 2; rr(g, x - 4, y - 4, CW + 8, CH + 8, 10); g.stroke(); } });
      glowText(g, streak > 1 ? 'Streak ×' + streak : misses ? misses + ' miss' + (misses === 1 ? '' : 'es') : 'Find the pairs', 180, GY + ROWS * (CH + 10) + 10, 13, streak > 1 ? '#ffd86b' : '#d9d3f7', 'center', 'transparent');
    },
    flip(i) {
      const cd = cards[i]; if (done || !cd || cd.gone || cd.want || back > 0) return;
      if (open.length === 2) return; cd.want = 1; open.push(i); api.beep(520 + open.length * 80, 0.04);
      if (open.length < 2) return;
      const [a, b] = open.map((k) => cards[k]), x = GX + (i % COLS) * (CW + 10) + CW / 2, y = GY + Math.floor(i / COLS) * (CH + 10) + CH / 2;
      if (a.pair === b.pair) { a.gone = b.gone = true; open = []; found++; streak++; api.score((a.gold ? 600 : 300) * Math.min(streak, 5), x, y); api.good(0.15 + streak * 0.05); api.burst(x, y, a.gold ? '#ffd86b' : '#c9b8ff', 18, 160); api.beep(880 + streak * 60, 0.12, 'triangle');
        if (streak === 4) api.star(x, y); if (found === N / 2) { done = true; api.score(1500, 180, 200, 'Board clear!'); api.clear(); } }
      else { streak = 0; misses++; back = 0.75; api.beep(200, 0.1); }
    },
    press(k) { const m = { left: -1, right: 1, up: -COLS, down: COLS }[k]; if (m) cur = (cur + m + N) % N; else if (k === 'act') this.flip(cur); },
    pointer(type, x, y) { if (type !== 'up') return type === 'down'; const cx = Math.floor((x - GX) / (CW + 10)), cy = Math.floor((y - GY) / (CH + 10));
      if (cx >= 0 && cx < COLS && cy >= 0 && cy < ROWS) { cur = cy * COLS + cx; this.flip(cur); } return true; },
    usePower() { if (back > 0 || open.length) return false; peek = 1.6; return true; },
    result: () => ({ debris: found + streak, kind: 'card' }),
    state: () => ({ found, pairs: N / 2, misses, streak, open: open.length, cur, layout: cards.map((c) => c.pair) }),
  };
}

const icon = (f) => f;
export const ZONES = [
  { id: 'orbit', name: 'Orbit Arena', game: '/games/orbit-arena/', color: '#5ee7ff', hue: 230, make: duel, icon: icon((g, x, y, t) => { sun(g, x, y, 6, t); ship(g, x + Math.cos(t) * 16, y + Math.sin(t) * 16, t + 1.6, 7, 0, true, t); }) },
  { id: 'memory', name: 'Memory Pairs', game: '/games/memory-pairs/', color: '#9ff6ff', hue: 200, make: pairs, icon: icon((g, x, y, t) => { card(g, x - 15, y - 13, 18, 24, 0, () => {}, t); card(g, x - 2, y - 11, 18, 24, 1, (q, a, b, w, tt) => FACES[0](q, a, b, w, tt), t); }) },
];

// Verse Pong rules: one paddle game for the whole Paddle & Ball family (Tennis for Two 1958, the Odyssey 1972, Pong 1972,
// Pong Doubles 1973, the Pong-chip consoles' hockey and squash, 1975-78). No original code, text or art is used.
// Classic: angle from where the ball meets the paddle, the rally speeds it up, and paddle motion adds curve (spin).
// Doubles: two paddles a side. Hockey: a goalie and a forward, end walls with a goal mouth. Squash: one front wall, hits alternate.
// Tennis: a side view like Tennis for Two: gravity, a net, one bounce allowed, a racket you move in your half.
// Pure rules, no page: the page draws state and calls setTarget/press/tick. Side 1 is the Verse player unless two people play.
import { rng, clamp } from '../game-kit.js';

export const W = 800, H = 450;
export const MODES = {
  classic: { label: 'Classic', to: 7 }, doubles: { label: 'Doubles', to: 7 }, hockey: { label: 'Hockey', to: 5 },
  squash: { label: 'Squash', to: 9 }, tennis: { label: 'Tennis', to: 4 },
};
export const LEVELS = { easy: { err: 60, speed: 300 }, normal: { err: 30, speed: 420 }, hard: { err: 10, speed: 560 } };
export const PHYS = { pad: 84, padW: 14, padSpeed: 620, ball: 9, base: 330, maxMul: 2.3, spin: 0.9, gravity: 900, ground: 400, netX: 400, netTop: 330, racket: 36, goal: [150, 300] };

function padsFor(mode) {
  const P = (side, x, h = PHYS.pad, link = 0) => ({ side, x, y: H / 2, h, link, vy: 0 });
  if (mode === 'doubles') return [P(0, 40), P(0, 250, 70, 1), P(1, 760), P(1, 550, 70, 1)];
  if (mode === 'hockey') return [P(0, 46, 70), P(0, 300, 70, 1), P(1, 754, 70), P(1, 500, 70, 1)];
  if (mode === 'squash') return [P(0, 150), P(1, 260)];
  if (mode === 'tennis') return [{ side: 0, x: 150, y: 330, vx: 0, vy: 0 }, { side: 1, x: 650, y: 330, vx: 0, vy: 0 }];
  return [P(0, 40), P(1, 760)];
}

export function createMatch({ mode = 'classic', seed = 1, p2 = 'verse', level = 'normal' } = {}) {
  const M = MODES[mode] || MODES.classic, R = rng(seed);
  const s = { mode, label: M.label, to: M.to, p2, level, phase: 'play', t: 0, score: [0, 0], rally: 0, longest: 0, serveT: 0.8, server: 0, turn: 0,
    ball: { x: W / 2, y: H / 2, vx: 0, vy: 0, spin: 0, live: false, bounces: 0, side: 0, last: -1, inArea: false }, pads: padsFor(mode), targets: [{ y: H / 2, x: 150 }, { y: H / 2, x: 650 }], keys: [{}, {}], events: [], winner: -1 };
  const ev = (e) => { s.events.push(e); if (s.events.length > 40) s.events.shift(); };
  const tennis = mode === 'tennis';

  function serve() {
    const b = s.ball, dir = s.server ? -1 : 1; Object.assign(b, { spin: 0, live: true, bounces: 0, last: -1, inArea: false });
    if (tennis) { const p = s.pads[s.server]; Object.assign(b, { x: p.x + dir * 20, y: 230, vx: dir * 300, vy: -260, side: s.server, last: s.server }); }
    else if (mode === 'squash') Object.assign(b, { x: 330, y: H / 2, vx: PHYS.base, vy: (R() - 0.5) * 300 }), s.turn = s.server;
    else Object.assign(b, { x: W / 2, y: H / 2 + (R() - 0.5) * 120, vx: dir * PHYS.base, vy: (R() - 0.5) * 320 });
    s.rally = 0; ev({ type: 'serve', side: s.server });
  }
  function point(win, why) {
    s.score[win]++; s.ball.live = false; s.longest = Math.max(s.longest, s.rally); ev({ type: 'point', side: win, why, rally: s.rally });
    if (s.score[win] >= s.to && (!tennis || s.score[win] - s.score[1 - win] >= 2)) { s.phase = 'over'; s.winner = win; ev({ type: 'over', winner: win }); return; }
    s.server = mode === 'squash' || tennis ? win : 1 - win; s.serveT = 1;
  }
  const mul = () => Math.min(PHYS.maxMul, 1 + s.rally * 0.06);

  function think(dt) { // the Verse player, side 1
    const L = LEVELS[level] || LEVELS.normal, b = s.ball, T = s.targets[1];
    if (tennis) { const me = s.pads[1]; let lx = b.x, ly = b.y, vx = b.vx, vy = b.vy;
      for (let i = 0; i < 120 && b.live; i++) { vy += PHYS.gravity / 60; lx += vx / 60; ly += vy / 60; if (ly > PHYS.ground - 60 && vy > 0 && lx > PHYS.netX) break; }
      T.x = clamp(lx + 26 + Math.sin(s.t * 2) * L.err * 0.3, PHYS.netX + 40, W - 30); T.y = clamp(b.x > PHYS.netX ? b.y + 10 : 300, 200, PHYS.ground - 20); return me; }
    const mine = s.pads.filter((p) => p.side === 1 && !p.link)[0] || s.pads[1];
    if (mode === 'squash' && s.turn !== 1) { T.y = H / 2; return; }
    let x = b.x, y = b.y, vx = b.vx * mul(), vy = b.vy * mul(); const goal = mode === 'squash' ? mine.x : mine.x;
    const coming = mode === 'squash' ? vx < 0 : vx > 0;
    for (let i = 0; i < 240 && coming; i++) { x += vx / 60; y += vy / 60; if (y < 10 || y > H - 10) vy = -vy; if (mode === 'squash' ? x <= goal : x >= goal) break; if (x > W - 10) vx = -vx; }
    T.y = coming ? y + Math.sin(s.t * 1.7 + s.rally) * L.err : H / 2 + (b.y - H / 2) * 0.3;
  }

  function movePads(dt) {
    const L = LEVELS[level] || LEVELS.normal;
    for (const side of [0, 1]) { const k = s.keys[side], T = s.targets[side];
      if (k.up) T.y -= 700 * dt; if (k.down) T.y += 700 * dt; if (k.left) T.x -= 600 * dt; if (k.right) T.x += 600 * dt;
      T.y = clamp(T.y, 0, H); T.x = clamp(T.x, 0, W); }
    for (const p of s.pads) { const T = s.targets[p.side], max = (p.side === 1 && s.p2 === 'verse' ? L.speed : PHYS.padSpeed) * dt;
      if (tennis) { const lo = p.side ? PHYS.netX + 30 : 20, hi = p.side ? W - 20 : PHYS.netX - 30, tx = clamp(T.x, lo, hi), ty = clamp(T.y, 180, PHYS.ground - 10);
        const dx = clamp(tx - p.x, -max, max), dy = clamp(ty - p.y, -max, max); p.vx = dx / dt; p.vy = dy / dt; p.x += dx; p.y += dy; continue; }
      const ty = clamp(T.y + (p.link ? 0 : 0), p.h / 2, H - p.h / 2), dy = clamp(ty - p.y, -max, max); p.vy = dy / dt; p.y += dy; }
  }

  function hitPads(px) {
    const b = s.ball;
    for (const p of s.pads) {
      if (mode === 'squash' && p.side !== s.turn) continue;
      const toward = mode === 'squash' ? b.vx < 0 : p.side === 0 ? b.vx < 0 : b.vx > 0; if (!toward) continue;
      const face = p.side === 0 || mode === 'squash' ? p.x + PHYS.padW / 2 : p.x - PHYS.padW / 2;
      const crossed = mode === 'squash' || p.side === 0 ? px >= face - 1 && b.x - PHYS.ball <= face : px <= face + 1 && b.x + PHYS.ball >= face;
      if (!crossed || Math.abs(b.y - p.y) > p.h / 2 + PHYS.ball) continue;
      const off = (b.y - p.y) / (p.h / 2), dir = mode === 'squash' || p.side === 0 ? 1 : -1;
      b.vx = dir * PHYS.base; b.vy = off * 330; b.spin = clamp(p.vy * PHYS.spin, -500, 500); b.x = face + dir * PHYS.ball;
      s.rally++; s.longest = Math.max(s.longest, s.rally); b.last = p.side; if (mode === 'squash') s.turn = 1 - s.turn;
      ev({ type: 'hit', side: p.side, x: b.x, y: b.y, spin: b.spin }); return;
    }
  }

  function tickTennis(dt) {
    const b = s.ball, px = b.x; b.vy += PHYS.gravity * dt; b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.y >= PHYS.ground - PHYS.ball && b.vy > 0) { b.y = PHYS.ground - PHYS.ball; b.vy = -b.vy * 0.72; const side = b.x < PHYS.netX ? 0 : 1;
      ev({ type: 'bounce', x: b.x, y: b.y });
      if (side !== b.side) { b.side = side; b.bounces = 0; }
      b.bounces++; if (side !== b.last) b.inArea = true;
      if (side === b.last && b.last >= 0 && !b.inArea) { point(1 - b.last, 'own side'); return; }
      if (b.bounces >= 2) { point(1 - side, 'two bounces'); return; } }
    if ((px - PHYS.netX) * (b.x - PHYS.netX) <= 0 && b.y > PHYS.netTop) { b.x = px; b.vx = -b.vx * 0.3; ev({ type: 'net', x: b.x, y: b.y }); }
    if (b.x < -20 || b.x > W + 20) { const side = b.x < 0 ? 0 : 1; point(b.inArea && b.side === side ? 1 - side : 1 - b.last, 'out'); return; }
    for (const p of s.pads) { if (b.last === p.side) continue;
      if (Math.hypot(b.x - p.x, b.y - p.y) > PHYS.racket + PHYS.ball || (p.side === 0 ? b.x > PHYS.netX : b.x < PHYS.netX)) continue;
      // aim like Tennis for Two's angle knob: pick a landing spot in the far court, then the flight that clears the net
      const dir = p.side ? -1 : 1, fast = clamp(Math.abs(p.vx) / 600, 0, 1), deep = clamp(0.5 - p.vy / 1400, 0.2, 0.9);
      const land = p.side ? PHYS.netX - 40 - deep * 320 : PHYS.netX + 40 + deep * 320, D = Math.abs(land - b.x), y0 = PHYS.ground - PHYS.ball;
      let T = 1.15 - fast * 0.45, vy = 0; for (let i = 0; i < 12; i++, T += 0.08) { vy = (y0 - b.y - 0.5 * PHYS.gravity * T * T) / T; const tn = Math.abs(PHYS.netX - b.x) / (D / T); if (b.y + vy * tn + 0.5 * PHYS.gravity * tn * tn < PHYS.netTop - 24) break; }
      b.vx = dir * D / T; b.vy = vy; b.last = p.side; b.side = p.side; b.bounces = 0; b.inArea = false; s.rally++; s.longest = Math.max(s.longest, s.rally);
      ev({ type: 'hit', side: p.side, x: b.x, y: b.y }); return; }
  }

  function tick(dt) {
    if (s.phase !== 'play') return; dt = Math.min(dt, 0.05); s.t += dt;
    if (p2 === 'verse') think(dt); movePads(dt);
    const b = s.ball; if (!b.live) { s.serveT -= dt; if (s.serveT <= 0) serve(); return; }
    if (tennis) return tickTennis(dt);
    const m = mul(), px = b.x; b.vy += b.spin * dt; b.spin *= 1 - 1.2 * dt; b.x += b.vx * m * dt; b.y += b.vy * m * dt;
    if (b.y < PHYS.ball) { b.y = PHYS.ball; b.vy = Math.abs(b.vy); b.spin = -b.spin * 0.5; ev({ type: 'wall', x: b.x, y: b.y }); }
    if (b.y > H - PHYS.ball) { b.y = H - PHYS.ball; b.vy = -Math.abs(b.vy); b.spin = -b.spin * 0.5; ev({ type: 'wall', x: b.x, y: b.y }); }
    hitPads(px);
    if (mode === 'squash') { if (b.x > W - PHYS.ball) { b.x = W - PHYS.ball; b.vx = -Math.abs(b.vx); ev({ type: 'wall', x: b.x, y: b.y }); } if (b.x < 0) point(1 - s.turn, 'missed'); return; }
    if (mode === 'hockey') { const inGoal = b.y > PHYS.goal[0] && b.y < PHYS.goal[1];
      if (!inGoal && b.x < PHYS.ball) { b.x = PHYS.ball; b.vx = Math.abs(b.vx); ev({ type: 'wall', x: b.x, y: b.y }); }
      if (!inGoal && b.x > W - PHYS.ball) { b.x = W - PHYS.ball; b.vx = -Math.abs(b.vx); ev({ type: 'wall', x: b.x, y: b.y }); } }
    if (b.x < -PHYS.ball) point(1, mode === 'hockey' ? 'goal' : 'past'); else if (b.x > W + PHYS.ball) point(0, mode === 'hockey' ? 'goal' : 'past');
  }
  const setTarget = (side, x, y) => { s.targets[side].x = x; s.targets[side].y = y; };
  const press = (side, k) => { s.keys[side][k] = true; }, release = (side, k) => { s.keys[side][k] = false; };
  return { state: s, tick, setTarget, press, release, serve };
}

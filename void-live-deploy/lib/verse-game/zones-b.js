// Verse planets 4-6: Bowling, Baseball and the star serpent (Verse Snake). Bowling throws on the real lane physics (lib/bowling/physics.js)
// and Baseball bats against Verse's real pitcher and umpire (lib/baseball/engine.js); the serpent keeps Verse Snake's wrapping edges and golden fruit.
import { roll, LANE, SPOTS } from '../bowling/physics.js';
import { create as ballgame, verseThrows, resolve, PITCHES } from '../baseball/engine.js';
import { planetBall, pin, baseball, batter, serpent, fruit, debris, glowText, star5, rr } from './art.js';
import { NAMES } from './zones-a.js';
const plural = (n, k) => n + ' ' + (NAMES[k] || 'star') + (n === 1 ? '' : 's');

// ---- Bowling: pick a spot, a spin, lock the swinging aim and the power meter; the pins fall by the lane's own physics ----
function bowling(api) {
  const goal = 12 + api.lap * 3; let standing = Array(10).fill(true), ball = 1, x = 0, spin = 0.5, phase = 'aim', ang = 0, pow = 0, t0 = 0, res = null, play = 0, total = 0, bump = false, gems = [], lastKnock = 0;
  const P = (lx, ly) => { const z = Math.max(0, Math.min(1.15, ly / 800)), s = 1 / (1 + 1.8 * z); return [180 + lx * 6.2 * s, 500 - 430 * (1 - s) / (1 - 1 / 2.8), s]; };
  function rack() { standing = Array(10).fill(true); ball = 1; }
  function finishBall() {
    const k = res.knocked.length; total += k; lastKnock = k; const first = ball === 1, all = res.standing.every((u) => !u);
    for (const gm of gems) if (!gm.got && res.path.some(([px, py]) => Math.hypot(px - gm.x, py - gm.y) < 8)) { gm.got = true; const [sx, sy] = P(gm.x, gm.y); api.score(300, sx, sy, '+300'); api.burst(sx, sy, '#ffd86b', 12); }
    if (all && first) { api.score(2000, 180, 230, 'STRIKE!'); api.star(180, 200); api.good(0.6); api.shake(0.35); api.beep(1100, 0.3, 'triangle'); rack(); }
    else if (all) { api.score(1000 + k * 100, 180, 230, 'Spare!'); api.good(0.4); api.beep(900, 0.25, 'triangle'); rack(); }
    else { api.score(k * 100, 180, 230, res.gutter ? 'Gutter' : k + ' pin' + (k === 1 ? '' : 's')); api.good(k * 0.03); if (first) { standing = res.standing; ball = 2; } else rack(); }
    bump = false; phase = 'aim'; res = null; if (total >= goal) api.clear();
  }
  return {
    goal: () => 'Pins ' + Math.min(total, goal) + '/' + goal,
    start(c) { for (let i = 0; i < c.debris; i++) gems.push({ x: (api.rand() - 0.5) * 30, y: 260 + api.rand() * 380, kind: c.kind, i }); },
    crossText: (c) => plural(c.debris, c.kind) + ' land on the lane: roll through them',
    update(dt) {
      if (phase === 'aim') ang = Math.sin(api.t * 1.7 * api.speed) * 0.1;
      else if (phase === 'power') { t0 += dt * 1.3 * api.speed; pow = 0.5 - 0.5 * Math.cos(t0 * Math.PI); }
      else if (phase === 'roll') { play += dt * 40; if (play >= res.track.length + 8) finishBall(); }
    },
    draw(g) {
      const t = api.t, cnr = [[-LANE.width / 2 - 5, 0], [LANE.width / 2 + 5, 0], [LANE.width / 2 + 5, 800], [-LANE.width / 2 - 5, 800]].map(([a, b]) => P(a, b));
      g.fillStyle = '#120c2a'; g.beginPath(); cnr.forEach(([a, b]) => g.lineTo(a, b)); g.fill();
      const ln = [[-LANE.width / 2, 0], [LANE.width / 2, 0], [LANE.width / 2, 800], [-LANE.width / 2, 800]].map(([a, b]) => P(a, b)); const wd = g.createLinearGradient(0, 500, 0, 70); wd.addColorStop(0, '#d8a46a'); wd.addColorStop(1, '#7a4f9a');
      g.fillStyle = wd; g.beginPath(); ln.forEach(([a, b]) => g.lineTo(a, b)); g.fill();
      g.strokeStyle = 'rgba(80,40,20,.25)'; g.lineWidth = 1; for (let i = -19; i <= 19; i += 2.6) { const [a1, b1] = P(i, 0), [a2, b2] = P(i, 800); g.beginPath(); g.moveTo(a1, b1); g.lineTo(a2, b2); g.stroke(); }
      for (const sd of [-1, 1]) { const [a1, b1] = P(sd * LANE.width / 2, 0), [a2, b2] = P(sd * LANE.width / 2, 800); g.strokeStyle = '#5ee7ff'; g.shadowColor = '#5ee7ff'; g.shadowBlur = bump ? 14 : 6; g.lineWidth = bump ? 4 : 2; g.beginPath(); g.moveTo(a1, b1); g.lineTo(a2, b2); g.stroke(); g.shadowBlur = 0; }
      for (let i = -3; i <= 3; i++) { const [a, b, s] = P(i * 5, 180 + Math.abs(i) * 8); g.fillStyle = '#ff7ad9'; g.beginPath(); g.moveTo(a, b - 9 * s); g.lineTo(a + 4 * s, b + 4 * s); g.lineTo(a - 4 * s, b + 4 * s); g.fill(); }
      for (const gm of gems) if (!gm.got) { const [a, b, s] = P(gm.x, gm.y); debris(g, gm.kind, a, b, 30 * s, t, gm.i); }
      const fr = res && phase === 'roll' ? res.track[Math.min(res.track.length - 1, Math.floor(play))] : null;
      const pins = fr ? fr.pins : SPOTS.map((p, i) => [p.x, p.y, standing[i] ? 1 : 0]);
      const order = pins.map((p, i) => i).sort((a, b) => pins[b][1] - pins[a][1]);
      for (const i of order) { const [a, b2, st] = pins[i]; if (st === 0 && !fr) continue; const [sx, sy, s] = P(a, b2); pin(g, sx, sy, 15 * s * 2.2, st === 2 ? Math.sin(i + play) * 1.2 : 0, st === 0); }
      const bp = fr ? fr.ball : [x, 0]; const [bx, by, bs] = P(bp[0], Math.min(bp[1], 790)); if (!fr || bp[1] < 800) planetBall(g, bx, by, LANE.ball * 6.2 * bs, (fr ? play * 0.5 : 0), 255);
      if (phase !== 'roll') { const [a1, b1] = P(x, 0); g.strokeStyle = 'rgba(255,216,107,.8)'; g.setLineDash([6, 6]); g.lineWidth = 2; g.beginPath(); g.moveTo(a1, b1); for (let y = 0; y <= 720; y += 60) { const hk = spin * 0.00002 * Math.max(0, y - LANE.oilEnd) ** 2; const [a, b] = P(x + Math.sin(ang) * y + hk, y); g.lineTo(a, b); } g.stroke(); g.setLineDash([]); }
      glowText(g, 'Frame ball ' + ball + ' · spin ' + (spin > 0 ? '→' : spin < 0 ? '←' : '·') + ' ' + Math.abs(spin).toFixed(1), 180, 520, 12, '#d9d3f7', 'center', 'transparent');
      if (phase === 'power' || phase === 'aim') { rr(g, 60, 530, 240, 10, 5); g.fillStyle = 'rgba(255,255,255,.12)'; g.fill(); if (phase === 'power') { const gr = g.createLinearGradient(60, 0, 300, 0); gr.addColorStop(0, '#5dff9b'); gr.addColorStop(0.8, '#ffd86b'); gr.addColorStop(1, '#ff5d73'); rr(g, 60, 530, 240 * pow, 10, 5); g.fillStyle = gr; g.fill(); } glowText(g, phase === 'aim' ? '← → spot · ↑ ↓ spin · Space locks aim' : 'Space throws', 180, 18, 12, '#ffd86b', 'center', 'transparent'); }
    },
    press(k) {
      if (phase === 'roll') return;
      if (k === 'left' || k === 'right') { x = Math.max(-17, Math.min(17, x + (k === 'left' ? -2 : 2))); if (phase === 'power') phase = 'aim'; }
      else if (k === 'up' || k === 'down') spin = Math.max(-1, Math.min(1, spin + (k === 'up' ? 0.5 : -0.5)));
      else if (k === 'act') { if (phase === 'aim') { phase = 'power'; t0 = 0; } else if (phase === 'power') { res = roll(standing, { x, angle: ang, speed: 250 + pow * 170, spin }, { bumpers: bump }); phase = 'roll'; play = 0; api.beep(200, 0.4, 'sawtooth', 0.03); } }
    },
    pointer(type, px, py, info) { if (type === 'up') { if (!info.moved) this.press('act'); else if (Math.abs(info.dx) > Math.abs(info.dy)) this.press(info.dx > 0 ? 'right' : 'left'); else this.press(info.dy < 0 ? 'up' : 'down'); return true; } return type === 'down' || type === 'move'; },
    usePower() { if (phase === 'roll') return false; bump = true; return true; },
    result: () => ({ debris: Math.ceil(total / 3), kind: 'pin' }),
    state: () => ({ phase, ball, standing: standing.filter(Boolean).length, total, goal, x, spin, lastKnock, bumpers: bump }),
  };
}

// ---- Baseball: Verse pitches by the count (fastball, slider, curve, change-up); time the swing, lay off the bad ones ----
function batting(api) {
  const s = ballgame({ seed: (api.rand() * 4294967296) >>> 0, innings: 9 }); const goal = 2 + api.lap;
  let p = null, phase = 'wind', tw = 0.9, tb = 0, flight = 0, swingAt = null, hits = 0, special = 0, slow = false, fly = null, swingT = 9, msg = '', box = 0;
  const tgt = (cx, cy) => [180 + (cx - 2) * 34, 380 + (cy - 2) * 38];
  function pitch() { p = verseThrows(s); flight = p.ms / 1000 / (0.85 + api.speed * 0.15) * (slow ? 1.8 : 1); tb = 0; swingAt = null; phase = 'flight'; p.special = special > 0 ? special-- : 0; msg = PITCHES[p.type].name; }
  function settle(swing) {
    const outs0 = s.outs; resolve(s, p, swing); const L = s.last, hit = ['single', 'double', 'triple', 'homer'].includes(L.kind); slow = false;
    if (hit) { hits++; const v = { single: 300, double: 600, triple: 900, homer: 1500 }[L.kind] * (p.special ? 2 : 1) + L.runs * 200; api.score(v, 180, 300, L.kind === 'homer' ? 'HOME RUN!' : L.kind[0].toUpperCase() + L.kind.slice(1) + '!'); api.good(L.kind === 'homer' ? 0.6 : 0.3); fly = { t: 0, x: tgt(p.x, p.y)[0], y: 360, vx: (swing.err) * 2.2, vy: -560 - (L.kind === 'homer' ? 260 : 0), sp: p.special };
      if (L.kind === 'homer') { api.star(180, 160); api.shake(0.3); } api.beep(L.kind === 'homer' ? 1200 : 800, 0.2, 'triangle'); if (p.special) api.burst(180, 360, '#ffd86b', 30, 260); }
    else if (L.kind === 'ball' || L.kind === 'walk') api.good(0.08); else if (L.kind !== 'foul') api.beep(150, 0.12);
    msg = L.text; phase = 'wind'; tw = 1.1; box = 0.9; p = null;
    if (hits >= goal) api.clear(); else if (s.outs < outs0 || s.half !== 'top') api.fail('Three outs');
  }
  return {
    goal: () => 'Hits ' + Math.min(hits, goal) + '/' + goal + ' · ' + s.balls + '-' + s.strikes + ' · ' + s.outs + ' out',
    start(c) { special = c.debris || 0; this.kind = c.kind || 'ball'; },
    crossText: (c) => 'Verse pitches you ' + plural(c.debris, c.kind) + ': smash them back for double',
    update(dt) {
      swingT += dt; box = Math.max(0, box - dt);
      if (fly) { fly.t += dt; fly.x += fly.vx * dt; fly.y += fly.vy * dt; fly.vy += 500 * dt; if (fly.t > 1.6) fly = null; }
      if (phase === 'wind') { tw -= dt; if (tw <= 0) pitch(); return; }
      tb += dt; if (swingAt !== null) settle({ err: Math.round((swingAt - flight) * 1000 * (slow ? 0.55 : 1)) }); else if (tb > flight + 0.22) settle(null);
    },
    draw(g) {
      const t = api.t; const fd = g.createRadialGradient(180, 560, 40, 180, 560, 420); fd.addColorStop(0, 'rgba(60,220,160,.35)'); fd.addColorStop(1, 'rgba(60,220,160,0)'); g.fillStyle = fd; g.beginPath(); g.moveTo(180, 470); g.lineTo(-40, 200); g.quadraticCurveTo(180, 40, 400, 200); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(180, 470); g.lineTo(60, 300); g.lineTo(180, 190); g.lineTo(300, 300); g.closePath(); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.ellipse(180, 165, 24, 8, 0, 0, 7); g.fill();
      const wu = phase === 'wind' ? Math.max(0, 1 - tw) : 1; g.save(); g.translate(180, 150); g.fillStyle = '#c9d2ff'; rr(g, -8, -6, 16, 18, 5); g.fill(); g.beginPath(); g.arc(0, -12, 8, 0, 7); g.fillStyle = '#e9edff'; g.fill(); g.fillStyle = '#ff5d73'; g.fillRect(-5, -14, 10, 4); g.strokeStyle = '#c9d2ff'; g.lineWidth = 4; g.beginPath(); g.moveTo(6, -2); g.lineTo(6 + Math.cos(-2 + wu * 3) * 12, -2 + Math.sin(-2 + wu * 3) * 12); g.stroke(); g.restore();
      g.strokeStyle = 'rgba(255,255,255,' + (0.25 + box * 0.6) + ')'; g.lineWidth = 2; g.strokeRect(180 - 51, 380 - 57, 102, 114); g.strokeStyle = 'rgba(255,255,255,.08)'; for (let i = 1; i < 3; i++) { g.beginPath(); g.moveTo(129 + i * 34, 323); g.lineTo(129 + i * 34, 437); g.moveTo(129, 323 + i * 38); g.lineTo(231, 323 + i * 38); g.stroke(); }
      g.fillStyle = '#f2f2f2'; g.beginPath(); g.moveTo(160, 470); g.lineTo(200, 470); g.lineTo(200, 478); g.lineTo(180, 488); g.lineTo(160, 478); g.fill();
      if (p && phase === 'flight') { const k = Math.min(1.1, tb / flight), [tx, ty] = tgt(p.x, p.y), br = p.type === 'curve' ? Math.sin(k * Math.PI) * 30 : p.type === 'slider' ? Math.sin(k * Math.PI) * 22 : 0;
        const bx = 180 + (tx - 180) * k + br * (p.x < 2 ? -1 : 1), by = 155 + (ty - 155) * k * k + (p.type === 'curve' ? k * k * 10 : 0), r = 3 + k * 9; if (k > 0.7) { g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 1; g.beginPath(); g.arc(tx, ty, 16, 0, 7); g.stroke(); }
        if (p.special) debris(g, this.kind, bx, by, r * 2.4, t, p.special); else baseball(g, bx, by, r, t * 20); }
      if (fly) { if (fly.sp) debris(g, this.kind, fly.x, fly.y, 22, t, 1); else baseball(g, fly.x, fly.y, 6, t * 30); for (let i = 0; i < 3; i++) star5(g, fly.x - fly.vx * 0.02 * i, fly.y - fly.vy * 0.02 * i, 3, 'rgba(255,216,107,' + (0.6 - i * 0.2) + ')'); }
      batter(g, 112, 440, 46, Math.min(1, swingT * 6), t);
      for (let i = 0; i < 3; i++) { g.fillStyle = s.bases[i] ? '#ffd86b' : 'rgba(255,255,255,.15)'; const [bx2, by2] = [[300, 300], [180, 190], [60, 300]][i]; g.save(); g.translate(bx2, by2); g.rotate(0.785); g.fillRect(-7, -7, 14, 14); g.restore(); }
      glowText(g, msg, 180, 510, 13, '#fff', 'center', '#7aa7ff');
    },
    press(k) { if (k === 'act' && phase === 'flight' && swingAt === null) { swingAt = tb; swingT = 0; api.beep(250, 0.05, 'triangle'); } },
    usePower() { slow = true; return true; },
    result: () => ({ debris: hits * 2 + s.score.you, kind: 'ball' }),
    state: () => ({ phase, pitch: p && p.type, flight: +flight.toFixed(2), tb: +tb.toFixed(2), hits, goal, balls: s.balls, strikes: s.strikes, outs: s.outs, runs: s.score.you, last: s.last && s.last.kind }),
  };
}

// ---- the star serpent (Verse Snake): edges wrap, golden fruit is worth three; eat before the clock and never bite yourself ----
function serpentZone(api) {
  const C = 18, R = 23, cs = 20, oy = 62, goal = 9 + api.lap * 2;
  let body = [[9, 15], [9, 16], [9, 17], [9, 18]], prev = body.map((b) => b.slice()), dir = [0, -1], q = [], acc = 0, eaten = 0, grow = 0, ghost = 0, foods = [];
  const step = () => 0.14 / (0.8 + api.speed * 0.2);
  const free = () => { for (let k = 0; k < 200; k++) { const x = Math.floor(api.rand() * C), y = Math.floor(api.rand() * R); if (!body.some((b) => b[0] === x && b[1] === y) && !foods.some((f) => f.x === x && f.y === y)) return [x, y]; } return [0, 0]; };
  const addFood = (kind = null, i = 0) => { const [x, y] = free(); foods.push({ x, y, gold: !kind && api.rand() < 0.2, kind, i }); };
  return {
    goal: () => 'Fruit ' + Math.min(eaten, goal) + '/' + goal,
    start(c) { addFood(); addFood(); for (let i = 0; i < c.debris; i++) addFood(c.kind, i); },
    crossText: (c) => plural(c.debris, c.kind) + ' scatter: the serpent eats them too',
    update(dt) {
      ghost = Math.max(0, ghost - dt); acc += dt; const st = step();
      while (acc >= st) { acc -= st; prev = body.map((b) => b.slice());
        if (q.length) { const d = q.shift(); if (d[0] !== -dir[0] || d[1] !== -dir[1]) dir = d; }
        const h = [(body[0][0] + dir[0] + C) % C, (body[0][1] + dir[1] + R) % R];
        if (ghost <= 0 && body.slice(0, -1).some((b) => b[0] === h[0] && b[1] === h[1])) { api.burst(h[0] * cs + 10, oy + h[1] * cs + 10, '#5dff9b', 30, 200); return api.fail('The serpent bit its tail'); }
        body.unshift(h); if (grow > 0) grow--; else body.pop();
        const fi = foods.findIndex((f) => f.x === h[0] && f.y === h[1]);
        if (fi >= 0) { const f = foods.splice(fi, 1)[0]; eaten++; grow += f.gold ? 3 : f.kind ? 2 : 1; api.score(f.gold ? 300 : f.kind ? 200 : 100, h[0] * cs + 10, oy + h[1] * cs); api.good(f.gold ? 0.3 : 0.12); api.burst(h[0] * cs + 10, oy + h[1] * cs + 10, f.gold ? '#ffd86b' : '#ff7ad9', 12, 120); api.beep(f.gold ? 1000 : 700, 0.06);
          if (f.gold && api.rand() < 0.5) api.star(h[0] * cs, oy + h[1] * cs); if (!f.kind) addFood(); if (eaten >= goal) return api.clear(); }
      }
    },
    draw(g) {
      const t = api.t; rr(g, 0, oy, C * cs, R * cs, 10); g.fillStyle = 'rgba(8,20,18,.6)'; g.fill(); g.fillStyle = 'rgba(93,255,155,.08)'; for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) if ((x + y) % 2) g.fillRect(x * cs, oy + y * cs, cs, cs);
      for (const f of foods) { const cx = f.x * cs + 10, cy = oy + f.y * cs + 10; if (f.kind) debris(g, f.kind, cx, cy, 20, t, f.i); else fruit(g, cx, cy, 6.5, t, f.gold); }
      const k = Math.min(1, acc / step()); const pts = body.map((b, i) => { const p0 = prev[i] || b; const jump = Math.abs(p0[0] - b[0]) > 1 || Math.abs(p0[1] - b[1]) > 1; const lx = jump ? b[0] : p0[0] + (b[0] - p0[0]) * k, ly = jump ? b[1] : p0[1] + (b[1] - p0[1]) * k; return [lx * cs + 10, oy + ly * cs + 10]; });
      serpent(g, pts, cs, t, ghost > 0);
    },
    press(k) { const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[k]; if (d && q.length < 2) q.push(d); },
    usePower() { ghost = 6; return true; },
    result: () => ({ debris: Math.floor(body.length / 3), kind: 'seg' }),
    state: () => ({ eaten, goal, length: body.length, head: body[0], dir, ghost: ghost > 0, foods: foods.length }),
  };
}

export const ZONES = [
  { id: 'bowling', name: 'Bowling', game: '/games/bowling/', color: '#ffb347', hue: 30, make: bowling, icon: (g, x, y, t) => { pin(g, x + 8, y + 6, 14); planetBall(g, x - 6, y + 4, 9, t); } },
  { id: 'baseball', name: 'Baseball', game: '/games/baseball/', color: '#5dff9b', hue: 150, make: batting, icon: (g, x, y, t) => baseball(g, x, y, 10, t * 3) },
  { id: 'serpent', name: 'Verse Snake', game: '/games/snake/', color: '#5dff9b', hue: 120, make: serpentZone, icon: (g, x, y, t) => serpent(g, [[x + 12, y], [x + 4, y + 2], [x - 4, y], [x - 12, y - 2]], 14, t) },
];

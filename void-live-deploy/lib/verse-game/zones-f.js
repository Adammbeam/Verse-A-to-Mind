// Verse planets 13-15, the quick-tap worlds, each on its full game's rules: Star Tap (a star lights in the grid and fades; tap it first, misses cost
// nothing), Color Match (a colour word in another colour; tap the INK, a wrong tap takes a point back) and Number Climb (1 to 16 shuffled; tap them in order).
// Three worlds to go with them: a festival of lanterns at night, an ink studio, a mountain at dawn. All drawn in code.
import { MORE, layer, debris, star5, rr, glowText } from './art.js';
const R = (i) => ((Math.sin(i * 63.7) * 43758.5) % 1 + 1) % 1;
const grad = (q, H, stops) => { const b = q.createLinearGradient(0, 0, 0, H); stops.forEach(([k, c]) => b.addColorStop(k, c)); return b; };
const PAINT = {
  tap(q, W, H) { q.fillStyle = grad(q, H, [[0, '#120a38'], [0.6, '#4a1a5a'], [1, '#1a0a24']]); q.fillRect(0, 0, W, H);
    for (let r = 0; r < 3; r++) { q.strokeStyle = 'rgba(255,230,180,.5)'; q.lineWidth = 1.5; q.beginPath(); q.moveTo(0, 20 + r * 6); q.quadraticCurveTo(W / 2, 70 + r * 6, W, 20 + r * 6); q.stroke(); }
    for (let i = 0; i < 14; i++) { const x = 12 + i * 26, y = 20 + Math.sin(i / 13 * Math.PI) * 38; q.fillStyle = ['#ff7a5a', '#ffd86b', '#ff7ad9', '#5ee7ff'][i % 4]; q.beginPath(); q.ellipse(x, y + 8, 5, 8, 0, 0, 7); q.fill(); } },
  color(q, W, H) { q.fillStyle = grad(q, H, [[0, '#0b2a33'], [1, '#14121f']]); q.fillRect(0, 0, W, H);
    for (let i = 0; i < 16; i++) { q.fillStyle = ['rgba(255,90,90,.22)', 'rgba(90,167,255,.22)', 'rgba(90,255,138,.2)', 'rgba(255,215,90,.22)'][i % 4]; q.beginPath(); q.arc(R(i) * W, R(i + 3) * H, 14 + R(i + 5) * 40, 0, 7); q.fill(); for (let k = 0; k < 5; k++) { q.beginPath(); q.arc(R(i) * W + (R(i + k) - 0.5) * 90, R(i + 3) * H + (R(i + k + 9) - 0.5) * 90, 2 + R(i + k + 2) * 5, 0, 7); q.fill(); } }
    q.fillStyle = 'rgba(0,0,0,.35)'; q.fillRect(0, H * 0.9, W, H * 0.1); },
  climb(q, W, H) { q.fillStyle = grad(q, H, [[0, '#3a4a8a'], [0.35, '#e98a7a'], [0.5, '#ffd8a0'], [0.51, '#2a3050'], [1, '#12141f']]); q.fillRect(0, 0, W, H);
    for (const [k, col, a] of [[0.5, '#3a3d62', 0], [0.58, '#262a46', 40], [0.7, '#181b30', 90]]) { q.fillStyle = col; q.beginPath(); q.moveTo(0, H); let x = -20; q.lineTo(x, H * k); while (x < W + 40) { x += 40 + R(x + a) * 30; q.lineTo(x, H * (k - 0.08 - R(x * 3 + a) * 0.1)); x += 30; q.lineTo(x, H * (k + 0.03)); } q.lineTo(W, H); q.fill(); }
    q.fillStyle = '#fff'; for (let i = 0; i < 40; i++) q.fillRect(R(i) * W, R(i + 1) * H * 0.3, 1, 1); },
};
const SWAY = {
  tap(g, W, H, t) { for (let i = 0; i < 14; i++) { const x = 12 + i * 26, y = 20 + Math.sin(i / 13 * Math.PI) * 38; g.fillStyle = 'rgba(255,220,150,' + (0.25 + 0.2 * Math.sin(t * 3 + i)) + ')'; g.beginPath(); g.arc(x, y + 8, 12, 0, 7); g.fill(); } },
  color(g, W, H, t) { for (let i = 0; i < 6; i++) { const y = (t * (14 + i * 4) + i * 120) % (H + 30) - 15; g.fillStyle = ['rgba(255,90,90,.5)', 'rgba(90,167,255,.5)', 'rgba(90,255,138,.45)'][i % 3]; g.beginPath(); g.ellipse(R(i + 20) * W, y, 3, 7, 0, 0, 7); g.fill(); } },
  climb(g, W, H, t) { for (let i = 0; i < 22; i++) { const y = ((R(i) * H + t * (14 + R(i + 1) * 20)) % H), x = (R(i + 2) * W + Math.sin(t * 0.8 + i) * 14); g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(x, y, 2, 2); } },
};
for (const id of Object.keys(PAINT)) MORE.worlds[id] = (g, W, H, t, warp) => { g.drawImage(layer(id, W, H, PAINT[id]), 0, 0, W, H); SWAY[id](g, W, H, t); if (warp > 0.05) { g.fillStyle = 'rgba(255,255,255,' + warp * 0.25 + ')'; for (let i = 0; i < 40; i++) g.fillRect(R(i) * W, ((R(i + 1) + t * 2) % 1) * H, 1.5, 20 + warp * 60); } };
const NAMES_PLURAL = (n, k) => n + ' ' + ({ shard: 'star shard', wisp: 'wisp', brick: 'crystal', pin: 'pin', ball: 'baseball', seg: 'serpent scale', torp: 'photon bolt', card: 'card', key: 'brass key', flag: 'flag', orb: 'orb' }[k] || 'piece') + (n === 1 ? '' : 's');

// ---- Star Tap ----
function starTap(api) {
  const C = 4, RW = 5, S = 76, G = 6, X0 = (360 - (C * (S + G) - G)) / 2, Y0 = 30, goal = 8 + 3 * api.lap;
  let cells = Array(C * RW).fill(null), cur = 5, tapped = 0, spawnT = 0.3, gold = 0, kind = null, streak = 0, freeze = 0, flash = [];
  const maxStars = () => (api.lap > 1 ? 2 : 1), life = () => 1.0 / (0.7 + api.speed * 0.3);
  function tap(i) { const s = cells[i]; if (!s) { streak = 0; flash.push({ i, t: 0, bad: true }); api.beep(200, 0.03); return; }
    cells[i] = null; tapped++; streak++; const [x, y] = [X0 + (i % C) * (S + G) + S / 2, Y0 + Math.floor(i / C) * (S + G) + S / 2]; const mult = Math.min(3, 1 + Math.floor(streak / 5)); api.score((s.gold ? 300 : 100) * mult, x, y, s.gold ? 'Gold ×3' + (mult > 1 ? ' · ×' + mult : '!') : mult > 1 ? '×' + mult : undefined); api.good(0.1 + (s.gold ? 0.1 : 0)); api.burst(x, y, '#ffd86b', 16, 150); api.beep(800 + streak * 30, 0.06); if (streak === 8) api.star(x, y); if (tapped >= goal) api.clear(); }
  return {
    goal: () => 'Stars ' + Math.min(tapped, goal) + '/' + goal + (streak > 2 ? ' · ×' + Math.min(3, 1 + Math.floor(streak / 5)) : ''),
    start(c) { gold = Math.min(4, c.debris || 0); kind = c.kind; },
    crossText: (c) => NAMES_PLURAL(c.debris, c.kind) + ' light up as golden stars: worth triple',
    update(dt) { freeze = Math.max(0, freeze - dt); flash = flash.filter((f) => (f.t += dt) < 0.3); spawnT -= dt;
      for (let i = 0; i < cells.length; i++) if (cells[i] && (cells[i].t += freeze > 0 ? 0 : dt) > cells[i].life) { cells[i] = null; streak = 0; }
      if (spawnT <= 0 && cells.filter(Boolean).length < maxStars()) { spawnT = 0.65 / (0.7 + api.speed * 0.3); const free = cells.map((c, i) => (c ? -1 : i)).filter((i) => i >= 0); const i = free[Math.floor(api.rand() * free.length)]; const gd = gold > 0 || api.rand() < 0.12; cells[i] = { t: 0, life: life() * (gd && gold <= 0 ? 0.65 : 1), gold: gd, k: gold }; if (gold > 0) gold--; } },
    draw(g) { const t = api.t;
      for (let i = 0; i < cells.length; i++) { const x = X0 + (i % C) * (S + G), y = Y0 + Math.floor(i / C) * (S + G), s = cells[i], k = s ? 1 - s.t / s.life : 0; rr(g, x, y, S, S, 16);
        const f = g.createLinearGradient(x, y, x, y + S); f.addColorStop(0, s ? 'rgba(255,210,120,' + (0.25 + 0.3 * k) + ')' : 'rgba(255,255,255,.07)'); f.addColorStop(1, 'rgba(255,255,255,.03)'); g.fillStyle = f; g.fill(); g.strokeStyle = i === cur ? '#ffd86b' : 'rgba(255,255,255,.15)'; g.lineWidth = i === cur ? 3 : 1; g.stroke();
        if (s) { const cx = x + S / 2, cy = y + S / 2, p = 1 + Math.sin(t * 14) * 0.06; g.strokeStyle = 'rgba(255,230,150,.8)'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, S * 0.46, -Math.PI / 2, -Math.PI / 2 + k * 6.283); g.stroke();
          if (s.gold && kind) debris(g, kind, cx, cy, S * 0.7 * p, t, s.k); else { g.shadowColor = '#ffd86b'; g.shadowBlur = 16; star5(g, cx, cy, S * 0.34 * p, '#ffe08a', t * 0.8); g.shadowBlur = 0; star5(g, cx, cy, S * 0.16, '#fff'); } } }
      for (const f of flash) { const x = X0 + (f.i % C) * (S + G), y = Y0 + Math.floor(f.i / C) * (S + G); g.fillStyle = 'rgba(255,93,115,' + (0.3 - f.t) + ')'; rr(g, x, y, S, S, 16); g.fill(); }
      glowText(g, freeze > 0 ? 'Time is frozen' : 'Tap a star before it fades · arrows + Space', 180, Y0 + RW * (S + G) + 14, 12, '#ffe9c8', 'center', 'transparent'); },
    press(k) { const m = { left: -1, right: 1, up: -C, down: C }[k]; if (m) cur = (cur + m + cells.length) % cells.length; else if (k === 'act') tap(cur); },
    pointer(type, x, y) { if (type !== 'up') return true; const cx = Math.floor((x - X0) / (S + G)), cy = Math.floor((y - Y0) / (S + G)); if (cx >= 0 && cx < C && cy >= 0 && cy < RW) { cur = cy * C + cx; tap(cur); } return true; },
    usePower() { freeze = 4; return true; },
    result: () => ({ debris: Math.ceil(tapped / 2), kind: 'shard' }),
    state: () => ({ tapped, goal, streak, lit: cells.map((c, i) => (c ? i : -1)).filter((i) => i >= 0), gold }),
    tap,
  };
}

// ---- Color Match ----
const INK = [['red', '#ff5a6e'], ['blue', '#5aa7ff'], ['green', '#4be39a'], ['gold', '#ffd75a'], ['violet', '#b48bff'], ['orange', '#ff9a4d']];
const BTN = INK.map((_, i) => [16 + (i % 3) * 111, 236 + Math.floor(i / 3) * 104, 105, 94]);
function match(api) {
  const goal = 8 + 3 * api.lap; let cur = 0, word = INK[0], ink = INK[1], net = 0, rounds = 0, gold = 0, kind = null, streak = 0, t0 = 0, hint = 0, shake = 0, lit = null, bonus = false;
  const roundTime = () => 4 / (0.7 + api.speed * 0.3);
  function round() { word = INK[Math.floor(api.rand() * 6)]; ink = api.rand() < 0.8 ? INK[(INK.indexOf(word) + 1 + Math.floor(api.rand() * 5)) % 6] : word; bonus = gold > 0; if (bonus) gold--; t0 = 0; rounds++; }
  function pick(name) { if (hint > 0) hint--; if (name === ink[0]) { net++; streak++; api.score((bonus ? 200 : 100) * (streak % 5 === 0 ? 2 : 1), 180, 150, streak % 5 === 0 ? 'Five in a row! ×2' : undefined); api.good(0.1 + (bonus ? 0.08 : 0)); api.beep(850, 0.05); lit = { k: INK.indexOf(ink), ok: 1, t: 0 }; api.burst(180, 150, ink[1], 14, 140); if (streak === 8) api.star(180, 150); if (net >= goal) return api.clear(); }
    else { net = Math.max(0, net - 1); streak = 0; shake = 0.3; api.beep(200, 0.1, 'sawtooth'); lit = { k: INK.findIndex((q) => q[0] === name), ok: 0, t: 0 }; } round(); }
  return {
    goal: () => 'Ink ' + net + '/' + goal + (streak > 2 ? ' · streak ' + streak : ''),
    start(c) { gold = Math.min(4, c.debris || 0); kind = c.kind; round(); },
    crossText: (c) => NAMES_PLURAL(c.debris, c.kind) + ' mark the first rounds: worth double',
    update(dt) { t0 += dt; shake = Math.max(0, shake - dt); if (lit) { lit.t += dt; if (lit.t > 0.3) lit = null; } if (t0 > roundTime()) { streak = 0; round(); api.beep(250, 0.05); } },
    draw(g) { const t = api.t, sx = shake > 0 ? (Math.random() - 0.5) * 10 : 0; g.save(); g.translate(sx, 0);
      rr(g, 20, 40, 320, 170, 22); g.fillStyle = 'rgba(8,10,20,.72)'; g.fill(); g.strokeStyle = bonus ? '#ffd86b' : 'rgba(255,255,255,.25)'; g.lineWidth = bonus ? 3 : 1.5; g.stroke();
      g.save(); g.shadowColor = ink[1]; g.shadowBlur = 26; g.font = '800 64px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = ink[1]; g.fillText(word[0].toUpperCase(), 180, 125); g.restore();
      if (bonus && kind) debris(g, kind, 300, 70, 34, t, rounds);
      g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(40, 190, 280, 6); g.fillStyle = t0 / roundTime() > 0.7 ? '#ff5d73' : '#ffd86b'; g.fillRect(40, 190, 280 * (1 - t0 / roundTime()), 6);
      INK.forEach(([name, col], k) => { const [x, y, w, h] = BTN[k], isL = lit && lit.k === k; rr(g, x, y, w, h, 16); g.fillStyle = isL ? (lit.ok ? 'rgba(93,255,155,.6)' : 'rgba(255,93,115,.6)') : 'rgba(255,255,255,.1)'; g.fill();
        g.strokeStyle = hint > 0 && name === ink[0] ? '#fff' : col; g.lineWidth = hint > 0 && name === ink[0] ? 4 : 2; g.stroke();  g.fillStyle = col; g.beginPath(); g.arc(x + w / 2, y + 32, 18, 0, 7); g.fill(); glowText(g, name.toUpperCase(), x + w / 2, y + 70, 16, '#fff', 'center', 'transparent'); if (k === cur) { g.strokeStyle = '#ffd86b'; g.lineWidth = 3; rr(g, x - 3, y - 3, w + 6, h + 6, 18); g.stroke(); } });
      glowText(g, 'Tap the colour of the INK, not the word · arrows + Space', 180, 478, 12, '#d9d3f7', 'center', 'transparent'); g.restore(); },
    press(k) { const m = { left: -1, right: 1, up: -3, down: 3 }[k]; if (m) cur = (cur + m + 6) % 6; else if (k === 'act') pick(INK[cur][0]); },
    pointer(type, x, y) { if (type !== 'up') return true; INK.forEach(([name], k) => { const [bx, by, bw, bh] = BTN[k]; if (x >= bx && x <= bx + bw && y >= by && y <= by + bh) { cur = k; pick(name); } }); return true; },
    usePower() { hint = 3; return true; },
    result: () => ({ debris: Math.ceil(net / 2), kind: 'orb' }),
    state: () => ({ net, goal, streak, cur, word: word[0], ink: ink[0], rounds, hint }),
    pick,
  };
}

// ---- Number Climb ----
function climb(api) {
  const C = 4, S = 76, G = 6, X0 = (360 - (C * (S + G) - G)) / 2 + 12, Y0 = 36; let nums = [], done = Array(16).fill(false), next = 1, cur = 0, golds = new Set(), kind = null, streak = 0, hint = 0, msg = 'Start at 1', bad = null, kt = 0;
  function tap(i) { const n = nums[i]; if (done[i]) return; if (n === next) { done[i] = true; next++; streak++; const x = X0 + (i % C) * (S + G) + S / 2, y = Y0 + Math.floor(i / C) * (S + G) + S / 2; api.score((golds.has(i) ? 160 : 80) * (1 + Math.min(streak, 6) * 0.1) | 0, x, y); api.good(0.07 + (golds.has(i) ? 0.06 : 0)); api.beep(500 + n * 40, 0.05); api.burst(x, y, '#9ff6ff', 10, 110); msg = next > 16 ? 'Summit!' : 'Next: ' + next; hint = 0;
      if (next === 9) api.star(x, y); if (next > 16) { api.score(3000, 180, 200, 'Summit!'); api.clear(); } }
    else { streak = 0; bad = { i, t: 0 }; msg = 'That was ' + n + ' — find ' + next + ' (−1s)'; if (api.penalize) api.penalize(1); api.beep(200, 0.08, 'sawtooth'); } }
  return {
    goal: () => 'Climb ' + Math.min(16, next - 1) + '/16',
    start(c) { nums = [...Array(16)].map((_, i) => i + 1); for (let i = 15; i > 0; i--) { const j = Math.floor(api.rand() * (i + 1)); [nums[i], nums[j]] = [nums[j], nums[i]]; } kind = c.kind; const n = Math.min(4, c.debris || 0); while (golds.size < n) golds.add(Math.floor(api.rand() * 16)); },
    crossText: (c) => NAMES_PLURAL(c.debris, c.kind) + ' mark holds on the cliff: grab them for double',
    update(dt) { kt += dt; if (bad && (bad.t += dt) > 0.35) bad = null; },
    draw(g) { const t = api.t; g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 3; g.beginPath(); g.moveTo(24, Y0 + 4 * (S + G)); g.lineTo(24, Y0); g.stroke(); const py = Y0 + 4 * (S + G) - ((next - 1) / 16) * 4 * (S + G); pennantish(g, 24, Y0 - 4, t); g.fillStyle = '#ffd86b'; g.beginPath(); g.arc(24, py, 9, 0, 7); g.fill(); g.fillStyle = '#12141f'; g.fillRect(21, py - 3, 2, 2); g.fillRect(25, py - 3, 2, 2);
      for (let i = 0; i < 16; i++) { const x = X0 + (i % C) * (S + G), y = Y0 + Math.floor(i / C) * (S + G), n = nums[i], d = done[i]; rr(g, x, y, S, S, 22);
        const f = g.createLinearGradient(x, y, x + S, y + S); f.addColorStop(0, d ? '#2a3a4a' : '#8d8fa8'); f.addColorStop(1, d ? '#18222e' : '#4a4c68'); g.fillStyle = f; g.fill(); g.strokeStyle = i === cur ? '#ffd86b' : bad && bad.i === i ? '#ff5d73' : golds.has(i) && !d ? '#ffd86b' : 'rgba(255,255,255,.2)'; g.lineWidth = i === cur || (golds.has(i) && !d) ? 3 : 1.5; g.stroke();
        if (!d) { glowText(g, String(n), x + S / 2, y + S / 2 + 2, 28, hint > 0 && n === next ? '#9ff6ff' : '#fff', 'center', hint > 0 && n === next ? '#9ff6ff' : 'transparent'); if (golds.has(i) && kind) debris(g, kind, x + S - 16, y + 16, 22, t, i); }
        else { g.fillStyle = 'rgba(159,246,255,.5)'; g.beginPath(); g.arc(x + S / 2, y + S / 2, 6, 0, 7); g.fill(); } }
      glowText(g, msg + ' · tap 1 to 16 in order', 190, Y0 + 4 * (S + G) + 14, 12, '#ffe9c8', 'center', 'transparent'); },
    press(k) { const m = { left: -1, right: 1, up: -C, down: C }[k]; if (m) cur = (cur + m + 16) % 16; else if (k === 'act') tap(cur); },
    pointer(type, x, y) { if (type !== 'up') return true; const cx = Math.floor((x - X0) / (S + G)), cy = Math.floor((y - Y0) / (S + G)); if (cx >= 0 && cx < C && cy >= 0 && cy < 4) { cur = cy * C + cx; tap(cur); } return true; },
    usePower() { hint = 1; return true; },
    result: () => ({ debris: Math.ceil((next - 1) / 3), kind: 'flag' }),
    state: () => ({ next, goal: 16, streak, board: nums.slice(), done: done.slice(), golds: [...golds] }),
    tap,
  };
}
function pennantish(g, x, y, t) { g.fillStyle = '#ff5d73'; g.beginPath(); g.moveTo(x, y - 14); g.quadraticCurveTo(x + 10, y - 14 + Math.sin(t * 6) * 2, x + 20, y - 8); g.lineTo(x, y - 2); g.fill(); }

export const ZONES = [
  { id: 'tap', name: 'Star Tap', game: '/games/star-tap/', color: '#ffe08a', hue: 300, time: 1.2, make: starTap, icon: (g, x, y, t) => { star5(g, x, y, 14 + Math.sin(t * 5) * 1.5, '#ffe08a', t * 0.5); star5(g, x, y, 6, '#fff'); } },
  { id: 'color', name: 'Color Match', game: '/games/color-match/', color: '#5aa7ff', hue: 200, time: 1.2, make: match, icon: (g, x, y) => { for (let i = 0; i < 6; i++) { g.fillStyle = INK[i][1]; g.beginPath(); g.arc(x - 14 + (i % 3) * 14, y - 7 + Math.floor(i / 3) * 14, 6, 0, 7); g.fill(); } } },
  { id: 'climb', name: 'Number Climb', game: '/games/number-climb/', color: '#9ff6ff', hue: 20, time: 1.4, make: climb, icon: (g, x, y, t) => { g.fillStyle = '#8d8fa8'; rr(g, x - 14, y - 12, 28, 24, 8); g.fill(); glowText(g, '16', x, y + 1, 14, '#fff', 'center', 'transparent'); pennantish(g, x + 10, y - 10, t); } },
];

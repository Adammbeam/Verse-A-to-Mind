
// Verse Puzzle Parlor art: a cosy lamplit parlour with a friendly owl host, a chalkboard for questions, a letter garden, glowing code pegs,
// a tile chute with a catcher cart, and picture cards. Wide screens show more of the parlour on both sides.
import { CODE_COLORS } from './engine.js';
import { slideArt, gemsArt, cubeArt } from './more-art.js';
const W = 480, H = 640;
const rr = (x, a, b, w, h, r) => { x.beginPath(); x.roundRect(a, b, w, h, r); };
const text = (x, s, a, b, size = 20, col = '#fff', align = 'center') => { x.font = '800 ' + size + 'px system-ui, sans-serif'; x.textAlign = align; x.lineWidth = Math.max(3, size / 6); x.strokeStyle = 'rgba(20,8,30,.55)'; x.strokeText(s, a, b); x.fillStyle = col; x.fillText(s, a, b); };
function wrap(x, s, cx, cy, max, size, col) { x.font = '800 ' + size + 'px system-ui, sans-serif'; const words = s.split(' '), lines = []; let cur = ''; for (const w of words) { const t = cur ? cur + ' ' + w : w; if (x.measureText(t).width > max && cur) { lines.push(cur); cur = w; } else cur = t; } lines.push(cur); lines.forEach((l, i) => text(x, l, cx, cy + (i - (lines.length - 1) / 2) * (size + 6), size, col)); }
export const boxes = []; // hit areas from the last paint: { id, x, y, w, h } in playfield coordinates
const box = (id, x, y, w, h) => boxes.push({ id, x, y, w, h });
function owl(x, cx, cy, t, calm, mood) { const b = calm ? 0 : Math.sin(t * 2) * 2; x.save(); x.translate(cx, cy + b);
  x.fillStyle = '#8a5a2b'; x.beginPath(); x.ellipse(0, 6, 30, 34, 0, 0, 7); x.fill(); x.fillStyle = '#f3d9a4'; x.beginPath(); x.ellipse(0, 14, 19, 22, 0, 0, 7); x.fill();
  x.fillStyle = '#8a5a2b'; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(s * 14, -22); x.lineTo(s * 26, -40); x.lineTo(s * 4, -28); x.fill(); }
  for (const s of [-1, 1]) { x.fillStyle = '#fff'; x.beginPath(); x.arc(s * 11, -8, 11, 0, 7); x.fill(); x.fillStyle = '#2a1a10'; const blink = !calm && (t % 4) < 0.15; if (blink) { x.fillRect(s * 11 - 8, -9, 16, 2); } else { x.beginPath(); x.arc(s * 11 + (mood === 'sad' ? 0 : 1), -8 + (mood === 'sad' ? 2 : 0), 5, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(s * 11 + 2, -10, 1.8, 0, 7); x.fill(); } }
  x.fillStyle = '#ffb02e'; x.beginPath(); x.moveTo(-5, 0); x.lineTo(5, 0); x.lineTo(0, 9); x.fill();
  x.strokeStyle = '#3a2410'; x.lineWidth = 2; x.beginPath(); x.arc(0, -8, 12, 0.1, Math.PI - 0.1); x.stroke(); x.beginPath(); x.arc(0, -8, 12, Math.PI + 0.1, -0.1); x.stroke(); x.beginPath(); x.moveTo(-23, -9); x.lineTo(-34, -12); x.moveTo(23, -9); x.lineTo(34, -12); x.stroke();
  x.fillStyle = '#3a6fd8'; x.beginPath(); x.moveTo(-12, -30); x.lineTo(12, -30); x.lineTo(8, -44); x.lineTo(-8, -44); x.fill(); x.fillRect(-18, -31, 36, 4); x.fillStyle = '#ffd35a'; x.fillRect(-2, -44, 3, 12); x.beginPath(); x.arc(2, -31, 3, 0, 7); x.fill(); x.restore(); }
function room(x, t, calm, vw) { const OX = (vw - W) / 2, L = -OX; const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#4a2a6a'); g.addColorStop(0.6, '#7a3f7a'); g.addColorStop(1, '#3a2040'); x.fillStyle = g; x.fillRect(L, 0, vw, H);
  x.fillStyle = 'rgba(255,255,255,.05)'; for (let a = L; a < L + vw; a += 40) x.fillRect(a, 0, 18, 470);
  x.fillStyle = '#6a3f24'; x.fillRect(L, 470, vw, H - 470); x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 2; for (let b = 492; b < H; b += 26) { x.beginPath(); x.moveTo(L, b); x.lineTo(L + vw, b); x.stroke(); } for (let a = L; a < L + vw; a += 70) { x.beginPath(); x.moveTo(a, 470); x.lineTo(a + 20, H); x.stroke(); }
  x.fillStyle = '#8a2f4a'; x.fillRect(L, 462, vw, 10);
  // window with a night sky and a moon on the left wall, bookshelves on the right
  const wx = L + OX * 0.5 - 60; if (OX > 70) { x.fillStyle = '#2a1a3a'; rr(x, wx - 8, 70, 136, 190, 60); x.fill(); const sg = x.createLinearGradient(0, 70, 0, 250); sg.addColorStop(0, '#1b2a6a'); sg.addColorStop(1, '#6a4aa0'); x.fillStyle = sg; rr(x, wx, 78, 120, 174, 54); x.fill(); x.fillStyle = '#fff6c8'; x.beginPath(); x.arc(wx + 78, 120, 18, 0, 7); x.fill(); x.fillStyle = '#1b2a6a'; x.beginPath(); x.arc(wx + 86, 114, 15, 0, 7); x.fill();
    x.fillStyle = '#fff'; for (let i = 0; i < 16; i++) { x.globalAlpha = calm ? 0.8 : 0.4 + 0.6 * Math.abs(Math.sin(t * 1.5 + i)); x.beginPath(); x.arc(wx + 10 + (i * 37) % 100, 90 + (i * 53) % 150, 1.4, 0, 7); x.fill(); } x.globalAlpha = 1; x.fillStyle = '#2a1a3a'; x.fillRect(wx + 58, 78, 4, 174); x.fillRect(wx, 160, 120, 4); }
  const sx = W + OX * 0.5 - 70; if (OX > 70) { x.fillStyle = '#5a3418'; rr(x, sx, 80, 150, 380, 6); x.fill(); for (let r = 0; r < 5; r++) { const y = 92 + r * 74; for (let i = 0; i < 11; i++) { const h = 44 + ((i * 7 + r * 3) % 16); x.fillStyle = ['#d84a4a', '#3a8fd0', '#f0b030', '#4aa860', '#9a5ad0', '#e07090'][(i + r) % 6]; x.fillRect(sx + 8 + i * 12, y + 60 - h, 9, h); } x.fillStyle = '#7a4a24'; x.fillRect(sx + 4, y + 60, 142, 6); }
    x.fillStyle = '#c8a050'; x.beginPath(); x.arc(sx + 120, 440, 14, 0, 7); x.fill(); }
  // hanging lamps
  for (const lx of [70, 410]) { x.strokeStyle = '#2a1a10'; x.lineWidth = 2; x.beginPath(); x.moveTo(lx, 0); x.lineTo(lx, 40); x.stroke(); const gl = x.createRadialGradient(lx, 58, 4, lx, 58, 70); gl.addColorStop(0, 'rgba(255,220,140,.55)'); gl.addColorStop(1, 'rgba(255,220,140,0)'); x.fillStyle = gl; x.beginPath(); x.arc(lx, 58, 70, 0, 7); x.fill(); x.fillStyle = '#ffcf6a'; x.beginPath(); x.moveTo(lx - 20, 58); x.quadraticCurveTo(lx, 30, lx + 20, 58); x.fill(); }
}
function hudTop(x, s, vw) { const OX = (vw - W) / 2; text(x, '♥'.repeat(Math.max(0, s.lives)), W + OX - 50, 30, 20, '#ff8fc4'); text(x, 'Score ' + s.score, -OX + 70, 30, 18, '#ffe9a0'); }
const BTN = ['#ff8f6a', '#6ac8ff', '#9be06a', '#ffd35a'];
function questions(x, s, t) { const q = s.q; x.fillStyle = '#5a3418'; rr(x, 24, 128, 432, 190, 14); x.fill(); x.fillStyle = '#23402e'; rr(x, 34, 138, 412, 170, 8); x.fill(); x.strokeStyle = 'rgba(255,255,255,.08)'; x.lineWidth = 2; for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(50, 160 + i * 30); x.lineTo(430, 160 + i * 30); x.stroke(); }
  wrap(x, q.text, 240, 222, 380, s.game === 'math' ? 54 : 28, '#fffbe8'); text(x, 'Question ' + q.n + ' of 6', 240, 160, 15, '#bfe8c8');
  x.fillStyle = 'rgba(0,0,0,.35)'; rr(x, 90, 330, 300, 12, 6); x.fill(); x.fillStyle = s.time < 4 ? '#ff6a6a' : '#ffd35a'; rr(x, 90, 330, 300 * Math.max(0, s.time / s.timeMax), 12, 6); x.fill();
  q.opts.forEach((o, i) => { const bx = 30 + (i % 2) * 215, by = 366 + Math.floor(i / 2) * 100; let col = BTN[i]; if (s.picked !== -1) { if (i === q.answer) col = '#5fd35a'; else if (i === s.picked) col = '#ff5a6e'; else col = '#6a5a80'; }
    x.fillStyle = 'rgba(0,0,0,.3)'; rr(x, bx + 3, by + 6, 205, 86, 16); x.fill(); x.fillStyle = col; rr(x, bx, by, 205, 86, 16); x.fill(); x.fillStyle = 'rgba(255,255,255,.28)'; rr(x, bx + 8, by + 6, 189, 22, 10); x.fill();
    wrap(x, o, bx + 102, by + 48, 185, o.length > 10 ? 22 : 28, '#2a1030'); box('ans' + i, bx, by, 205, 86); });
  if (s.streak > 1) text(x, 'Streak ' + s.streak + '!', 240, 590, 20, '#ffe14d'); }
function words(x, s, t, calm) { // a flower garden: each wrong guess wilts one flower
  for (let i = 0; i < s.maxMiss; i++) { const fx = 60 + i * 72, fy = 420, dead = i < s.misses; x.strokeStyle = dead ? '#7a6a50' : '#3a9a48'; x.lineWidth = 5; x.beginPath(); x.moveTo(fx, fy + 50); x.quadraticCurveTo(fx + (dead ? 14 : 0), fy + 20, fx + (dead ? 20 : 0), fy + (dead ? 14 : 0)); x.stroke();
    const cx = fx + (dead ? 20 : 0), cy = fy + (dead ? 16 : 0); for (let k = 0; k < 6; k++) { x.fillStyle = dead ? '#8a7a68' : ['#ff6a8a', '#ffd35a', '#ff9f4a', '#c58aff', '#ff8fc4', '#fff'][i]; x.beginPath(); x.ellipse(cx + Math.cos(k * 1.047) * 11, cy + Math.sin(k * 1.047) * 11 + (dead ? 4 : 0), 8, 6, k * 1.047, 0, 7); x.fill(); } x.fillStyle = dead ? '#6a5a40' : '#ff9f1a'; x.beginPath(); x.arc(cx, cy + (dead ? 4 : 0), 6, 0, 7); x.fill(); }
  x.fillStyle = '#4a8a3a'; x.fillRect(20, 470, 440, 14);
  if (s.hint) text(x, 'Hint: ' + s.hint, 240, 128, 16, '#ffe9a0');
  const n = s.word.length, lw = Math.min(52, 420 / n), x0 = 240 - (n * lw) / 2; [...s.word].forEach((c, i) => { const bx = x0 + i * lw; x.fillStyle = '#fff6e0'; rr(x, bx + 3, 160, lw - 6, 64, 8); x.fill(); const show = s.guessed.includes(c) || s.reveal > 0 && !s.solved; if (show) text(x, c, bx + lw / 2, 206, 38, s.guessed.includes(c) ? '#3a2060' : '#d84a4a'); });
  const rows = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM']; rows.forEach((r, ri) => { const kw = 44, x1 = 240 - (r.length * kw) / 2; [...r].forEach((c, i) => { const bx = x1 + i * kw, by = 500 + ri * 46, used = s.guessed.includes(c), good = used && s.word.includes(c); x.fillStyle = used ? (good ? '#5fd35a' : '#6a5a70') : '#ffe9b0'; rr(x, bx + 2, by, kw - 4, 40, 8); x.fill(); text(x, c, bx + kw / 2, by + 28, 22, used && !good ? '#cfc6d8' : '#3a2060'); box('key' + c, bx, by, kw, 42); }); });
  if (s.reveal > 0) text(x, s.solved ? 'Solved!' : 'The word was ' + s.word, 240, 270, 26, s.solved ? '#9bff8a' : '#ffb0b0'); }
function code(x, s, t) { const k = s.code, pw = k.n * 44; x.fillStyle = '#5a3418'; rr(x, 40, 120, 400, 440, 16); x.fill(); x.fillStyle = '#f8ecd0'; rr(x, 50, 130, 380, 420, 10); x.fill();
  for (let r = 0; r < k.max; r++) { const y = 156 + r * 44, row = k.rows[r], cur = r === k.rows.length; x.fillStyle = cur ? '#ffe6a8' : '#efe0c0'; rr(x, 62, y - 18, 356, 38, 8); x.fill(); text(x, String(r + 1), 76, y + 6, 14, '#8a6a40');
    for (let i = 0; i < k.n; i++) { const px = 120 + i * 44, v = row ? row.guess[i] : cur ? k.guess[i] : undefined; x.fillStyle = 'rgba(0,0,0,.12)'; x.beginPath(); x.arc(px, y, 16, 0, 7); x.fill(); if (v !== undefined) peg(x, px, y, CODE_COLORS[v], 15); if (cur && i === k.guess.length) { x.strokeStyle = '#ff8f3a'; x.lineWidth = 3; x.beginPath(); x.arc(px, y, 18, 0, 7); x.stroke(); } }
    if (row) { for (let i = 0; i < k.n; i++) { const mx = 322 + (i % 3) * 18, my = y - 7 + Math.floor(i / 3) * 16; x.fillStyle = i < row.exact ? '#2a2040' : i < row.exact + row.near ? '#ffffff' : 'rgba(0,0,0,.12)'; x.beginPath(); x.arc(mx, my, 6, 0, 7); x.fill(); x.strokeStyle = '#6a5a40'; x.lineWidth = 1; x.stroke(); } } }
  for (let c = 0; c < k.colors; c++) { const bx = 240 - (k.colors * 52) / 2 + c * 52 + 4; x.fillStyle = '#fff'; x.beginPath(); x.arc(bx + 22, 590, 22, 0, 7); x.fill(); peg(x, bx + 22, 590, CODE_COLORS[c], 18); box('peg' + c, bx, 566, 46, 48); }
  box('del', 8, 566, 50, 48); x.fillStyle = '#6a5a80'; rr(x, 8, 568, 50, 44, 10); x.fill(); text(x, '⌫', 33, 598, 24);
  box('ok', 422, 566, 50, 48); x.fillStyle = k.guess.length === k.n ? '#5fd35a' : '#6a8a6a'; rr(x, 422, 568, 50, 44, 10); x.fill(); text(x, '✓', 447, 598, 26, '#103010');
  if (s.reveal > 0) { x.fillStyle = 'rgba(30,15,40,.85)'; rr(x, 70, 250, 340, 110, 14); x.fill(); text(x, s.events.some((e) => e.type === 'cracked') ? 'Cracked!' : 'The code was', 240, 290, 26, '#ffe14d'); if (!s.events.some((e) => e.type === 'cracked')) k.secret.forEach((v, i) => peg(x, 240 - (k.n * 44) / 2 + 22 + i * 44, 326, CODE_COLORS[v], 16)); } }
function peg(x, a, b, col, r) { const g = x.createRadialGradient(a - r / 3, b - r / 3, 2, a, b, r); g.addColorStop(0, '#fff'); g.addColorStop(0.25, col); g.addColorStop(1, col); x.fillStyle = g; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 1.5; x.stroke(); }
const TILE = ['#ff5a6e', '#4fc3ff', '#ffe14d', '#5fd35a', '#b57bff'];
function tile(x, a, b, v, sz = 40) { x.fillStyle = 'rgba(0,0,0,.3)'; rr(x, a - sz / 2 + 2, b - sz / 2 + 4, sz, sz, 8); x.fill(); const g = x.createLinearGradient(a, b - sz / 2, a, b + sz / 2); g.addColorStop(0, '#fff'); g.addColorStop(0.2, TILE[v]); g.addColorStop(1, TILE[v]); x.fillStyle = g; rr(x, a - sz / 2, b - sz / 2, sz, sz, 8); x.fill(); x.strokeStyle = 'rgba(255,255,255,.6)'; x.lineWidth = 2; rr(x, a - sz / 2 + 4, b - sz / 2 + 4, sz - 8, sz - 8, 5); x.stroke();
  x.fillStyle = 'rgba(20,10,40,.55)'; const m = [[], [[0, 0]], [[-1, -1], [1, 1]], [[-1, -1], [0, 0], [1, 1]], [[-1, -1], [1, -1], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]]][v + 1] || []; for (const [dx, dy] of m) { x.beginPath(); x.arc(a + dx * 9, b + dy * 9, 3.5, 0, 7); x.fill(); } }
function catchArt(x, s, t, calm) { const c = s.cat, lw = 64, x0 = 240 - (c.lanes * lw) / 2, top = 124, bot = 376, cxm = 240;
  // a conveyor seen from the front: lanes narrow toward the far end at the top, tiles grow as they roll closer
  const dep = (y) => Math.max(0, Math.min(1, (y - top) / (bot - top))), half = (d) => 70 + 100 * d, lx = (lane, d) => cxm + (lane - 2.5) * (half(d) * 2 / 5);
  const bg = x.createLinearGradient(0, top, 0, bot); bg.addColorStop(0, '#1a1030'); bg.addColorStop(1, '#3a2460'); x.fillStyle = bg; x.beginPath(); x.moveTo(lx(0, 0) - 8, top - 6); x.lineTo(lx(5, 0) + 8, top - 6); x.lineTo(lx(5, 1) + 14, bot + 6); x.lineTo(lx(0, 1) - 14, bot + 6); x.closePath(); x.fill();
  x.save(); x.clip();
  x.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 9; i++) { const d = ((i + (calm ? 0 : (t * 0.8) % 1)) / 9), y = top + d * (bot - top); x.beginPath(); x.moveTo(lx(0, d), y); x.lineTo(lx(5, d), y); x.lineTo(lx(5, d), y + 2 + 4 * d); x.lineTo(lx(0, d), y + 2 + 4 * d); x.fill(); }
  for (let i = 0; i <= 5; i++) { x.strokeStyle = i === 0 || i === 5 ? '#e0b050' : '#8a6ab0'; x.lineWidth = i === 0 || i === 5 ? 5 : 2.5; x.beginPath(); x.moveTo(lx(i, 0), top - 6); x.lineTo(lx(i, 1), bot + 6); x.stroke(); }
  const order = [...c.tiles].sort((p, q) => p.y - q.y);
  for (const tl of order) { const yc = 120 + (tl.y + 20) * 0.62, d = dep(yc), sz = 22 + 30 * d; tile(x, lx(tl.x + 0.5, d), yc, tl.v, sz); }
  x.restore();
  const px = x0 + c.paddle * lw + lw / 2; x.fillStyle = 'rgba(255,220,120,.18)'; x.beginPath(); x.moveTo(lx(c.paddle, 0), top); x.lineTo(lx(c.paddle + 1, 0), top); x.lineTo(lx(c.paddle + 1, 1), bot); x.lineTo(lx(c.paddle, 1), bot); x.fill();
  x.fillStyle = '#c8873a'; rr(x, px - 32, 384, 64, 20, 6); x.fill(); x.fillStyle = '#f0c070'; rr(x, px - 32, 384, 64, 6, 3); x.fill(); x.fillStyle = '#8a5a20'; x.beginPath(); x.arc(px - 18, 408, 7, 0, 7); x.arc(px + 18, 408, 7, 0, 7); x.fill(); x.fillStyle = '#e0c090'; x.beginPath(); x.arc(px - 18, 408, 3, 0, 7); x.arc(px + 18, 408, 3, 0, 7); x.fill();
  c.held.forEach((v, i) => tile(x, px, 368 - i * 16, v, 34));
  x.fillStyle = '#3a2418'; rr(x, x0 - 12, 420, c.lanes * lw + 24, 214, 10); x.fill(); x.fillStyle = '#c8a050'; x.fillRect(x0 - 12, 420, c.lanes * lw + 24, 4);
  for (let col = 0; col < 5; col++) { const bx = x0 + col * lw; x.fillStyle = col === c.paddle ? 'rgba(255,220,120,.22)' : 'rgba(255,255,255,.07)'; rr(x, bx + 4, 426, lw - 8, 202, 6); x.fill(); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(bx + 4, 624, lw - 8, 4); for (let y = 0; y < c.drop[col].length; y++) tile(x, bx + lw / 2, 608 - y * 39, c.drop[col][y], 36); box('lane' + col, bx, 118, lw, 516); }
  text(x, 'Lines ' + c.lines + ' / ' + c.goal, 240, 110, 18, '#ffe9a0'); }
const ICONS = ['🍎', '⭐', '🌙', '🐸', '🎈', '🍀', '🎵', '🐟', '🌻', '🍩', '🚀', '🐙', '🎁', '🦋', '⚽', '🌵'];
function memory(x, s, t) { const m = s.mem, cols = m.cols, rows = Math.ceil(m.cards.length / cols), cw = Math.min(100, 440 / cols), ch = Math.min(110, 450 / rows), x0 = 240 - (cols * cw) / 2, y0 = 146;
  m.cards.forEach((c, i) => { const bx = x0 + (i % cols) * cw, by = y0 + Math.floor(i / cols) * ch, up = c.up || c.done; x.fillStyle = 'rgba(0,0,0,.3)'; rr(x, bx + 6, by + 8, cw - 10, ch - 10, 10); x.fill();
    if (up) { x.fillStyle = c.done ? '#d8ffd0' : '#fff8e8'; rr(x, bx + 4, by + 4, cw - 10, ch - 10, 10); x.fill(); x.font = Math.round(Math.min(cw, ch) * 0.5) + 'px system-ui, "Apple Color Emoji", "Noto Color Emoji", sans-serif'; x.textAlign = 'center'; x.fillStyle = '#000'; x.fillText(ICONS[c.v], bx + cw / 2 - 1, by + ch / 2 + Math.min(cw, ch) * 0.18); }
    else { const g = x.createLinearGradient(bx, by, bx + cw, by + ch); g.addColorStop(0, '#6a4ad0'); g.addColorStop(1, '#3a2a8a'); x.fillStyle = g; rr(x, bx + 4, by + 4, cw - 10, ch - 10, 10); x.fill(); x.strokeStyle = '#ffd35a'; x.lineWidth = 2; rr(x, bx + 10, by + 10, cw - 22, ch - 22, 6); x.stroke(); text(x, '✦', bx + cw / 2 - 1, by + ch / 2 + 8, 22, '#ffd35a'); }
    box('card' + i, bx, by, cw, ch); });
  x.fillStyle = 'rgba(0,0,0,.35)'; rr(x, 90, 130, 300, 8, 4); x.fill(); x.fillStyle = m.time < 15 ? '#ff6a6a' : '#9be06a'; rr(x, 90, 130, 300 * Math.max(0, m.time / (60 + m.pairs * 6)), 10, 5); x.fill();
  text(x, 'Pairs ' + m.found + ' / ' + m.pairs + '   Moves ' + m.moves, 240, 124, 16, '#ffe9a0'); }
export function paint(x, s, t, calm, vw = W) { boxes.length = 0; room(x, t, calm, vw); owl(x, 240, 84, t, calm, s.lives <= 1 ? 'sad' : 'happy'); hudTop(x, s, vw);
  if (s.game === 'quiz' || s.game === 'math') questions(x, s, t); else if (s.game === 'words') words(x, s, t, calm); else if (s.game === 'code') code(x, s, t); else if (s.game === 'catch') catchArt(x, s, t, calm); else if (s.game === 'memory') memory(x, s, t); else if (s.game === 'slide') slideArt(x, s, t, box); else if (s.game === 'gems') gemsArt(x, s, t, box); else if (s.game === 'cube') cubeArt(x, s, t, box);
  if (s.phase === 'over') { x.fillStyle = 'rgba(20,8,30,.55)'; x.fillRect(-(vw - W) / 2, 0, vw, H); } }


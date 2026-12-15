// Art for the extra Puzzle Parlor rooms: a framed sliding picture, a tray of shiny gems, and a glossy 2x2 colour cube with twist buttons.
import { slideSolved } from './more.js';
const rr = (x, a, b, w, h, r) => { x.beginPath(); x.roundRect(a, b, w, h, r); };
const text = (x, s, a, b, size = 20, col = '#fff', align = 'center') => { x.font = '800 ' + size + 'px system-ui, sans-serif'; x.textAlign = align; x.lineWidth = Math.max(3, size / 6); x.strokeStyle = 'rgba(20,8,30,.55)'; x.strokeText(s, a, b); x.fillStyle = col; x.fillText(s, a, b); };

// ---- Slide: the whole picture is drawn once on a 360x360 square, then each tile shows its own piece
function picture(x, kind) { const S = 360;
  if (kind === 0) { const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, '#1a1a5a'); g.addColorStop(1, '#6a3aa0'); x.fillStyle = g; x.fillRect(0, 0, S, S);
    x.fillStyle = '#fff'; for (let i = 0; i < 40; i++) { x.beginPath(); x.arc((i * 71) % S, (i * 43) % 220, 1 + (i % 3) * 0.7, 0, 7); x.fill(); }
    x.fillStyle = '#f4e6a0'; x.beginPath(); x.arc(290, 70, 34, 0, 7); x.fill(); x.fillStyle = '#d8c880'; x.beginPath(); x.arc(280, 62, 7, 0, 7); x.arc(300, 82, 5, 0, 7); x.fill();
    x.fillStyle = '#ff9a3a'; x.beginPath(); x.moveTo(160, 250); x.quadraticCurveTo(180, 320, 170, 350); x.quadraticCurveTo(180, 330, 190, 350); x.quadraticCurveTo(180, 320, 200, 250); x.fill();
    x.fillStyle = '#ffe86a'; x.beginPath(); x.moveTo(168, 250); x.quadraticCurveTo(180, 300, 180, 320); x.quadraticCurveTo(180, 300, 192, 250); x.fill();
    x.fillStyle = '#e8455a'; x.beginPath(); x.moveTo(150, 170); x.lineTo(140, 240); x.lineTo(165, 225); x.fill(); x.beginPath(); x.moveTo(210, 170); x.lineTo(220, 240); x.lineTo(195, 225); x.fill();
    x.fillStyle = '#f4f4ff'; x.beginPath(); x.moveTo(180, 50); x.quadraticCurveTo(225, 130, 215, 250); x.lineTo(145, 250); x.quadraticCurveTo(135, 130, 180, 50); x.fill();
    x.fillStyle = '#d8455a'; x.beginPath(); x.moveTo(180, 50); x.quadraticCurveTo(205, 85, 208, 110); x.lineTo(152, 110); x.quadraticCurveTo(155, 85, 180, 50); x.fill();
    x.fillStyle = '#4fc3ff'; x.beginPath(); x.arc(180, 155, 22, 0, 7); x.fill(); x.strokeStyle = '#cfe8ff'; x.lineWidth = 5; x.stroke(); x.fillStyle = 'rgba(255,255,255,.7)'; x.beginPath(); x.arc(172, 147, 7, 0, 7); x.fill();
    x.fillStyle = '#d8455a'; x.fillRect(145, 225, 70, 14); }
  else if (kind === 1) { const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, '#ffb36a'); g.addColorStop(0.55, '#ffd9a0'); g.addColorStop(1, '#7fcf6a'); x.fillStyle = g; x.fillRect(0, 0, S, S);
    x.fillStyle = '#fff3a0'; x.beginPath(); x.arc(80, 80, 36, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.85)'; for (const [a, b] of [[230, 60], [280, 110], [150, 40]]) { x.beginPath(); x.ellipse(a, b, 34, 14, 0, 0, 7); x.ellipse(a + 18, b - 8, 22, 16, 0, 0, 7); x.fill(); }
    x.fillStyle = '#5aa84a'; x.beginPath(); x.ellipse(180, 330, 260, 70, 0, 0, 7); x.fill();
    x.fillStyle = '#d8c8b0'; x.fillRect(90, 150, 180, 150); x.fillStyle = '#c0ae94'; for (let i = 0; i < 3; i++) x.fillRect(90 + i * 2, 0, 0, 0);
    for (const tx of [60, 250]) { x.fillStyle = '#e0d2bc'; x.fillRect(tx, 110, 50, 190); x.fillStyle = '#c85a6a'; x.beginPath(); x.moveTo(tx - 8, 112); x.lineTo(tx + 25, 60); x.lineTo(tx + 58, 112); x.fill(); x.fillStyle = '#7a4a2a'; x.fillRect(tx + 18, 150, 14, 24); }
    x.fillStyle = '#c85a6a'; for (let i = 0; i < 7; i++) x.fillRect(90 + i * 27, 136, 16, 16); x.fillRect(90, 136, 180, 6);
    x.fillStyle = '#6a3a1a'; x.beginPath(); x.moveTo(155, 300); x.lineTo(155, 230); x.arc(180, 230, 25, Math.PI, 0); x.lineTo(205, 300); x.fill();
    x.fillStyle = '#ffe14d'; x.fillRect(178, 30, 3, 32); x.fillStyle = '#4fc3ff'; x.beginPath(); x.moveTo(181, 30); x.lineTo(210, 40); x.lineTo(181, 50); x.fill(); }
  else { const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, '#7fd0ff'); g.addColorStop(0.6, '#c8f0ff'); g.addColorStop(1, '#6ac85a'); x.fillStyle = g; x.fillRect(0, 0, S, S);
    x.fillStyle = '#ffe86a'; x.beginPath(); x.arc(300, 60, 30, 0, 7); x.fill(); x.fillStyle = '#6ac85a'; x.beginPath(); x.ellipse(180, 300, 260, 90, 0, 0, 7); x.fill(); x.fillStyle = '#4aa04a'; x.beginPath(); x.ellipse(60, 320, 140, 60, 0, 0, 7); x.fill();
    x.fillStyle = '#7a4a24'; x.fillRect(165, 170, 26, 110); x.fillStyle = '#3a9a3a'; x.beginPath(); x.arc(178, 140, 62, 0, 7); x.arc(130, 170, 40, 0, 7); x.arc(226, 170, 40, 0, 7); x.fill(); x.fillStyle = '#ff5a6e'; for (const [a, b] of [[150, 120], [200, 150], [175, 175], [130, 160]]) { x.beginPath(); x.arc(a, b, 7, 0, 7); x.fill(); }
    for (const [a, b, c] of [[50, 290, '#ff6a8a'], [100, 310, '#ffd35a'], [270, 300, '#c58aff'], [320, 285, '#ff9f4a'], [230, 330, '#fff']]) { x.strokeStyle = '#2a7a2a'; x.lineWidth = 3; x.beginPath(); x.moveTo(a, b); x.lineTo(a, b + 22); x.stroke(); for (let k = 0; k < 5; k++) { x.fillStyle = c; x.beginPath(); x.arc(a + Math.cos(k * 1.256) * 7, b + Math.sin(k * 1.256) * 7, 6, 0, 7); x.fill(); } x.fillStyle = '#ffb02e'; x.beginPath(); x.arc(a, b, 4, 0, 7); x.fill(); }
    x.fillStyle = '#ff9f4a'; x.beginPath(); x.ellipse(90, 250, 18, 12, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(104, 250); x.lineTo(118, 240); x.lineTo(118, 260); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(80, 246, 3, 0, 7); x.fill(); }
}
let cache = null;
function picCanvas(kind) { if (cache && cache.kind === kind) return cache.c; const c = (typeof OffscreenCanvas !== 'undefined') ? new OffscreenCanvas(360, 360) : Object.assign(document.createElement('canvas'), { width: 360, height: 360 }); picture(c.getContext('2d'), kind); cache = { kind, c }; return c; }
export function slideArt(x, s, t, box) { const S = s.slide, n = S.n, size = 360, cell = size / n, x0 = 240 - size / 2, y0 = 150, pic = picCanvas(S.art), done = s.reveal > 0;
  x.fillStyle = '#5a3418'; rr(x, x0 - 18, y0 - 18, size + 36, size + 36, 14); x.fill(); x.fillStyle = '#c8a050'; rr(x, x0 - 10, y0 - 10, size + 20, size + 20, 8); x.fill(); x.fillStyle = '#2a1a3a'; x.fillRect(x0, y0, size, size);
  S.t.forEach((v, i) => { if (!v && !done) { box('slide' + i, x0 + (i % n) * cell, y0 + Math.floor(i / n) * cell, cell, cell); return; } const val = v || n * n, hr = Math.floor((val - 1) / n), hc = (val - 1) % n, bx = x0 + (i % n) * cell, by = y0 + Math.floor(i / n) * cell;
    x.drawImage(pic, hc * cell, hr * cell, cell, cell, bx, by, cell, cell); x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 2; x.strokeRect(bx + 1, by + 1, cell - 2, cell - 2); const br = n >= 5 ? 10 : 12; x.fillStyle = 'rgba(20,10,40,.45)'; x.beginPath(); x.arc(bx + br + 4, by + br + 4, br, 0, 7); x.fill(); text(x, String(val), bx + br + 4, by + br + 9, n >= 5 ? 12 : 14, '#fff6d8');
    box('slide' + i, bx, by, cell, cell); });
  // board size buttons: 3x3, 4x4 (default), 5x5
  [3, 4, 5].forEach((k, q) => { const bx = 240 - 126 + q * 86, by = y0 + size + 22, on = k === n; x.fillStyle = on ? '#d8a23a' : '#3a2450'; rr(x, bx, by, 80, 34, 10); x.fill(); x.strokeStyle = '#f0d28a'; x.lineWidth = 2; x.stroke();
    text(x, k + 'x' + k, bx + 40, by + 23, 17, on ? '#2a1a10' : '#fff6d8'); box('ssize' + k, bx, by, 80, 34); });
  // small preview of the finished picture, top left
  text(x, 'Moves ' + S.moves + '   Par ' + S.par, 240, 136, 17, '#ffe9a0');
  if (done) text(x, 'Picture complete!', 240, 560, 26, '#9bff8a'); else { x.drawImage(pic, 0, 0, 360, 360, 404, 70, 64, 64); x.strokeStyle = '#c8a050'; x.lineWidth = 3; x.strokeRect(404, 70, 64, 64); } }

// ---- Gems: faceted gems in five shapes so colour is never the only clue
const GC = [['#ff4f6e', '#ff9fb0'], ['#3fa8ff', '#a8dcff'], ['#ffd23f', '#fff2a8'], ['#4fd35a', '#b0f0b0'], ['#b57bff', '#e0c8ff']];
function gem(x, a, b, v, r, sel) { x.save(); x.translate(a, b); const [c1, c2] = GC[v]; const g = x.createRadialGradient(-r / 3, -r / 3, 2, 0, 0, r); g.addColorStop(0, '#fff'); g.addColorStop(0.3, c2); g.addColorStop(1, c1); x.fillStyle = g; x.beginPath();
  if (v === 0) { x.moveTo(0, r); x.bezierCurveTo(-r * 1.3, -r * 0.2, -r * 0.6, -r, 0, -r * 0.4); x.bezierCurveTo(r * 0.6, -r, r * 1.3, -r * 0.2, 0, r); }
  else if (v === 1) { x.moveTo(0, -r); x.lineTo(r * 0.9, -r * 0.2); x.lineTo(0, r); x.lineTo(-r * 0.9, -r * 0.2); x.closePath(); }
  else if (v === 2) { for (let k = 0; k < 6; k++) { const an = k * Math.PI / 3 - Math.PI / 2; x[k ? 'lineTo' : 'moveTo'](Math.cos(an) * r, Math.sin(an) * r); } x.closePath(); }
  else if (v === 3) { x.moveTo(0, -r); for (let k = 1; k <= 10; k++) { const an = k * Math.PI / 5 - Math.PI / 2, q = k % 2 ? r * 0.48 : r; x.lineTo(Math.cos(an) * q, Math.sin(an) * q); } x.closePath(); }
  else { for (let k = 0; k < 8; k++) { const an = k * Math.PI / 4 - Math.PI / 8; x[k ? 'lineTo' : 'moveTo'](Math.cos(an) * r, Math.sin(an) * r); } x.closePath(); }
  x.fill(); x.strokeStyle = sel ? '#fff' : 'rgba(20,8,40,.5)'; x.lineWidth = sel ? 4 : 2; x.stroke(); x.fillStyle = 'rgba(255,255,255,.55)'; x.beginPath(); x.ellipse(-r * 0.3, -r * 0.35, r * 0.22, r * 0.12, -0.6, 0, 7); x.fill(); x.restore(); }
export function gemsArt(x, s, t, box) { const m = s.gems, n = m.n, cell = 56, size = n * cell, x0 = 240 - size / 2, y0 = 160;
  x.fillStyle = '#5a3418'; rr(x, x0 - 14, y0 - 14, size + 28, size + 28, 14); x.fill(); x.fillStyle = '#2a1a4a'; rr(x, x0 - 4, y0 - 4, size + 8, size + 8, 8); x.fill();
  for (let i = 0; i < n * n; i++) { const bx = x0 + (i % n) * cell, by = y0 + Math.floor(i / n) * cell; x.fillStyle = (i + Math.floor(i / n)) % 2 ? 'rgba(255,255,255,.04)' : 'rgba(255,255,255,.09)'; x.fillRect(bx, by, cell, cell);
    if (m.G[i] >= 0) gem(x, bx + cell / 2, by + cell / 2, m.G[i], cell * 0.4, m.sel === i); box('gem' + i, bx, by, cell, cell); }
  text(x, 'Gems ' + Math.min(m.got, m.goal) + ' / ' + m.goal + '   Swaps left ' + m.moves, 240, 140, 17, '#ffe9a0');
  x.fillStyle = 'rgba(0,0,0,.35)'; rr(x, x0, 572, size, 12, 6); x.fill(); x.fillStyle = '#ffd35a'; rr(x, x0, 572, size * Math.min(1, m.got / m.goal), 12, 6); x.fill();
  if (s.reveal > 0) text(x, m.got >= m.goal ? 'Goal reached!' : 'Out of swaps', 240, 610, 22, m.got >= m.goal ? '#9bff8a' : '#ffb0b0'); }

// ---- Cube: isometric 2x2, showing the top, front and right faces, with a button per face for clockwise and back
const CC = ['#f4f4f4', '#ff4f4f', '#4fd35a', '#ffe14d', '#ff9f2e', '#3f7fff']; // U R F D L B
const P = (a, b, c) => [240 + (a - c) * 62, 300 + (a + c) * 31 - b * 62];
function shade(col, f) { const n = parseInt(col.slice(1), 16), ch = (v) => Math.max(0, Math.min(255, Math.round(f < 1 ? v * f : v + (255 - v) * (f - 1)))); return 'rgb(' + ch(n >> 16) + ',' + ch((n >> 8) & 255) + ',' + ch(n & 255) + ')'; }
function quad(x, pts, col, light) { const cx = pts.reduce((q, p) => q + p[0], 0) / 4, cy = pts.reduce((q, p) => q + p[1], 0) / 4; const path = (k, dx = 0, dy = 0) => { x.beginPath(); pts.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](a + (cx - a) * k + dx, b + (cy - b) * k + dy)); x.closePath(); };
  // black plastic body, then the sticker with a bevelled rim: lit edge toward the lamp, shaded edge away from it
  path(0); x.fillStyle = '#0d0b12'; x.fill(); x.strokeStyle = '#07060b'; x.lineWidth = 13; x.lineJoin = 'round'; x.stroke();
  path(0.04); const rim = x.createLinearGradient(cx - 30, cy - 30, cx + 30, cy + 30); rim.addColorStop(0, shade(col, 1 + 0.8 * light)); rim.addColorStop(1, shade(col, light * 0.32)); x.fillStyle = rim; x.fill(); x.strokeStyle = shade(col, light * 0.55); x.lineWidth = 1.5; x.stroke();
  path(0.2); const g = x.createLinearGradient(cx - 26, cy - 26, cx + 26, cy + 26); g.addColorStop(0, shade(col, 1 + 0.3 * light)); g.addColorStop(0.5, shade(col, light)); g.addColorStop(1, shade(col, light * 0.8)); x.fillStyle = g; x.fill();
  x.save(); path(0.2); x.clip(); x.fillStyle = 'rgba(255,255,255,' + (0.55 * light).toFixed(2) + ')'; x.beginPath(); x.ellipse(cx - 13, cy - 11, 15, 4.5, -0.55, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,' + (0.16 * light).toFixed(2) + ')'; x.beginPath(); x.ellipse(cx + 12, cy + 12, 10, 3, -0.55, 0, 7); x.fill(); x.restore(); x.save(); path(0.04); x.clip(); path(0.2); x.strokeStyle = 'rgba(0,0,0,' + (0.42 * light + 0.1).toFixed(2) + ')'; x.lineWidth = 7; x.stroke(); path(0.2); x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = 2.5; x.stroke(); x.restore(); }
  // ambient occlusion: soft darkening where the sticker meets the black body and its neighbours
export function cubeArt(x, s, t, box) { const k = s.cube, c = k.c, bob = s.phase === 'play' ? Math.sin(t * 1.5) * 3 : 0; x.save(); x.translate(240, 318 + Math.sin(0) * 0); x.scale(1.32, 1.32); x.transform(1, 0.04, -0.03, 1, 0, 0); x.rotate(s.phase === 'play' ? Math.sin(s.t * 0.7) * 0.035 : 0); x.translate(-240, -300); x.translate(0, bob);
  const sh = x.createRadialGradient(250, 436, 10, 250, 436, 170); sh.addColorStop(0, 'rgba(0,0,0,.5)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = sh; x.beginPath(); x.ellipse(250, 436, 170, 34, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(255,220,140,.10)'; x.beginPath(); x.ellipse(240, 432, 190, 40, 0, 0, 7); x.fill();
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) quad(x, [P(i, 2, j), P(i + 1, 2, j), P(i + 1, 2, j + 1), P(i, 2, j + 1)], CC[c[i * 2 + (1 - j)]], 1.08);
  for (let i = 0; i < 2; i++) for (let b = 0; b < 2; b++) quad(x, [P(i, b, 2), P(i + 1, b, 2), P(i + 1, b + 1, 2), P(i, b + 1, 2)], CC[c[8 + (1 - b) * 2 + i]], 0.92);
  for (let j = 0; j < 2; j++) for (let b = 0; b < 2; b++) quad(x, [P(2, b, j), P(2, b, j + 1), P(2, b + 1, j + 1), P(2, b + 1, j)], CC[c[4 + (1 - b) * 2 + (1 - j)]], 0.74);
  if (s.reveal > 0) for (let i = 0; i < 14; i++) { const an = i * 0.449 + t, rr2 = 150 + (i % 3) * 18; x.fillStyle = ['#ffe14d', '#ff8fc4', '#9bff8a', '#4fc3ff'][i % 4]; x.save(); x.translate(240 + Math.cos(an) * rr2, 300 + Math.sin(an) * rr2 * 0.6); x.rotate(an); x.beginPath(); for (let q = 0; q < 8; q++) { const a2 = q * Math.PI / 4, r2 = q % 2 ? 3 : 8; x[q ? 'lineTo' : 'moveTo'](Math.cos(a2) * r2, Math.sin(a2) * r2); } x.fill(); x.restore(); }
  x.restore();
  const faces = [['U', 'Top'], ['R', 'Right'], ['F', 'Front'], ['D', 'Bottom'], ['L', 'Left'], ['B', 'Back']];
  faces.forEach(([f, name], i) => { const bx = 30 + (i % 3) * 142, by = 512 + Math.floor(i / 3) * 62; x.fillStyle = '#3a2a6a'; rr(x, bx, by, 134, 54, 10); x.fill(); text(x, name, bx + 36, by + 33, 15, '#ffe9a0');
    for (const [q, lab, dir] of [[72, '↺', -1], [104, '↻', 1]]) { x.fillStyle = dir > 0 ? '#ffd35a' : '#c8b8ff'; x.beginPath(); x.arc(bx + q + 12, by + 27, 15, 0, 7); x.fill(); text(x, lab, bx + q + 12, by + 34, 20, '#2a1030'); box('cube' + f + (dir > 0 ? '+' : '-'), bx + q - 4, by, 32, 54); } });
  text(x, 'Twists ' + k.moves + '   Scrambled ' + k.scr + ' times', 240, 140, 17, '#ffe9a0');
  if (s.reveal > 0) text(x, 'Solved!', 240, 160, 26, '#9bff8a'); }

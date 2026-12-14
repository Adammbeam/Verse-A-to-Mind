// Verse Climb world art: a richer take on the climb stages, used only by the Verse combination game (the standalone Verse Climb keeps lib/climb/art.js).
// Same engine positions, so every platform, ladder, foe and item is drawn where the rules put it. Adds lit, shaded scenery, braided rope ladders with
// knots, plank-and-leaf branches, a detailed climber with a scarf and backpack, shaded critters, drifting light, fireflies and sparkles.
import { W, H, yOn } from '../climb/engine.js';
const C = (x, c, cx, cy, r) => { x.fillStyle = c; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
const E = (x, c, cx, cy, rx, ry, a = 0) => { x.fillStyle = c; x.beginPath(); x.ellipse(cx, cy, rx, ry, a, 0, 7); x.fill(); };
const eyes = (x, cx, cy, d = 4, look = 1) => { C(x, '#fff', cx - d, cy, 2.8); C(x, '#fff', cx + d, cy, 2.8); C(x, '#1a1420', cx - d + look, cy + 0.3, 1.5); C(x, '#1a1420', cx + d + look, cy + 0.3, 1.5); C(x, '#fff', cx - d + look + 0.6, cy - 0.6, 0.6); C(x, '#fff', cx + d + look + 0.6, cy - 0.6, 0.6); };
const lin = (x, x0, y0, x1, y1, a, b) => { const g = x.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
const rad = (x, cx, cy, r, a, b) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
const glow = (x, cx, cy, r, c) => { x.fillStyle = rad(x, cx, cy, r, c, 'rgba(0,0,0,0)'); x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
const R = (i) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

// scenery may spill past the 480-wide stage onto the desktop sides: XL..XR in engine units
function skyFill(x, top, mid, bot, XL, XR) { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, top); g.addColorStop(0.55, mid); g.addColorStop(1, bot); x.fillStyle = g; x.fillRect(XL, 0, XR - XL, H); }
function fireflies(x, t, XL, XR, col, n = 26) { for (let i = 0; i < n; i++) { const fx = XL + ((R(i) * (XR - XL) + Math.sin(t * 0.6 + i) * 18) % (XR - XL) + (XR - XL)) % (XR - XL), fy = (R(i + 40) * H + Math.cos(t * 0.5 + i * 2) * 14 + H) % H, a = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.7 + i)); x.globalAlpha = a; glow(x, fx, fy, 9, col); C(x, '#fffbe0', fx, fy, 1.6); } x.globalAlpha = 1; }

function rope(x, l, t, col, dark) {
  for (const d of [-7, 7]) { x.strokeStyle = dark; x.lineWidth = 5; x.lineCap = 'round'; x.beginPath(); x.moveTo(l.x + d, l.top); x.lineTo(l.x + d, l.bot); x.stroke();
    x.strokeStyle = col; x.lineWidth = 3; x.beginPath(); x.moveTo(l.x + d, l.top); x.lineTo(l.x + d, l.bot); x.stroke();
    x.strokeStyle = 'rgba(255,240,200,.55)'; x.lineWidth = 1; for (let y = l.top + 2; y < l.bot - 3; y += 5) { x.beginPath(); x.moveTo(l.x + d - 1.5, y + 3); x.lineTo(l.x + d + 1.5, y); x.stroke(); } }
  for (let y = l.top + 8; y < l.bot; y += 12) { if (l.broken && y > (l.top + l.bot) / 2 - 8 && y < (l.top + l.bot) / 2 + 8) continue;
    x.strokeStyle = dark; x.lineWidth = 4.5; x.beginPath(); x.moveTo(l.x - 9, y + 1); x.quadraticCurveTo(l.x, y + 3, l.x + 9, y + 1); x.stroke();
    x.strokeStyle = col; x.lineWidth = 2.6; x.beginPath(); x.moveTo(l.x - 9, y); x.quadraticCurveTo(l.x, y + 2, l.x + 9, y); x.stroke();
    C(x, dark, l.x - 7, y, 2.2); C(x, dark, l.x + 7, y, 2.2); }
}

function leafCluster(x, cx, cy, s, a, b, t, ph) { x.save(); x.translate(cx, cy); x.rotate(Math.sin(t * 1.3 + ph) * 0.05); for (let k = -2; k <= 2; k++) { x.save(); x.rotate(k * 0.42); E(x, k % 2 ? a : b, 0, -9 * s, 4.5 * s, 11 * s); x.strokeStyle = 'rgba(255,255,255,.25)'; x.lineWidth = 0.8; x.beginPath(); x.moveTo(0, -1 * s); x.lineTo(0, -18 * s); x.stroke(); x.restore(); } x.restore(); }

function tower(x, s, t, XL, XR) {
  skyFill(x, '#ffb27a', '#ffd9a8', '#7fc8ff', XL, XR);
  glow(x, 400, 90, 150, 'rgba(255,240,170,.95)'); C(x, '#fff6c8', 400, 90, 40); glow(x, 400, 90, 60, 'rgba(255,255,230,.9)');
  // far hills and drifting clouds
  x.fillStyle = 'rgba(120,90,160,.35)'; x.beginPath(); x.moveTo(XL, 520); for (let xx = XL; xx <= XR; xx += 30) x.lineTo(xx, 470 + Math.sin(xx * 0.012) * 40); x.lineTo(XR, H); x.lineTo(XL, H); x.fill();
  x.fillStyle = 'rgba(70,120,110,.45)'; x.beginPath(); x.moveTo(XL, 580); for (let xx = XL; xx <= XR; xx += 30) x.lineTo(xx, 540 + Math.sin(xx * 0.02 + 2) * 30); x.lineTo(XR, H); x.lineTo(XL, H); x.fill();
  for (let i = 0; i < 6; i++) { const cx = XL + ((i * 170 + t * 9) % (XR - XL + 160)) - 80, cy = 110 + i * 75; E(x, 'rgba(255,255,255,.85)', cx, cy, 46, 15); E(x, 'rgba(255,255,255,.9)', cx - 16, cy - 8, 24, 13); E(x, 'rgba(255,240,230,.9)', cx + 18, cy - 6, 22, 12); }
  // sun rays
  x.save(); x.globalAlpha = 0.12; x.fillStyle = '#fff6c8'; for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(400, 90); x.lineTo(40 + i * 110, H); x.lineTo(90 + i * 110, H); x.fill(); } x.restore();
  // the great trunk with bark
  x.fillStyle = lin(x, W / 2 - 70, 0, W / 2 + 70, 0, '#4a2c1a', '#8a5836'); x.beginPath(); x.moveTo(W / 2 - 60, H); x.quadraticCurveTo(W / 2 - 75, H / 2, W / 2 - 55, 40); x.lineTo(W / 2 + 55, 40); x.quadraticCurveTo(W / 2 + 75, H / 2, W / 2 + 60, H); x.fill();
  x.strokeStyle = 'rgba(40,22,12,.45)'; x.lineWidth = 2; for (let i = 0; i < 9; i++) { const bx = W / 2 - 48 + i * 12; x.beginPath(); for (let y = 50; y < H; y += 20) x.lineTo(bx + Math.sin(y * 0.05 + i) * 3, y); x.stroke(); }
  x.strokeStyle = 'rgba(255,210,160,.25)'; x.lineWidth = 3; x.beginPath(); x.moveTo(W / 2 - 50, 60); x.quadraticCurveTo(W / 2 - 62, H / 2, W / 2 - 52, H); x.stroke();
  // a little treehouse at the top
  x.fillStyle = '#a8703f'; x.fillRect(W / 2 - 48, 44, 96, 40); x.strokeStyle = '#5b3a24'; x.lineWidth = 1.5; for (let y = 50; y < 84; y += 8) { x.beginPath(); x.moveTo(W / 2 - 48, y); x.lineTo(W / 2 + 48, y); x.stroke(); }
  x.fillStyle = '#c8453a'; x.beginPath(); x.moveTo(W / 2 - 58, 46); x.lineTo(W / 2, 14); x.lineTo(W / 2 + 58, 46); x.closePath(); x.fill(); x.fillStyle = '#8e2d28'; x.beginPath(); x.moveTo(W / 2, 14); x.lineTo(W / 2 + 58, 46); x.lineTo(W / 2 + 48, 46); x.closePath(); x.fill();
  C(x, '#ffe08a', W / 2, 62, 9); x.strokeStyle = '#5b3a24'; x.lineWidth = 2; x.beginPath(); x.arc(W / 2, 62, 9, 0, 7); x.stroke();
  // side trees on the desktop margins
  for (const sx of [XL + 40, XR - 40]) if (sx < 40 || sx > W - 40) { x.fillStyle = '#5a3a22'; x.fillRect(sx - 10, 260, 20, H - 260); glow(x, sx, 250, 110, 'rgba(60,150,70,.55)'); for (let k = 0; k < 5; k++) E(x, k % 2 ? '#2f8f45' : '#3fae52', sx + Math.cos(k * 1.3) * 40, 240 + Math.sin(k * 1.7) * 30, 48, 34); }
  // branches: plank tops with grain, leaves hanging below
  for (const p of s.plats) {
    x.lineCap = 'round'; x.strokeStyle = '#4a2c18'; x.lineWidth = 15; x.beginPath(); x.moveTo(p.x1, p.y1 + 7); x.lineTo(p.x2, p.y2 + 7); x.stroke();
    const gr = x.createLinearGradient(0, Math.min(p.y1, p.y2) - 4, 0, Math.max(p.y1, p.y2) + 12); gr.addColorStop(0, '#d69a5c'); gr.addColorStop(0.5, '#a86a38'); gr.addColorStop(1, '#6e4222'); x.strokeStyle = gr; x.lineWidth = 11; x.beginPath(); x.moveTo(p.x1, p.y1 + 4); x.lineTo(p.x2, p.y2 + 4); x.stroke();
    x.strokeStyle = 'rgba(255,230,190,.55)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(p.x1 + 4, p.y1 + 1); x.lineTo(p.x2 - 4, p.y2 + 1); x.stroke();
    let n = 0; for (let xx = p.x1 + 20; xx < p.x2; xx += 46) { const yy = yOn(p, xx); leafCluster(x, xx, yy + 12, 0.9, '#2f9a45', '#5cc95e', t, xx); n++; } }
  for (const l of s.ladders) rope(x, l, t, l.broken ? '#d8b88a' : '#f0c98a', '#8a5a2c');
  // the raccoon who rolls the logs
  const rx = 180, ry = 84, toss = s.spawn < 0.3 ? 1 : 0;
  E(x, lin(x, rx, ry - 32, rx, ry - 4, '#b4b4c4', '#6a6a7c'), rx, ry - 18, 17, 15); E(x, lin(x, rx, ry - 48, rx, ry - 26, '#c2c2d0', '#7a7a8c'), rx, ry - 36, 14, 12);
  E(x, '#5a5a6a', rx - 12, ry - 45, 5, 6, -0.4); E(x, '#5a5a6a', rx + 12, ry - 45, 5, 6, 0.4); E(x, '#e8a0b0', rx - 12, ry - 45, 2.5, 3); E(x, '#e8a0b0', rx + 12, ry - 45, 2.5, 3);
  x.fillStyle = '#2a2430'; x.beginPath(); x.ellipse(rx, ry - 37, 12, 4.5, 0, 0, 7); x.fill(); eyes(x, rx, ry - 37, 5, -1); E(x, '#f0f0f4', rx, ry - 30, 6, 4); C(x, '#222', rx, ry - 31, 1.8);
  x.strokeStyle = '#8a8a99'; x.lineWidth = 5; x.beginPath(); x.moveTo(rx - 12, ry - 22); x.lineTo(rx - 22 - toss * 6, ry - 30 - toss * 10); x.stroke();
  for (let i = 0; i < 5; i++) E(x, i % 2 ? '#2a2430' : '#9a9aaa', rx + 18 + i * 5, ry - 10 - i * 3, 4.5, 5.5);
  // the kitten waiting at the top
  const fr = s.items.find((i) => i.kind === 'friend'); if (fr) { const b = Math.sin(t * 4) * 2; glow(x, fr.x, fr.y - 18 + b, 30, 'rgba(255,200,120,.5)');
    E(x, '#ffb36b', fr.x, fr.y - 12 + b, 11, 9); C(x, lin(x, fr.x, fr.y - 36, fr.x, fr.y - 18, '#ffc98a', '#f09a4f'), fr.x, fr.y - 26 + b, 10);
    x.fillStyle = '#ffb36b'; x.beginPath(); x.moveTo(fr.x - 9, fr.y - 31 + b); x.lineTo(fr.x - 4, fr.y - 41 + b); x.lineTo(fr.x - 1, fr.y - 32 + b); x.moveTo(fr.x + 9, fr.y - 31 + b); x.lineTo(fr.x + 4, fr.y - 41 + b); x.lineTo(fr.x + 1, fr.y - 32 + b); x.fill();
    x.fillStyle = '#ff8aa0'; x.beginPath(); x.moveTo(fr.x - 7, fr.y - 32 + b); x.lineTo(fr.x - 4, fr.y - 38 + b); x.lineTo(fr.x - 2, fr.y - 32 + b); x.fill();
    eyes(x, fr.x, fr.y - 27 + b, 4, 0); C(x, '#ff7a90', fr.x, fr.y - 23 + b, 1.5); x.strokeStyle = '#e89050'; x.lineWidth = 3; x.beginPath(); x.moveTo(fr.x + 9, fr.y - 8 + b); x.quadraticCurveTo(fr.x + 20, fr.y - 12 + b + Math.sin(t * 6) * 4, fr.x + 18, fr.y - 22 + b); x.stroke();
    x.fillStyle = '#ff6a8a'; x.font = '16px system-ui'; x.textAlign = 'center'; x.fillText('♥', fr.x + 18, fr.y - 40 + Math.sin(t * 3) * 4); }
  for (const it of s.items) if (it.kind === 'mallet' && !it.got) { const y = it.y + Math.sin(t * 3) * 3; glow(x, it.x, y, 26, 'rgba(255,200,90,.6)'); x.fillStyle = lin(x, it.x - 2, 0, it.x + 2, 0, '#c89058', '#7a4e2a'); x.fillRect(it.x - 2, y, 4, 20); x.fillStyle = lin(x, it.x, y - 6, it.x, y + 4, '#ff9a5a', '#d8442a'); x.fillRect(it.x - 11, y - 6, 22, 10); x.fillStyle = '#ffd35a'; x.fillRect(it.x - 11, y - 6, 3, 10); x.fillRect(it.x + 8, y - 6, 3, 10); C(x, '#fff8', it.x + 5, y - 3, 2); }
  for (const f of s.foes) logPiece(x, f, t);
  fireflies(x, t, XL, XR, 'rgba(255,240,150,.8)', 22);
}

function logPiece(x, f, t) { x.save(); x.translate(f.x, f.y - f.r); x.rotate(f.spin * (f.vx || 1)); x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 6;
  E(x, lin(x, -f.r, 0, f.r, 0, '#c89058', '#7a4a28'), 0, 0, f.r, f.r); x.shadowBlur = 0; x.strokeStyle = '#5b3418'; x.lineWidth = 1.6; for (const r of [f.r * 0.7, f.r * 0.45, f.r * 0.2]) { x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); }
  x.beginPath(); x.moveTo(0, 0); x.lineTo(f.r * 0.9, f.r * 0.2); x.stroke(); C(x, '#5b3418', 0, 0, 1.5); x.restore(); }

function jungle(x, s, t, XL, XR) {
  skyFill(x, '#1d6b4a', '#3fa36a', '#d8f7b0', XL, XR);
  // light shafts
  x.save(); x.globalAlpha = 0.13; x.fillStyle = '#fff8c0'; for (let i = 0; i < 4; i++) { const sx = 40 + i * 130 + Math.sin(t * 0.3 + i) * 10; x.beginPath(); x.moveTo(sx, 0); x.lineTo(sx + 40, 0); x.lineTo(sx + 130, H); x.lineTo(sx + 40, H); x.fill(); } x.restore();
  for (const [y, c, sp] of [[280, '#2c8a55', 0.2], [370, '#237244', 0.4], [460, '#1a5a34', 0.7]]) { x.fillStyle = c; x.beginPath(); x.moveTo(XL, H);
    for (let xx = XL; xx <= XR + 20; xx += 20) x.lineTo(xx, y + Math.sin((xx + s.room * 97) * 0.03 * sp + 1) * 26); x.lineTo(XR, H); x.fill(); }
  for (let i = 0; i < 7; i++) { const tx = XL + ((i * 113 + s.room * 37) % (XR - XL)); const tg = lin(x, tx - 7, 0, tx + 7, 0, '#3e2616', '#7a5233'); x.fillStyle = tg; x.fillRect(tx - 7, 190, 14, 350);
    for (let k = 0; k < 4; k++) { E(x, k % 2 ? '#2c8a45' : '#3aa856', tx + Math.cos(k * 1.6) * 26, 190 + Math.sin(k * 2.1) * 14, 34, 22); } E(x, 'rgba(160,240,140,.45)', tx - 10, 182, 18, 9); }
  for (let i = 0; i < 8; i++) { const vx = XL + ((i * 83 + s.room * 51) % (XR - XL)), len = 80 + (i * 37) % 120, sw = Math.sin(t + i) * 8; x.strokeStyle = '#2f7f3a'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(vx, 0); x.quadraticCurveTo(vx + sw, len / 2, vx, len); x.stroke(); for (let k = 1; k < 4; k++) E(x, '#6fd36b', vx + sw * (1 - k / 4) * 0.5 + 4, len * k / 4, 6, 3, 0.6); E(x, i % 3 ? '#ff7ab8' : '#ffd35a', vx, len + 3, 5, 4); }
  for (let i = 0; i < 10; i++) { const fx2 = XL + ((i * 61 + s.room * 29) % (XR - XL)); for (let k = -2; k <= 2; k++) E(x, i % 2 ? '#3fb24f' : '#2f9b45', fx2 + k * 5, 532, 4.5, 15, k * 0.35 + Math.sin(t * 1.5 + i) * 0.05); if (i % 3 === 0) { C(x, '#ff6aa8', fx2, 520, 4); C(x, '#ffe08a', fx2, 520, 1.6); } }
  for (const p of s.plats) { if (p.croc) continue; x.fillStyle = lin(x, 0, p.y1, 0, H, '#9a6642', '#5a3620'); x.fillRect(p.x1, p.y1, p.x2 - p.x1, H - p.y1);
    x.fillStyle = 'rgba(50,28,14,.35)'; for (let xx = p.x1 + 12; xx < p.x2; xx += 26) { x.beginPath(); x.arc(xx, p.y1 + 30 + ((xx * 7) % 40), 3, 0, 7); x.fill(); }
    x.fillStyle = lin(x, 0, p.y1 - 6, 0, p.y1 + 6, '#7ee07a', '#2f9a45'); x.fillRect(p.x1, p.y1 - 5, p.x2 - p.x1, 10); x.fillStyle = '#a8f090'; for (let xx = p.x1 + 3; xx < p.x2; xx += 9) { x.beginPath(); x.moveTo(xx, p.y1 - 4); x.lineTo(xx + 3, p.y1 - 10); x.lineTo(xx + 6, p.y1 - 4); x.fill(); } }
  if (s.roomKind === 'pit') { x.fillStyle = lin(x, 0, 548, 0, H, '#0c1810', '#243a28'); x.fillRect(160, 548, 160, H - 548); x.fillStyle = 'rgba(120,200,120,.25)'; for (let i = 0; i < 5; i++) E(x, 'rgba(140,220,140,.18)', 175 + i * 32, 560 + (i % 2) * 20, 12, 4); }
  if (s.roomKind === 'pond') { const g = x.createLinearGradient(0, 540, 0, H); g.addColorStop(0, '#5fd0f0'); g.addColorStop(1, '#16567e'); x.fillStyle = g; x.fillRect(160, 544, 160, H - 544);
    x.strokeStyle = 'rgba(255,255,255,.6)'; x.lineWidth = 2; for (let i = 0; i < 5; i++) { const xx = 168 + ((i * 34 + t * 22) % 146); x.beginPath(); x.moveTo(xx, 554 + i * 13); x.quadraticCurveTo(xx + 7, 551 + i * 13, xx + 14, 554 + i * 13); x.stroke(); }
    E(x, '#3fae52', 300, 560, 12, 5); E(x, '#ff8ac0', 300, 556, 4, 3); }
  if (s.vine) { const v = s.vine, ex = v.px + Math.sin(v.ang) * v.len, ey = v.py + Math.cos(v.ang) * v.len; x.strokeStyle = '#2c6e24'; x.lineWidth = 6; x.beginPath(); x.moveTo(v.px, v.py - 200); x.lineTo(v.px, v.py); x.quadraticCurveTo((v.px + ex) / 2 + 6, (v.py + ey) / 2, ex, ey); x.stroke(); x.strokeStyle = '#5cb043'; x.lineWidth = 3; x.stroke(); for (let i = 1; i < 6; i++) E(x, '#7fe06b', v.px + (ex - v.px) * i / 6 + 6, v.py + (ey - v.py) * i / 6, 6, 3, 0.6); }
  for (const f of s.foes) { if (f.kind === 'croc') { const o = f.open ? 1 : 0; E(x, lin(x, f.x, f.y - 4, f.x, f.y + 10, '#5cbf60', '#2a7034'), f.x, f.y + 4, 21, 8); for (let k = -2; k <= 2; k++) E(x, '#2a7034', f.x + k * 7, f.y - 1, 3, 2.5);
      x.fillStyle = '#4aae50'; x.beginPath(); x.moveTo(f.x - 20, f.y + 2); x.lineTo(f.x + 23, f.y - 2 - o * 14); x.lineTo(f.x + 23, f.y + 2); x.fill(); if (o) { x.fillStyle = '#ff8fa0'; x.beginPath(); x.moveTo(f.x - 8, f.y + 1); x.lineTo(f.x + 21, f.y - 12); x.lineTo(f.x + 21, f.y + 1); x.fill(); x.fillStyle = '#fff'; for (let k = 0; k < 4; k++) { x.beginPath(); x.moveTo(f.x + 2 + k * 5, f.y); x.lineTo(f.x + 4 + k * 5, f.y - 4); x.lineTo(f.x + 6 + k * 5, f.y); x.fill(); } } eyes(x, f.x - 10, f.y - 4, 3, 1); }
    if (f.kind === 'log') logPiece(x, { ...f, y: f.y, r: 14, spin: -t * 6, vx: 1 }, t);
    if (f.kind === 'snake') { x.strokeStyle = '#c89a20'; x.lineWidth = 9; x.lineCap = 'round'; x.beginPath(); for (let i = 0; i <= 8; i++) x.lineTo(f.x - 18 + i * 4.5, f.y - 4 - Math.abs(Math.sin(t * 5 + i)) * 4 - (i > 5 ? (i - 5) * 5 : 0)); x.stroke();
      x.strokeStyle = '#ffe070'; x.lineWidth = 6; x.beginPath(); for (let i = 0; i <= 8; i++) x.lineTo(f.x - 18 + i * 4.5, f.y - 4 - Math.abs(Math.sin(t * 5 + i)) * 4 - (i > 5 ? (i - 5) * 5 : 0)); x.stroke(); eyes(x, f.x + 16, f.y - 19, 2.5, 1); x.strokeStyle = '#ff4a5a'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(f.x + 22, f.y - 16); x.lineTo(f.x + 28, f.y - 15 + Math.sin(t * 12) * 2); x.stroke(); } }
  for (const it of s.items) if (!it.got) { const y = it.y + Math.sin(t * 3) * 3, c = { ring: '#ffd35a', gold: '#ffb02e', gem: '#7fe0ff' }[it.kind]; glow(x, it.x, y, 22, 'rgba(255,230,140,.55)');
    if (it.kind === 'ring') { x.strokeStyle = '#c8962a'; x.lineWidth = 5; x.beginPath(); x.arc(it.x, y, 8, 0, 7); x.stroke(); x.strokeStyle = c; x.lineWidth = 3; x.stroke(); C(x, '#ff6a8a', it.x, y - 9, 4); C(x, '#fff', it.x - 1, y - 10, 1.3); }
    else if (it.kind === 'gold') { x.fillStyle = lin(x, it.x, y - 6, it.x, y + 6, '#ffe08a', '#d88a1a'); x.fillRect(it.x - 12, y - 6, 24, 12); x.fillStyle = '#fff6c8'; x.fillRect(it.x - 10, y - 4, 20, 2); }
    else { x.fillStyle = lin(x, it.x, y - 12, it.x, y + 10, '#d8f8ff', '#3aa8e0'); x.beginPath(); x.moveTo(it.x, y - 12); x.lineTo(it.x + 10, y); x.lineTo(it.x, y + 10); x.lineTo(it.x - 10, y); x.fill(); x.fillStyle = 'rgba(255,255,255,.7)'; x.beginPath(); x.moveTo(it.x, y - 12); x.lineTo(it.x + 4, y - 3); x.lineTo(it.x, y); x.lineTo(it.x - 4, y - 3); x.fill(); }
    x.globalAlpha = 0.5 + 0.5 * Math.sin(t * 6); C(x, '#fff', it.x + 9, y - 9, 2); x.globalAlpha = 1; }
  // drifting mist between the layers
  for (let i = 0; i < 3; i++) { const my = 330 + i * 70, mx = ((t * (8 + i * 5)) % (XR - XL + 300)) - 150 + XL; x.fillStyle = 'rgba(230,255,220,' + (0.08 + i * 0.02) + ')'; x.beginPath(); x.ellipse(mx, my, 220, 22, 0, 0, 7); x.fill(); x.beginPath(); x.ellipse(mx + (XR - XL) * 0.6, my + 20, 180, 18, 0, 0, 7); x.fill(); }
  // butterflies
  for (let i = 0; i < 4; i++) { const bx = XL + ((R(i + 70) * (XR - XL) + t * (14 + i * 4) + Math.sin(t * 2 + i) * 30) % (XR - XL)), by = 200 + R(i + 80) * 260 + Math.sin(t * 3 + i) * 16, w = Math.abs(Math.sin(t * 14 + i)) * 6 + 1; const col = ['#ffd35a', '#7fd8ff', '#ff9ad0', '#fff'][i]; E(x, col, bx - w / 2, by, w / 2 + 1, 4, -0.4); E(x, col, bx + w / 2, by, w / 2 + 1, 4, 0.4); }
  // big foreground leaves framing the corners
  for (const [cx, cy, fl] of [[XL - 10, 20, 1], [XR + 10, 30, -1], [XL - 10, H - 10, 1], [XR + 10, H, -1]]) { x.save(); x.translate(cx, cy); x.scale(fl, 1); for (let k = 0; k < 4; k++) { x.save(); x.rotate(0.35 + k * 0.38 + Math.sin(t * 1.2 + k) * 0.03); const lg = lin(x, 0, 0, 120, 0, '#0f4a28', '#2c8a45'); x.fillStyle = lg; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(70, -34, 140, 0); x.quadraticCurveTo(70, 30, 0, 0); x.fill(); x.strokeStyle = 'rgba(180,255,170,.35)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(4, 0); x.lineTo(130, 0); x.stroke(); x.restore(); } x.restore(); }
  fireflies(x, t, XL, XR, 'rgba(220,255,140,.8)', 30);
}

function critter(x, f, t) { const b = Math.abs(Math.sin(t * 9 + f.x)) * 3, d = f.dir || 1, hit = f.hit > 0;
  if (f.kind === 'cone') { x.save(); x.translate(f.x, f.y); x.rotate(t * 10); x.fillStyle = lin(x, -7, 0, 7, 0, '#d8a060', '#7a4a28'); x.beginPath(); x.moveTo(0, -10); x.lineTo(7, 8); x.lineTo(-7, 8); x.closePath(); x.fill(); x.restore(); return; }
  const big = f.kind === 'panda' ? 2 : 1.35, body = f.kind === 'panda' ? '#fbfbfb' : f.kind === 'thrower' ? '#c98a4f' : '#ffd1e8';
  x.save(); x.translate(f.x, f.y); x.scale(d * big, big); if (hit) x.globalAlpha = 0.6;
  E(x, 'rgba(0,0,0,.22)', 0, 0, 16, 4); x.fillStyle = '#2a2430'; x.fillRect(-8, -14, 5, 14 - b * 0.5); x.fillRect(3, -14, 5, 14);
  E(x, f.kind === 'panda' ? '#2a2430' : '#ffffff', 0, -26, 13, 14); x.fillStyle = lin(x, -13, 0, 13, 0, '#ff9a5a', '#e04a2a'); x.fillRect(-13, -24, 26, 4);
  C(x, body, 0, -46, 12); x.fillStyle = 'rgba(255,255,255,.35)'; C(x, 'rgba(255,255,255,.35)', -4, -50, 5);
  if (f.kind === 'panda') { C(x, '#222', -10, -56, 5); C(x, '#222', 10, -56, 5); E(x, '#222', -5, -47, 4, 5); E(x, '#222', 5, -47, 4, 5); } else if (f.kind === 'thrower') { E(x, body, 14, -36, 6, 12, 0.5); } else { E(x, body, -5, -64, 3, 10); E(x, '#ffb0d0', -5, -64, 1.5, 7); E(x, body, 5, -64, 3, 10); E(x, '#ffb0d0', 5, -64, 1.5, 7); }
  eyes(x, 1, -47, 4, 1); E(x, body, 10, -30, 6, 4); x.restore(); x.globalAlpha = 1;
  if (f.kind === 'panda') { x.fillStyle = 'rgba(0,0,0,.4)'; x.fillRect(f.x - 25, f.y - 141, 50, 7); x.fillStyle = lin(x, f.x - 24, 0, f.x + 24, 0, '#ff9ab8', '#ff4a7a'); x.fillRect(f.x - 24, f.y - 140, 48 * Math.max(0, f.hp) / 8, 5); } }

function dojo(x, s, t, XL, XR) {
  skyFill(x, '#ffd9a0', '#ffe9c9', '#f3c98f', XL, XR);
  // wooden beams and side walls
  x.fillStyle = lin(x, 0, 0, 0, 40, '#6b4226', '#9a6642'); x.fillRect(XL, 0, XR - XL, 34); x.fillStyle = '#5b3a24'; x.fillRect(XL, 34, XR - XL, 4);
  x.fillStyle = lin(x, 0, 540, 0, H, '#d89a5c', '#a8703f'); x.fillRect(XL, 540, XR - XL, H - 540); x.strokeStyle = 'rgba(90,50,20,.45)'; x.lineWidth = 2; for (let i = Math.floor(XL / 60) * 60; i < XR; i += 60) { x.beginPath(); x.moveTo(i, 540); x.lineTo(i, H); x.stroke(); }
  x.strokeStyle = 'rgba(255,230,190,.35)'; x.lineWidth = 1; for (let y = 556; y < H; y += 18) { x.beginPath(); x.moveTo(XL, y); x.lineTo(XR, y); x.stroke(); }
  for (let i = -2; i < 7; i++) { const px = 20 + i * 118; if (px + 100 < XL || px > XR) continue; x.fillStyle = lin(x, px, 230, px + 100, 490, '#fffaf0', '#f3e2c4'); x.fillRect(px, 230, 100, 260);
    x.strokeStyle = 'rgba(180,140,90,.25)'; x.lineWidth = 1; for (let y = 240; y < 490; y += 10) { x.beginPath(); x.moveTo(px, y); x.lineTo(px + 100, y); x.stroke(); }
    x.strokeStyle = '#7a4e2c'; x.lineWidth = 4; x.strokeRect(px, 230, 100, 260); x.lineWidth = 2.5; x.beginPath(); x.moveTo(px + 50, 230); x.lineTo(px + 50, 490); x.moveTo(px, 360); x.lineTo(px + 100, 360); x.stroke(); }
  for (let i = -1; i < 5; i++) { const lx = 90 + i * 150; if (lx < XL - 30 || lx > XR + 30) continue; const sw = Math.sin(t * 1.5 + i) * 4; glow(x, lx + sw, 180, 50, 'rgba(255,170,70,.55)'); x.strokeStyle = '#5b3a24'; x.lineWidth = 2; x.beginPath(); x.moveTo(lx, 38); x.lineTo(lx + sw, 160); x.stroke();
    E(x, lin(x, lx - 18, 0, lx + 18, 0, '#ff9a5a', '#e0402a'), lx + sw, 180, 18, 22); x.strokeStyle = 'rgba(120,20,10,.5)'; x.lineWidth = 1; for (let k = -1; k <= 1; k++) { x.beginPath(); x.moveTo(lx + sw + k * 8, 160); x.quadraticCurveTo(lx + sw + k * 11, 180, lx + sw + k * 8, 200); x.stroke(); } x.fillStyle = '#3a2414'; x.fillRect(lx + sw - 8, 156, 16, 4); x.fillRect(lx + sw - 8, 200, 16, 4); }
  // a hanging scroll with a painted mountain
  { const sx = 60; x.strokeStyle = '#3a2414'; x.lineWidth = 2; x.beginPath(); x.moveTo(sx, 38); x.lineTo(sx, 60); x.stroke(); x.fillStyle = '#fff6e4'; x.fillRect(sx - 26, 60, 52, 120); x.fillStyle = '#3a2414'; x.fillRect(sx - 30, 56, 60, 6); x.fillRect(sx - 30, 178, 60, 6);
    x.fillStyle = '#7a9cc8'; x.beginPath(); x.moveTo(sx - 20, 150); x.lineTo(sx - 4, 112); x.lineTo(sx + 6, 130); x.lineTo(sx + 14, 118); x.lineTo(sx + 22, 150); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(sx - 8, 122); x.lineTo(sx - 4, 112); x.lineTo(sx, 120); x.fill(); C(x, '#e8503a', sx + 12, 84, 7); }
  // cherry branch from the top right, petals falling
  { const bx = XR - 20; x.strokeStyle = '#5a3420'; x.lineWidth = 6; x.lineCap = 'round'; x.beginPath(); x.moveTo(bx, 38); x.quadraticCurveTo(bx - 70, 60, bx - 150, 52); x.stroke(); x.lineWidth = 3; x.beginPath(); x.moveTo(bx - 80, 58); x.lineTo(bx - 100, 84); x.stroke();
    for (let k = 0; k < 9; k++) { const px = bx - 20 - k * 15, py = 44 + Math.sin(k * 1.3) * 12; for (let q = 0; q < 5; q++) E(x, q % 2 ? '#ffb3d1' : '#ffc9df', px + Math.cos(q * 1.26) * 5, py + Math.sin(q * 1.26) * 5, 4.5, 3, q); C(x, '#ffe08a', px, py, 1.6); } }
  for (let i = 0; i < 16; i++) { const px = XL + ((R(i + 20) * (XR - XL) + Math.sin(t * 0.8 + i) * 30 + (XR - XL)) % (XR - XL)), py = ((R(i + 30) * H + t * (22 + R(i) * 18)) % (H + 20)) - 10; x.save(); x.translate(px, py); x.rotate(t * 1.5 + i); E(x, 'rgba(255,170,205,.85)', 0, 0, 5, 3); x.restore(); }
  x.fillStyle = '#5b3a24'; x.font = '800 15px system-ui'; x.textAlign = 'center'; x.fillText(s.foes.some((f) => f.kind === 'panda') ? 'Big Panda!' : 'Sparring ' + s.beaten + ' / 16', W / 2, 214);
  for (const f of s.foes) critter(x, f, t);
  // dust motes
  for (let i = 0; i < 18; i++) { const mx = XL + ((R(i) * (XR - XL) + t * 6) % (XR - XL)), my = (R(i + 9) * 500 + Math.sin(t + i) * 10 + 40); x.globalAlpha = 0.4; C(x, '#fff6d8', mx, my, 1.5); } x.globalAlpha = 1;
}

function hero(x, s, t) { const me = s.me; if (!me.alive || (me.safe > 0 && Math.floor(t * 12) % 2)) return; const walk = me.on && Math.abs(me.vx) > 1 ? Math.sin(t * 16) : 0, cl = !!me.climb;
  x.save(); x.translate(me.x, me.y); x.scale(1.35 * (cl ? 1 : me.face), 1.35 * (me.duck ? 0.7 : 1)); if (me.duck) x.translate(0, 8);
  E(x, 'rgba(0,0,0,.25)', 0, 1, 13, 3.5);
  // backpack
  x.fillStyle = lin(x, -14, 0, -7, 0, '#8a5a2c', '#c08a4a'); x.beginPath(); x.roundRect(-15, -30, 8, 15, 3); x.fill(); x.fillStyle = '#ffd35a'; x.fillRect(-14, -24, 6, 2);
  // scarf flowing behind
  x.fillStyle = '#ffd35a'; x.beginPath(); x.moveTo(-4, -33); x.quadraticCurveTo(-12, -32 + Math.sin(t * 9) * 2, -20 - Math.abs(walk) * 3, -28 + Math.sin(t * 9) * 4); x.lineTo(-18, -25 + Math.sin(t * 9 + 1) * 4); x.quadraticCurveTo(-10, -29, -3, -30); x.fill();
  // legs with boots
  x.strokeStyle = '#2b5fb8'; x.lineWidth = 5; x.lineCap = 'round';
  const l1 = cl ? Math.max(0, Math.sin(t * 10)) * 6 : 0, l2 = cl ? Math.max(0, -Math.sin(t * 10)) * 6 : 0;
  x.beginPath(); x.moveTo(-3, -14); x.lineTo(-3 - walk * 6, -l1); x.moveTo(3, -14); x.lineTo(3 + walk * 6, -l2); x.stroke();
  x.fillStyle = '#5a3420'; E(x, '#5a3420', -3 - walk * 6 + 1.5, -l1 - 0.5, 4, 2.4); E(x, '#5a3420', 3 + walk * 6 + 1.5, -l2 - 0.5, 4, 2.4);
  // body with shading and belt
  x.fillStyle = lin(x, -8, 0, 8, 0, '#4a86e0', '#234a96'); x.beginPath(); x.roundRect(-8, -29, 16, 17, 3); x.fill(); x.fillStyle = '#6b4226'; x.fillRect(-8, -16, 16, 3); x.fillStyle = '#ffd35a'; x.fillRect(-2, -16.5, 4, 4);
  const pun = me.punch > 0 ? Math.sin((0.28 - me.punch) / 0.28 * Math.PI) : 0; x.strokeStyle = '#ffcf9e'; x.lineWidth = 4; x.beginPath(); x.moveTo(5, -27); x.lineTo(cl ? 8 : 8 + pun * 16, cl ? -44 + Math.sin(t * 10) * 4 : -25 - walk * 3); x.moveTo(-5, -27); x.lineTo(cl ? -8 : -8, cl ? -44 - Math.sin(t * 10) * 4 : -23 + walk * 3); x.stroke();
  C(x, '#e8453c', cl ? 8 : 8 + pun * 16, cl ? -45 + Math.sin(t * 10) * 4 : -25 - walk * 3, 2.8);
  if (pun > 0.3) { x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 2; for (let k = 0; k < 3; k++) { x.beginPath(); x.arc(12 + pun * 16, -26, 6 + k * 4, -0.9, 0.9); x.stroke(); } }
  // head, cap, face
  C(x, '#ffcf9e', 0, -42, 9.5); E(x, 'rgba(255,160,170,.6)', 6.5, -38.5, 2.6, 1.6);
  x.fillStyle = lin(x, 0, -52, 0, -42, '#ff6a5a', '#d8362e'); x.beginPath(); x.arc(0, -45, 9.5, Math.PI, 0); x.fill(); x.beginPath(); x.roundRect(0, -47.5, 14, 3.2, 1.5); x.fill(); C(x, '#ffe08a', 0, -53, 1.8);
  eyes(x, 2.5, -42, 3.5, 1);
  if (me.hammer > 0) { const sw = Math.sin(t * 14); x.save(); x.translate(4, -34); x.rotate(-1.2 + sw * 1.1); x.fillStyle = '#a8703f'; x.fillRect(-2, -26, 4, 26); x.fillStyle = lin(x, -10, 0, 10, 0, '#ff9a5a', '#d8442a'); x.fillRect(-10, -34, 20, 10); x.restore(); }
  x.restore(); }

export function paintClimbWorld(x, s, t, calm, XL = 0, XR = W) { const tt = calm ? 0 : t;
  if (s.stage === 'tower') tower(x, s, tt, XL, XR); else if (s.stage === 'jungle') jungle(x, s, tt, XL, XR); else dojo(x, s, tt, XL, XR);
  hero(x, s, tt);
  // vignette for depth
  const v = x.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.85); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(10,5,20,.28)'); x.fillStyle = v; x.fillRect(XL, 0, XR - XL, H);
  // stage banner
  const label = s.stage === 'tower' ? 'Treehouse' : s.stage === 'jungle' ? 'Jungle · room ' + (s.room + 1) + '/8 · ' + Math.ceil(s.clock) + 's' : 'Dojo · ' + '♥'.repeat(Math.max(0, s.hearts));
  x.font = '800 14px system-ui'; const w = x.measureText(label).width + 26; x.fillStyle = 'rgba(20,10,30,.62)'; x.beginPath(); x.roundRect(W / 2 - w / 2, 34, w, 24, 12); x.fill(); x.strokeStyle = 'rgba(255,216,107,.6)'; x.lineWidth = 1.2; x.stroke();
  x.fillStyle = '#fff4d0'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(label, W / 2, 46); x.textBaseline = 'alphabetic';
}

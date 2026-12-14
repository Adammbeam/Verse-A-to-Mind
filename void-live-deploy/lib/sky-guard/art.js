// Sky Garden Guard art: a sunset garden in the sky, all drawn here (no images). Critters: jellies with waving tentacles, fluffy puff birds
// that flap, shiny beetles with walking legs, a great bird with a rainbow shield band, and a hot-air balloon for the bonus flyer.
import { W, H, PY } from './engine.js';
let bgc = null;
function backdrop() { const c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2; const x = c.getContext('2d'); x.scale(2, 2);
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#3b2a8f'); g.addColorStop(0.45, '#d9649a'); g.addColorStop(0.75, '#ffb36b'); g.addColorStop(1, '#ffd98c'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  const sun = x.createRadialGradient(360, 470, 10, 360, 470, 130); sun.addColorStop(0, '#fff6c8'); sun.addColorStop(0.3, 'rgba(255,214,120,.9)'); sun.addColorStop(1, 'rgba(255,170,90,0)'); x.fillStyle = sun; x.fillRect(200, 320, 280, 300);
  for (let i = 0; i < 70; i++) { x.globalAlpha = 0.25 + (i % 5) * 0.12; x.fillStyle = '#fff'; x.beginPath(); x.arc((i * 97) % W, (i * 53) % 260, 0.8 + (i % 3) * 0.5, 0, 7); x.fill(); } x.globalAlpha = 1;
  for (const [y, col, amp] of [[520, '#7a4fa0', 30], [548, '#4f7fb0', 22]]) { x.fillStyle = col; x.beginPath(); x.moveTo(0, H); for (let i = 0; i <= W; i += 10) x.lineTo(i, y - Math.sin(i / 70 + y) * amp - 10); x.lineTo(W, H); x.fill(); }
  for (let i = 0; i < 9; i++) { const hx = 20 + i * 54, hy = 548 - Math.sin(hx / 70 + 548) * 22 - 16; x.fillStyle = '#ffe9d0'; x.fillRect(hx, hy, 16, 12); x.fillStyle = '#c4475f'; x.beginPath(); x.moveTo(hx - 2, hy); x.lineTo(hx + 8, hy - 8); x.lineTo(hx + 18, hy); x.fill(); x.fillStyle = '#ffd35a'; x.fillRect(hx + 5, hy + 4, 4, 4); }
  const grass = x.createLinearGradient(0, 600, 0, H); grass.addColorStop(0, '#5fc35c'); grass.addColorStop(1, '#2f8f45'); x.fillStyle = grass; x.fillRect(0, 606, W, H - 606);
  x.strokeStyle = '#7ad870'; for (let i = 0; i < W; i += 4) { x.beginPath(); x.moveTo(i, 608); x.lineTo(i + 2, 600 - (i * 7) % 6); x.stroke(); } return c; }
const clouds = Array.from({ length: 5 }, (_, i) => ({ x: i * 120, y: 40 + i * 70, s: 0.6 + (i % 3) * 0.25, v: 6 + i * 3 }));
function cloud(x, cx, cy, s) { x.fillStyle = 'rgba(255,240,250,.55)'; for (const [dx, dy, r] of [[0, 0, 22], [22, -8, 26], [46, 0, 20], [24, 8, 22]]) { x.beginPath(); x.arc(cx + dx * s, cy + dy * s, r * s, 0, 7); x.fill(); } }
function jelly(x, f, t) { const r = f.small ? 9 : 14; const g = x.createRadialGradient(f.x - 4, f.y - 6, 2, f.x, f.y, r + 4); g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, '#9ef0ff'); g.addColorStop(1, '#3aa0e0'); x.fillStyle = g;
  x.beginPath(); x.arc(f.x, f.y, r, Math.PI, 0); x.quadraticCurveTo(f.x + r, f.y + r * 0.4, f.x, f.y + r * 0.35); x.quadraticCurveTo(f.x - r, f.y + r * 0.4, f.x - r, f.y); x.fill();
  x.strokeStyle = 'rgba(160,230,255,.9)'; x.lineWidth = 2; for (let i = -2; i <= 2; i++) { x.beginPath(); x.moveTo(f.x + i * r * 0.35, f.y + r * 0.3); x.quadraticCurveTo(f.x + i * r * 0.35 + Math.sin(f.flap + i) * 5, f.y + r, f.x + i * r * 0.35, f.y + r * 1.5); x.stroke(); }
  eyes(x, f.x, f.y - 2, r); }
function puff(x, f, t) { const r = f.small ? 9 : 13, w = Math.sin(f.flap * 1.6) * 0.7; x.fillStyle = '#ffd1e8';
  for (const m of [-1, 1]) { x.save(); x.translate(f.x + m * r * 0.8, f.y); x.rotate(m * w); x.beginPath(); x.ellipse(m * 8, 0, 10, 5, 0, 0, 7); x.fill(); x.restore(); }
  const g = x.createRadialGradient(f.x - 3, f.y - 4, 2, f.x, f.y, r + 2); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#ff8fc4'); x.fillStyle = g; x.beginPath(); x.arc(f.x, f.y, r, 0, 7); x.fill();
  x.fillStyle = '#ffb347'; x.beginPath(); x.moveTo(f.x - 3, f.y + 3); x.lineTo(f.x + 3, f.y + 3); x.lineTo(f.x, f.y + 8); x.fill(); eyes(x, f.x, f.y - 2, r); }
function beetle(x, f, t) { const r = f.small ? 9 : 13; x.strokeStyle = '#2c2440'; x.lineWidth = 2; for (const m of [-1, 1]) for (let i = 0; i < 3; i++) { const sw = Math.sin(f.flap * 2 + i * 2) * 3; x.beginPath(); x.moveTo(f.x + m * r * 0.6, f.y - 4 + i * 5); x.lineTo(f.x + m * (r + 6), f.y - 6 + i * 6 + sw); x.stroke(); }
  const g = x.createLinearGradient(f.x - r, f.y - r, f.x + r, f.y + r); g.addColorStop(0, '#b0ff7a'); g.addColorStop(1, '#2f9b5a'); x.fillStyle = g; x.beginPath(); x.ellipse(f.x, f.y, r * 0.85, r, 0, 0, 7); x.fill();
  x.strokeStyle = 'rgba(20,60,30,.6)'; x.beginPath(); x.moveTo(f.x, f.y - r * 0.6); x.lineTo(f.x, f.y + r); x.stroke(); x.fillStyle = 'rgba(255,255,255,.5)'; x.beginPath(); x.ellipse(f.x - 4, f.y - 3, 3, 5, 0.3, 0, 7); x.fill();
  x.fillStyle = '#2c2440'; x.beginPath(); x.arc(f.x, f.y - r * 0.85, r * 0.45, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(f.x - 3, f.y - r * 0.9, 2, 0, 7); x.arc(f.x + 3, f.y - r * 0.9, 2, 0, 7); x.fill(); }
function eyes(x, cx, cy, r) { x.fillStyle = '#1d1a3a'; x.beginPath(); x.arc(cx - r * 0.32, cy, r * 0.16, 0, 7); x.arc(cx + r * 0.32, cy, r * 0.16, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(cx - r * 0.28, cy - 1.5, r * 0.06, 0, 7); x.arc(cx + r * 0.36, cy - 1.5, r * 0.06, 0, 7); x.fill();
  x.fillStyle = 'rgba(255,120,160,.5)'; x.beginPath(); x.arc(cx - r * 0.55, cy + r * 0.28, r * 0.14, 0, 7); x.arc(cx + r * 0.55, cy + r * 0.28, r * 0.14, 0, 7); x.fill(); }
function boss(x, b, t) { const w = Math.sin(t * 5) * 0.5; for (const m of [-1, 1]) { x.save(); x.translate(b.x + m * 22, b.y - 4); x.rotate(m * (0.3 + w)); const g = x.createLinearGradient(0, 0, m * 90, 0); g.addColorStop(0, '#ff7a3c'); g.addColorStop(1, '#ffd25a'); x.fillStyle = g;
  x.beginPath(); x.moveTo(0, -10); for (let i = 0; i <= 5; i++) x.quadraticCurveTo(m * (20 + i * 14), -24 + i * 2, m * (18 + i * 14), 10 + i * 3); x.lineTo(0, 14); x.fill(); x.restore(); }
  const g = x.createRadialGradient(b.x - 6, b.y - 10, 4, b.x, b.y, 30); g.addColorStop(0, '#fff2c4'); g.addColorStop(1, '#ff5a6a'); x.fillStyle = g; x.beginPath(); x.ellipse(b.x, b.y, 24, 30, 0, 0, 7); x.fill(); eyes(x, b.x, b.y - 8, 24);
  x.fillStyle = '#ffcf3a'; x.beginPath(); x.moveTo(b.x - 6, b.y + 2); x.lineTo(b.x + 6, b.y + 2); x.lineTo(b.x, b.y + 12); x.fill();
  const hues = ['#ff5a5a', '#ff9f43', '#ffe14d', '#6ee36e', '#4fc3ff', '#a979ff']; b.band.forEach((hp, i) => { if (hp <= 0) return; x.globalAlpha = hp === 2 ? 0.95 : 0.5; x.fillStyle = hues[i % 6]; x.fillRect(b.x - 72 + i * 12, b.y + 32, 11, 12); }); x.globalAlpha = 1;
  x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(b.x - 40, b.y - 52, 80, 6); x.fillStyle = '#7dffb0'; x.fillRect(b.x - 40, b.y - 52, 80 * b.hp / b.max, 6); }
function balloon(x, f, t) { const y = 50 + Math.sin(t * 2) * 4; const g = x.createRadialGradient(f.x - 6, y - 8, 2, f.x, y, 20); g.addColorStop(0, '#fff'); g.addColorStop(0.5, '#ffcf5a'); g.addColorStop(1, '#ff6a8a'); x.fillStyle = g; x.beginPath(); x.ellipse(f.x, y, 16, 19, 0, 0, 7); x.fill();
  x.strokeStyle = '#7a4a2a'; x.lineWidth = 1; x.beginPath(); x.moveTo(f.x - 8, y + 15); x.lineTo(f.x - 5, y + 26); x.moveTo(f.x + 8, y + 15); x.lineTo(f.x + 5, y + 26); x.stroke(); x.fillStyle = '#a06a3a'; x.fillRect(f.x - 6, y + 26, 12, 8); }
function cannon(x, p, t) { if (!p.alive) return; if (p.safe > 0 && Math.floor(t * 12) % 2) x.globalAlpha = 0.45;
  x.fillStyle = 'rgba(0,0,0,.2)'; x.beginPath(); x.ellipse(p.x, PY + 18, 24, 5, 0, 0, 7); x.fill();
  x.fillStyle = '#6b4fd8'; x.beginPath(); if (x.roundRect) x.roundRect(p.x - 22, PY - 2, 44, 16, 8); else x.rect(p.x - 22, PY - 2, 44, 16); x.fill(); x.fillStyle = '#fff'; for (const m of [-14, 0, 14]) { x.beginPath(); x.arc(p.x + m, PY + 14, 5, 0, 7); x.fill(); x.fillStyle = '#2c2440'; x.beginPath(); x.arc(p.x + m, PY + 14, 2.4, 0, 7); x.fill(); x.fillStyle = '#fff'; }
  for (let i = 0; i < 6; i++) { const a = i * 1.047 + t * 2; x.fillStyle = i % 2 ? '#ff8fc4' : '#ffd35a'; x.beginPath(); x.ellipse(p.x + Math.cos(a) * 9, PY - 10 + Math.sin(a) * 9, 6, 4, a, 0, 7); x.fill(); }
  x.fillStyle = '#fff6c8'; x.beginPath(); x.arc(p.x, PY - 10, 6, 0, 7); x.fill(); x.fillStyle = '#4b3a9a'; x.fillRect(p.x - 3, PY - 26, 6, 12);
  if (p.bubble > 0) { x.strokeStyle = 'rgba(170,240,255,.8)'; x.lineWidth = 2; x.beginPath(); x.arc(p.x, PY, 30, 0, 7); x.stroke(); } x.globalAlpha = 1; }
const DRAW = { jelly, puff, beetle };
export function paint(x, s, t, fx, calm) {
  bgc ||= backdrop(); x.drawImage(bgc, 0, 0, W, H);
  for (const c of clouds) { const cx = ((c.x + (calm ? 0 : t * c.v)) % (W + 120)) - 60; cloud(x, cx, c.y, c.s); }
  for (const c of s.shelters) { if (c.hp <= 0) continue; x.fillStyle = c.hp === 2 ? '#3f9b3a' : '#7fcf6a'; x.fillRect(c.x, c.y, 8, 8); x.fillStyle = 'rgba(200,255,170,.35)'; x.fillRect(c.x + 1, c.y + 1, 3, 2); }
  if (s.flyer) balloon(x, s.flyer, t); if (s.boss) boss(x, s.boss, t);
  for (const f of s.foes) if (f.alive) (DRAW[f.kind] || puff)(x, f, t);
  for (const o of s.shots) { const g = x.createLinearGradient(o.x, o.y - 12, o.x, o.y + 6); g.addColorStop(0, '#fffbe0'); g.addColorStop(1, 'rgba(255,214,90,0)'); x.fillStyle = g; x.fillRect(o.x - 2.5, o.y - 12, 5, 18); x.fillStyle = '#fff'; x.beginPath(); x.arc(o.x, o.y - 10, 3, 0, 7); x.fill(); }
  for (const b of s.bombs) { x.fillStyle = '#7a3fd0'; x.beginPath(); x.moveTo(b.x, b.y - 8); x.quadraticCurveTo(b.x + 6, b.y + 2, b.x, b.y + 5); x.quadraticCurveTo(b.x - 6, b.y + 2, b.x, b.y - 8); x.fill(); x.fillStyle = 'rgba(255,255,255,.6)'; x.beginPath(); x.arc(b.x - 1.5, b.y, 1.5, 0, 7); x.fill(); }
  for (const d of s.drops) { x.fillStyle = d.kind === 'power' ? '#ffd35a' : '#9ef0ff'; x.beginPath(); x.arc(d.x, d.y, 9, 0, 7); x.fill(); x.fillStyle = '#3b2a8f'; x.font = '700 11px system-ui'; x.textAlign = 'center'; x.fillText(d.kind === 'power' ? '2' : 'O', d.x, d.y + 4); }
  cannon(x, s.player, t);
  for (const p of fx) { const a = Math.max(0, 1 - p.age / p.life); x.globalAlpha = a; if (p.text) { x.fillStyle = '#fff'; x.font = '800 14px system-ui'; x.textAlign = 'center'; x.fillText(p.text, p.x, p.y); }
    else { x.fillStyle = p.c; x.save(); x.translate(p.x, p.y); x.rotate(p.rot || 0); x.beginPath(); x.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, 7); x.fill(); x.restore(); } } x.globalAlpha = 1;
  x.fillStyle = '#ffffff'; x.font = '800 18px system-ui'; x.textAlign = 'left'; x.fillText(String(s.score).padStart(6, '0'), 12, 24); x.textAlign = 'right'; x.fillText('Wave ' + s.wave, W - 12, 24);
  for (let i = 0; i < s.lives; i++) { x.fillStyle = '#ff8fc4'; x.beginPath(); x.arc(W - 20 - i * 18, 42, 6, 0, 7); x.fill(); }
}

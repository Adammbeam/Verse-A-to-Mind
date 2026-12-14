// Verse Skyway's drawn worlds: a jungle river, cloud canyons and a coral reef, with drawn and animated flyers, boats, fish and bridges. Pure canvas.
import { W, H, PY, ROW } from './engine.js';
const LOOK = {
  river: { water: ['#3fa9e8', '#2b86c9'], bank: '#3f9b4a', edge: '#2d7a37', sand: '#e8d48a', deco: 'tree', sky: '#9fe3ff' },
  sky: { water: ['#ffd6ec', '#bfe4ff'], bank: '#e6dcff', edge: '#b9a8f0', sand: '#f1e9ff', deco: 'puff', sky: '#ffe9f4' },
  reef: { water: ['#1e8fa6', '#0f5f7a'], bank: '#ff8a6b', edge: '#d9573f', sand: '#ffd39a', deco: 'coral', sky: '#0f5f7a' } };
const hash = (n) => { n = (n * 2654435761) >>> 0; return (n % 1000) / 1000; };
const blob = (x, c, cx, cy, r) => { x.fillStyle = c; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
function bankPath(x, g, s, side) { x.beginPath(); x.moveTo(side < 0 ? 0 : W, H + 10);
  for (let y = H + 8; y >= -8; y -= ROW) { const r = g.rowAt(s.dist + (PY - y)); const v = r ? (side < 0 ? r.l : r.r) : (side < 0 ? 0 : W); x.lineTo(v, y); }
  x.lineTo(side < 0 ? 0 : W, -10); x.closePath(); }
function course(x, g, s, t) { const look = LOOK[s.world], [a, b] = look.water, gr = x.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, b); gr.addColorStop(0.5, a); gr.addColorStop(1, b);
  x.fillStyle = gr; x.fillRect(0, 0, W, H);
  // ripples, cloud wisps or bubbles drifting with the scroll
  x.globalAlpha = 0.35; for (let i = 0; i < 28; i++) { const wy = Math.floor((s.dist + i * 97) / 97) * 97 + i * 13, y = PY - (wy - s.dist) % (H + 40) + 20, xx = (hash(i * 7 + Math.floor(wy / 97)) * W);
    if (s.world === 'reef') blob(x, '#bff6ff', xx + Math.sin(t * 2 + i) * 4, (y - t * 30) % H + (y < 0 ? H : 0), 2 + (i % 3));
    else { x.strokeStyle = '#ffffff'; x.lineWidth = 2; x.beginPath(); x.moveTo(xx - 14, y); x.quadraticCurveTo(xx, y - 4, xx + 14, y); x.stroke(); } } x.globalAlpha = 1;
  for (const side of [-1, 1]) { bankPath(x, g, s, side); x.fillStyle = look.sand; x.fill(); x.save(); x.translate(side * -7, 0); bankPath(x, g, s, side); x.fillStyle = look.bank; x.fill(); x.strokeStyle = look.edge; x.lineWidth = 3; x.stroke(); x.restore(); }
  // islands, drawn as smooth shapes from their rows
  let pts = [];
  const isle = () => { if (pts.length > 1) { for (const [inset, col] of [[0, look.sand], [6, look.bank]]) { x.beginPath(); pts.forEach(([y, c, w], i) => i ? x.lineTo(c - w + inset, y) : x.moveTo(c - w + inset, y)); for (let i = pts.length - 1; i >= 0; i--) x.lineTo(pts[i][1] + pts[i][2] - inset, pts[i][0]); x.closePath(); x.fillStyle = col; x.fill(); }
    const m = pts[Math.floor(pts.length / 2)]; if (m[2] > 14) deco(x, look.deco, m[1], m[0], 0.3, t); } pts = []; };
  for (let y = H + 8; y >= -8; y -= ROW) { const r = g.rowAt(s.dist + (PY - y)); if (r && r.island > 1) pts.push([y, (r.l + r.r) / 2, r.island]); else isle(); } isle();
  // bank decoration every few rows, seeded by the row so it scrolls with the land
  const first = Math.floor((s.dist - (H - PY)) / ROW / 3) * 3;
  for (let row = first; row < first + H / ROW + 6; row += 3) { const r = s.rows[row]; if (!r) continue; const y = PY - (row * ROW - s.dist);
    for (const side of [-1, 1]) { const h = hash(row * 2 + (side > 0 ? 1 : 0)); if (h > 0.55) continue; const edge = side < 0 ? r.l : r.r, xx = side < 0 ? edge - 18 - h * (edge - 30) : edge + 18 + h * (W - edge - 30);
      if (xx < 6 || xx > W - 6) continue; deco(x, LOOK[r.world].deco, xx, y, h, t); } } }
function deco(x, kind, cx, cy, h, t) {
  if (kind === 'tree') { blob(x, '#24692e', cx + 2, cy + 3, 11); blob(x, '#3fb24f', cx, cy, 10); blob(x, '#6fd36b', cx - 3, cy - 3, 5); if (h < 0.1) blob(x, '#ff6a8a', cx + 4, cy - 2, 2.5); }
  else if (kind === 'puff') { x.globalAlpha = 0.9; blob(x, '#f3ecff', cx, cy, 12); blob(x, '#ffffff', cx - 8, cy + 2, 8); blob(x, '#ffffff', cx + 8, cy + 3, 9); x.globalAlpha = 1; if (h < 0.15) { x.fillStyle = '#ffd35a'; x.beginPath(); x.arc(cx, cy - 4, 3, 0, 7); x.fill(); } }
  else { x.strokeStyle = h < 0.25 ? '#ffd35a' : '#ff5f9e'; x.lineWidth = 3; x.lineCap = 'round'; for (let k = -1; k <= 1; k++) { x.beginPath(); x.moveTo(cx, cy + 8); x.quadraticCurveTo(cx + k * 6, cy, cx + k * 9 + Math.sin(t * 2 + h * 9) * 2, cy - 8); x.stroke(); } } }
function plane(x, p, t, world) { x.save(); x.translate(p.x, PY); x.scale(1.3 * (1 - Math.abs(p.tilt) * 0.25), 1.3);
  x.fillStyle = '#00000033'; x.beginPath(); x.ellipse(6, 14, 16, 6, 0, 0, 7); x.fill();
  x.fillStyle = '#ffb02e'; x.beginPath(); x.moveTo(0, -22); x.quadraticCurveTo(7, -10, 6, 14); x.lineTo(-6, 14); x.quadraticCurveTo(-7, -10, 0, -22); x.fill();
  x.fillStyle = '#ffd35a'; x.beginPath(); x.moveTo(-22, 2); x.lineTo(22, 2); x.lineTo(16, 9); x.lineTo(-16, 9); x.closePath(); x.fill();
  x.fillStyle = '#ff6a3d'; x.fillRect(-10, 14, 20, 4); x.fillStyle = '#7fe0ff'; x.beginPath(); x.ellipse(0, -8, 3.5, 6, 0, 0, 7); x.fill();
  x.strokeStyle = '#ffffffaa'; x.lineWidth = 2; const a = t * 40; x.beginPath(); x.moveTo(-9 * Math.cos(a), -23); x.lineTo(9 * Math.cos(a), -23); x.stroke();
  if (world === 'reef') { x.globalAlpha = 0.6; blob(x, '#e8fbff', -4 + Math.sin(t * 9) * 2, 24, 2.5); blob(x, '#e8fbff', 4, 30 + Math.sin(t * 7) * 2, 2); x.globalAlpha = 1; }
  x.restore(); }
function foe(x, f, y, t) { const d = f.vx < 0 ? -1 : 1, w = Math.sin(t * 6 + f.wake); x.save(); x.translate(f.x, y);
  if (f.kind === 'bridge') { x.restore(); x.fillStyle = '#8a5a3b'; x.fillRect(0, y - 12, W, 24); x.fillStyle = '#b07a4f'; for (let i = 0; i < W; i += 16) x.fillRect(i + 1, y - 10, 14, 20); x.fillStyle = '#5b3a24'; x.fillRect(0, y - 14, W, 3); x.fillRect(0, y + 11, W, 3);
    if (f.hp < 3) { x.fillStyle = '#ffd35a'; x.beginPath(); x.arc(W / 2, y, 6 + (3 - f.hp) * 3, 0, 7); x.fill(); } return; }
  x.scale(d, 1);
  if (f.kind === 'boat') { x.globalAlpha = 0.5; x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.moveTo(-22, 4); x.lineTo(-34, 10 + w); x.moveTo(-22, -4); x.lineTo(-34, -10 - w); x.stroke(); x.globalAlpha = 1;
    x.fillStyle = '#e8453c'; x.beginPath(); x.moveTo(-20, -8); x.lineTo(14, -8); x.lineTo(22, 0); x.lineTo(14, 8); x.lineTo(-20, 8); x.closePath(); x.fill(); x.fillStyle = '#fff'; x.fillRect(-10, -5, 14, 10); x.fillStyle = '#333'; x.fillRect(-4, -3, 4, 6); }
  else if (f.kind === 'copter') { x.fillStyle = '#5bd16b'; x.beginPath(); x.ellipse(0, 0, 13, 8, 0, 0, 7); x.fill(); x.fillRect(-26, -2, 16, 4); x.fillStyle = '#bff6ff'; x.beginPath(); x.ellipse(7, -1, 5, 4, 0, 0, 7); x.fill();
    x.strokeStyle = '#ffffffcc'; x.lineWidth = 2; const a = t * 30; x.beginPath(); x.moveTo(-16 * Math.cos(a), -10); x.lineTo(16 * Math.cos(a), -10); x.stroke(); }
  else if (f.kind === 'jet') { x.fillStyle = '#7a8cff'; x.beginPath(); x.moveTo(20, 0); x.lineTo(-14, -6); x.lineTo(-18, 0); x.lineTo(-14, 6); x.closePath(); x.fill(); x.fillStyle = '#4b5bd8'; x.beginPath(); x.moveTo(2, 0); x.lineTo(-10, -14); x.lineTo(-6, 0); x.lineTo(-10, 14); x.closePath(); x.fill(); x.fillStyle = '#ffb02e'; x.beginPath(); x.arc(-20, 0, 3 + Math.abs(w) * 2, 0, 7); x.fill(); }
  else if (f.kind === 'balloon') { x.fillStyle = '#ff6a8a'; x.beginPath(); x.arc(0, -6, 12, 0, 7); x.fill(); x.fillStyle = '#ffd35a'; x.fillRect(-3, -18, 6, 24); x.strokeStyle = '#8a5a3b'; x.beginPath(); x.moveTo(-6, 5); x.lineTo(-4, 12); x.moveTo(6, 5); x.lineTo(4, 12); x.stroke(); x.fillStyle = '#8a5a3b'; x.fillRect(-5, 12, 10, 6); }
  else if (f.kind === 'fish') { x.fillStyle = '#ffd35a'; x.beginPath(); x.ellipse(0, 0, 12, 8, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(-10, 0); x.lineTo(-20, -7 + w * 3); x.lineTo(-20, 7 + w * 3); x.closePath(); x.fill(); x.fillStyle = '#ff8a3d'; x.fillRect(-3, -8, 3, 16); blob(x, '#222', 6, -2, 2); }
  else if (f.kind === 'sub') { x.fillStyle = '#6b4fd8'; x.beginPath(); x.ellipse(0, 0, 20, 8, 0, 0, 7); x.fill(); x.fillRect(-4, -14, 8, 7); x.fillRect(0, -18, 2, 5); x.fillStyle = '#ffd35a'; for (const k of [-8, 0, 8]) blob(x, '#ffe58a', k, 0, 2.2); }
  else if (f.kind === 'eel') { x.strokeStyle = '#6ee36e'; x.lineWidth = 6; x.lineCap = 'round'; x.beginPath(); for (let i = 0; i <= 6; i++) x.lineTo(14 - i * 6, Math.sin(t * 7 + i) * 4); x.stroke(); blob(x, '#222', 13, -1, 1.6); }
  else if (f.kind === 'fuel') { x.scale(d, 1); x.fillStyle = '#ff4d6d'; x.fillRect(-14, -20, 28, 40); x.fillStyle = '#fff'; for (let i = 0; i < 4; i++) x.fillRect(-14, -16 + i * 10, 28, 4); x.fillStyle = '#ff4d6d'; x.font = '800 9px system-ui'; x.textAlign = 'center'; x.fillStyle = '#7a1028'; x.fillText('FUEL', 0, 3); }
  else if (f.kind === 'rescue') { x.scale(d, 1); x.fillStyle = '#c98a4f'; x.fillRect(-12, -6, 24, 12); x.fillStyle = '#ffcf9e'; blob(x, '#ffcf9e', 0, -12, 5); x.strokeStyle = '#ffcf9e'; x.lineWidth = 3; x.beginPath(); x.moveTo(3, -9); x.lineTo(10, -18 + w * 3); x.stroke(); x.fillStyle = '#ff6a8a'; x.fillRect(-3, -8, 6, 6); }
  x.restore(); }
export function paint(x, g, s, t, fx, calm) {
  course(x, g, s, t);
  for (const f of s.foes) { const y = g.sy(f.wy); if (y > -40 && y < H + 40) foe(x, f, y, calm ? 0 : t); }
  x.fillStyle = '#fff6a8'; for (const o of s.shots) { x.fillRect(o.x - 2, o.y - 9, 4, 14); }
  for (const b of s.bombs) blob(x, '#6b2fd8', b.x, b.y, 4);
  if (s.player.alive && !(s.player.safe > 0 && Math.floor(t * 10) % 2)) plane(x, s.player, calm ? 0 : t, s.world);
  for (const p of fx) { const k = 1 - p.age / p.life; x.globalAlpha = Math.max(0, k); if (p.text) { x.fillStyle = '#fff'; x.font = '800 16px system-ui'; x.textAlign = 'center'; x.fillText(p.text, p.x, p.y); } else blob(x, p.c, p.x, p.y, p.r * (0.6 + k * 0.6)); } x.globalAlpha = 1;
  // fuel gauge and score, drawn on the canvas like a cockpit strip
  x.fillStyle = '#00000055'; x.fillRect(0, H - 40, W, 40); x.fillStyle = '#fff'; x.font = '800 15px system-ui'; x.textAlign = 'left'; x.fillText(String(s.score).padStart(6, '0'), 12, H - 14);
  x.textAlign = 'right'; x.fillText('♥'.repeat(Math.min(6, s.lives)), W - 12, H - 14);
  if (s.mode !== 'calm') { const gx = W / 2 - 80; x.fillStyle = '#ffffff33'; x.fillRect(gx, H - 28, 160, 14); x.fillStyle = s.fuel < 0.25 ? '#ff4d6d' : '#ffd35a'; x.fillRect(gx + 2, H - 26, 156 * s.fuel, 10); x.fillStyle = '#fff'; x.font = '700 10px system-ui'; x.textAlign = 'center'; x.fillText('FUEL', W / 2, H - 31); }
}

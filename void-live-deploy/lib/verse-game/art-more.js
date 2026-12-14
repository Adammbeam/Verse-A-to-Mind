// Art for Verse's later planets (Orbit Arena, Memory Pairs, Beacon Keeper): drawn ships, a living star, cards, a brass key, and three new worlds:
// a nebula duel ground, a night reef, and the lighthouse coast. All of it is drawn in code; nothing is copied from any other game.
import { MORE, layer, rr, gem, comet, wisp, pin, baseball, fruit, planetBall, star4, star5, glowText, PAL } from './art.js';
const R = (i) => ((Math.sin(i * 91.7) * 43758.5) % 1 + 1) % 1;

// a duel ship: side 0 is the needle (yours, cyan), side 1 the wedge (the Verse pilot, rose); flame when thrusting
export function ship(g, x, y, a, s, side, thrust, t) {
  g.save(); g.translate(x, y); g.rotate(a);
  if (thrust) { const f = s * (0.9 + Math.sin(t * 40) * 0.25); const fl = g.createLinearGradient(-s * 0.6, 0, -s * 0.6 - f, 0); fl.addColorStop(0, '#fff6c0'); fl.addColorStop(0.4, '#ffb347'); fl.addColorStop(1, 'rgba(255,80,60,0)'); g.fillStyle = fl; g.beginPath(); g.moveTo(-s * 0.55, -s * 0.22); g.lineTo(-s * 0.6 - f, 0); g.lineTo(-s * 0.55, s * 0.22); g.fill(); }
  const c = side ? ['#ff7ad9', '#7a1f5c'] : ['#5ee7ff', '#1d4f7a'], body = g.createLinearGradient(0, -s * 0.5, 0, s * 0.5); body.addColorStop(0, '#fff'); body.addColorStop(0.35, c[0]); body.addColorStop(1, c[1]);
  g.shadowColor = c[0]; g.shadowBlur = 10; g.fillStyle = body; g.beginPath();
  if (side) { g.moveTo(s, 0); g.lineTo(-s * 0.6, -s * 0.62); g.lineTo(-s * 0.35, 0); g.lineTo(-s * 0.6, s * 0.62); }
  else { g.moveTo(s * 1.1, 0); g.lineTo(s * 0.1, -s * 0.18); g.lineTo(-s * 0.35, -s * 0.55); g.lineTo(-s * 0.6, -s * 0.2); g.lineTo(-s * 0.6, s * 0.2); g.lineTo(-s * 0.35, s * 0.55); g.lineTo(s * 0.1, s * 0.18); }
  g.closePath(); g.fill(); g.shadowBlur = 0; g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1; g.stroke();
  g.fillStyle = '#0b0a24'; g.beginPath(); g.ellipse(s * 0.25, 0, s * 0.22, s * 0.1, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(160,240,255,.8)'; g.beginPath(); g.ellipse(s * 0.3, -s * 0.03, s * 0.1, s * 0.04, 0, 0, 7); g.fill();
  g.restore();
}
// the star at the heart of the duel: a hot core, a turning corona and the pull drawn as rings
export function sun(g, x, y, r, t) {
  for (let i = 3; i >= 1; i--) { g.strokeStyle = 'rgba(255,190,90,' + (0.05 + 0.04 * Math.sin(t * 2 - i)) + ')'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, r * (1.6 + i * 1.3 + ((t * 0.4) % 1.3)), 0, 7); g.stroke(); }
  const co = g.createRadialGradient(x, y, r * 0.3, x, y, r * 2.6); co.addColorStop(0, 'rgba(255,240,200,.9)'); co.addColorStop(0.35, 'rgba(255,170,60,.45)'); co.addColorStop(1, 'rgba(255,80,40,0)'); g.fillStyle = co; g.beginPath(); g.arc(x, y, r * 2.6, 0, 7); g.fill();
  g.save(); g.translate(x, y); g.rotate(t * 0.3); for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); g.fillStyle = 'rgba(255,210,120,.25)'; g.beginPath(); g.moveTo(r * 0.9, -2); g.lineTo(r * (1.7 + 0.4 * Math.sin(t * 3 + i)), 0); g.lineTo(r * 0.9, 2); g.fill(); } g.restore();
  const core = g.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r); core.addColorStop(0, '#fff'); core.addColorStop(0.5, '#ffe08a'); core.addColorStop(1, '#ff8a3a'); g.fillStyle = core; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
}
export function torp(g, x, y, r, color, t) { const k = g.createRadialGradient(x, y, 0, x, y, r * 2.4); k.addColorStop(0, '#fff'); k.addColorStop(0.3, color); k.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = k; g.beginPath(); g.arc(x, y, r * 2.4, 0, 7); g.fill(); star4(g, x, y, r * 1.8 * (0.8 + 0.2 * Math.sin(t * 20)), 'rgba(255,255,255,.8)'); }
export function brassKey(g, x, y, s, t) { g.save(); g.translate(x, y); g.rotate(Math.sin(t * 2) * 0.2); const b = g.createLinearGradient(-s, -s, s, s); b.addColorStop(0, '#fff2b0'); b.addColorStop(0.5, '#e0a93a'); b.addColorStop(1, '#8a5a12'); g.strokeStyle = b; g.lineWidth = s * 0.16; g.shadowColor = '#ffd86b'; g.shadowBlur = 8;
  g.beginPath(); g.arc(-s * 0.3, 0, s * 0.26, 0, 7); g.moveTo(-s * 0.04, 0); g.lineTo(s * 0.55, 0); g.moveTo(s * 0.4, 0); g.lineTo(s * 0.4, s * 0.2); g.moveTo(s * 0.55, 0); g.lineTo(s * 0.55, s * 0.24); g.stroke(); g.restore(); }
// a face for a memory card: every face is a sprite from another Verse planet
export const FACES = [
  (g, x, y, s, t) => comet(g, x, y, s * 0.32, 1, 0, t), (g, x, y, s, t) => wisp(g, x, y, s * 0.3, '#ff5d73', t, 0, 1, 'out', 1),
  (g, x, y, s, t) => pin(g, x, y + s * 0.1, s * 0.42, Math.sin(t * 3) * 0.15), (g, x, y, s, t) => baseball(g, x, y, s * 0.28, t * 2),
  (g, x, y, s) => gem(g, x - s * 0.28, y - s * 0.28, s * 0.56, PAL.T), (g, x, y, s, t) => fruit(g, x, y, s * 0.24, t, true),
  (g, x, y, s, t) => planetBall(g, x, y, s * 0.3, t, 200), (g, x, y, s, t) => ship(g, x, y, -0.6, s * 0.34, 0, false, t),
  (g, x, y, s, t) => brassKey(g, x, y, s * 0.42, t), (g, x, y, s) => star5(g, x, y, s * 0.34, '#ffd86b'),
  (g, x, y, s, t) => ship(g, x, y, 2.5, s * 0.34, 1, false, t), (g, x, y, s) => gem(g, x - s * 0.28, y - s * 0.28, s * 0.56, PAL.I),
];
export function card(g, x, y, w, h, up, face, t, glow = 0, hint = 0) {
  const k = Math.cos(Math.PI * (1 - up)), sx = Math.abs(k); g.save(); g.translate(x + w / 2, y + h / 2); g.scale(Math.max(0.02, sx), 1);
  if (glow) { g.shadowColor = '#ffd86b'; g.shadowBlur = 16 * glow; }
  rr(g, -w / 2, -h / 2, w, h, 8);
  if (k > 0) { const f = g.createLinearGradient(0, -h / 2, 0, h / 2); f.addColorStop(0, '#fdf6ff'); f.addColorStop(1, '#d9ccf5'); g.fillStyle = f; g.fill(); g.shadowBlur = 0; g.strokeStyle = glow ? '#ffd86b' : '#b9a6ff'; g.lineWidth = 2; g.stroke(); rr(g, -w / 2 + 4, -h / 2 + 4, w - 8, h - 8, 5); g.fillStyle = 'rgba(40,20,80,.9)'; g.fill(); face(g, 0, 0, w, t); }
  else { const b = g.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2); b.addColorStop(0, '#3b1d7a'); b.addColorStop(1, '#1a0d3a'); g.fillStyle = b; g.fill(); g.shadowBlur = 0; g.strokeStyle = hint ? 'rgba(255,216,107,' + hint + ')' : '#7a5cff'; g.lineWidth = 2; g.stroke();
    g.strokeStyle = 'rgba(160,130,255,.35)'; g.lineWidth = 1; for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(-w / 2 + 6, i * h / 8); g.lineTo(w / 2 - 6, i * h / 8 + w * 0.2); g.stroke(); } star5(g, 0, 0, w * 0.18, 'rgba(255,216,107,.85)', t * 0.5); }
  g.restore();
}
MORE.debris.torp = (g, x, y, s, t, i) => torp(g, x, y, s * 0.18, i % 2 ? '#ff7ad9' : '#5ee7ff', t + i);
MORE.debris.card = (g, x, y, s, t, i) => card(g, x - s * 0.36, y - s * 0.5, s * 0.72, s, 1, (q, a, b, w, tt) => FACES[i % FACES.length](q, a, b, w * 1.2, tt), t);
MORE.debris.key = (g, x, y, s, t, i) => brassKey(g, x, y, s * 0.5, t + i);

// ---- worlds ----
const night = (q, H, stops) => { const b = q.createLinearGradient(0, 0, 0, H); stops.forEach(([k, c]) => b.addColorStop(k, c)); return b; };
const PAINT = {
  orbit(q, W, H) { q.fillStyle = night(q, H, [[0, '#0a0420'], [1, '#02010a']]); q.fillRect(0, 0, W, H);
    for (let i = 0; i < 5; i++) { const x = R(i) * W, y = R(i + 9) * H, r = 80 + R(i + 3) * 140, n = q.createRadialGradient(x, y, 0, x, y, r); n.addColorStop(0, ['rgba(255,90,170,.22)', 'rgba(80,140,255,.2)', 'rgba(255,170,80,.14)'][i % 3]); n.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = n; q.fillRect(0, 0, W, H); }
    for (let i = 0; i < 220; i++) { q.fillStyle = 'rgba(255,255,255,' + (0.2 + R(i + 40) * 0.7) + ')'; const s = R(i + 80) < 0.08 ? 2 : 1; q.fillRect(R(i + 20) * W, R(i + 30) * H, s, s); }
    for (let i = 0; i < 2; i++) { q.save(); q.translate(R(i + 60) * W, R(i + 61) * H * 0.4 + 20); q.rotate(R(i + 62) * 3); q.scale(1, 0.35); const gx = q.createRadialGradient(0, 0, 0, 0, 0, 30); gx.addColorStop(0, 'rgba(255,240,220,.5)'); gx.addColorStop(1, 'rgba(120,100,255,0)'); q.fillStyle = gx; q.beginPath(); q.arc(0, 0, 30, 0, 7); q.fill(); q.restore(); } },
  memory(q, W, H) { q.fillStyle = night(q, H, [[0, '#0a3a5c'], [0.5, '#06213f'], [1, '#020a1a']]); q.fillRect(0, 0, W, H);
    for (let i = 0; i < 5; i++) { q.fillStyle = 'rgba(150,230,255,.06)'; const x = R(i) * W; q.beginPath(); q.moveTo(x - 10, 0); q.lineTo(x + 14, 0); q.lineTo(x + 70, H * 0.8); q.lineTo(x - 20, H * 0.8); q.fill(); }
    for (let i = 0; i < 16; i++) { const x = R(i + 7) * W, h = 60 + R(i + 8) * 120; q.strokeStyle = 'hsla(' + (150 + R(i) * 60) + ',60%,30%,.7)'; q.lineWidth = 4 + R(i) * 4; q.beginPath(); q.moveTo(x, H); for (let y = 0; y < h; y += 10) q.lineTo(x + Math.sin(y * 0.08 + i) * 8, H - y); q.stroke(); }
    for (let i = 0; i < 9; i++) { const x = R(i + 30) * W; q.fillStyle = 'hsla(' + (300 + R(i) * 80) + ',70%,45%,.55)'; q.beginPath(); q.arc(x, H - 6, 12 + R(i + 2) * 16, Math.PI, 0); q.fill(); } },
  beacon(q, W, H) { q.fillStyle = night(q, H, [[0, '#06081c'], [0.55, '#14204a'], [0.56, '#0b1630'], [1, '#040812']]); q.fillRect(0, 0, W, H);
    for (let i = 0; i < 120; i++) { q.fillStyle = 'rgba(255,255,255,' + R(i + 3) * 0.7 + ')'; q.fillRect(R(i) * W, R(i + 1) * H * 0.5, 1, 1); }
    q.fillStyle = '#ece6c8'; q.beginPath(); q.arc(W * 0.16, H * 0.12, 14, 0, 7); q.fill(); q.fillStyle = '#06081c'; q.beginPath(); q.arc(W * 0.16 + 6, H * 0.12 - 3, 13, 0, 7); q.fill();
    for (let y = H * 0.57; y < H; y += 6) { q.fillStyle = 'rgba(120,170,255,' + (0.05 + R(y) * 0.06) + ')'; q.fillRect(R(y + 1) * W * 0.6, y, 30 + R(y + 2) * 80, 1); }
    q.fillStyle = '#0a0c16'; q.beginPath(); q.moveTo(W * 0.55, H * 0.6); q.lineTo(W * 0.7, H * 0.42); q.lineTo(W * 0.92, H * 0.4); q.lineTo(W, H * 0.45); q.lineTo(W, H * 0.62); q.fill();
    const tx = W * 0.82; q.fillStyle = '#e8e2d0'; q.beginPath(); q.moveTo(tx - 10, H * 0.41); q.lineTo(tx - 6, H * 0.22); q.lineTo(tx + 6, H * 0.22); q.lineTo(tx + 10, H * 0.41); q.fill(); q.fillStyle = '#c0394a'; for (const k of [0.27, 0.34]) q.fillRect(tx - 9, H * k, 18, 8); q.fillStyle = '#1a1c2c'; q.fillRect(tx - 8, H * 0.2, 16, 8); q.beginPath(); q.moveTo(tx - 9, H * 0.2); q.lineTo(tx, H * 0.18); q.lineTo(tx + 9, H * 0.2); q.fill(); },
};
const SWAY = {
  orbit(g, W, H, t) { for (let i = 0; i < 4; i++) star4(g, R(i + 70) * W, R(i + 71) * H, 2 + Math.abs(Math.sin(t * 1.5 + i)) * 3, 'rgba(255,255,255,.7)'); },
  memory(g, W, H, t) { for (let i = 0; i < 22; i++) { const y = H - ((t * (18 + R(i) * 30) + R(i + 1) * H) % H), x = R(i + 2) * W + Math.sin(t + i) * 6; g.strokeStyle = 'rgba(200,240,255,.4)'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, 1.5 + R(i + 4) * 3, 0, 7); g.stroke(); }
    for (let i = 0; i < 3; i++) { const x = ((t * (12 + i * 5) + i * 150) % (W + 60)) - 30, y = H * (0.2 + i * 0.22); g.fillStyle = ['rgba(255,170,90,.55)', 'rgba(120,220,255,.5)', 'rgba(255,120,200,.5)'][i]; g.beginPath(); g.ellipse(x, y, 9, 4, 0, 0, 7); g.moveTo(x - 8, y); g.lineTo(x - 14, y - 4); g.lineTo(x - 14, y + 4); g.fill(); } },
  beacon(g, W, H, t) { const tx = W * 0.82, ty = H * 0.235, a = t * 0.9; g.save(); g.globalCompositeOperation = 'lighter'; for (const s of [1, -1]) { const b = g.createRadialGradient(tx, ty, 2, tx, ty, W); b.addColorStop(0, 'rgba(255,240,170,.35)'); b.addColorStop(1, 'rgba(255,240,170,0)'); g.fillStyle = b; g.beginPath(); g.moveTo(tx, ty); const d = a + (s < 0 ? Math.PI : 0); g.arc(tx, ty, W * 1.2, d - 0.12, d + 0.12); g.fill(); } g.restore();
    g.fillStyle = '#fff6c8'; g.beginPath(); g.arc(tx, ty, 4 + Math.abs(Math.cos(a)) * 3, 0, 7); g.fill(); },
};
for (const id of Object.keys(PAINT)) MORE.worlds[id] = (g, W, H, t, warp) => { g.drawImage(layer(id, W, H, PAINT[id]), 0, 0, W, H); SWAY[id](g, W, H, t); if (warp > 0.05) { g.fillStyle = 'rgba(255,255,255,' + warp * 0.25 + ')'; for (let i = 0; i < 40; i++) g.fillRect(R(i) * W, ((R(i + 1) + t * 2) % 1) * H, 1.5, 20 + warp * 60); } };
export const PAINT_MORE = PAINT;
export { glowText };

// Art for Verse's puzzle planets (Starcode, Null Sweep, Merge Verse): orbs that grow from pebble to sun, pennant flags, null voids, a vault door,
// and three worlds: a sky temple at dusk, an aurora ice field, a daytime sky of floating islands. Drawn in code; nothing copied.
import { MORE, layer, rr, gem, PAL, star4, star5, glowText } from './art.js';
const R = (i) => ((Math.sin(i * 77.3) * 43758.5) % 1 + 1) % 1;
// a merge orb: 2 pebble, 4 rock, 8 moon, 16 ocean world, 32 ringed planet, 64 gas giant, 128 star, 256+ nebula; a star tile wears a halo
const ORB = { 2: ['#9aa3b8', '#4a5068'], 4: ['#d6a77a', '#6b4a2e'], 8: ['#e8eaf4', '#7d8199'], 16: ['#5ec8ff', '#1a4f9a'], 32: ['#ffcf7a', '#a0602a'], 64: ['#ff8ac4', '#7a2a6a'], 128: ['#fff2a8', '#ff9a2a'], 256: ['#c9a0ff', '#4a2a9a'] };
export function orb(g, x, y, r, v, t, star = false) {
  const k = Math.min(256, Math.max(2, Math.abs(v))), [a, b] = ORB[k] || ORB[256];
  if (k >= 128) { const h = g.createRadialGradient(x, y, r * 0.5, x, y, r * 1.7); h.addColorStop(0, a); h.addColorStop(1, 'rgba(255,200,80,0)'); g.fillStyle = h; g.beginPath(); g.arc(x, y, r * 1.7, 0, 7); g.fill(); }
  const f = g.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r); f.addColorStop(0, '#fff'); f.addColorStop(0.25, a); f.addColorStop(1, b); g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  if (k === 4 || k === 8) { g.fillStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(x + Math.cos(i * 2.1 + k) * r * 0.45, y + Math.sin(i * 2.1 + k) * r * 0.45, r * 0.16, 0, 7); g.fill(); } }
  if (k === 16) { g.fillStyle = 'rgba(90,220,120,.7)'; g.beginPath(); g.ellipse(x - r * 0.2, y, r * 0.35, r * 0.22, 0.6, 0, 7); g.fill(); }
  if (k === 64) { g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = r * 0.12; for (const d of [-0.3, 0.1, 0.45]) { g.beginPath(); g.ellipse(x, y + d * r, r * 0.95, r * 0.12, 0, 0, 7); g.stroke(); } }
  if (k === 32) { g.strokeStyle = 'rgba(255,240,200,.8)'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, r * 1.45, r * 0.35, -0.35, 0, 7); g.stroke(); }
  if (star) { g.strokeStyle = '#ffd86b'; g.lineWidth = 2; g.shadowColor = '#ffd86b'; g.shadowBlur = 8; g.beginPath(); g.arc(x, y, r + 3, 0, 7); g.stroke(); g.shadowBlur = 0; star5(g, x + r * 0.7, y - r * 0.7, r * 0.35, '#ffd86b', t); }
}
export function pennant(g, x, y, s, t, color = '#ffd86b') { g.strokeStyle = '#e8e2d0'; g.lineWidth = s * 0.08; g.beginPath(); g.moveTo(x - s * 0.25, y + s * 0.45); g.lineTo(x - s * 0.25, y - s * 0.45); g.stroke(); const w = Math.sin(t * 6) * s * 0.06; g.fillStyle = color; g.beginPath(); g.moveTo(x - s * 0.22, y - s * 0.45); g.quadraticCurveTo(x + s * 0.1, y - s * 0.32 + w, x + s * 0.4, y - s * 0.22 + w); g.lineTo(x - s * 0.22, y - s * 0.02); g.fill(); }
export function voidOrb(g, x, y, r, t) { const h = g.createRadialGradient(x, y, 0, x, y, r * 1.6); h.addColorStop(0, '#000'); h.addColorStop(0.55, '#14062a'); h.addColorStop(0.8, 'rgba(199,125,255,.6)'); h.addColorStop(1, 'rgba(199,125,255,0)'); g.fillStyle = h; g.beginPath(); g.arc(x, y, r * 1.6, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,122,217,.7)'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, r * (0.7 + 0.1 * Math.sin(t * 5)), t, t + 4); g.stroke(); }
MORE.debris.flag = (g, x, y, s, t, i) => pennant(g, x, y, s, t + i, ['#ffd86b', '#5ee7ff', '#ff7ad9'][i % 3]);
MORE.debris.orb = (g, x, y, s, t, i) => orb(g, x, y, s * 0.35, 2 ** (1 + (i % 7)), t);

const sky = (q, H, stops) => { const b = q.createLinearGradient(0, 0, 0, H); stops.forEach(([k, c]) => b.addColorStop(k, c)); return b; };
const PAINT = {
  code(q, W, H) { q.fillStyle = sky(q, H, [[0, '#1b0f3a'], [0.45, '#7a3a6a'], [0.7, '#e07a4a'], [1, '#2a1420']]); q.fillRect(0, 0, W, H);
    q.fillStyle = 'rgba(255,220,160,.8)'; q.beginPath(); q.arc(W * 0.5, H * 0.68, 46, Math.PI, 0); q.fill();
    for (const [x, w, h] of [[0, 70, 220], [W - 70, 70, 220], [W * 0.5 - 90, 180, 120]]) { q.fillStyle = '#2a1830'; q.fillRect(x, H - h, w, h); q.fillStyle = '#3a2440'; for (let y = H - h; y < H; y += 18) q.fillRect(x, y, w, 2); }
    for (let i = 0; i < 4; i++) { const x = 30 + i * 100; q.fillStyle = '#24142c'; q.fillRect(x - 8, H * 0.36, 16, H * 0.3); q.fillRect(x - 13, H * 0.35, 26, 8); } },
  sweep(q, W, H) { q.fillStyle = sky(q, H, [[0, '#020a1c'], [0.6, '#0b2440'], [1, '#c9e4ff']]); q.fillRect(0, 0, W, H);
    for (let i = 0; i < 150; i++) { q.fillStyle = 'rgba(255,255,255,' + R(i) * 0.8 + ')'; q.fillRect(R(i + 1) * W, R(i + 2) * H * 0.6, 1, 1); }
    q.fillStyle = '#16304e'; q.beginPath(); q.moveTo(0, H * 0.72); for (let x = 0; x <= W; x += 30) q.lineTo(x, H * (0.6 + R(x) * 0.1)); q.lineTo(W, H); q.lineTo(0, H); q.fill(); q.fillStyle = 'rgba(230,245,255,.9)'; q.fillRect(0, H * 0.86, W, H * 0.14); },
  merge(q, W, H) { q.fillStyle = sky(q, H, [[0, '#4aa8ff'], [0.6, '#a8dcff'], [1, '#ffe7c8']]); q.fillRect(0, 0, W, H);
    for (let i = 0; i < 7; i++) { const x = R(i) * W, y = R(i + 4) * H * 0.9, s = 20 + R(i + 6) * 30; q.fillStyle = 'rgba(255,255,255,.75)'; for (let k = 0; k < 4; k++) { q.beginPath(); q.arc(x + k * s * 0.6, y - (k % 2) * s * 0.3, s * 0.5, 0, 7); q.fill(); } }
    for (const [x, y, w] of [[W * 0.15, H * 0.82, 70], [W * 0.85, H * 0.78, 60]]) { q.fillStyle = '#5ec86a'; q.beginPath(); q.ellipse(x, y, w, 12, 0, 0, 7); q.fill(); q.fillStyle = '#8a5a3a'; q.beginPath(); q.moveTo(x - w, y); q.lineTo(x, y + 50); q.lineTo(x + w, y); q.fill(); } },
};
const SWAY = {
  code(g, W, H, t) { for (let i = 0; i < 4; i++) { const x = 30 + i * 100, y = H * 0.33 + Math.sin(t * 2 + i) * 3; g.fillStyle = 'rgba(255,190,90,' + (0.5 + 0.4 * Math.sin(t * 9 + i * 3)) + ')'; g.beginPath(); g.ellipse(x, y, 4, 8, 0, 0, 7); g.fill(); } },
  sweep(g, W, H, t) { g.save(); g.globalCompositeOperation = 'lighter'; for (let k = 0; k < 2; k++) { g.strokeStyle = k ? 'rgba(160,90,255,.18)' : 'rgba(80,255,170,.2)'; g.lineWidth = 26; g.beginPath(); for (let x = -10; x <= W + 10; x += 20) g.lineTo(x, H * (0.18 + k * 0.08) + Math.sin(x * 0.02 + t * 0.6 + k * 2) * 24); g.stroke(); } g.restore();
    for (let i = 0; i < 30; i++) { const y = (R(i) * H + t * (20 + R(i + 1) * 20)) % H; g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(R(i + 2) * W + Math.sin(t + i) * 8, y, 2, 2); } },
  merge(g, W, H, t) { for (let i = 0; i < 2; i++) { const x = ((t * (10 + i * 6) + i * 200) % (W + 80)) - 40, y = H * (0.12 + i * 0.1); g.strokeStyle = '#2a3a5a'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x - 6, y); g.quadraticCurveTo(x - 3, y - 4 - Math.sin(t * 8 + i) * 3, x, y); g.quadraticCurveTo(x + 3, y - 4 - Math.sin(t * 8 + i) * 3, x + 6, y); g.stroke(); } },
};
for (const id of Object.keys(PAINT)) MORE.worlds[id] = (g, W, H, t, warp) => { g.drawImage(layer(id, W, H, PAINT[id]), 0, 0, W, H); SWAY[id](g, W, H, t); if (warp > 0.05) { g.fillStyle = 'rgba(255,255,255,' + warp * 0.25 + ')'; for (let i = 0; i < 40; i++) g.fillRect(R(i) * W, ((R(i + 1) + t * 2) % 1) * H, 1.5, 20 + warp * 60); } };
export { gem, PAL, rr, glowText, star4 };

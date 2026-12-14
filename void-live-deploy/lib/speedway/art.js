// Verse Speedway art: drawn top-down cars, a seaside circuit with curbs, palms and umbrellas, and a highway through day, sunset, night and snow.
import { W, H, weather } from './engine.js';
const rr = (x, a, b, w, h, r) => { x.beginPath(); x.roundRect(a, b, w, h, r); };
export function car(x, c, t, big = 1, truck = false) { x.save(); x.translate(c.x, c.y); x.rotate(c.a + Math.PI / 2); x.scale(big, big); const L = truck ? 34 : 22, Wd = 13;
  x.fillStyle = 'rgba(0,0,0,.28)'; rr(x, -Wd / 2 + 2, -L / 2 + 3, Wd, L, 4); x.fill();
  x.fillStyle = '#1b1b24'; for (const [a, b] of [[-Wd / 2 - 1.5, -L / 2 + 3], [Wd / 2 - 1.5, -L / 2 + 3], [-Wd / 2 - 1.5, L / 2 - 8], [Wd / 2 - 1.5, L / 2 - 8]]) { rr(x, a, b, 3, 5, 1); x.fill(); }
  if (c.boost > 0) { x.fillStyle = t % 0.1 < 0.05 ? '#ffd35a' : '#ff7a3d'; x.beginPath(); x.moveTo(-3, L / 2); x.lineTo(0, L / 2 + 8 + Math.random() * 5); x.lineTo(3, L / 2); x.fill(); }
  const gr = x.createLinearGradient(-Wd / 2, 0, Wd / 2, 0); gr.addColorStop(0, c.col); gr.addColorStop(0.5, '#fff'); gr.addColorStop(0.62, c.col); gr.addColorStop(1, c.col);
  x.fillStyle = gr; rr(x, -Wd / 2, -L / 2, Wd, L, 5); x.fill(); x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 0.8; x.stroke();
  if (truck) { x.fillStyle = '#eee'; rr(x, -Wd / 2 + 1, -L / 2 + 10, Wd - 2, L - 12, 2); x.fill(); }
  x.fillStyle = '#20324a'; rr(x, -Wd / 2 + 2, -L / 2 + 4, Wd - 4, 5, 2); x.fill(); x.fillStyle = 'rgba(160,220,255,.6)'; x.fillRect(-Wd / 2 + 3, -L / 2 + 4.5, 3, 2);
  if (!truck) { x.fillStyle = '#20324a'; rr(x, -Wd / 2 + 2.5, L / 2 - 7, Wd - 5, 3, 1); x.fill(); x.fillStyle = 'rgba(255,255,255,.85)'; x.beginPath(); x.arc(0, 1, 2.6, 0, 7); x.fill(); }
  x.fillStyle = '#fff6b0'; x.fillRect(-Wd / 2 + 1, -L / 2, 3, 1.6); x.fillRect(Wd / 2 - 4, -L / 2, 3, 1.6); x.fillStyle = '#ff4a4a'; x.fillRect(-Wd / 2 + 1, L / 2 - 1.4, 3, 1.4); x.fillRect(Wd / 2 - 4, L / 2 - 1.4, 3, 1.4);
  x.restore(); if (c.spin > 0) { x.fillStyle = 'rgba(255,255,255,.5)'; for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(c.x + Math.sin(t * 9 + i) * 10, c.y + Math.cos(t * 7 + i) * 10, 5 + i, 0, 7); x.fill(); } } }
function palm(x, a, b, t) { x.fillStyle = 'rgba(0,0,0,.2)'; x.beginPath(); x.ellipse(a + 6, b + 6, 12, 6, 0, 0, 7); x.fill(); x.fillStyle = '#2f9e4a';
  for (let i = 0; i < 6; i++) { const r = i * 1.05 + Math.sin(t + a) * 0.08; x.beginPath(); x.ellipse(a + Math.cos(r) * 7, b + Math.sin(r) * 7, 9, 3.5, r, 0, 7); x.fill(); } x.fillStyle = '#8a5a2b'; x.beginPath(); x.arc(a, b, 3, 0, 7); x.fill(); }
function umbrella(x, a, b, col) { x.fillStyle = 'rgba(0,0,0,.18)'; x.beginPath(); x.arc(a + 4, b + 4, 10, 0, 7); x.fill(); for (let i = 0; i < 6; i++) { x.fillStyle = i % 2 ? '#fff' : col; x.beginPath(); x.moveTo(a, b); x.arc(a, b, 10, i * 1.047, (i + 1) * 1.047); x.fill(); } }
let deco = null, decoFor = null;
function scenery(s) { if (decoFor === s.line) return deco; decoFor = s.line; deco = []; let n = 0;
  for (let i = 0; i < 400 && deco.length < 26; i++) { const a = 20 + ((i * 137) % 440), b = 20 + ((i * 211) % 600); if (s.line.every((p) => Math.hypot(p[0] - a, p[1] - b) > s.half + 18)) deco.push({ a, b, k: n++ % 3 }); } return deco; }
function circuit(x, s, t) { x.fillStyle = '#6cc46a'; x.fillRect(0, 0, W, H); x.fillStyle = 'rgba(255,255,255,.06)'; for (let i = 0; i < H; i += 40) x.fillRect(0, i, W, 20);
  const sea = x.createLinearGradient(0, 0, 60, 0); sea.addColorStop(0, '#2a9fd8'); sea.addColorStop(1, '#7fd6f0'); x.fillStyle = '#f3dc9a'; x.fillRect(0, 0, 44, H); x.fillStyle = sea; x.beginPath(); x.moveTo(0, 0); for (let y = 0; y <= H; y += 20) x.lineTo(22 + Math.sin(y / 30 + t) * 4, y); x.lineTo(0, H); x.fill();
  const path = () => { x.beginPath(); s.line.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath(); }; x.lineJoin = 'round';
  path(); x.strokeStyle = '#d9d2b8'; x.lineWidth = s.half * 2 + 16; x.stroke(); path(); x.setLineDash([10, 10]); x.strokeStyle = '#e8473b'; x.lineWidth = s.half * 2 + 8; x.stroke(); x.setLineDash([]);
  path(); x.strokeStyle = '#4a4d5a'; x.lineWidth = s.half * 2; x.stroke(); path(); x.strokeStyle = 'rgba(255,255,255,.05)'; x.lineWidth = s.half; x.stroke(); path(); x.setLineDash([12, 14]); x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 2; x.stroke(); x.setLineDash([]);
  const [a0, b0] = s.line[0], [a1, b1] = s.line[1], ang = Math.atan2(b1 - b0, a1 - a0); x.save(); x.translate(a0, b0); x.rotate(ang); for (let i = -4; i < 4; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#fff' : '#111'; x.fillRect(j * 5 - 5, i * s.half / 4, 5, s.half / 4); } x.restore();
  for (const p of s.pads) { x.save(); x.translate(p.x, p.y); const q = s.line[(p.i + 1) % s.line.length]; x.rotate(Math.atan2(q[1] - p.y, q[0] - p.x)); x.fillStyle = 'rgba(80,220,255,.35)'; rr(x, -14, -12, 28, 24, 5); x.fill();
    for (let i = 0; i < 3; i++) { x.strokeStyle = (Math.floor(t * 6) % 3) === i ? '#fff' : '#5fe0ff'; x.lineWidth = 3; x.beginPath(); x.moveTo(-8 + i * 7, -8); x.lineTo(-2 + i * 7, 0); x.lineTo(-8 + i * 7, 8); x.stroke(); } x.restore(); }
  for (const o of s.oil) { x.fillStyle = '#1a1520'; x.beginPath(); x.ellipse(o.x, o.y, 12, 8, 0.4, 0, 7); x.fill(); x.strokeStyle = 'hsla(' + (t * 90 % 360) + ',80%,70%,.5)'; x.lineWidth = 1.5; x.beginPath(); x.ellipse(o.x - 2, o.y - 1, 6, 3, 0.4, 0, 7); x.stroke(); }
  for (const d of scenery(s)) d.k === 0 ? palm(x, d.a, d.b, t) : d.k === 1 ? umbrella(x, d.a, d.b, ['#ff6a8a', '#ffd35a', '#4fc3ff'][d.a % 3]) : (x.fillStyle = '#ffd35a', x.beginPath(), x.arc(d.a, d.b, 3, 0, 7), x.fill(), x.fillStyle = '#ff8fc4', x.beginPath(), x.arc(d.a + 6, d.b + 3, 3, 0, 7), x.fill()); }
function highway(x, s, t) { const wx = weather(s), sc = s.dist % 80, sn = wx === 'snow';
  x.fillStyle = sn ? '#e9f2f7' : '#5bb85a'; x.fillRect(0, 0, W, H); x.fillStyle = sn ? '#cfdde6' : '#4ea94e'; for (let y = -80; y < H; y += 80) x.fillRect(0, y + sc, W, 40);
  for (let i = -1; i < 9; i++) { const y = i * 90 + (s.dist * 1) % 90; for (const a of [50, 430]) { x.fillStyle = 'rgba(0,0,0,.2)'; x.beginPath(); x.ellipse(a + 6, y + 8, 16, 8, 0, 0, 7); x.fill(); x.fillStyle = sn ? '#e2f0f6' : (i % 2 ? '#2f8e3f' : '#3aa04a'); x.beginPath(); x.arc(a, y, 16, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.25)'; x.beginPath(); x.arc(a - 5, y - 5, 6, 0, 7); x.fill(); } }
  x.fillStyle = '#9a9a9a'; x.fillRect(112, 0, 256, H); x.fillStyle = '#4a4d5a'; x.fillRect(120, 0, 240, H); x.fillStyle = '#fff'; x.fillRect(122, 0, 3, H); x.fillRect(355, 0, 3, H);
  x.fillStyle = 'rgba(255,255,255,.7)'; for (const l of [180, 240, 300]) for (let y = -60; y < H; y += 60) x.fillRect(l - 1.5, y + (s.dist % 60), 3, 28);
  for (const c of s.traffic) car(x, { ...c, a: -Math.PI / 2 }, t, 1.15, c.truck); car(x, s.cars[0], t, 1.25);
  if (wx === 'sunset') { x.fillStyle = 'rgba(255,120,60,.22)'; x.fillRect(0, 0, W, H); }
  if (wx === 'night' || wx === 'snow') { x.save(); x.fillStyle = wx === 'night' ? 'rgba(10,14,40,.72)' : 'rgba(30,40,70,.35)'; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'lighter'; const p = s.cars[0], g = x.createRadialGradient(p.x, p.y - 90, 10, p.x, p.y - 90, 130); g.addColorStop(0, 'rgba(255,240,180,.45)'); g.addColorStop(1, 'rgba(255,240,180,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(p.x - 8, p.y - 14); x.lineTo(p.x - 80, p.y - 240); x.lineTo(p.x + 80, p.y - 240); x.lineTo(p.x + 8, p.y - 14); x.fill();
    for (const c of s.traffic) { x.fillStyle = 'rgba(255,60,60,.6)'; x.beginPath(); x.arc(c.x - 4, c.y + (c.truck ? 18 : 12), 3, 0, 7); x.arc(c.x + 4, c.y + (c.truck ? 18 : 12), 3, 0, 7); x.fill(); } x.restore(); }
  if (sn) { x.fillStyle = '#fff'; for (let i = 0; i < 70; i++) { const a = (i * 97 + t * 30) % W, b = (i * 53 + t * (80 + (i % 5) * 20)) % H; x.beginPath(); x.arc(a, b, 1 + (i % 3), 0, 7); x.fill(); } } }
function text(x, s, a, b, size = 20, col = '#fff') { x.font = '700 ' + size + 'px system-ui, sans-serif'; x.textAlign = 'center'; x.lineWidth = 4; x.strokeStyle = 'rgba(0,0,0,.55)'; x.strokeText(s, a, b); x.fillStyle = col; x.fillText(s, a, b); }
export function paint(x, s, t, fx, calm) {
  if (s.road === 'circuit') { circuit(x, s, calm ? 0 : t); for (const c of [...s.cars].reverse()) car(x, c, t, 1.35);
    const p = s.cars[0]; text(x, 'Lap ' + Math.min(s.laps, p.lap + 1) + '/' + s.laps, 70, 30, 18); text(x, ['1st', '2nd', '3rd', '4th'][(s.place || 1) - 1], W - 50, 30, 22, '#ffd35a');
    if (s.phase === 'count') text(x, String(Math.max(1, Math.ceil(s.count))), W / 2, H / 2, 64, '#ffd35a'); else if (s.t < 4.2 && s.t > 3) text(x, 'Go!', W / 2, H / 2, 64, '#6ee36e'); }
  else { highway(x, s, t); text(x, 'Day ' + s.day, 60, 30, 18); text(x, s.need > 0 ? s.need + ' to pass' : 'Day made!', W - 80, 30, 18, s.need > 0 ? '#fff' : '#6ee36e');
    x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(140, 44, 200, 6); x.fillStyle = '#ffd35a'; x.fillRect(140, 44, 200 * (1 - s.dayT / 45), 6); }
  for (const p of fx) { const a = 1 - p.age / p.life; x.globalAlpha = Math.max(0, a); if (p.text) text(x, p.text, p.x, p.y, 26, '#ffd35a'); else { x.fillStyle = p.c; x.beginPath(); x.arc(p.x, p.y, p.r * a + 0.5, 0, 7); x.fill(); } } x.globalAlpha = 1; }

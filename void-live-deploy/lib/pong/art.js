// Verse Pong art: a setting per mode, all drawn here (no images): a neon arcade for Classic and Doubles, an ice rink for Hockey,
// a glass squash court, and a sunny stadium in side view for Tennis. Calm mode drops the shake, the crowd and the flicker.
import { W, H, PHYS } from './engine.js';

export const TEAM = [{ main: '#4fd8ff', deep: '#0b5d8f', hi: '#e6fbff' }, { main: '#ff7ab8', deep: '#8a1d55', hi: '#fff0f7' }];
const cache = new Map();
function layer(key, paint) { if (!cache.has(key)) { const c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2; const x = c.getContext('2d'); x.scale(2, 2); paint(x); cache.set(key, c); } return cache.get(key); }
const rr = (x, X, Y, w, h, r) => { x.beginPath(); if (x.roundRect) x.roundRect(X, Y, w, h, r); else x.rect(X, Y, w, h); };

function neon(x) { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#120a2e'); g.addColorStop(1, '#05040f'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(165,139,255,.13)'; x.lineWidth = 1; for (let i = -10; i <= 10; i++) { x.beginPath(); x.moveTo(W / 2 + i * 40, H * 0.55); x.lineTo(W / 2 + i * 140, H); x.stroke(); }
  for (let j = 0; j < 8; j++) { const y = H * 0.55 + (j * j) * 3.4; x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke(); }
  const v = x.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, 480); v.addColorStop(0, 'rgba(122,167,255,.10)'); v.addColorStop(1, 'rgba(0,0,0,.55)'); x.fillStyle = v; x.fillRect(0, 0, W, H);
  x.fillStyle = 'rgba(255,255,255,.18)'; for (let y = 10; y < H; y += 26) rr(x, W / 2 - 2, y, 4, 14, 2), x.fill(); }
function rink(x) { const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#eef7ff'); g.addColorStop(1, '#cfe6f7'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(140,170,200,.25)'; for (let i = 0; i < 140; i++) { const a = (i * 2.39) % 6.28, cx = (i * 127) % W, cy = (i * 71) % H; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * 30, cy + Math.sin(a) * 12); x.stroke(); }
  x.fillStyle = '#d8344a'; x.fillRect(W / 2 - 4, 0, 8, H); x.fillStyle = '#2f63d6'; x.fillRect(250, 0, 8, H); x.fillRect(W - 258, 0, 8, H);
  x.strokeStyle = '#d8344a'; x.lineWidth = 3; x.beginPath(); x.arc(W / 2, H / 2, 70, 0, 7); x.stroke(); for (const cx of [130, W - 130]) for (const cy of [110, H - 110]) { x.beginPath(); x.arc(cx, cy, 34, 0, 7); x.stroke(); x.fillStyle = '#d8344a'; x.beginPath(); x.arc(cx, cy, 5, 0, 7); x.fill(); }
  for (const [gx, d] of [[0, 1], [W, -1]]) { x.fillStyle = 'rgba(80,140,255,.25)'; x.beginPath(); x.arc(gx, H / 2, 70, -Math.PI / 2, Math.PI / 2, d < 0); x.fill(); x.fillStyle = '#ffffff'; x.strokeStyle = '#c0182c'; x.lineWidth = 4; x.strokeRect(gx - (d > 0 ? 18 : 0), PHYS.goal[0], 18, PHYS.goal[1] - PHYS.goal[0]);
    x.strokeStyle = 'rgba(120,120,140,.5)'; x.lineWidth = 1; for (let y = PHYS.goal[0]; y < PHYS.goal[1]; y += 8) { x.beginPath(); x.moveTo(gx - (d > 0 ? 18 : 0), y); x.lineTo(gx + (d > 0 ? 0 : 18), y); x.stroke(); } }
  x.strokeStyle = '#f5d76e'; x.lineWidth = 8; x.strokeRect(0, 0, W, H); }
function court(x) { for (let i = 0; i < 18; i++) { x.fillStyle = i % 2 ? '#d9a35c' : '#cf9750'; x.fillRect(0, i * 25, W, 25); x.fillStyle = 'rgba(120,70,20,.18)'; for (let j = 0; j < 5; j++) x.fillRect(((i * 173 + j * 211) % W), i * 25, 2, 25); }
  x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(0, 0, W, H * 0.5); x.strokeStyle = '#c51f35'; x.lineWidth = 4; x.beginPath(); x.moveTo(W - 120, 0); x.lineTo(W - 120, H); x.stroke(); x.beginPath(); x.moveTo(0, H / 2); x.lineTo(W - 120, H / 2); x.stroke();
  const wall = x.createLinearGradient(W - 30, 0, W, 0); wall.addColorStop(0, '#f2f2f6'); wall.addColorStop(1, '#bfc3d6'); x.fillStyle = wall; x.fillRect(W - 24, 0, 24, H); x.fillStyle = '#c51f35'; x.fillRect(W - 24, 0, 6, H);
  x.fillStyle = 'rgba(200,230,255,.14)'; x.fillRect(0, 0, W, 10); x.fillRect(0, H - 10, W, 10); }
function stadium(x) { const sky = x.createLinearGradient(0, 0, 0, 260); sky.addColorStop(0, '#5fb8ff'); sky.addColorStop(1, '#bfe7ff'); x.fillStyle = sky; x.fillRect(0, 0, W, H);
  const sun = x.createRadialGradient(680, 60, 8, 680, 60, 90); sun.addColorStop(0, '#fffbe0'); sun.addColorStop(0.3, '#ffe27a'); sun.addColorStop(1, 'rgba(255,226,122,0)'); x.fillStyle = sun; x.fillRect(560, 0, 240, 180);
  x.fillStyle = '#2d3a66'; x.fillRect(0, 150, W, 110); x.fillStyle = '#3c4c80'; for (let r = 0; r < 4; r++) x.fillRect(0, 158 + r * 26, W, 4);
  const grass = x.createLinearGradient(0, 260, 0, H); grass.addColorStop(0, '#4cbf5a'); grass.addColorStop(1, '#2f8f3e'); x.fillStyle = grass; x.fillRect(0, 260, W, H - 260);
  for (let i = 0; i < 10; i++) { x.fillStyle = i % 2 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.05)'; x.fillRect(i * 80, 260, 80, H - 260); }
  x.fillStyle = '#ffffff'; x.fillRect(30, PHYS.ground, W - 60, 4); x.fillRect(30, PHYS.ground - 30, 4, 34); x.fillRect(W - 34, PHYS.ground - 30, 4, 34); }
const crowd = Array.from({ length: 150 }, (_, i) => ({ x: (i * 37) % W + 6, row: i % 4, c: ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#f78c6b', '#ffffff'][i % 6], p: i * 0.7 }));

function paddle(x, p, C, t, kind) {
  const X = p.x - PHYS.padW / 2, Y = p.y - p.h / 2;
  if (kind === 'hockey') { x.fillStyle = 'rgba(0,0,0,.15)'; rr(x, X + 4, Y + 4, PHYS.padW, p.h, 7); x.fill(); const g = x.createLinearGradient(X, 0, X + PHYS.padW, 0); g.addColorStop(0, C.deep); g.addColorStop(1, C.main); x.fillStyle = g; rr(x, X, Y, PHYS.padW, p.h, 7); x.fill();
    x.fillStyle = '#ffffff'; x.fillRect(X, p.y - 4, PHYS.padW, 8); x.fillStyle = C.hi; x.beginPath(); x.arc(p.x, p.y, 9, 0, 7); x.fill(); x.fillStyle = C.deep; x.beginPath(); x.arc(p.x, p.y, 5, 0, 7); x.fill(); return; }
  if (kind === 'squash') { x.save(); x.translate(p.x, p.y); x.fillStyle = '#3a2a1a'; x.fillRect(-4, p.h / 2 - 6, 8, 26); x.strokeStyle = C.main; x.lineWidth = 5; x.beginPath(); x.ellipse(0, 0, 13, p.h / 2, 0, 0, 7); x.stroke();
    x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 1; for (let i = -10; i <= 10; i += 5) { x.beginPath(); x.moveTo(i, -p.h / 2 + 6); x.lineTo(i, p.h / 2 - 6); x.stroke(); } for (let j = -p.h / 2 + 8; j < p.h / 2; j += 8) { x.beginPath(); x.moveTo(-11, j); x.lineTo(11, j); x.stroke(); } x.restore(); return; }
  x.shadowColor = C.main; x.shadowBlur = 18; const g = x.createLinearGradient(X, 0, X + PHYS.padW, 0); g.addColorStop(0, C.deep); g.addColorStop(0.5, C.main); g.addColorStop(1, C.deep); x.fillStyle = g; rr(x, X, Y, PHYS.padW, p.h, 7); x.fill(); x.shadowBlur = 0;
  x.fillStyle = C.hi; x.globalAlpha = 0.6 + 0.3 * Math.sin(t * 6); rr(x, p.x - 2, Y + 8, 4, p.h - 16, 2); x.fill(); x.globalAlpha = 1;
}
function racket(x, p, C, t, swing) { x.save(); x.translate(p.x, p.y); x.rotate((p.side ? 1 : -1) * (0.5 - swing * 1.4)); x.fillStyle = 'rgba(0,0,0,.18)';
  x.fillStyle = '#2b2b38'; rr(x, -4, 18, 8, 34, 3); x.fill(); x.fillStyle = C.main; rr(x, -4.5, 38, 9, 14, 3); x.fill();
  x.strokeStyle = C.main; x.lineWidth = 5; x.beginPath(); x.ellipse(0, -8, 20, 27, 0, 0, 7); x.stroke(); x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1;
  for (let i = -15; i <= 15; i += 5) { const h = Math.sqrt(1 - (i / 20) ** 2) * 25; x.beginPath(); x.moveTo(i, -8 - h); x.lineTo(i, -8 + h); x.stroke(); } for (let j = -30; j <= 14; j += 5) { const w = Math.sqrt(Math.max(0, 1 - ((j + 8) / 27) ** 2)) * 18; x.beginPath(); x.moveTo(-w, j); x.lineTo(w, j); x.stroke(); }
  x.restore(); }
function ball(x, b, mode, t, trail) {
  if (mode === 'tennis') { const sh = Math.max(0.2, 1 - (PHYS.ground - b.y) / 300); x.fillStyle = 'rgba(0,0,0,' + 0.25 * sh + ')'; x.beginPath(); x.ellipse(b.x, PHYS.ground + 3, 11 * sh, 3.5 * sh, 0, 0, 7); x.fill(); }
  for (let i = 0; i < trail.length; i++) { const [tx, ty] = trail[i], a = (i + 1) / trail.length; x.globalAlpha = a * (mode === 'hockey' || mode === 'squash' ? 0.18 : 0.4); x.fillStyle = mode === 'tennis' ? '#fffbd0' : mode === 'hockey' ? '#6f7d90' : '#ffe38a'; x.beginPath(); x.arc(tx, ty, PHYS.ball * a, 0, 7); x.fill(); } x.globalAlpha = 1;
  if (mode === 'hockey') { x.fillStyle = '#16161c'; x.beginPath(); x.ellipse(b.x, b.y, PHYS.ball + 2, PHYS.ball, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.ellipse(b.x - 3, b.y - 3, 4, 2, -0.4, 0, 7); x.fill(); return; }
  const g = x.createRadialGradient(b.x - 3, b.y - 3, 1, b.x, b.y, PHYS.ball + 1);
  if (mode === 'tennis') { g.addColorStop(0, '#fbffb0'); g.addColorStop(1, '#c7e12a'); } else if (mode === 'squash') { g.addColorStop(0, '#555'); g.addColorStop(1, '#111'); } else { g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#ffe38a'); g.addColorStop(1, '#ff9f45'); x.shadowColor = '#ffcf6a'; x.shadowBlur = 20; }
  x.fillStyle = g; x.beginPath(); x.arc(b.x, b.y, PHYS.ball, 0, 7); x.fill(); x.shadowBlur = 0;
  if (mode === 'tennis') { x.strokeStyle = '#ffffff'; x.lineWidth = 1.4; x.beginPath(); x.arc(b.x - 7, b.y, 7, -0.9 + t * 8, 0.9 + t * 8); x.stroke(); }
  if (mode === 'squash') { x.fillStyle = '#ffd400'; x.beginPath(); x.arc(b.x, b.y, 2.4, 0, 7); x.fill(); x.fillStyle = '#ffd400'; x.beginPath(); x.arc(b.x + 3, b.y + 1, 1.6, 0, 7); x.fill(); }
}

export function paint(x, s, t, fx, trail, opt = {}) {
  const m = s.mode, bg = m === 'hockey' ? layer('rink', rink) : m === 'squash' ? layer('court', court) : m === 'tennis' ? layer('stadium', stadium) : layer('neon', neon);
  x.drawImage(bg, 0, 0, W, H);
  if (m === 'tennis') { for (const c of crowd) { const hop = opt.calm ? 0 : Math.max(0, Math.sin(t * 3 + c.p)) * (opt.cheer > 0 ? 6 : 1.5); x.fillStyle = c.c; x.beginPath(); x.arc(c.x, 170 + c.row * 26 - hop, 6, 0, 7); x.fill(); x.fillRect(c.x - 6, 176 + c.row * 26 - hop, 12, 10); }
    x.fillStyle = '#e8e8ee'; x.fillRect(PHYS.netX - 3, PHYS.netTop - 4, 6, PHYS.ground - PHYS.netTop + 4); x.fillStyle = 'rgba(30,30,40,.55)';
    for (let y = PHYS.netTop; y < PHYS.ground; y += 7) x.fillRect(PHYS.netX - 3, y, 6, 1.5); x.fillStyle = '#ffffff'; x.fillRect(PHYS.netX - 5, PHYS.netTop - 6, 10, 6);
    if (!opt.calm) { x.fillStyle = 'rgba(255,255,255,.75)'; for (let i = 0; i < 3; i++) { const cx = ((t * 12 + i * 300) % (W + 200)) - 100; x.beginPath(); x.arc(cx, 50 + i * 25, 18, 0, 7); x.arc(cx + 20, 44 + i * 25, 22, 0, 7); x.arc(cx + 44, 52 + i * 25, 16, 0, 7); x.fill(); } } }
  for (const p of fx) { if (p.ring) { const a = 1 - p.age / p.life; x.strokeStyle = p.c; x.globalAlpha = a; x.lineWidth = 3 * a; x.beginPath(); x.arc(p.x, p.y, 8 + p.age * 160, 0, 7); x.stroke(); continue; }
    x.globalAlpha = Math.max(0, 1 - p.age / p.life); x.fillStyle = p.c; x.beginPath(); x.arc(p.x, p.y, p.r, 0, 7); x.fill(); } x.globalAlpha = 1;
  const kind = m === 'hockey' ? 'hockey' : m === 'squash' ? 'squash' : 'neon';
  if (m === 'tennis') s.pads.forEach((p) => racket(x, p, TEAM[p.side], t, p.swing || 0)); else s.pads.forEach((p) => { if (m === 'squash' && p.side !== s.turn) x.globalAlpha = 0.55; paddle(x, p, TEAM[p.side], t, kind); x.globalAlpha = 1; });
  if (s.ball.live) ball(x, s.ball, m, t, trail);
  const dark = m === 'hockey' || m === 'tennis' || m === 'squash';
  x.font = '800 64px system-ui'; x.textAlign = 'center'; x.fillStyle = dark ? 'rgba(20,24,60,.55)' : 'rgba(255,255,255,.85)'; if (!dark) { x.shadowColor = '#a58bff'; x.shadowBlur = 20; }
  x.fillText(String(s.score[0]), W / 2 - 80, m === 'tennis' ? 120 : 76); x.fillText(String(s.score[1]), W / 2 + 80, m === 'tennis' ? 120 : 76); x.shadowBlur = 0;
  if (opt.banner && opt.banner.t > 0) { x.globalAlpha = Math.min(1, opt.banner.t * 2); x.font = '800 30px system-ui'; x.fillStyle = dark ? '#1b1d4a' : '#ffffff'; x.fillText(opt.banner.text, W / 2, H / 2 + 10); x.globalAlpha = 1; }
}

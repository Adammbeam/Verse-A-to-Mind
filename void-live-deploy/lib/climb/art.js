// Verse Climb's drawn stages: a sunny treehouse, a layered jungle and a paper-screen dojo, with an animated explorer and critters. Pure canvas.
import { W, H, yOn } from './engine.js';
const C = (x, c, cx, cy, r) => { x.fillStyle = c; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
const E = (x, c, cx, cy, rx, ry, a = 0) => { x.fillStyle = c; x.beginPath(); x.ellipse(cx, cy, rx, ry, a, 0, 7); x.fill(); };
const eyes = (x, cx, cy, d = 4, look = 1) => { C(x, '#fff', cx - d, cy, 2.6); C(x, '#fff', cx + d, cy, 2.6); C(x, '#222', cx - d + look, cy, 1.4); C(x, '#222', cx + d + look, cy, 1.4); };
function sky(x, top, bot) { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, top); g.addColorStop(1, bot); x.fillStyle = g; x.fillRect(0, 0, W, H); }
function tower(x, s, t) { sky(x, '#8fd8ff', '#e9fbff'); C(x, '#fff3b0', 400, 70, 34);
  for (let i = 0; i < 4; i++) { const cx = (i * 150 + t * 8) % (W + 120) - 60; E(x, '#ffffffcc', cx, 120 + i * 90, 40, 14); }
  E(x, '#7a5233', W / 2, H, 70, H * 0.95); x.fillStyle = '#5b3a24'; x.fillRect(W / 2 - 8, 60, 16, H); // the great trunk
  for (const p of s.plats) { x.strokeStyle = '#6b4226'; x.lineWidth = 12; x.lineCap = 'round'; x.beginPath(); x.moveTo(p.x1, p.y1 + 6); x.lineTo(p.x2, p.y2 + 6); x.stroke(); x.strokeStyle = '#a8703f'; x.lineWidth = 5; x.beginPath(); x.moveTo(p.x1, p.y1 + 3); x.lineTo(p.x2, p.y2 + 3); x.stroke();
    for (let xx = p.x1 + 20; xx < p.x2; xx += 46) { const yy = yOn(p, xx); E(x, '#3fb24f', xx, yy + 12, 12, 6); E(x, '#6fd36b', xx + 6, yy + 10, 7, 4); } }
  for (const l of s.ladders) { x.strokeStyle = l.broken ? '#c9a06b88' : '#e0b070'; x.lineWidth = 3; for (const d of [-7, 7]) { x.beginPath(); x.moveTo(l.x + d, l.top); x.lineTo(l.x + d, l.bot); x.stroke(); }
    for (let y = l.top + 8; y < l.bot; y += 12) { if (l.broken && y > (l.top + l.bot) / 2 - 8 && y < (l.top + l.bot) / 2 + 8) continue; x.beginPath(); x.moveTo(l.x - 7, y); x.lineTo(l.x + 7, y); x.stroke(); } }
  // the grumpy raccoon who rolls the logs, and the kitten waiting at the top
  const rx = 180, ry = 84, toss = (s.spawn < 0.3) ? 1 : 0; E(x, '#8a8a99', rx, ry - 18, 16, 14); E(x, '#8a8a99', rx, ry - 36, 13, 11); x.fillStyle = '#333'; x.fillRect(rx - 11, ry - 39, 22, 6); eyes(x, rx, ry - 37, 5, -1);
  x.strokeStyle = '#8a8a99'; x.lineWidth = 5; x.beginPath(); x.moveTo(rx - 12, ry - 22); x.lineTo(rx - 22 - toss * 6, ry - 30 - toss * 10); x.stroke(); for (let i = 0; i < 4; i++) E(x, i % 2 ? '#333' : '#8a8a99', rx + 18 + i * 5, ry - 10 - i * 3, 4, 5);
  const fr = s.items.find((i) => i.kind === 'friend'); if (fr) { const b = Math.sin(t * 4) * 2; E(x, '#ffb36b', fr.x, fr.y - 12 + b, 10, 9); C(x, '#ffb36b', fr.x, fr.y - 26 + b, 9); x.fillStyle = '#ffb36b'; x.beginPath(); x.moveTo(fr.x - 8, fr.y - 31 + b); x.lineTo(fr.x - 4, fr.y - 40 + b); x.lineTo(fr.x - 1, fr.y - 32 + b); x.moveTo(fr.x + 8, fr.y - 31 + b); x.lineTo(fr.x + 4, fr.y - 40 + b); x.lineTo(fr.x + 1, fr.y - 32 + b); x.fill(); eyes(x, fr.x, fr.y - 27 + b, 4, 0);
    x.fillStyle = '#ff6a8a'; x.font = '16px system-ui'; x.textAlign = 'center'; x.fillText('♥', fr.x + 16, fr.y - 40 + Math.sin(t * 3) * 4); }
  for (const it of s.items) if (it.kind === 'mallet' && !it.got) { const y = it.y + Math.sin(t * 3) * 3; x.fillStyle = '#a8703f'; x.fillRect(it.x - 2, y, 4, 20); x.fillStyle = '#ff6a3d'; x.fillRect(it.x - 10, y - 6, 20, 10); C(x, '#fff8', it.x + 6, y - 3, 2); }
  for (const f of s.foes) { x.save(); x.translate(f.x, f.y - f.r); x.rotate(f.spin * (f.vx || 1)); E(x, '#a8703f', 0, 0, f.r, f.r); x.strokeStyle = '#6b4226'; x.lineWidth = 2; for (const r of [f.r * 0.6, f.r * 0.3]) { x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); } x.beginPath(); x.moveTo(0, 0); x.lineTo(f.r, 0); x.stroke(); x.restore(); } }
function jungle(x, s, t) { sky(x, '#2f8f5a', '#bff0a8'); for (const [y, c, sp] of [[300, '#3a9b5c', 0.2], [380, '#2f7f4a', 0.4], [460, '#256b3d', 0.7]]) { x.fillStyle = c; x.beginPath(); x.moveTo(0, H);
    for (let xx = 0; xx <= W; xx += 20) x.lineTo(xx, y + Math.sin((xx + s.room * 97) * 0.03 * sp + 1) * 26); x.lineTo(W, H); x.fill(); }
  for (let i = 0; i < 5; i++) { const tx = (i * 113 + s.room * 37) % W; x.fillStyle = '#5b3a24'; x.fillRect(tx - 6, 200, 12, 340); E(x, '#3fb24f', tx, 200, 40, 26); E(x, '#6fd36b', tx - 10, 192, 20, 12); }
  for (let i = 0; i < 6; i++) { const vx = (i * 83 + s.room * 51) % W, len = 80 + (i * 37) % 120; x.strokeStyle = '#2f7f3a'; x.lineWidth = 2; x.beginPath(); x.moveTo(vx, 0); x.quadraticCurveTo(vx + Math.sin(t + i) * 8, len / 2, vx, len); x.stroke(); E(x, '#6fd36b', vx, len, 5, 3); }
  for (let i = 0; i < 8; i++) { const fx2 = (i * 61 + s.room * 29) % W; for (let k = -2; k <= 2; k++) E(x, i % 2 ? '#3fb24f' : '#2f9b45', fx2 + k * 5, 532, 4, 14, k * 0.35); }
  for (const p of s.plats) { if (p.croc) continue; x.fillStyle = '#8a5a3b'; x.fillRect(p.x1, p.y1, p.x2 - p.x1, H - p.y1); x.fillStyle = '#4fc35a'; x.fillRect(p.x1, p.y1 - 4, p.x2 - p.x1, 8); }
  if (s.roomKind === 'pit') { x.fillStyle = '#1b2e1f'; x.fillRect(160, 548, 160, H - 548); }
  if (s.roomKind === 'pond') { const g = x.createLinearGradient(0, 540, 0, H); g.addColorStop(0, '#3fb8e0'); g.addColorStop(1, '#1e6f9a'); x.fillStyle = g; x.fillRect(160, 544, 160, H - 544); x.strokeStyle = '#ffffff66'; x.lineWidth = 2; for (let i = 0; i < 4; i++) { const xx = 170 + ((i * 40 + t * 20) % 140); x.beginPath(); x.moveTo(xx, 556 + i * 14); x.lineTo(xx + 14, 556 + i * 14); x.stroke(); } }
  if (s.vine) { const v = s.vine, ex = v.px + Math.sin(v.ang) * v.len, ey = v.py + Math.cos(v.ang) * v.len; x.strokeStyle = '#3f8f2f'; x.lineWidth = 4; x.beginPath(); x.moveTo(v.px, v.py - 200); x.lineTo(v.px, v.py); x.quadraticCurveTo((v.px + ex) / 2 + 6, (v.py + ey) / 2, ex, ey); x.stroke(); for (let i = 1; i < 5; i++) E(x, '#6fd36b', v.px + (ex - v.px) * i / 5 + 5, v.py + (ey - v.py) * i / 5, 5, 3, 0.6); }
  for (const f of s.foes) { if (f.kind === 'croc') { const o = f.open ? 1 : 0; E(x, '#3f9b4a', f.x, f.y + 4, 20, 7); x.fillStyle = '#3f9b4a'; x.beginPath(); x.moveTo(f.x - 20, f.y + 2); x.lineTo(f.x + 22, f.y - 2 - o * 14); x.lineTo(f.x + 22, f.y + 2); x.fill(); if (o) { x.fillStyle = '#ff8fa0'; x.beginPath(); x.moveTo(f.x - 8, f.y + 1); x.lineTo(f.x + 20, f.y - 12); x.lineTo(f.x + 20, f.y + 1); x.fill(); } eyes(x, f.x - 10, f.y - 4, 3, 1); }
    if (f.kind === 'log') { x.save(); x.translate(f.x, f.y - 14); x.rotate(-t * 6); E(x, '#a8703f', 0, 0, 14, 14); x.strokeStyle = '#6b4226'; x.lineWidth = 2; x.beginPath(); x.arc(0, 0, 8, 0, 7); x.stroke(); x.beginPath(); x.moveTo(0, 0); x.lineTo(14, 0); x.stroke(); x.restore(); }
    if (f.kind === 'snake') { x.strokeStyle = '#ffd35a'; x.lineWidth = 7; x.lineCap = 'round'; x.beginPath(); for (let i = 0; i <= 6; i++) x.lineTo(f.x - 16 + i * 5, f.y - 4 - Math.abs(Math.sin(t * 5 + i)) * 4 - (i > 4 ? (i - 4) * 6 : 0)); x.stroke(); eyes(x, f.x + 14, f.y - 18, 2.5, 1); } }
  for (const it of s.items) if (!it.got) { const y = it.y + Math.sin(t * 3) * 3, c = { ring: '#ffd35a', gold: '#ffb02e', gem: '#7fe0ff' }[it.kind]; if (it.kind === 'ring') { x.strokeStyle = c; x.lineWidth = 4; x.beginPath(); x.arc(it.x, y, 8, 0, 7); x.stroke(); C(x, '#ff6a8a', it.x, y - 9, 4); } else if (it.kind === 'gold') { x.fillStyle = c; x.fillRect(it.x - 12, y - 6, 24, 12); } else { x.fillStyle = c; x.beginPath(); x.moveTo(it.x, y - 12); x.lineTo(it.x + 10, y); x.lineTo(it.x, y + 10); x.lineTo(it.x - 10, y); x.fill(); }
    x.globalAlpha = 0.5 + 0.5 * Math.sin(t * 6); C(x, '#fff', it.x + 9, y - 9, 2); x.globalAlpha = 1; } }
function critter(x, f, t, s) { const b = Math.abs(Math.sin(t * 9 + f.x)) * 3, d = f.dir || 1, hit = f.hit > 0;
  if (f.kind === 'cone') { x.save(); x.translate(f.x, f.y); x.rotate(t * 10); E(x, '#a8703f', 0, 0, 7, 9); x.restore(); return; }
  const big = f.kind === 'panda' ? 2 : 1.35, body = f.kind === 'panda' ? '#fff' : f.kind === 'thrower' ? '#c98a4f' : '#ffd1e8';
  x.save(); x.translate(f.x, f.y); x.scale(d * big, big); if (hit) x.globalAlpha = 0.6;
  E(x, '#00000022', 0, 0, 16, 4); x.fillStyle = '#333'; x.fillRect(-8, -14 + b * 0, 5, 14 - b); x.fillRect(3, -14, 5, 14 + 0 * b); E(x, f.kind === 'panda' ? '#222' : '#fff', 0, -26, 13, 14); x.fillStyle = '#ff6a3d'; x.fillRect(-13, -24, 26, 4);
  C(x, body, 0, -46, 12); if (f.kind === 'panda') { C(x, '#222', -10, -56, 5); C(x, '#222', 10, -56, 5); E(x, '#222', -5, -47, 4, 5); E(x, '#222', 5, -47, 4, 5); } else if (f.kind === 'thrower') { E(x, body, 14, -36, 6, 12, 0.5); } else { E(x, body, -5, -64, 3, 10); E(x, body, 5, -64, 3, 10); }
  eyes(x, 1, -47, 4, 1); E(x, body, 10, -30, 6, 4); x.restore(); x.globalAlpha = 1;
  if (f.kind === 'panda') { x.fillStyle = '#ff6a8a'; x.fillRect(f.x - 24, f.y - 140, 48 * f.hp / 8, 5); } }
function dojo(x, s, t) { sky(x, '#ffe9c9', '#f3c98f'); x.fillStyle = '#c98a4f'; x.fillRect(0, 540, W, H - 540); x.fillStyle = '#b07a3f'; for (let i = 0; i < W; i += 60) x.fillRect(i, 540, 2, H - 540);
  for (let i = 0; i < 4; i++) { const px = 20 + i * 118; x.fillStyle = '#fff8ec'; x.fillRect(px, 230, 100, 260); x.strokeStyle = '#8a5a3b'; x.lineWidth = 3; x.strokeRect(px, 230, 100, 260); x.beginPath(); x.moveTo(px + 50, 230); x.lineTo(px + 50, 490); x.moveTo(px, 360); x.lineTo(px + 100, 360); x.stroke(); }
  for (let i = 0; i < 3; i++) { const lx = 90 + i * 150, sw = Math.sin(t * 1.5 + i) * 4; x.strokeStyle = '#5b3a24'; x.lineWidth = 2; x.beginPath(); x.moveTo(lx, 120); x.lineTo(lx + sw, 160); x.stroke(); E(x, '#ff6a3d', lx + sw, 180, 18, 22); x.fillStyle = '#ffd35a55'; x.beginPath(); x.arc(lx + sw, 180, 34, 0, 7); x.fill(); }
  x.fillStyle = '#5b3a24'; x.font = '800 15px system-ui'; x.textAlign = 'center'; x.fillText(s.foes.some((f) => f.kind === 'panda') ? 'Big Panda!' : 'Sparring ' + s.beaten + ' / 16', W / 2, 214);
  for (const f of s.foes) critter(x, f, t, s); }
function hero(x, s, t) { const me = s.me; if (!me.alive || (me.safe > 0 && Math.floor(t * 12) % 2)) return; const walk = me.on && Math.abs(me.vx) > 1 ? Math.sin(t * 16) : 0, cl = !!me.climb;
  x.save(); x.translate(me.x, me.y); x.scale(1.35 * (cl ? 1 : me.face), 1.35 * (me.duck ? 0.7 : 1)); if (me.duck) x.translate(0, 8);
  E(x, '#00000022', 0, 0, 12, 3); x.strokeStyle = '#2b5fb8'; x.lineWidth = 5; x.lineCap = 'round';
  x.beginPath(); x.moveTo(-3, -14); x.lineTo(-3 - walk * 6, 0 - (cl ? Math.max(0, Math.sin(t * 10)) * 6 : 0)); x.moveTo(3, -14); x.lineTo(3 + walk * 6, 0 - (cl ? Math.max(0, -Math.sin(t * 10)) * 6 : 0)); x.stroke();
  x.fillStyle = '#2b5fb8'; x.fillRect(-8, -28, 16, 16); x.fillStyle = '#ff6a3d'; x.fillRect(-8, -34, 16, 8);
  const pun = me.punch > 0 ? Math.sin((0.28 - me.punch) / 0.28 * Math.PI) : 0; x.strokeStyle = '#ffcf9e'; x.beginPath(); x.moveTo(5, -30); x.lineTo(cl ? 8 : 8 + pun * 16, cl ? -44 + Math.sin(t * 10) * 4 : -26 - walk * 3); x.moveTo(-5, -30); x.lineTo(cl ? -8 : -8, cl ? -44 - Math.sin(t * 10) * 4 : -24 + walk * 3); x.stroke();
  if (pun > 0.3) C(x, '#fff', 8 + pun * 16 + 3, -26, 5);
  C(x, '#ffcf9e', 0, -42, 9); x.fillStyle = '#e8453c'; x.beginPath(); x.arc(0, -45, 9, Math.PI, 0); x.fill(); x.fillRect(0, -47, 13, 3); eyes(x, 2, -42, 3.5, 1); E(x, '#ff9fb0aa', 7, -38, 2.5, 1.5);
  if (me.hammer > 0) { const sw = Math.sin(t * 14); x.save(); x.translate(4, -34); x.rotate(-1.2 + sw * 1.1); x.fillStyle = '#a8703f'; x.fillRect(-2, -26, 4, 26); x.fillStyle = '#ff6a3d'; x.fillRect(-10, -34, 20, 10); x.restore(); }
  x.restore(); }
export function paint(x, s, t, fx, calm) { const tt = calm ? 0 : t;
  if (s.stage === 'tower') tower(x, s, tt); else if (s.stage === 'jungle') jungle(x, s, tt); else dojo(x, s, tt);
  hero(x, s, tt);
  for (const p of fx) { const k = 1 - p.age / p.life; x.globalAlpha = Math.max(0, k); if (p.text) { x.fillStyle = '#fff'; x.strokeStyle = '#0006'; x.lineWidth = 3; x.font = '800 17px system-ui'; x.textAlign = 'center'; x.strokeText(p.text, p.x, p.y); x.fillText(p.text, p.x, p.y); } else C(x, p.c, p.x, p.y, p.r * (0.5 + k * 0.6)); } x.globalAlpha = 1;
  x.fillStyle = '#0006'; x.fillRect(0, 0, W, 30); x.fillStyle = '#fff'; x.font = '800 15px system-ui'; x.textAlign = 'left'; x.fillText(String(s.score).padStart(6, '0'), 10, 21);
  x.textAlign = 'center'; x.fillText(s.stage === 'tower' ? 'Treehouse' : s.stage === 'jungle' ? 'Jungle · room ' + (s.room + 1) + '/8 · ' + Math.ceil(s.clock) + 's' : 'Dojo · ' + '♥'.repeat(Math.max(0, s.hearts)), W / 2, 21);
  x.textAlign = 'right'; x.fillText('Lives ' + s.lives, W - 10, 21); }

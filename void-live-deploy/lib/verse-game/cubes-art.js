// Verse Cubes world art, used only by the Verse combination game (the standalone Verse Cubes keeps lib/cubes/art.js).
// Pyramid: a night sky with an aurora and a ringed moon over floating crystal isles; the cubes become glowing crystal blocks with lit edges,
// and the explorer is a little star-fox with a scarf. Claim: the fenced-off meadow glows under a starlit sky, fences shine like light ribbons,
// and the sides show a moonlit meadow with fireflies. Same engine positions, so every cube, foe and fence is drawn where the rules put it.
import { N, DX, pos, HOP } from '../cubes/pyramid.js';
import { GW, GH, CELL, OY } from '../cubes/claim.js';
const W = 480, H = 640, TOPS = ['#8fd8ff', '#ffe27a', '#ff8ad8'], SIDE_L = ['#2f6fa8', '#b8902a', '#b04a8a'], SIDE_R = ['#1f4a78', '#8a6818', '#7a2a60'];
const R = (i) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const eyes = (x, dx, y, r, look = 0) => { for (const s of [-1, 1]) { x.fillStyle = '#fff'; x.beginPath(); x.arc(s * dx, y, r, 0, 7); x.fill(); x.fillStyle = '#1b1240'; x.beginPath(); x.arc(s * dx + look, y + 0.8, r * 0.55, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(s * dx + look + 0.8, y, r * 0.2, 0, 7); x.fill(); } };
const glow = (x, cx, cy, r, c) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
const text = (x, s, a, b, size = 20, col = '#fff') => { x.font = '700 ' + size + 'px system-ui, sans-serif'; x.textAlign = 'center'; x.lineWidth = 4; x.strokeStyle = 'rgba(0,0,0,.5)'; x.strokeText(s, a, b); x.fillStyle = col; x.fillText(s, a, b); };
const diamond = (x, cx, cy, hw, hh) => { x.beginPath(); x.moveTo(cx, cy - hh); x.lineTo(cx + hw, cy); x.lineTo(cx, cy + hh); x.lineTo(cx - hw, cy); x.closePath(); };

function crystal(x, cx, cy, lvl, t, painted) { const hw = DX / 2, hh = 17, hs = 30;
  x.fillStyle = SIDE_L[lvl]; x.beginPath(); x.moveTo(cx - hw, cy); x.lineTo(cx, cy + hh); x.lineTo(cx, cy + hh + hs); x.lineTo(cx - hw, cy + hs); x.fill();
  x.fillStyle = SIDE_R[lvl]; x.beginPath(); x.moveTo(cx + hw, cy); x.lineTo(cx, cy + hh); x.lineTo(cx, cy + hh + hs); x.lineTo(cx + hw, cy + hs); x.fill();
  x.strokeStyle = 'rgba(200,240,255,.35)'; x.lineWidth = 1; x.beginPath(); x.moveTo(cx - hw + 6, cy + 5); x.lineTo(cx - hw + 6, cy + hs + 3); x.stroke();
  const g = x.createLinearGradient(cx - hw, cy - hh, cx + hw, cy + hh); g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, TOPS[lvl]); g.addColorStop(1, SIDE_L[lvl]); x.fillStyle = g; diamond(x, cx, cy, hw, hh); x.fill();
  // inner facet and a glint that travels across painted cubes
  x.strokeStyle = 'rgba(255,255,255,.45)'; x.lineWidth = 1; diamond(x, cx, cy, hw * 0.55, hh * 0.55); x.stroke();
  x.strokeStyle = lvl ? 'rgba(255,255,255,.95)' : 'rgba(200,230,255,.55)'; x.lineWidth = lvl ? 2 : 1.4; diamond(x, cx, cy, hw, hh); x.stroke();
  x.beginPath(); x.moveTo(cx, cy + hh); x.lineTo(cx, cy + hh + hs); x.stroke();
  if (lvl) { const k = ((t * 0.6 + cx * 0.003 + cy * 0.002) % 1); x.globalAlpha = 0.7 * Math.sin(k * Math.PI); x.fillStyle = '#fff'; x.beginPath(); x.arc(cx - hw * 0.4 + k * hw * 0.8, cy - hh * 0.3, 2.2, 0, 7); x.fill(); x.globalAlpha = 1; } }

function starFox(x, a, t) { let p = pos(a.r, a.c), up = 0;
  if (a.to) { const q = pos(a.to.r, a.to.c), k = a.p; p = { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k }; up = Math.sin(k * Math.PI) * 26; }
  const fall = a.fall || 0; x.save(); x.translate(p.x, p.y - 8 - up + (fall ? fall * fall * 70 : 0)); if (fall) x.globalAlpha = Math.max(0, 1 - fall * 0.5);
  x.fillStyle = 'rgba(0,0,0,.3)'; x.beginPath(); x.ellipse(0, 8 + up, 11 - up / 5, 5, 0, 0, 7); x.fill();
  const look = a.face && a.face.includes('r') ? 1 : -1;
  // tail
  x.fillStyle = '#ff9a4a'; x.beginPath(); x.moveTo(-look * 10, 4); x.quadraticCurveTo(-look * 26, 2 + Math.sin(t * 6) * 3, -look * 24, -12); x.quadraticCurveTo(-look * 18, -6, -look * 10, -2); x.fill();
  x.fillStyle = '#fff2dc'; x.beginPath(); x.arc(-look * 23, -11, 3.5, 0, 7); x.fill();
  const bg = x.createRadialGradient(-4, -10, 2, 0, -4, 17); bg.addColorStop(0, '#ffc48a'); bg.addColorStop(1, '#f0782a'); x.fillStyle = bg; x.beginPath(); x.arc(0, -4, 15, 0, 7); x.fill();
  x.fillStyle = '#fff2dc'; x.beginPath(); x.ellipse(0, 1, 9, 7, 0, 0, 7); x.fill();
  for (const s of [-1, 1]) { x.fillStyle = '#f0782a'; x.beginPath(); x.moveTo(s * 6, -15); x.lineTo(s * 13, -28); x.lineTo(s * 14, -11); x.fill(); x.fillStyle = '#ffd0e0'; x.beginPath(); x.moveTo(s * 8, -16); x.lineTo(s * 12, -24); x.lineTo(s * 12.5, -14); x.fill(); }
  // scarf
  x.fillStyle = '#4fd8ff'; x.beginPath(); x.ellipse(0, 7, 12, 3.5, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(-look * 8, 7); x.quadraticCurveTo(-look * 16, 10 + Math.sin(t * 8) * 2, -look * 20, 16); x.lineTo(-look * 15, 16); x.quadraticCurveTo(-look * 12, 11, -look * 6, 9); x.fill();
  eyes(x, 5.5, -6, 4.6, look); x.fillStyle = '#5a2a10'; x.beginPath(); x.arc(look * 1.5, 1, 2, 0, 7); x.fill();
  x.fillStyle = '#d8641d'; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(s * 7, 11, 5, 3.4, 0, 0, 7); x.fill(); }
  x.restore(); }

function foe(x, a, t) { let p = pos(a.r, a.c), up = 0;
  if (a.to) { const q = pos(a.to.r, a.to.c), k = a.p; p = { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k }; up = Math.sin(k * Math.PI) * 26; }
  const fall = a.fall || 0; x.save(); x.translate(p.x, p.y - 8 - up + (fall ? fall * fall * 70 : 0)); if (fall) x.globalAlpha = Math.max(0, 1 - fall * 0.5);
  x.fillStyle = 'rgba(0,0,0,.3)'; x.beginPath(); x.ellipse(0, 8 + up, 11 - up / 5, 5, 0, 0, 7); x.fill(); const kind = a.kind;
  if (kind === 'ball') { glow(x, 0, -4, 24, 'rgba(255,80,110,.45)'); const g = x.createRadialGradient(-4, -9, 2, 0, -4, 14); g.addColorStop(0, '#ffd0d0'); g.addColorStop(0.4, '#ff4a5a'); g.addColorStop(1, '#7a0f24'); x.fillStyle = g; x.beginPath(); x.arc(0, -4, 13, 0, 7); x.fill(); eyes(x, 4.5, -6, 3.4); x.strokeStyle = '#4a0a18'; x.lineWidth = 1.5; x.beginPath(); x.arc(0, 1, 4, 0.2, 2.9); x.stroke(); }
  else if (kind === 'spring') { const b = a.to ? 0 : Math.abs(Math.sin(t * 6)) * 3; glow(x, 0, -6, 22, 'rgba(120,255,140,.4)'); x.fillStyle = '#5fe06a'; x.beginPath(); x.ellipse(0, -5 - b, 13, 14 + b / 2, 0, 0, 7); x.fill(); x.strokeStyle = '#1f6a2a'; x.lineWidth = 2; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(-6 + i * 5, 6); x.lineTo(-4 + i * 5, 10); x.lineTo(-6 + i * 5, 13); x.stroke(); } eyes(x, 4.5, -7 - b, 3.4); }
  else if (kind === 'puff') { x.fillStyle = '#8fd8ff'; x.beginPath(); x.arc(0, -6, 15, 0, 7); x.fill(); x.fillStyle = '#d8f4ff'; for (const [a1, b1, r1] of [[-12, -12, 7], [11, -13, 7], [0, -20, 7]]) { x.beginPath(); x.arc(a1, b1, r1, 0, 7); x.fill(); } eyes(x, 5, -7, 3.6); }
  else if (kind === 'slush') { glow(x, 0, -6, 22, 'rgba(120,255,230,.4)'); x.fillStyle = '#7fe8d0'; x.beginPath(); x.moveTo(-13, 6); x.quadraticCurveTo(-14, -16, 0, -18); x.quadraticCurveTo(14, -16, 13, 6); x.closePath(); x.fill(); eyes(x, 4.5, -4, 3.4); }
  else if (a.snake) { x.strokeStyle = '#8f46d8'; x.lineWidth = 11; x.lineCap = 'round'; x.beginPath(); x.moveTo(0, 8); x.bezierCurveTo(-14, 4, 14, -2, 0, -8); x.stroke(); glow(x, 0, -14, 20, 'rgba(200,140,255,.5)'); x.fillStyle = '#c89aff'; x.beginPath(); x.arc(0, -14, 11, 0, 7); x.fill(); eyes(x, 4.2, -16, 3.6); }
  else { x.fillStyle = '#c89aff'; x.beginPath(); x.ellipse(0, -5, 10, 13, 0, 0, 7); x.fill(); }
  x.restore(); }

function nightSky(x, t, calm, L, RW) { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#05081f'); g.addColorStop(0.5, '#1a1a52'); g.addColorStop(1, '#3a2a6a'); x.fillStyle = g; x.fillRect(L, 0, RW, H);
  for (let i = 0; i < 70 + Math.round(RW / 6); i++) { const a = L + R(i) * RW, b = R(i + 90) * 420, tw = calm ? 1 : 0.4 + 0.6 * Math.abs(Math.sin(t * 1.6 + i)); x.globalAlpha = tw; x.fillStyle = '#eef4ff'; x.beginPath(); x.arc(a, b, 0.6 + R(i + 5) * 1.3, 0, 7); x.fill(); } x.globalAlpha = 1;
  // aurora ribbons
  for (let k = 0; k < 3; k++) { x.save(); x.globalAlpha = 0.22; const ag = x.createLinearGradient(0, 40 + k * 30, 0, 230 + k * 30); ag.addColorStop(0, ['rgba(80,255,200,1)', 'rgba(140,120,255,1)', 'rgba(255,120,220,1)'][k]); ag.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = ag;
    x.beginPath(); x.moveTo(L, 120 + k * 26); for (let a = L; a <= L + RW; a += 20) x.lineTo(a, 110 + k * 26 + Math.sin(a * 0.012 + t * 0.5 + k) * 34); for (let a = L + RW; a >= L; a -= 20) x.lineTo(a, 190 + k * 26 + Math.sin(a * 0.012 + t * 0.5 + k + 1) * 34); x.closePath(); x.fill(); x.restore(); }
  // ringed moon
  glow(x, 400, 380, 90, 'rgba(180,210,255,.35)'); x.save(); x.translate(400, 380); x.rotate(-0.4); x.strokeStyle = 'rgba(220,230,255,.7)'; x.lineWidth = 5; x.beginPath(); x.ellipse(0, 0, 62, 16, 0, 0, Math.PI); x.stroke();
  const mg = x.createRadialGradient(-10, -12, 4, 0, 0, 40); mg.addColorStop(0, '#ffffff'); mg.addColorStop(1, '#b8c8f0'); x.fillStyle = mg; x.beginPath(); x.arc(0, 0, 38, 0, 7); x.fill(); x.fillStyle = 'rgba(120,140,200,.35)'; for (const [a, b, r] of [[-10, 8, 6], [12, -6, 4], [6, 16, 3]]) { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); }
  x.strokeStyle = 'rgba(240,245,255,.9)'; x.lineWidth = 5; x.beginPath(); x.ellipse(0, 0, 62, 16, 0, Math.PI, Math.PI * 2); x.stroke(); x.restore();
  // far crystal mountains
  x.fillStyle = '#1a1440'; x.beginPath(); x.moveTo(L, H); x.lineTo(L, 520); for (let a = L; a <= L + RW + 40; a += 60) { x.lineTo(a + 30, 470 + Math.sin(a * 0.03) * 25); x.lineTo(a + 60, 525); } x.lineTo(L + RW, H); x.fill();
  x.fillStyle = '#120e30'; x.beginPath(); x.moveTo(L, H); x.lineTo(L, 580); x.quadraticCurveTo(240, 540, L + RW, 575); x.lineTo(L + RW, H); x.fill(); }

function isles(x, t, calm, L, RW) { const tt = calm ? 0 : t, narrow = L + 70 > 50 && L + RW - 70 < W - 50; for (const cx of narrow ? [34, W - 34] : [L + 70, L + RW - 70]) { if (!narrow && cx > 50 && cx < W - 50) continue; const cy = (narrow ? 292 : 300) + Math.sin(tt * 0.8 + cx) * 8; x.save(); if (narrow) { x.translate(cx, cy); x.scale(0.52, 0.52); x.translate(-cx, -cy); x.globalAlpha = 0.92; }
  x.fillStyle = 'rgba(0,0,0,.3)'; x.beginPath(); x.ellipse(cx, cy + 70, 60, 10, 0, 0, 7); x.fill();
  x.fillStyle = '#3a2a70'; x.beginPath(); x.moveTo(cx - 58, cy + 8); x.lineTo(cx - 20, cy + 62); x.lineTo(cx + 10, cy + 40); x.lineTo(cx + 30, cy + 70); x.lineTo(cx + 58, cy + 8); x.fill();
  x.fillStyle = '#3fae8a'; x.beginPath(); x.ellipse(cx, cy + 6, 62, 14, 0, 0, 7); x.fill();
  for (const [dx, h, c] of [[-20, 40, '#7fe0ff'], [4, 60, '#ff9ae0'], [24, 32, '#ffe27a']]) { glow(x, cx + dx, cy - h / 2, h * 0.8, 'rgba(180,220,255,.25)'); x.fillStyle = c; x.beginPath(); x.moveTo(cx + dx - 9, cy + 2); x.lineTo(cx + dx, cy - h); x.lineTo(cx + dx + 9, cy + 2); x.fill(); x.fillStyle = 'rgba(255,255,255,.5)'; x.beginPath(); x.moveTo(cx + dx - 3, cy); x.lineTo(cx + dx, cy - h); x.lineTo(cx + dx + 1, cy); x.fill(); } x.restore(); } }

function foxHere(x, t) { x.save(); x.translate(0, 8);
  x.fillStyle = '#ff9a4a'; x.beginPath(); x.moveTo(-9, 4); x.quadraticCurveTo(-24, 2 + Math.sin(t * 6) * 3, -22, -12); x.quadraticCurveTo(-17, -6, -9, -2); x.fill();
  const bg = x.createRadialGradient(-4, -10, 2, 0, -4, 17); bg.addColorStop(0, '#ffc48a'); bg.addColorStop(1, '#f0782a'); x.fillStyle = bg; x.beginPath(); x.arc(0, -4, 14, 0, 7); x.fill();
  x.fillStyle = '#fff2dc'; x.beginPath(); x.ellipse(0, 1, 8, 6, 0, 0, 7); x.fill();
  for (const s of [-1, 1]) { x.fillStyle = '#f0782a'; x.beginPath(); x.moveTo(s * 6, -14); x.lineTo(s * 12, -26); x.lineTo(s * 13, -10); x.fill(); }
  x.fillStyle = '#4fd8ff'; x.beginPath(); x.ellipse(0, 7, 11, 3, 0, 0, 7); x.fill(); eyes(x, 5, -6, 4.2, 0); x.fillStyle = '#5a2a10'; x.beginPath(); x.arc(0, 1, 2, 0, 7); x.fill(); x.restore(); }
const pyrScale = (vw) => (vw > W ? 1.34 : 1.12);
const pyrTop = (vw) => 628 - 215 * pyrScale(vw);
function pyramid(x, s, t, calm, vw) { const OX = (vw - W) / 2, L = -OX; nightSky(x, t, calm, L, vw); isles(x, t, calm, L, vw);
  const S = pyrScale(vw); x.save(); x.translate(240, pyrTop(vw)); x.scale(S, S); x.translate(-240, -318);
  // glow under the pyramid
  glow(x, 240, 330, 260, 'rgba(120,160,255,.18)');
  for (const d of s.discs) { const p = pos(d.r, d.side === 'l' ? 0 : d.r), dx = d.side === 'l' ? -DX * 0.85 : DX * 0.85; if (d.used && !(s.hero.ride > 0 && s.hero.disc === d)) continue; let X = p.x + dx, Y = p.y + 4; if (s.hero.ride > 0 && s.hero.disc === d) { const k = 1 - s.hero.ride, q = pos(0, 0); X += (q.x - X) * k; Y += (q.y - Y) * k - Math.sin(k * Math.PI) * 60; }
    x.save(); x.translate(X, Y); glow(x, 0, 0, 30, 'rgba(255,230,140,.5)'); for (let i = 0; i < 6; i++) { x.fillStyle = 'hsl(' + (i * 60 + t * 90) % 360 + ',90%,66%)'; x.beginPath(); x.moveTo(0, 0); x.ellipse(0, 0, 17, 7, 0, i * 1.047, (i + 1) * 1.047); x.fill(); } x.restore(); }
  const hero = s.hero; for (let r = 0; r < N; r++) for (let c = 0; c <= r; c++) { const p = pos(r, c); crystal(x, p.x, p.y, Math.min(2, s.cubes[r][c]), calm ? 0 : t); }
  for (const f of s.foes) foe(x, f, t);
  if (s.phase !== 'dead' || s.deadT > 0.6 || !hero.fall) { if (hero.ride > 0) starFox(x, { r: 0, c: 0, face: 'dr', p: 1 }, t); else if (!(s.phase === 'dead' && !hero.fall && s.deadT < 0.5 && Math.floor(t * 12) % 2)) { if (s.invuln > 0 && Math.floor(t * 14) % 2) x.globalAlpha = 0.45; starFox(x, hero, t); x.globalAlpha = 1; } }
  x.restore();
}

let scene = null, sceneStage = 0;
const g0 = (s, x, y) => s.g[y * GW + x] === 1;
function meadowScene(stage) { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), hue = (stage * 47) % 360;
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'hsl(' + (220 + hue / 8) + ',70%,30%)'); g.addColorStop(0.55, '#4a6aa8'); g.addColorStop(1, '#2f8a5a'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 60; i++) { x.fillStyle = 'rgba(255,255,255,' + (0.3 + R(i) * 0.6) + ')'; x.beginPath(); x.arc(R(i + 3) * W, R(i + 7) * 300, 0.7 + R(i + 9), 0, 7); x.fill(); }
  glow(x, 380, 110, 90, 'rgba(220,235,255,.5)'); x.fillStyle = '#f4f8ff'; x.beginPath(); x.arc(380, 110, 40, 0, 7); x.fill();
  for (let L = 0; L < 3; L++) { x.fillStyle = ['#3f9a6a', '#2f7f58', '#226545'][L]; x.beginPath(); x.moveTo(0, 330 + L * 90); for (let a = 0; a <= W; a += 40) x.lineTo(a, 330 + L * 90 - 40 * Math.sin(a / 70 + L * 2 + stage)); x.lineTo(W, H); x.lineTo(0, H); x.fill(); }
  for (let i = 0; i < 60; i++) { const a = (i * 131 + stage * 17) % W, b = 420 + (i * 71) % 200; x.fillStyle = ['#ff8ab8', '#ffe27a', '#fff', '#b89aff'][i % 4]; for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(a + Math.cos(k * 1.26) * 5.5, b + Math.sin(k * 1.26) * 5.5, 3.4, 0, 7); x.fill(); } x.fillStyle = '#ffb02e'; x.beginPath(); x.arc(a, b, 2.4, 0, 7); x.fill(); }
  x.fillStyle = '#4a3220'; x.fillRect(60, 300, 14, 80); x.fillStyle = '#2f9e6a'; x.beginPath(); x.arc(67, 290, 44, 0, 7); x.fill(); x.fillStyle = '#ff8ab8'; for (let i = 0; i < 7; i++) { x.beginPath(); x.arc(40 + (i * 23) % 60, 270 + (i * 17) % 40, 5, 0, 7); x.fill(); } return c; }

function claim(x, s, t, calm, vw) { const OX = (vw - W) / 2, L = -OX, tt = calm ? 0 : t; if (!scene || sceneStage !== s.stage) { scene = meadowScene(s.stage); sceneStage = s.stage; }
  const bg = x.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#060a24'); bg.addColorStop(1, '#14204a'); x.fillStyle = bg; x.fillRect(L, 0, vw, H);
  if (OX > 0) for (const side of [-1, 1]) { const a0 = side < 0 ? L : W, w = OX;
    for (let i = 0; i < Math.round(w / 3); i++) { x.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(tt * 1.5 + i)); x.fillStyle = '#dde6ff'; x.beginPath(); x.arc(a0 + (i * 89) % w, (i * 47) % 360, 1.3, 0, 7); x.fill(); } x.globalAlpha = 1;
    for (let q = 0; q < 3; q++) { x.fillStyle = ['#2a6a52', '#215a46', '#194a3a'][q]; x.beginPath(); x.moveTo(a0, 400 + q * 70); for (let a = a0; a <= a0 + w; a += 30) x.lineTo(a, 400 + q * 70 - 30 * Math.sin(a / 70 + q * 2)); x.lineTo(a0 + w, H); x.lineTo(a0, H); x.fill(); }
    for (let i = 0; i < Math.round(w / 22); i++) { const a = a0 + 12 + (i * 131) % Math.max(1, w - 24), b = 470 + (i * 71) % 150; x.fillStyle = ['#ff8ab8', '#ffe27a', '#fff', '#b89aff'][i % 4]; for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(a + Math.cos(k * 1.26) * 5, b + Math.sin(k * 1.26) * 5, 3.2, 0, 7); x.fill(); } }
    for (let i = 0; i < Math.round(w / 25); i++) { const a = a0 + ((i * 97 + tt * 12) % w), b = 300 + ((i * 53) % 300) + Math.sin(tt * 2 + i) * 12; glow(x, a, b, 10, 'rgba(255,250,160,.7)'); } }
  const mg = x.createLinearGradient(0, OY, 0, H); mg.addColorStop(0, '#16245a'); mg.addColorStop(0.6, '#1d3a5c'); mg.addColorStop(1, '#1f4a44'); x.fillStyle = mg; x.fillRect(0, OY, GW * CELL, GH * CELL);
  glow(x, 380, 110, 120, 'rgba(200,225,255,.22)');
  // layered meadow with depth: far moonlit hills, a mist band, near grass rows
  { const FW = GW * CELL, FB = OY + GH * CELL;
    x.fillStyle = '#1a3a5a'; x.beginPath(); x.moveTo(0, OY + 150); for (let a = 0; a <= FW; a += 24) x.lineTo(a, OY + 128 + Math.sin(a / 50) * 14); x.lineTo(FW, OY + 190); x.lineTo(0, OY + 190); x.fill();
    x.fillStyle = '#1d4a50'; x.beginPath(); x.moveTo(0, OY + 215); for (let a = 0; a <= FW; a += 20) x.lineTo(a, OY + 196 + Math.sin(a / 38 + 2) * 12); x.lineTo(FW, OY + 250); x.lineTo(0, OY + 250); x.fill();
    const mist = x.createLinearGradient(0, OY + 170, 0, OY + 260); mist.addColorStop(0, 'rgba(190,220,255,0)'); mist.addColorStop(0.5, 'rgba(190,220,255,.16)'); mist.addColorStop(1, 'rgba(190,220,255,0)'); x.fillStyle = mist; x.fillRect(0, OY + 170, FW, 90);
    for (let row = 0; row < 7; row++) { const y = OY + 260 + row * 48, sz = 0.6 + row * 0.12; x.strokeStyle = 'rgba(' + (90 + row * 14) + ',' + (190 + row * 8) + ',140,' + (0.22 + row * 0.05).toFixed(2) + ')'; x.lineWidth = 1.2;
      for (let a = 8 + (row % 2) * 14; a < FW - 6; a += 26) { const sw = Math.sin(tt * 1.4 + a * 0.05 + row) * 2 * sz; x.beginPath(); x.moveTo(a, y); x.quadraticCurveTo(a + sw, y - 7 * sz, a - 3 + sw, y - 13 * sz); x.moveTo(a + 4, y); x.quadraticCurveTo(a + 4 - sw, y - 6 * sz, a + 8 - sw, y - 10 * sz); x.stroke(); } }
    const tree = (tx, ty, sc, flip) => { x.save(); x.translate(tx, ty); x.scale(sc * flip, sc); x.fillStyle = '#0c2030'; x.fillRect(-5, -70, 10, 70);
      x.strokeStyle = '#0c2030'; x.lineWidth = 4; x.beginPath(); x.moveTo(0, -40); x.lineTo(-22, -62); x.moveTo(0, -48); x.lineTo(20, -70); x.stroke();
      for (const [a, b, r] of [[0, -84, 30], [-22, -70, 20], [22, -76, 21]]) { x.fillStyle = '#10303a'; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); }
      x.strokeStyle = 'rgba(170,220,255,.45)'; x.lineWidth = 2; x.beginPath(); x.arc(0, -84, 30, -2.6, -0.9); x.stroke(); x.restore(); };
    tree(26, OY + 250, 0.9, 1); tree(FW - 28, OY + 262, 1, -1); tree(18, FB - 150, 0.7, 1);
    const ruin = (rx, ry) => { x.fillStyle = '#12283a'; x.fillRect(rx, ry - 70, 14, 70); x.fillRect(rx + 44, ry - 52, 14, 52); x.fillRect(rx - 6, ry - 80, 30, 10); x.fillStyle = '#1a3648'; x.fillRect(rx + 2, ry - 66, 3, 60);
      x.fillStyle = '#12283a'; x.beginPath(); x.moveTo(rx + 60, ry); x.lineTo(rx + 66, ry - 18); x.lineTo(rx + 84, ry - 14); x.lineTo(rx + 86, ry); x.fill();
      glow(x, rx + 7, ry - 84, 14, 'rgba(160,230,255,.25)'); };
    ruin(FW - 110, OY + 250); ruin(34, FB - 40);
    for (let i = 0; i < 9; i++) { const a = 60 + R(i + 600) * (FW - 120), b = OY + 280 + R(i + 640) * (GH * CELL - 300); x.fillStyle = 'rgba(120,140,170,.28)'; x.beginPath(); x.ellipse(a, b, 7 + R(i) * 5, 4, 0.3, 0, 7); x.fill(); } }
  for (let gy = 2; gy < GH - 1; gy += 3) for (let gx = 1; gx < GW - 1; gx += 2) { if (g0(s, gx, gy)) continue; const bx = (gx + 0.5) * CELL + ((gy * 7) % 5), by = OY + (gy + 1) * CELL, sw = Math.sin(tt * 1.6 + gx + gy) * 1.5;
    x.strokeStyle = (gx + gy) % 4 ? 'rgba(110,200,140,.38)' : 'rgba(150,230,170,.45)'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(bx, by); x.quadraticCurveTo(bx + sw, by - 5, bx - 2 + sw, by - 9); x.moveTo(bx + 3, by); x.quadraticCurveTo(bx + 3 - sw, by - 4, bx + 6 - sw, by - 7); x.stroke();
    if ((gx * 3 + gy) % 7 === 0) { x.fillStyle = ['rgba(255,150,200,.75)', 'rgba(255,226,122,.75)', 'rgba(200,170,255,.75)'][(gx + gy) % 3]; x.beginPath(); x.arc(bx + 2, by - 9, 1.8, 0, 7); x.fill(); } }
  for (let i = 0; i < 14; i++) { const fx = 12 + R(i + 400) * (GW * CELL - 24), fy = OY + 20 + R(i + 430) * (GH * CELL - 40) + Math.sin(tt * 1.3 + i) * 6; glow(x, fx + Math.sin(tt + i) * 8, fy, 9, 'rgba(255,250,160,' + (0.35 + 0.45 * Math.abs(Math.sin(tt * 2.2 + i))).toFixed(2) + ')'); }
  x.fillStyle = 'rgba(160,180,255,.28)'; for (let i = 0; i < 70; i++) { const a = (i * 89) % (GW * CELL), b = OY + (i * 47) % (GH * CELL); x.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(tt * 1.5 + i)); x.beginPath(); x.arc(a, b, 1.3, 0, 7); x.fill(); } x.globalAlpha = 1;
  const g = s.g; x.save(); x.filter = 'brightness(1.25) saturate(1.3)'; for (let y = 0; y < GH; y++) { let x0 = -1; for (let i = 0; i <= GW; i++) { const v = i < GW ? g[y * GW + i] : 0; if (v === 1 && x0 < 0) x0 = i; if (v !== 1 && x0 >= 0) { x.drawImage(scene, x0 * CELL, y * CELL, (i - x0) * CELL, CELL, x0 * CELL, OY + y * CELL, (i - x0) * CELL, CELL); x0 = -1; } } } x.restore();
  // light-ribbon fences
  x.save(); x.shadowColor = '#7fffe0'; x.shadowBlur = 10; x.strokeStyle = 'rgba(200,255,240,.95)'; x.lineWidth = 2.5; x.beginPath(); for (let y = 1; y < GH - 1; y++) for (let i = 1; i < GW - 1; i++) if (g[y * GW + i] === 1) { if (g[y * GW + i + 1] === 0) { x.moveTo((i + 1) * CELL, OY + y * CELL); x.lineTo((i + 1) * CELL, OY + (y + 1) * CELL); } if (g[y * GW + i - 1] === 0) { x.moveTo(i * CELL, OY + y * CELL); x.lineTo(i * CELL, OY + (y + 1) * CELL); } if (g[(y + 1) * GW + i] === 0) { x.moveTo(i * CELL, OY + (y + 1) * CELL); x.lineTo((i + 1) * CELL, OY + (y + 1) * CELL); } if (g[(y - 1) * GW + i] === 0) { x.moveTo(i * CELL, OY + y * CELL); x.lineTo((i + 1) * CELL, OY + y * CELL); } } x.stroke(); x.restore();
  x.save(); x.shadowColor = '#8fd8ff'; x.shadowBlur = 12; const bg2 = x.createLinearGradient(0, OY, 0, H); bg2.addColorStop(0, '#9fd8ff'); bg2.addColorStop(1, '#6ff0b0'); x.strokeStyle = bg2; x.lineWidth = 4; x.strokeRect(2, OY + 2, GW * CELL - 4, GH * CELL - 4); x.restore();
  for (const [cx, cy] of [[2, OY + 2], [GW * CELL - 2, OY + 2], [2, OY + GH * CELL - 2], [GW * CELL - 2, OY + GH * CELL - 2]]) { glow(x, cx, cy, 16, 'rgba(160,230,255,.7)'); x.fillStyle = '#e8f8ff'; x.beginPath(); x.arc(cx, cy, 4, 0, 7); x.fill(); }
  x.save(); x.shadowColor = '#ffe27a'; x.shadowBlur = 12; for (const [a, b] of s.trail) { x.fillStyle = '#ffe27a'; x.beginPath(); x.arc((a + 0.5) * CELL, OY + (b + 0.5) * CELL, 4.5, 0, 7); x.fill(); } x.restore();
  for (const w of s.wisps) { const X = w.x * CELL, Y = OY + w.y * CELL; x.save(); x.translate(X, Y);
    const hue = (tt * 60) % 360; glow(x, 0, 0, 52, 'rgba(255,110,230,.55)');
    for (let k = 0; k < 4; k++) { x.strokeStyle = 'hsla(' + ((hue + k * 70) % 360) + ',100%,70%,.85)'; x.lineWidth = 3.2 - k * 0.5; x.shadowColor = '#ff8af0'; x.shadowBlur = 12; x.beginPath();
      for (let j = 0; j <= 14; j++) { const a = tt * (2.4 + k * 0.5) + k * 1.57 + j * 0.16, r = 10 + j * 2.4 + Math.sin(tt * 5 + j + k) * 3; const px = Math.cos(a) * r * 1.25, py = Math.sin(a) * r * 0.8; if (j) x.lineTo(px, py); else x.moveTo(px, py); } x.stroke(); }
    x.shadowBlur = 0;
    const pu = 1 + Math.sin(tt * 6) * 0.08; x.scale(pu, 1 / pu);
    const bg3 = x.createRadialGradient(-4, -5, 2, 0, 0, 17); bg3.addColorStop(0, '#ffffff'); bg3.addColorStop(0.35, '#ff9af0'); bg3.addColorStop(1, '#8a2ad0'); x.fillStyle = bg3;
    x.beginPath(); for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8 + tt * 0.8, r = k % 2 ? 11 : 17; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.closePath(); x.fill();
    const blink = Math.sin(tt * 1.7) > 0.95; if (blink) { x.strokeStyle = '#1b1240'; x.lineWidth = 2; for (const sx of [-5, 5]) { x.beginPath(); x.moveTo(sx - 3, -1); x.lineTo(sx + 3, -1); x.stroke(); } } else eyes(x, 5, -2, 3.6, Math.sin(tt * 2) * 1.5);
    x.strokeStyle = '#4a1060'; x.lineWidth = 1.6; x.beginPath(); x.arc(0, 4, 4, 0.2, Math.PI - 0.2); x.stroke();
    x.restore(); }
  for (const q of s.pips) { x.save(); x.translate((q.x + 0.5) * CELL, OY + (q.y + 0.5) * CELL); glow(x, 0, 0, 18, 'rgba(255,90,90,.6)'); x.fillStyle = '#ff5a5a'; x.beginPath(); x.arc(0, 0, 8, 0, 7); x.fill(); x.restore(); }
  const p = s.p; if (!(s.invuln > 0 && Math.floor(t * 14) % 2)) { x.save(); x.translate((p.x + 0.5) * CELL, OY + (p.y + 0.5) * CELL); glow(x, 0, -2, 20, 'rgba(255,190,110,.55)'); foxHere(x, t); x.restore(); }
  x.restore(); }

export function paintCubesWorld(x, s, t, calm, vw = W) { if (s.game === 'pyramid') pyramid(x, s, t, calm, vw); else claim(x, s, t, calm, vw); }

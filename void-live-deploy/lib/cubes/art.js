// Verse Cubes art (all-ages restyle): a lit pyramid of ancient stone cubes under a night sky, a hooded wanderer with a lantern, and foes with some menace.
// One accent (lantern gold) on a dark ink base; layered, lit backgrounds; no mascots and no emoji. Same engine positions, so every cube, foe and fence is drawn where the rules put it.
import { N, DX, pos, HOP } from './pyramid.js';
import { GW, GH, CELL, OY } from './claim.js';
const W = 480, H = 640, GOLD = '#f2c777', TXT = '#e8eaf2';
// [light, dark] top-face colours: slate (unpainted), amber (painted), pale gold (painted twice)
const TOP = [['#5a6690', '#3a4466'], ['#ecc67e', '#b98a3c'], ['#fff1c9', '#e8b866']];
const R = (i) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const glow = (x, cx, cy, r, c) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
const poly = (x, pts) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); };
const label = (x, s, a, b, size = 13, col = TXT, align = 'center') => { x.font = '600 ' + size + 'px "Space Grotesk", system-ui, sans-serif'; x.letterSpacing = '0.06em'; x.textAlign = align; x.fillStyle = 'rgba(8,10,18,.7)'; x.fillText(s, a + 1, b + 1); x.fillStyle = col; x.fillText(s, a, b); x.letterSpacing = '0px'; };
const lerp = (a, b, k) => a + (b - a) * k;

function cube(x, cx, cy, lvl, t) { const hw = DX / 2, hh = 17, hs = 30, [lo, hi] = TOP[lvl];
  const gl = x.createLinearGradient(cx - hw, cy, cx, cy + hs); gl.addColorStop(0, '#323c5e'); gl.addColorStop(1, '#1d2338'); x.fillStyle = gl; poly(x, [[cx - hw, cy], [cx, cy + hh], [cx, cy + hh + hs], [cx - hw, cy + hs]]); x.fill();
  const gr = x.createLinearGradient(cx + hw, cy, cx, cy + hs); gr.addColorStop(0, '#1a2034'); gr.addColorStop(1, '#10131f'); x.fillStyle = gr; poly(x, [[cx + hw, cy], [cx, cy + hh], [cx, cy + hh + hs], [cx + hw, cy + hs]]); x.fill();
  x.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 4; i++) { const k = R(cx * 3 + cy + i); x.fillRect(cx - hw + 4 + k * (hw - 8), cy + hh * 0.6 + R(cx + cy * 7 + i) * hs, 5 + k * 6, 1.2); }
  if (lvl) glow(x, cx, cy + 2, 34, 'rgba(242,199,119,' + (lvl === 2 ? 0.3 : 0.2) + ')');
  const g = x.createLinearGradient(cx - hw, cy - hh, cx + hw, cy + hh); g.addColorStop(0, lo); g.addColorStop(1, hi); x.fillStyle = g; poly(x, [[cx, cy - hh], [cx + hw, cy], [cx, cy + hh], [cx - hw, cy]]); x.fill();
  x.strokeStyle = 'rgba(0,0,0,.28)'; x.lineWidth = 1; poly(x, [[cx, cy - hh * 0.5], [cx + hw * 0.5, cy], [cx, cy + hh * 0.5], [cx - hw * 0.5, cy]]); x.stroke(); // engraved diamond
  x.strokeStyle = lvl ? 'rgba(255,244,214,.85)' : 'rgba(190,205,240,.35)'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(cx - hw, cy); x.lineTo(cx, cy - hh); x.lineTo(cx + hw, cy); x.stroke(); // lit rim
  x.strokeStyle = 'rgba(5,6,12,.7)'; x.beginPath(); x.moveTo(cx - hw, cy); x.lineTo(cx, cy + hh); x.lineTo(cx + hw, cy); x.moveTo(cx, cy + hh); x.lineTo(cx, cy + hh + hs); x.stroke();
  if (lvl && t) { const k = (t * 0.5 + cx * 0.004) % 1; x.globalAlpha = 0.55 * Math.sin(k * Math.PI); x.fillStyle = '#fff'; x.fillRect(cx - hw * 0.4 + k * hw * 0.8, cy - 3, 2, 2); x.globalAlpha = 1; } }

// the hooded wanderer: about six heads tall, small dark face with two pale glints, a lantern in the near hand
function wanderer(x, a, t, scale = 1.25, at = null) { let p = at || pos(a.r, a.c), up = 0; const face = a.face || 'dr', look = face.includes('r') ? 1 : -1;
  if (a.to) { const q = pos(a.to.r, a.to.c), k = a.p; p = { x: lerp(p.x, q.x, k), y: lerp(p.y, q.y, k) }; up = Math.sin(k * Math.PI) * 26; }
  const fall = a.fall || 0; x.save(); x.translate(p.x, p.y - 8 - up + (fall ? fall * fall * 70 : 0)); x.scale(scale, scale); if (fall) x.globalAlpha = Math.max(0, 1 - fall * 0.5);
  x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.ellipse(0, 8 + up, 10 - up / 6, 4, 0, 0, 7); x.fill();
  const sq = a.to ? 1 - Math.sin(a.p * Math.PI) * 0.1 : 1 + Math.sin(t * 3) * 0.015; x.scale(1 / sq, sq);
  glow(x, look * 11, -2, 20, 'rgba(242,199,119,.35)'); // lantern light on the cloak
  const cl = x.createLinearGradient(-8, -22, 8, 8); cl.addColorStop(0, '#46566e'); cl.addColorStop(1, '#1b2434'); x.fillStyle = cl; poly(x, [[-4, -22], [4, -22], [9, 5], [6, 9], [-6, 9], [-9, 5]]); x.fill();
  x.fillStyle = '#10151f'; x.beginPath(); x.arc(0, -21, 5.6, 0, 7); x.fill(); x.fillStyle = '#2d3a50'; x.beginPath(); x.arc(0, -22.5, 5.6, Math.PI, 0); x.fill(); // hood
  x.fillStyle = '#05070c'; x.beginPath(); x.ellipse(look * 0.8, -20.4, 3.2, 3.5, 0, 0, 7); x.fill(); x.fillStyle = '#f7e2b0'; for (const s of [-1.2, 1.4]) x.fillRect(look * 0.8 + s - 0.5, -21.2, 1.1, 1.1); // two small glints, no big eyes
  x.fillStyle = '#0d111a'; for (const s of [-1, 1]) x.fillRect(s * 3.2 - 1.5, 9, 3, 3.5); // boots
  x.strokeStyle = '#8a7a5a'; x.lineWidth = 1; x.beginPath(); x.moveTo(look * 8, -6); x.lineTo(look * 11, 0); x.stroke(); const fl = 0.85 + Math.sin(t * 9 + 1) * 0.15;
  x.fillStyle = '#2a2418'; x.fillRect(look * 11 - 2.5, 0, 5, 7); x.fillStyle = 'rgba(255,225,150,' + fl + ')'; x.fillRect(look * 11 - 1.6, 1, 3.2, 5); glow(x, look * 11, 3.5, 9, 'rgba(255,214,130,.6)');
  x.restore(); }

function foe(x, a, t) { let p = pos(a.r, a.c), up = 0;
  if (a.to) { const q = pos(a.to.r, a.to.c), k = a.p; p = { x: lerp(p.x, q.x, k), y: lerp(p.y, q.y, k) }; up = Math.sin(k * Math.PI) * 26; }
  const fall = a.fall || 0; x.save(); x.translate(p.x, p.y - 8 - up + (fall ? fall * fall * 70 : 0)); if (fall) x.globalAlpha = Math.max(0, 1 - fall * 0.5); x.scale(1.25, 1.25); // a little larger so foes read on a phone
  x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.ellipse(0, 8 + up, 10 - up / 6, 4, 0, 0, 7); x.fill(); const kind = a.kind;
  if (kind === 'ball') { // cinder: a dark cracked sphere with an ember seam and one narrow eye slit
    glow(x, 0, -5, 24, 'rgba(201,86,107,.35)'); const g = x.createRadialGradient(-4, -10, 1, 0, -5, 13); g.addColorStop(0, '#5a3a44'); g.addColorStop(1, '#170c12'); x.fillStyle = g; x.beginPath(); x.arc(0, -5, 12.5, 0, 7); x.fill();
    x.strokeStyle = '#e0607a'; x.lineWidth = 1.3; x.beginPath(); x.moveTo(-9, -9); x.lineTo(-3, -6); x.lineTo(-5, 0); x.moveTo(3, -14); x.lineTo(5, -7); x.lineTo(10, -4); x.stroke();
    x.fillStyle = '#ff9aa8'; poly(x, [[-6, -7], [-1, -8.5], [-6.5, -5.8]]); x.fill(); poly(x, [[6, -7], [1, -8.5], [6.5, -5.8]]); x.fill(); }
  else if (kind === 'spring') { const b = a.to ? 0 : Math.abs(Math.sin(t * 6)) * 3; x.fillStyle = '#1e3a2c'; x.beginPath(); x.ellipse(0, -6 - b, 11, 13 + b / 2, 0, 0, 7); x.fill();
    x.strokeStyle = '#7fb08a'; x.lineWidth = 1.4; for (let i = 0; i < 7; i++) { const an = i * 0.9 + 0.4; x.beginPath(); x.moveTo(Math.cos(an) * 8, -6 - b + Math.sin(an) * 9); x.lineTo(Math.cos(an) * 15, -6 - b + Math.sin(an) * 17); x.stroke(); } // thorns
    x.fillStyle = '#bfe8c0'; poly(x, [[-5, -9 - b], [-1, -8 - b], [-5, -6.8 - b]]); x.fill(); poly(x, [[5, -9 - b], [1, -8 - b], [5, -6.8 - b]]); x.fill(); }
  else if (kind === 'puff') { glow(x, 0, -8, 22, 'rgba(120,140,200,.3)'); x.fillStyle = 'rgba(70,84,128,.9)'; poly(x, [[-12, 6], [-13, -8], [-6, -20], [6, -20], [13, -8], [12, 6], [7, 2], [2, 7], [-3, 2]]); x.fill(); x.fillStyle = '#dfe9ff'; x.fillRect(-6, -10, 4, 1.4); x.fillRect(2, -10, 4, 1.4); }
  else if (kind === 'slush') { const bob = Math.sin(t * 3) * 1.5; glow(x, 0, -8 + bob, 20, 'rgba(63,182,168,.45)'); const g = x.createLinearGradient(-8, -22, 8, 4); g.addColorStop(0, '#d7fff6'); g.addColorStop(1, '#2f8f86'); x.fillStyle = g; poly(x, [[0, -23 + bob], [8, -10 + bob], [0, 3 + bob], [-8, -10 + bob]]); x.fill(); x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 1; x.beginPath(); x.moveTo(0, -23 + bob); x.lineTo(0, 3 + bob); x.stroke(); }
  else if (a.snake) { // the Coil: scaled serpent with a wedge head and a gold-ringed slit eye
    x.strokeStyle = '#3a2a66'; x.lineWidth = 10; x.lineCap = 'round'; x.beginPath(); x.moveTo(0, 8); x.bezierCurveTo(-14, 4, 14, -2, 0, -8); x.stroke(); x.strokeStyle = '#6a52a8'; x.lineWidth = 2; x.setLineDash([2, 4]); x.stroke(); x.setLineDash([]);
    glow(x, 0, -14, 20, 'rgba(125,107,196,.4)'); x.fillStyle = '#4a3a86'; poly(x, [[-9, -9], [0, -25], [9, -9], [4, -5], [-4, -5]]); x.fill(); x.fillStyle = '#f2c777'; poly(x, [[-6, -15], [-1.5, -15.6], [-6, -13.4]]); x.fill(); poly(x, [[6, -15], [1.5, -15.6], [6, -13.4]]); x.fill();
    x.strokeStyle = '#e0607a'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(0, -5); x.lineTo(0, -1); x.lineTo(-2, 1); x.moveTo(0, -1); x.lineTo(2, 1); x.stroke(); }
  else { x.fillStyle = '#2a2250'; x.beginPath(); x.ellipse(0, -5, 9, 12, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(160,140,230,.5)'; for (const [a1, b1] of [[-3, -10], [3, -3], [-2, 2]]) { x.beginPath(); x.arc(a1, b1, 1.6, 0, 7); x.fill(); } glow(x, 0, -5, 16, 'rgba(125,107,196,.3)'); }
  x.restore(); }

export const pyrScale = (vw) => (vw > W ? 1.34 : 1.12);
export const pyrTop = (vw) => 628 - 215 * pyrScale(vw); // keep the bottom row on screen; the pyramid is bigger on wide screens
const cache = {};
// layered night: sky, ringed-gold moon, three mountain ranges with haze, and (wide screens) lit standing stones at the sides
function night(vw, kind) { const key = kind + vw; if (cache[key]) return cache[key]; const c = document.createElement('canvas'), OX = (vw - W) / 2; c.width = vw; c.height = H; const x = c.getContext('2d'); x.translate(OX, 0);
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#080a12'); g.addColorStop(0.5, '#141a2e'); g.addColorStop(0.82, '#2b3350'); g.addColorStop(1, '#4a3a4a'); x.fillStyle = g; x.fillRect(-OX, 0, vw, H);
  const mx = vw > W ? W + OX * 0.5 : 392; glow(x, mx, 250, 150, 'rgba(242,199,119,.16)'); x.fillStyle = '#f1e6c8'; x.beginPath(); x.arc(mx, 250, 30, 0, 7); x.fill(); x.fillStyle = 'rgba(160,140,100,.3)'; for (const [a, b, r] of [[-8, 4, 6], [9, -6, 4], [3, 12, 3]]) { x.beginPath(); x.arc(mx + a, 250 + b, r, 0, 7); x.fill(); }
  const far = ['#1c2338', '#151a2c', '#0e121f'], base = [430, 490, 560];
  for (let L = 0; L < 3; L++) { x.fillStyle = far[L]; x.beginPath(); x.moveTo(-OX, H); for (let a = -OX; a <= W + OX + 20; a += 20) x.lineTo(a, base[L] - 55 * Math.abs(Math.sin(a / (90 - L * 20) + L * 2.1)) - 14 * Math.sin(a / 23 + L)); x.lineTo(W + OX, H); x.fill();
    const hz = x.createLinearGradient(0, base[L] - 70, 0, base[L] + 30); hz.addColorStop(0, 'rgba(74,58,74,0)'); hz.addColorStop(1, 'rgba(74,58,74,' + (0.28 - L * 0.07) + ')'); x.fillStyle = hz; x.fillRect(-OX, base[L] - 70, vw, 100); }
  if (OX > 30 || kind === 'claim') for (const [a, h, w] of kind === 'claim' ? [[30, 120, 22], [450, 150, 26]] : [[-OX + 50, 190, 26], [-OX + 130, 120, 20], [W + OX - 60, 200, 28], [W + OX - 140, 130, 20]]) { // lit standing stones
    const gs = x.createLinearGradient(a, 0, a + w, 0); gs.addColorStop(0, '#1a2034'); gs.addColorStop(1, '#0c0f19'); x.fillStyle = gs; poly(x, [[a, 575], [a + 2, 575 - h], [a + w * 0.5, 575 - h - 8], [a + w, 575 - h + 6], [a + w + 2, 575]]); x.fill(); x.strokeStyle = 'rgba(242,199,119,.35)'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(a + 2, 575); x.lineTo(a + 2, 575 - h); x.lineTo(a + w * 0.5, 575 - h - 8); x.stroke(); }
  return (cache[key] = c); }
function sky(x, t, calm, vw, kind) { const OX = (vw - W) / 2; x.drawImage(night(vw, kind), -OX, 0);
  for (let i = 0; i < 60 + Math.round(vw / 8); i++) { const a = -OX + R(i) * vw, b = R(i + 90) * 330, tw = calm ? 0.8 : 0.35 + 0.65 * Math.abs(Math.sin(t * 1.4 + i)); x.globalAlpha = tw * (0.4 + R(i + 5) * 0.6); x.fillStyle = '#dfe6ff'; x.fillRect(a, b, 1 + (i % 4 === 0), 1 + (i % 4 === 0)); } x.globalAlpha = 1;
  for (let k = 0; k < 2; k++) { const off = calm ? 0 : (t * (6 + k * 4)) % vw, mg = x.createLinearGradient(0, 0, 0, 40); mg.addColorStop(0, 'rgba(120,130,170,0)'); mg.addColorStop(0.5, 'rgba(120,130,170,.07)'); mg.addColorStop(1, 'rgba(120,130,170,0)'); x.save(); x.translate(-OX - vw + off, 420 + k * 70); x.fillStyle = mg; x.fillRect(0, 0, vw * 2, 40); x.restore(); } }
function embers(x, t, calm, vw, cx, cy) { if (calm) return; for (let i = 0; i < 16; i++) { const k = (t * 0.12 + R(i)) % 1; x.globalAlpha = Math.sin(k * Math.PI) * 0.6; x.fillStyle = GOLD; x.fillRect(cx + (R(i + 3) - 0.5) * 300 + Math.sin(t + i) * 8, cy - k * 260, 1.6, 1.6); } x.globalAlpha = 1; }
function vignette(x, vw) { const OX = (vw - W) / 2, g = x.createRadialGradient(W / 2, H * 0.48, H * 0.35, W / 2, H * 0.48, Math.max(vw, H) * 0.75); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(4,5,10,.55)'); x.fillStyle = g; x.fillRect(-OX, 0, vw, H); }

function pyramid(x, s, t, calm, vw = W, hud = true) { const OX = (vw - W) / 2, tt = calm ? 0 : t; sky(x, tt, calm, vw, 'pyr');
  const S = pyrScale(vw); x.save(); x.translate(240, pyrTop(vw)); x.scale(S, S); x.translate(-240, -318); glow(x, 240, 340, 280, 'rgba(242,199,119,.10)'); embers(x, tt, calm, vw, 240, 560);
  for (const d of s.discs) { const p = pos(d.r, d.side === 'l' ? 0 : d.r), dx = d.side === 'l' ? -DX * 0.85 : DX * 0.85; if (d.used && !(s.hero.ride > 0 && s.hero.disc === d)) continue; let X = p.x + dx, Y = p.y + 4;
    if (s.hero.ride > 0 && s.hero.disc === d) { const k = 1 - s.hero.ride, q = pos(0, 0); X += (q.x - X) * k; Y += (q.y - Y) * k - Math.sin(k * Math.PI) * 60; }
    x.save(); x.translate(X, Y); x.fillStyle = 'rgba(0,0,0,.3)'; x.beginPath(); x.ellipse(0, 6, 17, 6, 0, 0, 7); x.fill(); glow(x, 0, 0, 26, 'rgba(242,199,119,.3)'); x.strokeStyle = GOLD; x.lineWidth = 2; x.beginPath(); x.ellipse(0, 0, 16, 6.5, 0, 0, 7); x.stroke(); x.lineWidth = 1; x.strokeStyle = 'rgba(242,199,119,.6)'; for (let i = 0; i < 8; i++) { const an = i * 0.785 + tt * 1.2; x.beginPath(); x.moveTo(Math.cos(an) * 11, Math.sin(an) * 4.4); x.lineTo(Math.cos(an) * 14, Math.sin(an) * 5.6); x.stroke(); } x.restore(); }
  const hero = s.hero; for (let r = 0; r < N; r++) for (let c = 0; c <= r; c++) { const p = pos(r, c); cube(x, p.x, p.y, Math.min(2, s.cubes[r][c]), calm ? 0 : tt); }
  for (const f of s.foes) foe(x, f, tt);
  if (s.phase !== 'dead' || s.deadT > 0.6 || !hero.fall) { if (hero.ride > 0) wanderer(x, { r: 0, c: 0, face: 'dr', p: 1 }, tt); else if (!(s.phase === 'dead' && !hero.fall && s.deadT < 0.5 && Math.floor(t * 12) % 2)) { if (s.invuln > 0 && Math.floor(t * 14) % 2) x.globalAlpha = 0.45; wanderer(x, hero, tt); x.globalAlpha = 1; } }
  x.restore(); vignette(x, vw);
  if (hud) label(x, 'STAGE ' + s.stage, W / 2 - 8, 28, 13, TXT); if (hud) poly(x, [[W / 2 + 38, 21], [W / 2 + 46, 28], [W / 2 + 38, 35], [W / 2 + 30, 28]]); if (hud) { x.fillStyle = TOP[s.target][0]; x.fill(); x.strokeStyle = 'rgba(255,255,255,.6)'; x.lineWidth = 1; x.stroke(); for (let i = 0; i < Math.max(0, s.lives); i++) lantern(x, W / 2 + (i - (s.lives - 1) / 2) * 16, 50, tt + i); } }
function lantern(x, a, b, t) { glow(x, a, b, 10, 'rgba(242,199,119,.45)'); x.fillStyle = '#2a2418'; x.fillRect(a - 3, b - 5, 6, 10); x.fillStyle = 'rgba(255,226,150,' + (0.85 + Math.sin(t * 7) * 0.1) + ')'; x.fillRect(a - 2, b - 4, 4, 8); }

let scene = null, sceneStage = 0;
// the hidden painting the meadow reveals: a muted dusk landscape, a different one each stage
function paintScene(stage) { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), h = 190 + ((stage * 37) % 40), g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'hsl(' + h + ',42%,34%)'); g.addColorStop(0.42, 'hsl(' + (h + 12) + ',44%,58%)'); g.addColorStop(0.68, '#f0c48a'); g.addColorStop(1, '#5a7a62'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  glow(x, 140 + (stage % 3) * 90, 300, 190, 'rgba(255,226,170,.55)'); x.fillStyle = '#f6e7c4'; x.beginPath(); x.arc(140 + (stage % 3) * 90, 300, 28, 0, 7); x.fill();
  for (let L = 0; L < 4; L++) { x.fillStyle = ['#7a9cb8', '#648c74', '#4c7459', '#365e49'][L]; x.beginPath(); x.moveTo(0, 340 + L * 70); for (let a = 0; a <= W; a += 30) x.lineTo(a, 340 + L * 70 - 38 * Math.abs(Math.sin(a / (80 - L * 8) + L * 2 + stage))); x.lineTo(W, H); x.lineTo(0, H); x.fill(); }
  for (let i = 0; i < 40; i++) { const a = (i * 131 + stage * 17) % W, b = 450 + (i * 71) % 180; x.fillStyle = ['#f2c777', '#e0907c', '#b8aee8', '#f4eedc'][i % 4]; x.fillRect(a, b, 2.4, 2.4); x.fillRect(a + 0.6, b + 2.4, 1.2, 4); }
  x.fillStyle = '#0e141a'; poly(x, [[330, 470], [336, 360], [350, 350], [358, 372], [362, 470]]); x.fill(); x.fillStyle = '#1a2a24'; x.beginPath(); x.arc(70, 330, 36, 0, 7); x.fill(); x.fillStyle = '#0e141a'; x.fillRect(66, 330, 7, 90); return c; }
function claim(x, s, t, calm, vw = W, hud = true) { const OX = (vw - W) / 2, tt = calm ? 0 : t; if (!scene || sceneStage !== s.stage) { scene = paintScene(s.stage); sceneStage = s.stage; }
  sky(x, tt, calm, vw, 'claim'); const Z = 1; x.save(); // the whole board always fits the window height x.translate(240, H / 2); x.scale(Z, Z); x.translate(-240, -H / 2);
  x.fillStyle = '#0a0d1a'; x.fillRect(0, OY, GW * CELL, GH * CELL); x.fillStyle = 'rgba(190,200,235,.3)'; for (let i = 0; i < 70; i++) { x.globalAlpha = calm ? 0.7 : 0.3 + 0.5 * Math.abs(Math.sin(t * 1.3 + i)); x.fillRect((i * 89) % (GW * CELL), OY + (i * 47) % (GH * CELL), 1.2, 1.2); } x.globalAlpha = 1;
  const g = s.g; for (let y = 0; y < GH; y++) { let x0 = -1; for (let i = 0; i <= GW; i++) { const v = i < GW ? g[y * GW + i] : 0; if (v === 1 && x0 < 0) x0 = i; if (v !== 1 && x0 >= 0) { x.drawImage(scene, x0 * CELL, y * CELL, (i - x0) * CELL, CELL, x0 * CELL, OY + y * CELL, (i - x0) * CELL, CELL); x0 = -1; } } }
  x.strokeStyle = GOLD; x.shadowColor = GOLD; x.shadowBlur = 6; x.lineWidth = 1.6; x.beginPath(); for (let y = 1; y < GH - 1; y++) for (let i = 1; i < GW - 1; i++) if (g[y * GW + i] === 1) { if (g[y * GW + i + 1] === 0) { x.moveTo((i + 1) * CELL, OY + y * CELL); x.lineTo((i + 1) * CELL, OY + (y + 1) * CELL); } if (g[y * GW + i - 1] === 0) { x.moveTo(i * CELL, OY + y * CELL); x.lineTo(i * CELL, OY + (y + 1) * CELL); } if (g[(y + 1) * GW + i] === 0) { x.moveTo(i * CELL, OY + (y + 1) * CELL); x.lineTo((i + 1) * CELL, OY + (y + 1) * CELL); } if (g[(y - 1) * GW + i] === 0) { x.moveTo(i * CELL, OY + y * CELL); x.lineTo((i + 1) * CELL, OY + y * CELL); } } x.stroke();
  x.fillStyle = GOLD; x.shadowBlur = 8; for (const [a, b] of s.trail) { x.beginPath(); x.arc((a + 0.5) * CELL, OY + (b + 0.5) * CELL, 3.2, 0, 7); x.fill(); } x.shadowBlur = 0;
  for (const w of s.wisps) { x.save(); x.translate(w.x * CELL, OY + w.y * CELL); glow(x, 0, 0, 24, 'rgba(120,190,220,.45)'); x.rotate(tt * 2 + w.x); x.fillStyle = '#cfeaf2'; for (let k = 0; k < 3; k++) { x.rotate(2.094); poly(x, [[0, -3], [11, 0], [0, 3]]); x.fill(); } x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, 2.4, 0, 7); x.fill(); x.restore(); }
  for (const q of s.pips) { x.save(); x.translate((q.x + 0.5) * CELL, OY + (q.y + 0.5) * CELL); const k = 1 + Math.sin(tt * 5 + q.x) * 0.12; x.scale(k, k); glow(x, 0, 0, 14, 'rgba(242,199,119,.45)'); poly(x, [[0, -8], [6, 0], [0, 8], [-6, 0]]); x.fillStyle = '#e9c176'; x.fill(); x.strokeStyle = '#fff1c9'; x.lineWidth = 1; x.stroke(); x.restore(); }
  const p = s.p; if (!(s.invuln > 0 && Math.floor(t * 14) % 2)) { wanderer(x, { face: 'dr' }, tt, 0.95, { x: (p.x + 0.5) * CELL, y: OY + (p.y + 0.5) * CELL + 8 }); }
  x.restore(); vignette(x, vw);
  if (hud) label(x, 'STAGE ' + s.stage + '  ·  ' + s.pct + '% / ' + s.goal + '%', W / 2, 28, 13, TXT); if (hud) for (let i = 0; i < Math.max(0, s.lives); i++) lantern(x, W / 2 + (i - (s.lives - 1) / 2) * 16, 50, tt + i); }
export function paint(x, s, t, fx, calm, vw = W, hud = true) { if (s.game === 'pyramid') pyramid(x, s, t, calm, vw, hud); else claim(x, s, t, calm, vw, hud);
  for (const p of fx) { const a = 1 - p.age / p.life; x.globalAlpha = Math.max(0, a); if (p.text) label(x, p.text, p.x, p.y, 20, GOLD); else { x.fillStyle = p.c; x.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r); } } x.globalAlpha = 1; }

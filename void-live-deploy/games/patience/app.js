// Patience: solitaire on a warm card table. Rules live in /lib/patience/rules.js; this file draws and plays.
import * as R from '/lib/patience/rules.js';
const $ = (id) => document.getElementById(id), cv = $('c'), g = cv.getContext('2d'), ov = $('overlay');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const q = new URLSearchParams(location.search);
const store = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { console.debug('patience storage read', e && e.message); return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { console.debug('patience storage write', e && e.message); } } };
const SAVE = 'a2m.patience.save.v1', BEST = (d) => 'a2m.patience.best.draw' + d + '.v1', WINS = 'a2m.patience.wins.v1';
let draw = +(q.get('draw') || store.get('a2m.patience.draw')) === 3 ? 3 : 1;
let daily = q.get('daily') === '1' || store.get('a2m.patience.daily') === '1';
let s = null, W = 300, H = 400, cw = 40, ch = 56, gap = 6, x0 = 0, yTop = 8, yTab = 80, soundOn = false, audio = null, sel = null, hintM = null, hintUntil = 0, drag = null, lastTap = { t: 0, key: '' }, anim = [], parts = [], started = false, autoRun = false, seenEv = 0;
const dayKey = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
const beep = (f, d = 0.07) => { if (!soundOn) return; try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); const o = audio.createOscillator(), v = audio.createGain(); o.type = 'triangle'; o.frequency.value = f; v.gain.value = 0.05; o.connect(v).connect(audio.destination); o.start(); o.stop(audio.currentTime + d); } catch (e) { console.debug('patience sound', e && e.message); } };

function panel(title, text, buttons) { ov.hidden = false; ov.replaceChildren(); const h = document.createElement('h2'), p = document.createElement('p'), row = document.createElement('div'); h.textContent = title; p.textContent = text; row.className = 'row'; for (const [label, fn] of buttons) { const b = document.createElement('button'); b.textContent = label; b.onclick = fn; row.append(b); } ov.append(h, p, row); }
function newDeal(seed) { s = R.deal(seed ?? (daily ? R.seedOf('patience|' + dayKey() + '|' + draw) : (Math.random() * 4294967296) >>> 0), draw); sel = null; hintM = null; anim = []; parts = []; seenEv = 0; started = true; autoRun = false; ov.hidden = true; $('msg').textContent = ''; layout(); saveGame(); hud(); }
function saveGame() { if (s) store.set(SAVE, JSON.stringify({ g: R.save(s), daily, draw })); }
function intro() { started = false; panel('Patience', 'Build the four foundations up from ace to king by suit. On the table, stack cards down in alternating colours. Tap a card to pick it up, then tap where it goes; or drag it. Double-tap a card to send it home. Tap the deck to turn cards.', [['Deal', () => newDeal()], ['Draw ' + (draw === 1 ? 3 : 1) + ' instead', () => { setDraw(draw === 1 ? 3 : 1); newDeal(); }]]); }
function setDraw(d) { draw = d; store.set('a2m.patience.draw', d); $('draw').textContent = 'Draw ' + d; $('draw').setAttribute('aria-pressed', d === 3); }

function layout() {
  const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1); W = Math.max(240, r.width); H = Math.max(240, r.height); cv.width = W * dpr; cv.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
  gap = Math.max(4, Math.round(W * 0.012)); cw = Math.floor((W - gap * 8) / 7); ch = Math.round(cw * 1.4);
  if (ch * 3.2 > H) { ch = Math.floor(H / 3.2); cw = Math.round(ch / 1.4); }
  x0 = Math.round((W - (cw * 7 + gap * 6)) / 2); yTop = gap + 4; yTab = yTop + ch + gap + 6;
}
const colX = (i) => x0 + i * (cw + gap);
// positions of every pile and card, for drawing and hit tests
function places() {
  const out = []; // {pile, i, x, y, card, up}
  out.push({ pile: 'stock', i: 0, x: colX(0), y: yTop });
  const wn = s.waste.length, show = draw === 3 ? Math.min(3, wn) : Math.min(1, wn);
  for (let k = 0; k < show; k++) out.push({ pile: 'waste', i: wn - show + k, x: colX(1) + k * cw * 0.28, y: yTop, card: s.waste[wn - show + k], up: true, top: k === show - 1 });
  if (!show) out.push({ pile: 'waste', i: -1, x: colX(1), y: yTop });
  for (let f = 0; f < 4; f++) { const p = s.found[f]; out.push({ pile: 'f' + f, i: p.length - 1, x: colX(3 + f), y: yTop, card: p.length ? p[p.length - 1] : null, up: true }); }
  for (let c = 0; c < 7; c++) { const col = s.tab[c]; let y = yTab; if (!col.length) out.push({ pile: 't' + c, i: -1, x: colX(c), y });
    for (let i = 0; i < col.length; i++) { out.push({ pile: 't' + c, i, x: colX(c), y, card: col[i].c, up: col[i].up }); y += step(col, i); } }
  return out;
}
function step(col, i) { const up = col[i].up; const room = H - yTab - ch - 6; let down = ch * 0.16, face = ch * 0.3; const need = col.reduce((a, x) => a + (x.up ? face : down), 0); if (need > room) { const k = room / need; face *= k; down *= k; } return up ? face : down; }

// ---------- drawing
const SUIT = ['♠', '♥', '♦', '♣'], RANK = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
function table(t) {
  // a polished wooden rail around deep green felt, lit from above, with a soft vignette and a fine nap
  const wood = g.createLinearGradient(0, 0, W, H); wood.addColorStop(0, '#7a4a26'); wood.addColorStop(0.5, '#5a331a'); wood.addColorStop(1, '#3e2210'); g.fillStyle = wood; rr(0, 0, W, H, 16); g.fill();
  g.save(); rr(0, 0, W, H, 16); g.clip(); g.globalAlpha = 0.18; g.strokeStyle = '#2a1408'; g.lineWidth = 1; for (let y = 3; y < H; y += 7) { g.beginPath(); for (let x = 0; x <= W; x += 16) g.lineTo(x, y + Math.sin(x * 0.03 + y) * 1.5); g.stroke(); } g.globalAlpha = 1; g.restore();
  const m = Math.max(10, Math.round(Math.min(W, H) * 0.022));
  g.save(); g.shadowColor = '#000a'; g.shadowBlur = 18; g.shadowOffsetY = 3; rr(m, m, W - 2 * m, H - 2 * m, 12); g.fillStyle = '#123d29'; g.fill(); g.restore();
  g.save(); rr(m, m, W - 2 * m, H - 2 * m, 12); g.clip();
  const gr = g.createRadialGradient(W / 2, H * 0.32, 30, W / 2, H * 0.55, Math.max(W, H) * 0.85); gr.addColorStop(0, '#3b9163'); gr.addColorStop(0.45, '#25704a'); gr.addColorStop(1, '#0c2f1f'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.globalAlpha = 0.06; g.strokeStyle = '#eafff0'; g.lineWidth = 1; for (let y = m; y < H; y += 4) { g.beginPath(); for (let x = 0; x <= W; x += 10) g.lineTo(x, y + Math.sin(x * 0.07 + y * 0.4) * 1.1); g.stroke(); } g.globalAlpha = 1;
  // a faint centre medallion
  g.strokeStyle = '#e8dcb81c'; g.lineWidth = 2; for (const r of [0.16, 0.2]) { g.beginPath(); g.arc(W / 2, H * 0.62, Math.min(W, H) * r, 0, 6.283); g.stroke(); }
  g.fillStyle = '#e8dcb814'; g.font = Math.round(Math.min(W, H) * 0.12) + 'px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('✦', W / 2, H * 0.62);
  const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75); vg.addColorStop(0, '#0000'); vg.addColorStop(1, '#0007'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
  g.restore();
  g.strokeStyle = '#d9b46a'; g.lineWidth = 2; rr(m - 1, m - 1, W - 2 * m + 2, H - 2 * m + 2, 13); g.stroke(); g.strokeStyle = '#2a140888'; g.lineWidth = 1; rr(m + 3, m + 3, W - 2 * m - 6, H - 2 * m - 6, 10); g.stroke();
}
function cardBack(x, y) {
  rr(x, y, cw, ch, cw * 0.1); g.fillStyle = '#fbf6ea'; g.fill(); g.strokeStyle = '#c9bfa8'; g.lineWidth = 1; g.stroke();
  const m = cw * 0.07; g.save(); rr(x + m, y + m, cw - 2 * m, ch - 2 * m, cw * 0.07); g.clip(); const gr = g.createLinearGradient(x, y, x + cw, y + ch); gr.addColorStop(0, '#8e1f3a'); gr.addColorStop(1, '#4c0f24'); g.fillStyle = gr; g.fillRect(x, y, cw, ch);
  g.strokeStyle = '#e8c27a99'; g.lineWidth = 1; const d = cw * 0.22; for (let k = -ch; k < cw + ch; k += d) { g.beginPath(); g.moveTo(x + k, y); g.lineTo(x + k + ch, y + ch); g.stroke(); g.beginPath(); g.moveTo(x + k, y + ch); g.lineTo(x + k + ch, y); g.stroke(); }
  g.fillStyle = '#f1d38c'; g.beginPath(); g.arc(x + cw / 2, y + ch / 2, cw * 0.17, 0, 6.283); g.fill(); g.fillStyle = '#6e1430'; g.font = '700 ' + Math.round(cw * 0.24) + 'px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('✦', x + cw / 2, y + ch / 2 + 1); g.restore();
  g.strokeStyle = '#e8c27a'; g.lineWidth = 1; rr(x + m, y + m, cw - 2 * m, ch - 2 * m, cw * 0.07); g.stroke();
}
function pip(suit, x, y, size) { g.fillStyle = suit === 1 || suit === 2 ? '#c8203a' : '#1d1d28'; g.font = size + 'px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(SUIT[suit], x, y + size * 0.04); }
function face(suit, rank, x, y, flip) { // court cards: original illustrated portraits, drawn upright and mirrored below like a real court card
  const w = cw * 0.66, h = ch * 0.62, fx = x + cw / 2 - w / 2, fy = y + ch / 2 - h / 2;
  const red = suit === 1 || suit === 2, robe = red ? '#a81d36' : '#23304f', robe2 = red ? '#d8435c' : '#3d5386', trim = '#e2b84a', skin = '#f4cda8', skinD = '#d9a47e';
  g.save(); if (flip) { g.translate(x + cw / 2, y + ch / 2); g.rotate(Math.PI); g.translate(-(x + cw / 2), -(y + ch / 2)); }
  // frame with a patterned ground
  const bg = g.createLinearGradient(fx, fy, fx, fy + h); bg.addColorStop(0, '#fff6dc'); bg.addColorStop(1, '#f3dfa8'); g.fillStyle = bg; g.fillRect(fx, fy, w, h);
  g.save(); g.beginPath(); g.rect(fx, fy, w, h); g.clip(); g.strokeStyle = '#d9b96a55'; g.lineWidth = 1; for (let k = -h; k < w + h; k += cw * 0.12) { g.beginPath(); g.moveTo(fx + k, fy); g.lineTo(fx + k + h, fy + h); g.stroke(); }
  const u = cw * 0.1, cx = x + cw / 2, cy = y + ch / 2 + u * 0.25;
  const half = (mirror) => { g.save(); if (mirror) { g.translate(cx, cy); g.rotate(Math.PI); g.translate(-cx, -cy); }
    // shoulders and robe
    const rg = g.createLinearGradient(cx - u * 2.4, 0, cx + u * 2.4, 0); rg.addColorStop(0, robe); rg.addColorStop(0.5, robe2); rg.addColorStop(1, robe);
    g.fillStyle = rg; g.beginPath(); g.moveTo(cx - u * 2.7, fy + h + u); g.quadraticCurveTo(cx - u * 2.5, cy + u * 1.1, cx - u * 1.0, cy + u * 1.25); g.lineTo(cx + u * 1.0, cy + u * 1.25); g.quadraticCurveTo(cx + u * 2.5, cy + u * 1.1, cx + u * 2.7, fy + h + u); g.closePath(); g.fill();
    g.strokeStyle = trim; g.lineWidth = Math.max(1, u * 0.16); g.beginPath(); g.moveTo(cx - u * 2.3, fy + h); g.quadraticCurveTo(cx - u * 2.1, cy + u * 1.4, cx - u * 0.9, cy + u * 1.55); g.stroke(); g.beginPath(); g.moveTo(cx + u * 2.3, fy + h); g.quadraticCurveTo(cx + u * 2.1, cy + u * 1.4, cx + u * 0.9, cy + u * 1.55); g.stroke();
    // collar
    g.fillStyle = '#fbf7ec'; g.beginPath(); g.moveTo(cx - u * 1.05, cy + u * 1.2); g.lineTo(cx, cy + u * 2.05); g.lineTo(cx + u * 1.05, cy + u * 1.2); g.closePath(); g.fill(); g.strokeStyle = '#c9b98f'; g.lineWidth = 0.8; g.stroke();
    if (rank === 13) { g.fillStyle = '#efe9dc'; g.beginPath(); g.ellipse(cx, cy + u * 0.95, u * 1.45, u * 1.0, 0, 0, Math.PI); g.fill(); g.strokeStyle = '#c8bfae'; g.stroke(); for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(cx + k * u * 0.5, cy + u * 1.1); g.lineTo(cx + k * u * 0.55, cy + u * 1.85); g.stroke(); } }
    if (rank === 12) { g.fillStyle = '#fbf7ec'; g.beginPath(); g.ellipse(cx, cy + u * 1.35, u * 1.25, u * 0.42, 0, 0, 6.283); g.fill(); g.fillStyle = trim; for (let k = -2; k <= 2; k++) { g.beginPath(); g.arc(cx + k * u * 0.42, cy + u * 1.62, u * 0.13, 0, 6.283); g.fill(); } }
    // hair
    g.fillStyle = rank === 12 ? '#7a4a22' : rank === 13 ? '#5a3a22' : '#3e2c1e'; g.beginPath(); g.ellipse(cx, cy - u * 0.05, u * (rank === 12 ? 1.6 : 1.42), u * (rank === 12 ? 1.75 : 1.5), 0, 0, 6.283); g.fill();
    // head with shading
    const hg = g.createRadialGradient(cx - u * 0.4, cy - u * 0.3, u * 0.2, cx, cy + u * 0.1, u * 1.4); hg.addColorStop(0, '#fbe0c4'); hg.addColorStop(1, skinD); g.fillStyle = hg; g.beginPath(); g.ellipse(cx, cy + u * 0.1, u * 1.08, u * 1.25, 0, 0, 6.283); g.fill();
    // eyes, brows, nose, mouth, cheeks
    g.fillStyle = '#2a2018'; g.beginPath(); g.ellipse(cx - u * 0.42, cy, u * 0.15, u * 0.11, 0, 0, 6.283); g.fill(); g.beginPath(); g.ellipse(cx + u * 0.42, cy, u * 0.15, u * 0.11, 0, 0, 6.283); g.fill();
    g.strokeStyle = '#4a3222'; g.lineWidth = Math.max(0.8, u * 0.1); g.beginPath(); g.moveTo(cx - u * 0.62, cy - u * 0.25); g.quadraticCurveTo(cx - u * 0.42, cy - u * 0.36, cx - u * 0.22, cy - u * 0.25); g.stroke(); g.beginPath(); g.moveTo(cx + u * 0.22, cy - u * 0.25); g.quadraticCurveTo(cx + u * 0.42, cy - u * 0.36, cx + u * 0.62, cy - u * 0.25); g.stroke();
    g.strokeStyle = skinD; g.beginPath(); g.moveTo(cx, cy + u * 0.1); g.lineTo(cx - u * 0.08, cy + u * 0.38); g.stroke();
    g.strokeStyle = '#a8453a'; g.lineWidth = Math.max(0.8, u * 0.11); g.beginPath(); g.arc(cx, cy + u * 0.45, u * 0.34, 0.25, Math.PI - 0.25); g.stroke();
    g.fillStyle = '#e88a7a55'; g.beginPath(); g.arc(cx - u * 0.7, cy + u * 0.35, u * 0.22, 0, 6.283); g.fill(); g.beginPath(); g.arc(cx + u * 0.7, cy + u * 0.35, u * 0.22, 0, 6.283); g.fill();
    if (rank === 13) { g.fillStyle = '#e9e3d6'; g.beginPath(); g.moveTo(cx - u * 0.75, cy + u * 0.62); g.quadraticCurveTo(cx, cy + u * 0.55, cx + u * 0.75, cy + u * 0.62); g.quadraticCurveTo(cx + u * 0.5, cy + u * 1.25, cx, cy + u * 1.35); g.quadraticCurveTo(cx - u * 0.5, cy + u * 1.25, cx - u * 0.75, cy + u * 0.62); g.fill(); }
    // headwear
    if (rank === 13) { const cg = g.createLinearGradient(0, cy - u * 2.1, 0, cy - u * 0.7); cg.addColorStop(0, '#f6d878'); cg.addColorStop(1, '#c9962a'); g.fillStyle = cg; g.beginPath(); g.moveTo(cx - u * 1.25, cy - u * 0.72); g.lineTo(cx - u * 1.3, cy - u * 1.8); g.lineTo(cx - u * 0.62, cy - u * 1.18); g.lineTo(cx, cy - u * 2.1); g.lineTo(cx + u * 0.62, cy - u * 1.18); g.lineTo(cx + u * 1.3, cy - u * 1.8); g.lineTo(cx + u * 1.25, cy - u * 0.72); g.closePath(); g.fill(); g.strokeStyle = '#8c6614'; g.lineWidth = 0.9; g.stroke(); g.fillStyle = '#b8203a'; for (const dx of [-0.85, 0, 0.85]) { g.beginPath(); g.arc(cx + dx * u, cy - u * 0.95, u * 0.17, 0, 6.283); g.fill(); } g.fillStyle = '#3a7bd5'; g.beginPath(); g.arc(cx, cy - u * 2.1, u * 0.15, 0, 6.283); g.fill(); }
    else if (rank === 12) { const cg = g.createLinearGradient(0, cy - u * 2.0, 0, cy - u * 0.8); cg.addColorStop(0, '#f6d878'); cg.addColorStop(1, '#c9962a'); g.fillStyle = cg; g.beginPath(); g.moveTo(cx - u * 1.08, cy - u * 0.82); g.lineTo(cx - u * 0.85, cy - u * 1.7); g.lineTo(cx - u * 0.32, cy - u * 1.15); g.lineTo(cx, cy - u * 2.0); g.lineTo(cx + u * 0.32, cy - u * 1.15); g.lineTo(cx + u * 0.85, cy - u * 1.7); g.lineTo(cx + u * 1.08, cy - u * 0.82); g.closePath(); g.fill(); g.strokeStyle = '#8c6614'; g.lineWidth = 0.9; g.stroke(); g.fillStyle = '#3a7bd5'; g.beginPath(); g.arc(cx, cy - u * 2.0, u * 0.16, 0, 6.283); g.fill(); g.fillStyle = '#c8203a'; g.beginPath(); g.arc(cx - u * 0.85, cy - u * 1.7, u * 0.12, 0, 6.283); g.fill(); g.beginPath(); g.arc(cx + u * 0.85, cy - u * 1.7, u * 0.12, 0, 6.283); g.fill(); }
    else { g.fillStyle = robe; g.beginPath(); g.moveTo(cx - u * 1.4, cy - u * 0.62); g.quadraticCurveTo(cx - u * 0.4, cy - u * 2.35, cx + u * 1.45, cy - u * 0.72); g.quadraticCurveTo(cx, cy - u * 1.05, cx - u * 1.4, cy - u * 0.62); g.closePath(); g.fill(); g.fillStyle = trim; g.fillRect(cx - u * 1.4, cy - u * 0.82, u * 2.8, u * 0.22); g.fillStyle = '#f7f2e6'; g.beginPath(); g.ellipse(cx + u * 1.05, cy - u * 1.8, u * 0.26, u * 0.85, 0.55, 0, 6.283); g.fill(); g.strokeStyle = '#c9b98f'; g.lineWidth = 0.7; g.stroke(); }
    // held item: king sword, queen flower, jack staff
    g.save(); g.translate(cx + u * 1.75, cy + u * 1.0);
    if (rank === 13) { g.strokeStyle = '#d8dde6'; g.lineWidth = Math.max(1.2, u * 0.22); g.beginPath(); g.moveTo(0, u * 1.6); g.lineTo(0, -u * 1.6); g.stroke(); g.strokeStyle = trim; g.lineWidth = Math.max(1, u * 0.2); g.beginPath(); g.moveTo(-u * 0.5, u * 0.9); g.lineTo(u * 0.5, u * 0.9); g.stroke(); }
    else if (rank === 12) { g.strokeStyle = '#3c8a4a'; g.lineWidth = Math.max(1, u * 0.14); g.beginPath(); g.moveTo(0, u * 1.6); g.lineTo(0, -u * 0.3); g.stroke(); g.fillStyle = '#e0455f'; for (let k = 0; k < 5; k++) { const an = k * 1.2566; g.beginPath(); g.arc(Math.cos(an) * u * 0.3, -u * 0.6 + Math.sin(an) * u * 0.3, u * 0.24, 0, 6.283); g.fill(); } g.fillStyle = '#f6d878'; g.beginPath(); g.arc(0, -u * 0.6, u * 0.15, 0, 6.283); g.fill(); }
    else { g.strokeStyle = '#8a6234'; g.lineWidth = Math.max(1.2, u * 0.2); g.beginPath(); g.moveTo(0, u * 1.7); g.lineTo(0, -u * 1.9); g.stroke(); g.fillStyle = trim; g.beginPath(); g.arc(0, -u * 2.0, u * 0.22, 0, 6.283); g.fill(); }
    g.restore();
    g.restore(); };
  half(false);
  // divider and mirrored half
  g.strokeStyle = '#c9a24a'; g.lineWidth = 1; g.beginPath(); g.moveTo(fx, cy); g.lineTo(fx + w, cy); g.stroke();
  half(true);
  g.restore();
  g.strokeStyle = '#b8913a'; g.lineWidth = 1.6; g.strokeRect(fx, fy, w, h); g.strokeStyle = '#fff4cf'; g.lineWidth = 0.8; g.strokeRect(fx + 2.5, fy + 2.5, w - 5, h - 5);
  pip(suit, fx + w - u * 0.7, fy + h - u * 0.7, u * 1.05); g.restore();
}
function cardFace(x, y, c) {
  rr(x, y, cw, ch, cw * 0.1); const gr = g.createLinearGradient(x, y, x, y + ch); gr.addColorStop(0, '#fffdf7'); gr.addColorStop(1, '#f1e9d6'); g.fillStyle = gr; g.shadowColor = '#0006'; g.shadowBlur = 5; g.shadowOffsetY = 2; g.fill(); g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0; g.strokeStyle = '#bfb49a'; g.lineWidth = 1; g.stroke();
  const suit = R.suitOf(c), rank = R.rankOf(c), red = suit === 1 || suit === 2, col = red ? '#c8203a' : '#1d1d28', fs = Math.max(9, Math.round(cw * 0.3));
  g.fillStyle = col; g.font = '800 ' + fs + 'px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'top'; g.fillText(RANK[rank], x + cw * 0.17, y + ch * 0.04); pip(suit, x + cw * 0.17, y + ch * 0.04 + fs * 1.35, fs * 0.85);
  g.save(); g.translate(x + cw, y + ch); g.rotate(Math.PI); g.fillStyle = col; g.font = '800 ' + fs + 'px Georgia, serif'; g.textBaseline = 'top'; g.fillText(RANK[rank], cw * 0.17, ch * 0.04); pip(suit, cw * 0.17, ch * 0.04 + fs * 1.35, fs * 0.85); g.restore();
  if (rank >= 11) face(suit, rank, x, y, false);
  else if (rank === 1) { pip(suit, x + cw / 2, y + ch / 2, cw * 0.62); }
  else { const P = { 2: [[0, -1], [0, 1]], 3: [[0, -1], [0, 0], [0, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]], 7: [[-1, -1], [1, -1], [0, -0.5], [-1, 0], [1, 0], [-1, 1], [1, 1]], 8: [[-1, -1], [1, -1], [0, -0.5], [-1, 0], [1, 0], [0, 0.5], [-1, 1], [1, 1]], 9: [[-1, -1], [1, -1], [-1, -0.33], [1, -0.33], [0, 0], [-1, 0.33], [1, 0.33], [-1, 1], [1, 1]], 10: [[-1, -1], [1, -1], [0, -0.66], [-1, -0.33], [1, -0.33], [-1, 0.33], [1, 0.33], [0, 0.66], [-1, 1], [1, 1]] }[rank];
    for (const [px, py] of P) { g.save(); if (py > 0.2) { g.translate(x + cw / 2 + px * cw * 0.19, y + ch / 2 + py * ch * 0.3); g.rotate(Math.PI); g.translate(-(x + cw / 2 + px * cw * 0.19), -(y + ch / 2 + py * ch * 0.3)); } pip(suit, x + cw / 2 + px * cw * 0.19, y + ch / 2 + py * ch * 0.3, cw * 0.24); g.restore(); } }
}
function slot(x, y, label) { rr(x, y, cw, ch, cw * 0.1); g.fillStyle = '#00000022'; g.fill(); g.setLineDash([5, 4]); g.strokeStyle = '#e8dcb866'; g.lineWidth = 1.5; g.stroke(); g.setLineDash([]); if (label) { g.fillStyle = '#e8dcb855'; g.font = Math.round(cw * 0.42) + 'px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, x + cw / 2, y + ch / 2); } }
function glow(x, y, col) { g.save(); g.shadowColor = col; g.shadowBlur = 14; g.strokeStyle = col; g.lineWidth = 3; rr(x - 2, y - 2, cw + 4, ch + 4, cw * 0.12); g.stroke(); g.restore(); }
function burst(x, y, col, n = 16) { for (let i = 0; i < (reduce ? 4 : n); i++) { const a = Math.random() * 6.283, v = 50 + Math.random() * 160; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.9, col, r: 2 + Math.random() * 3 }); } }

function paint(t) {
  table(t); if (!s) return; const P = places();
  for (const p of P) {
    if (drag && inDrag(p)) continue;
    if (p.pile === 'stock') { if (s.stock.length) { for (let k = Math.min(2, s.stock.length - 1); k >= 0; k--) cardBack(p.x + k * 1.5, p.y - k * 1.5); if (s.stock.length > 1) { g.fillStyle = '#fff'; g.font = '700 11px system-ui'; g.textAlign = 'right'; g.fillText(String(s.stock.length), p.x + cw - 5, p.y + ch - 14); } } else slot(p.x, p.y, s.waste.length ? '↻' : ''); continue; }
    if (p.card === null || p.card === undefined) { slot(p.x, p.y, p.pile[0] === 'f' ? 'A' : ''); continue; }
    if (!p.up) cardBack(p.x, p.y); else cardFace(p.x, p.y, p.card);
  }
  if (sel) for (const p of P) if (p.pile === sel.from && p.i >= sel.i && (p.pile[0] !== 't' || p.up)) glow(p.x, p.y, '#ffe08a');
  if (hintM && t < hintUntil) for (const p of P) { if (p.pile === hintM.from && (hintM.from === 'stock' || p.i === hintM.i)) glow(p.x, p.y, '#7dffb0'); if (hintM.to && p.pile === hintM.to && (p.pile[0] !== 't' || p.i === R.pileOf(s, p.pile).length - 1 || p.i === -1)) glow(p.x, p.y, '#7dffb0'); }
  if (drag) { drag.cards.forEach((c, k) => cardFace(drag.x + 0, drag.y + k * ch * 0.3, c)); }
  for (const a of anim) { const k = Math.min(1, (t - a.t0) / a.dur), e = 1 - Math.pow(1 - k, 3); cardFace(a.x0 + (a.x1 - a.x0) * e, a.y0 + (a.y1 - a.y0) * e, a.card); }
  anim = anim.filter((a) => t - a.t0 < a.dur);
  for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.life -= 0.016; if (p.life <= 0) { parts.splice(i, 1); continue; } p.x += p.vx * 0.016; p.y += p.vy * 0.016; p.vy += 260 * 0.016; g.globalAlpha = Math.min(1, p.life * 1.6); g.fillStyle = p.col; g.fillRect(p.x, p.y, p.r, p.r * 1.4); } g.globalAlpha = 1;
}
const inDrag = (p) => drag && p.pile === drag.from && p.i >= drag.i && p.pile[0] === 't' ? true : drag && p.pile === drag.from && p.i === drag.i;

function hud() { if (!s) return; $('score').textContent = 'Score ' + s.score; const b = +store.get(BEST(s.draw)) || 0; $('best').textContent = 'Best ' + (b || '-'); $('moves').textContent = 'Moves ' + s.moves; const m = Math.floor(s.time / 60), sec = Math.floor(s.time % 60); $('time').textContent = m + ':' + String(sec).padStart(2, '0'); $('undo').disabled = !s.history.length; $('sub').textContent = (daily ? 'Daily deal' : 'Free deal') + ' · draw ' + s.draw; }
function events() { for (const e of s.events) { if (e.n <= seenEv) continue; seenEv = e.n;
  if (e.type === 'move') { beep(e.to[0] === 'f' ? 880 : 600); if (e.to[0] === 'f') { const p = places().find((q) => q.pile === e.to); if (p) burst(p.x + cw / 2, p.y + ch / 2, '#ffe08a', 12); } }
  else if (e.type === 'flip') beep(720, 0.05); else if (e.type === 'draw') beep(420, 0.05); else if (e.type === 'recycle') { beep(300, 0.1); $('msg').textContent = 'Deck turned over (pass ' + e.passes + ')'; }
  else if (e.type === 'won') win(); } saveGame(); hud(); }
function win() { autoRun = false; const b = +store.get(BEST(s.draw)) || 0, bonus = Math.max(0, 700 - Math.floor(s.time) * 2), total = s.score + bonus, isBest = total > b; if (isBest) store.set(BEST(s.draw), total); store.set(WINS, (+store.get(WINS) || 0) + 1);
  for (let i = 0; i < 6; i++) burst(W * (0.15 + i * 0.14), H * 0.35, ['#ffe08a', '#ff8aa8', '#8ad8ff'][i % 3], 26);
  panel(isBest ? 'You won! New best: ' + total : 'You won! Score ' + total, s.moves + ' moves in ' + $('time').textContent + '. Wins so far: ' + store.get(WINS) + '.', [['Deal again', () => newDeal()], ['Daily deal', () => { daily = true; newDeal(); }]]); beep(1046, 0.3); }
function afterMove() { events(); if (s.phase === 'play' && R.canAuto(s)) { autoRun = true; $('msg').textContent = 'All cards are face up: finishing for you.'; } }

// ---------- input
function hitAt(x, y) { const P = places(); let best = null; for (const p of P) if (x >= p.x && x <= p.x + cw && y >= p.y && y <= p.y + ch) best = p; return best; }
function tryMove(from, i, to) { if (R.move(s, from, i, to)) { sel = null; afterMove(); return true; } return false; }
function tapPile(p) {
  if (!started) return;
  if (p.pile === 'stock') { sel = undefined; R.drawCard(s); events(); return; }
  if (sel) { const same = sel.from === p.pile && sel.i === p.i; if (same) { sel = undefined; return; } if (tryMove(sel.from, sel.i, p.pile)) return; }
  if (p.i < 0 || (p.pile[0] === 't' && !p.up)) { sel = null; return; }
  const run = R.runAt(s, p.pile, p.i); if (!run) { sel = null; return; }
  const key = p.pile + ':' + p.i, now = performance.now();
  if (lastTap.key === key && now - lastTap.t < 380 && R.sendHome(s, p.pile, p.i)) { sel = null; lastTap.key = ''; afterMove(); return; }
  lastTap = { t: now, key }; sel = { from: p.pile, i: p.i }; beep(520, 0.04);
}
let downAt = null;
cv.addEventListener('pointerdown', (e) => { if (!started || s.phase !== 'play') return; const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, p = hitAt(x, y); downAt = { x, y, p, moved: false }; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', (e) => { if (!downAt || !downAt.p) return; const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; if (!downAt.moved && Math.hypot(x - downAt.x, y - downAt.y) > 7) { const p = downAt.p; const run = p.i >= 0 && p.pile !== 'stock' && !(p.pile[0] === 't' && !p.up) ? R.runAt(s, p.pile, p.i) : null; if (run) { drag = { from: p.pile, i: p.i, cards: run, dx: downAt.x - p.x, dy: downAt.y - p.y, x: 0, y: 0 }; sel = null; } downAt.moved = true; } if (drag) { drag.x = x - drag.dx; drag.y = y - drag.dy; } });
cv.addEventListener('pointerup', (e) => { if (!downAt) return; const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
  if (drag) { const cx = drag.x + cw / 2, cy = drag.y + ch / 2; let target = null, bd = 1e9; for (const to of ['f0', 'f1', 'f2', 'f3', 't0', 't1', 't2', 't3', 't4', 't5', 't6']) { if (!R.legal(s, drag.from, drag.i, to)) continue; const pile = R.pileOf(s, to); let tx, ty; if (to[0] === 'f') { tx = colX(3 + +to[1]); ty = yTop; } else { tx = colX(+to[1]); ty = yTab; let yy = yTab; for (let i = 0; i < pile.length; i++) yy += step(pile, i); ty = pile.length ? yy - step(pile, pile.length - 1) : yTab; } const d = Math.hypot(cx - tx - cw / 2, cy - ty - ch / 2); if (d < bd) { bd = d; target = to; } }
    if (target && bd < cw * 1.6) tryMove(drag.from, drag.i, target); drag = null; }
  else if (!downAt.moved && downAt.p) tapPile(downAt.p);
  downAt = null; });
cv.addEventListener('pointercancel', () => { drag = null; downAt = null; });

$('new').onclick = () => { daily = false; store.set('a2m.patience.daily', '0'); $('daily').setAttribute('aria-pressed', false); newDeal(); };
$('daily').onclick = () => { daily = !daily; store.set('a2m.patience.daily', daily ? '1' : '0'); $('daily').setAttribute('aria-pressed', daily); newDeal(); };
$('draw').onclick = () => { setDraw(draw === 1 ? 3 : 1); newDeal(); };
$('undo').onclick = () => { if (s && R.undo(s)) { sel = null; autoRun = false; events(); } };
$('hint').onclick = () => { if (!s || !started) return; hintM = R.hint(s); hintUntil = performance.now() / 1000 + 2.2; $('msg').textContent = hintM ? (hintM.from === 'stock' ? 'Turn a card from the deck.' : 'Try the glowing card.') : 'No moves left. Undo, or deal again.'; };
$('sound').onclick = (e) => { soundOn = !soundOn; e.target.textContent = soundOn ? 'Sound on' : 'Sound off'; beep(700); };
addEventListener('resize', layout);
addEventListener('keydown', (e) => { if (e.key === 'z' && (e.ctrlKey || e.metaKey)) { $('undo').click(); e.preventDefault(); } if (e.key === 'h') $('hint').click(); if (e.key === ' ' || e.key === 'd') { if (s && started) { R.drawCard(s); events(); } e.preventDefault(); } });

let last = performance.now(), autoAt = 0;
function frame(now) { const dt = Math.min(0.05, (now - last) / 1000), t = now / 1000; last = now; if (s && started && s.phase === 'play') s.time += dt; if (autoRun && s && now > autoAt) { autoAt = now + (reduce ? 40 : 110); if (!R.autoStep(s)) autoRun = false; events(); } if (s) hud(); paint(t); requestAnimationFrame(frame); }

// resume a saved game
setDraw(draw); $('daily').setAttribute('aria-pressed', daily); layout();
try { const raw = store.get(SAVE); if (raw && !q.get('new')) { const o = JSON.parse(raw); s = R.deal(1, o.draw); R.load(s, o.g); draw = o.draw; daily = !!o.daily; setDraw(draw); started = s.phase === 'play'; if (!started) intro(); } } catch (e) { console.debug('patience resume', e && e.message); }
if (!s) { s = R.deal(R.seedOf('patience|first'), draw); intro(); }
window.patience = { get state() { return s; }, get started() { return started; }, newDeal, hint: () => R.hint(s), move: (f, i, t) => { const ok = R.move(s, f, i, t); afterMove(); return ok; }, draw: () => { const ok = R.drawCard(s); events(); return ok; }, undo: () => R.undo(s), places: () => { const b = cv.getBoundingClientRect(); return places().map((p) => ({ ...p, x: b.left + p.x, y: b.top + p.y, w: cw, h: ch })); }, moves: () => R.allMoves(s) };
requestAnimationFrame(frame);
// one state shape for agents and the readout panel (games/verse-play.js)
window.verseGame && window.verseGame.register({ title: 'Patience', state: () => ({ phase: s.phase, over: s.phase === 'won', score: s.score, moves: s.moves, draw: s.draw, foundations: s.found.map((f) => f.length), daily, positions: { tab: s.tab, stock: s.stock, waste: s.waste, found: s.found } }) });

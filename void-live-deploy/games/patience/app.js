// Patience: solitaire on a warm card table. Rules live in /lib/patience/rules.js; this file draws and plays.
import * as R from '/lib/patience/rules.js';
import { createModes } from './modes-ui.js';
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

function panel(title, text, buttons) { if (arguments.length === 0) { ov.hidden = true; return; } ov.hidden = false; ov.replaceChildren(); const h = document.createElement('h2'), p = document.createElement('p'), row = document.createElement('div'); h.textContent = title; p.textContent = text; row.className = 'row'; for (const [label, fn] of buttons) { const b = document.createElement('button'); b.textContent = label; b.onclick = fn; row.append(b); } ov.append(h, p, row); }
function newDeal(seed) { s = R.deal(seed ?? (daily ? R.seedOf('patience|' + dayKey() + '|' + draw) : (Math.random() * 4294967296) >>> 0), draw); sel = null; hintM = null; anim = []; parts = []; seenEv = 0; started = true; autoRun = false; ov.hidden = true; $('msg').textContent = ''; layout(); saveGame(); hud(); }
function saveGame() { if (s) store.set(SAVE, JSON.stringify({ g: R.save(s), daily, draw })); }
function intro() { started = false; panel('Patience', 'Build the four foundations up from ace to king by suit. On the table, stack cards down in alternating colours. Tap a card to pick it up, then tap where it goes; or drag it. Double-tap a card to send it home. Tap the deck to turn cards.', [['Deal', () => newDeal()], ['Draw ' + (draw === 1 ? 3 : 1) + ' instead', () => { setDraw(draw === 1 ? 3 : 1); newDeal(); }]]); }
function setDraw(d) { draw = d; store.set('a2m.patience.draw', d); $('draw').textContent = 'Draw ' + d; $('draw').setAttribute('aria-pressed', d === 3); }

function layout() {
  const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1); W = Math.max(240, r.width); H = Math.max(240, r.height); cv.width = W * dpr; cv.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
  gap = Math.max(4, Math.round(W * 0.012)); cw = Math.floor((W - gap * 8) / 7); ch = Math.round(cw * 1.4);
  if (ch * 3.2 > H) { ch = Math.floor(H / 3.2); cw = Math.round(ch / 1.4); }
  if (H > W * 1.25) ch = Math.min(Math.round(cw * 1.95), Math.floor(H / 3.4)); // tall phone screens: taller cards so the table fills the height
  if (MODES && MODES.isMode()) { MODES.layout(W, H); return; }
  x0 = Math.round((W - (cw * 7 + gap * 6)) / 2); yTop = gap + 4; yTab = yTop + ch + gap + 6;
}
const colX = (i) => x0 + i * (cw + gap);
// positions of every pile and card, for drawing and hit tests
function places() {
  if (MODES && MODES.isMode() && s) return MODES.places(s);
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
function steps(col) { // face-up cards keep enough of their top strip to show rank and suit; face-down cards squeeze first
  const room = H - yTab - ch - 6; let down = ch * 0.16, face = ch * 0.3, minFace = ch * 0.23;
  if (H > W * 1.25) { face = ch * 0.78; down = ch * 0.42; } // spread short columns down tall screens
  const ups = col.slice(0, -1).filter((x) => x.up).length, downs = col.slice(0, -1).length - ups;
  if (ups * face + downs * down > room && downs) down = Math.max(ch * 0.07, (room - ups * face) / downs);
  if (ups * face + downs * down > room && ups) face = Math.max(minFace, (room - downs * down) / ups);
  if (ups * face + downs * down > room) { const k = room / (ups * face + downs * down); face *= k; down *= k; }
  return { face, down }; }
function step(col, i) { const st = steps(col); return col[i].up ? st.face : st.down; }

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
function suitPath(suit, x, y, r) { // original drawn suit shapes
  g.beginPath();
  if (suit === 1) { g.moveTo(x, y + r * 0.9); g.bezierCurveTo(x - r * 1.3, y + r * 0.05, x - r * 0.75, y - r * 1.05, x, y - r * 0.3); g.bezierCurveTo(x + r * 0.75, y - r * 1.05, x + r * 1.3, y + r * 0.05, x, y + r * 0.9); }
  else if (suit === 2) { g.moveTo(x, y - r); g.lineTo(x + r * 0.72, y); g.lineTo(x, y + r); g.lineTo(x - r * 0.72, y); g.closePath(); }
  else if (suit === 0) { g.moveTo(x, y - r); g.bezierCurveTo(x - r * 0.2, y - r * 0.3, x - r * 1.1, y - r * 0.1, x - r * 0.9, y + r * 0.4); g.bezierCurveTo(x - r * 0.75, y + r * 0.75, x - r * 0.25, y + r * 0.6, x - r * 0.12, y + r * 0.3); g.lineTo(x - r * 0.32, y + r); g.lineTo(x + r * 0.32, y + r); g.lineTo(x + r * 0.12, y + r * 0.3); g.bezierCurveTo(x + r * 0.25, y + r * 0.6, x + r * 0.75, y + r * 0.75, x + r * 0.9, y + r * 0.4); g.bezierCurveTo(x + r * 1.1, y - r * 0.1, x + r * 0.2, y - r * 0.3, x, y - r); }
  else { for (const [dx, dy] of [[0, -0.5], [-0.5, 0.18], [0.5, 0.18]]) { g.moveTo(x + dx * r + r * 0.42, y + dy * r); g.arc(x + dx * r, y + dy * r, r * 0.42, 0, 6.283); } g.moveTo(x - r * 0.1, y + r * 0.3); g.lineTo(x - r * 0.3, y + r); g.lineTo(x + r * 0.3, y + r); g.lineTo(x + r * 0.1, y + r * 0.3); }
}
function face(suit, rank, x, y, flip) { // court cards: one upright original illustrated portrait each (king, queen, jack), with a suit-coloured robe and an ornate gold frame
  const w = cw * 0.7, h = ch * 0.74, fx = x + cw / 2 - w / 2, fy = y + ch / 2 - h / 2, u = w / 10;
  const red = suit === 1 || suit === 2, robe = red ? '#9d1c34' : suit === 0 ? '#26345c' : '#1f4f3a', robe2 = red ? '#d4445e' : suit === 0 ? '#45598f' : '#3a7a5a';
  const trim = '#e2b84a', skin = '#f6d2ae', skinD = '#cf9a72', ink = '#2a2018';
  g.save();
  // ground: warm parchment with a faint suit watermark and rays
  const bg = g.createRadialGradient(fx + w / 2, fy + h * 0.42, u * 0.5, fx + w / 2, fy + h * 0.5, h * 0.7); bg.addColorStop(0, '#fff8e4'); bg.addColorStop(1, '#ecd49a'); g.fillStyle = bg; g.fillRect(fx, fy, w, h);
  g.save(); g.beginPath(); g.rect(fx, fy, w, h); g.clip();
  g.strokeStyle = '#c9a24a33'; g.lineWidth = 1; for (let k = 0; k < 16; k++) { const an = k * 0.3927; g.beginPath(); g.moveTo(fx + w / 2, fy + h * 0.42); g.lineTo(fx + w / 2 + Math.cos(an) * h, fy + h * 0.42 + Math.sin(an) * h); g.stroke(); }
  g.strokeStyle = '#b8903a3a'; g.lineWidth = 0.6; const dl = u * 0.9; for (let yy = fy; yy < fy + h + dl; yy += dl) for (let xx = fx; xx < fx + w + dl; xx += dl) { g.beginPath(); g.moveTo(xx, yy - dl / 2); g.lineTo(xx + dl / 2, yy); g.lineTo(xx, yy + dl / 2); g.lineTo(xx - dl / 2, yy); g.closePath(); g.stroke(); g.fillStyle = '#b8903a40'; g.beginPath(); g.arc(xx, yy, u * 0.07, 0, 6.283); g.fill(); }
  g.strokeStyle = '#b8903a55'; for (const [px, py, a0] of [[fx, fy, 0], [fx + w, fy, Math.PI / 2], [fx, fy + h, -Math.PI / 2], [fx + w, fy + h, Math.PI]]) for (const rr2 of [u * 0.9, u * 1.4]) { g.beginPath(); g.arc(px, py, rr2, a0, a0 + Math.PI / 2); g.stroke(); }
  g.globalAlpha = 0.1; suitPath(suit, fx + w / 2, fy + h * 0.45, u * 3.6); g.fillStyle = red ? '#c8203a' : '#1d1d28'; g.fill(); g.globalAlpha = 1;
  const cx = fx + w / 2, top = fy + h * 0.2;
  // cloak behind the shoulders
  g.fillStyle = red ? '#5e1022' : '#141d38'; g.beginPath(); g.moveTo(fx - u, fy + h + u); g.quadraticCurveTo(fx + u * 0.4, fy + h * 0.62, cx - u * 2.2, fy + h * 0.6); g.lineTo(cx + u * 2.2, fy + h * 0.6); g.quadraticCurveTo(fx + w - u * 0.4, fy + h * 0.62, fx + w + u, fy + h + u); g.closePath(); g.fill();
  // robe with folds
  const rg = g.createLinearGradient(fx, 0, fx + w, 0); rg.addColorStop(0, robe); rg.addColorStop(0.45, robe2); rg.addColorStop(1, robe); g.fillStyle = rg;
  g.beginPath(); g.moveTo(fx - u, fy + h + u); g.quadraticCurveTo(fx + u * 0.6, fy + h * 0.66, cx - u * 1.6, fy + h * 0.62); g.quadraticCurveTo(cx, fy + h * 0.72, cx + u * 1.6, fy + h * 0.62); g.quadraticCurveTo(fx + w - u * 0.6, fy + h * 0.66, fx + w + u, fy + h + u); g.closePath(); g.fill();
  g.fillStyle = '#f6dd8c55'; for (let yy = fy + h * 0.74, row = 0; yy < fy + h; yy += u * 0.55, row++) for (let xx = fx + (row % 2) * u * 0.3; xx < fx + w; xx += u * 0.6) { g.beginPath(); g.arc(xx, yy, u * 0.07, 0, 6.283); g.fill(); }
  g.strokeStyle = trim; g.lineWidth = Math.max(0.8, u * 0.16); g.beginPath(); g.moveTo(fx, fy + h * 0.97); g.lineTo(fx + w, fy + h * 0.97); g.stroke();
  g.strokeStyle = '#0004'; g.lineWidth = Math.max(0.6, u * 0.12); for (const dx of [-2.6, -1.3, 1.4, 2.7]) { g.beginPath(); g.moveTo(cx + dx * u, fy + h); g.quadraticCurveTo(cx + dx * u * 0.8, fy + h * 0.82, cx + dx * u * 0.6, fy + h * 0.7); g.stroke(); }
  // gold front panel with suit studs
  g.fillStyle = trim; g.beginPath(); g.moveTo(cx - u * 0.9, fy + h * 0.7); g.lineTo(cx + u * 0.9, fy + h * 0.7); g.lineTo(cx + u * 1.1, fy + h + u); g.lineTo(cx - u * 1.1, fy + h + u); g.closePath(); g.fill();
  for (let k = 0; k < 3; k++) { suitPath(suit, cx, fy + h * (0.76 + k * 0.08), u * 0.28); g.fillStyle = red ? '#9d1c34' : '#26345c'; g.fill(); }
  g.fillStyle = '#fff1b8'; for (const dx of [-0.62, 0.62]) for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(cx + dx * u, fy + h * (0.75 + k * 0.08), u * 0.08, 0, 6.283); g.fill(); }
  if (rank === 11) { g.fillStyle = '#5a3a1c'; g.fillRect(fx, fy + h * 0.86, w, u * 0.45); g.fillStyle = trim; g.fillRect(cx - u * 0.35, fy + h * 0.86 - u * 0.08, u * 0.7, u * 0.6); g.strokeStyle = '#7d5a10'; g.lineWidth = 0.6; g.strokeRect(cx - u * 0.35, fy + h * 0.86 - u * 0.08, u * 0.7, u * 0.6); }
  if (rank === 13) { g.strokeStyle = '#f6dd8c'; g.lineWidth = Math.max(0.6, u * 0.1); g.beginPath(); g.moveTo(cx - u * 1.5, fy + h * 0.72); g.quadraticCurveTo(cx, fy + h * 0.95, cx + u * 1.5, fy + h * 0.72); g.stroke(); g.fillStyle = '#c8203a'; g.beginPath(); g.arc(cx, fy + h * 0.86, u * 0.28, 0, 6.283); g.fill(); g.strokeStyle = trim; g.stroke(); }
  // fur or ermine collar
  if (rank === 12) { g.fillStyle = '#fbf7ee'; g.beginPath(); g.ellipse(cx, fy + h * 0.66, u * 2.1, u * 0.75, 0, 0, 6.283); g.fill(); g.strokeStyle = '#d8cfbd'; g.lineWidth = 0.7; g.stroke(); }
  else { g.fillStyle = '#f4efe2'; g.beginPath(); g.moveTo(cx - u * 1.9, fy + h * 0.6); g.quadraticCurveTo(cx, fy + h * 0.78, cx + u * 1.9, fy + h * 0.6); g.lineTo(cx + u * 1.6, fy + h * 0.66); g.quadraticCurveTo(cx, fy + h * 0.84, cx - u * 1.6, fy + h * 0.66); g.closePath(); g.fill(); if (rank === 13) { g.fillStyle = '#1d1d28'; for (const dx of [-1.2, 0, 1.2]) { g.beginPath(); g.ellipse(cx + dx * u, fy + h * 0.68, u * 0.1, u * 0.2, 0, 0, 6.283); g.fill(); } } }
  if (rank === 12) { g.fillStyle = trim; for (let k = -2; k <= 2; k++) { g.beginPath(); g.arc(cx + k * u * 0.5, fy + h * 0.7 + Math.abs(k) * -u * 0.04, u * 0.12, 0, 6.283); g.fill(); } g.fillStyle = '#3a7bd5'; g.beginPath(); g.arc(cx, fy + h * 0.72, u * 0.18, 0, 6.283); g.fill(); }
  // hair
  const hair = rank === 12 ? '#8a5226' : rank === 13 ? '#5b3a22' : '#3a2a1c';
  g.fillStyle = hair; if (rank === 12) { g.beginPath(); g.ellipse(cx, top + u * 1.6, u * 2.25, u * 2.7, 0, 0, 6.283); g.fill(); g.beginPath(); g.ellipse(cx - u * 1.9, top + u * 3.2, u * 0.55, u * 1.6, 0.2, 0, 6.283); g.fill(); g.beginPath(); g.ellipse(cx + u * 1.9, top + u * 3.2, u * 0.55, u * 1.6, -0.2, 0, 6.283); g.fill(); }
  else { g.beginPath(); g.ellipse(cx, top + u * 1.7, u * 1.85, u * 2.05, 0, 0, 6.283); g.fill(); }
  // ears
  g.fillStyle = skin; g.beginPath(); g.ellipse(cx - u * 1.45, top + u * 2.05, u * 0.3, u * 0.45, 0, 0, 6.283); g.fill(); g.beginPath(); g.ellipse(cx + u * 1.45, top + u * 2.05, u * 0.3, u * 0.45, 0, 0, 6.283); g.fill();
  // head with soft shading
  const hg = g.createRadialGradient(cx - u * 0.5, top + u * 1.4, u * 0.3, cx, top + u * 2.0, u * 2.0); hg.addColorStop(0, '#fde6cd'); hg.addColorStop(1, skinD); g.fillStyle = hg;
  g.beginPath(); g.moveTo(cx - u * 1.4, top + u * 1.5); g.bezierCurveTo(cx - u * 1.45, top + u * 3.3, cx - u * 0.8, top + u * 4.05, cx, top + u * 4.1); g.bezierCurveTo(cx + u * 0.8, top + u * 4.05, cx + u * 1.45, top + u * 3.3, cx + u * 1.4, top + u * 1.5); g.bezierCurveTo(cx + u * 1.2, top + u * 0.3, cx - u * 1.2, top + u * 0.3, cx - u * 1.4, top + u * 1.5); g.fill();
  g.strokeStyle = skinD; g.lineWidth = 0.7; g.stroke();
  // fringe
  g.fillStyle = hair; g.beginPath(); g.moveTo(cx - u * 1.4, top + u * 1.6); g.quadraticCurveTo(cx - u * 1.2, top + u * 0.5, cx, top + u * 0.55); g.quadraticCurveTo(cx + u * 1.2, top + u * 0.5, cx + u * 1.4, top + u * 1.6); g.quadraticCurveTo(cx + u * 0.8, top + u * 1.0, cx + u * 0.2, top + u * 1.25); g.quadraticCurveTo(cx - u * 0.5, top + u * 0.95, cx - u * 1.4, top + u * 1.6); g.fill();
  // eyes with whites, brows, nose, mouth, cheeks
  for (const dx of [-0.55, 0.55]) { g.fillStyle = '#fffaf2'; g.beginPath(); g.ellipse(cx + dx * u, top + u * 2.05, u * 0.3, u * 0.18, 0, 0, 6.283); g.fill(); g.fillStyle = rank === 12 ? '#3b6a4a' : '#3a4a6a'; g.beginPath(); g.arc(cx + dx * u, top + u * 2.05, u * 0.14, 0, 6.283); g.fill(); g.fillStyle = ink; g.beginPath(); g.arc(cx + dx * u, top + u * 2.05, u * 0.07, 0, 6.283); g.fill(); }
  g.strokeStyle = hair; g.lineWidth = Math.max(0.7, u * 0.1); g.beginPath(); g.moveTo(cx - u * 0.9, top + u * 1.72); g.quadraticCurveTo(cx - u * 0.55, top + u * 1.55, cx - u * 0.22, top + u * 1.72); g.stroke(); g.beginPath(); g.moveTo(cx + u * 0.22, top + u * 1.72); g.quadraticCurveTo(cx + u * 0.55, top + u * 1.55, cx + u * 0.9, top + u * 1.72); g.stroke();
  g.strokeStyle = skinD; g.lineWidth = 0.8; g.beginPath(); g.moveTo(cx + u * 0.02, top + u * 2.2); g.quadraticCurveTo(cx - u * 0.15, top + u * 2.65, cx + u * 0.1, top + u * 2.72); g.stroke();
  g.fillStyle = '#e88a7a66'; g.beginPath(); g.arc(cx - u * 0.9, top + u * 2.6, u * 0.28, 0, 6.283); g.fill(); g.beginPath(); g.arc(cx + u * 0.9, top + u * 2.6, u * 0.28, 0, 6.283); g.fill();
  if (rank === 11) { g.strokeStyle = '#3a2a1c'; g.lineWidth = Math.max(0.7, u * 0.09); g.beginPath(); g.moveTo(cx - u * 0.55, top + u * 2.95); g.quadraticCurveTo(cx, top + u * 2.85, cx + u * 0.55, top + u * 2.95); g.stroke(); }
  g.fillStyle = '#b8453c'; g.beginPath(); g.moveTo(cx - u * 0.42, top + u * 3.15); g.quadraticCurveTo(cx, top + u * 3.02, cx + u * 0.42, top + u * 3.15); g.quadraticCurveTo(cx, top + u * 3.5, cx - u * 0.42, top + u * 3.15); g.fill();
  // beards
  if (rank === 13) { g.fillStyle = '#e6e0d2'; g.beginPath(); g.moveTo(cx - u * 1.2, top + u * 2.9); g.quadraticCurveTo(cx - u * 1.3, top + u * 4.3, cx - u * 0.6, top + u * 4.9); g.quadraticCurveTo(cx, top + u * 5.4, cx + u * 0.6, top + u * 4.9); g.quadraticCurveTo(cx + u * 1.3, top + u * 4.3, cx + u * 1.2, top + u * 2.9); g.quadraticCurveTo(cx + u * 0.7, top + u * 3.3, cx + u * 0.55, top + u * 3.0); g.quadraticCurveTo(cx, top + u * 3.3, cx - u * 0.55, top + u * 3.0); g.quadraticCurveTo(cx - u * 0.7, top + u * 3.3, cx - u * 1.2, top + u * 2.9); g.fill(); g.strokeStyle = '#bdb5a4'; g.lineWidth = 0.6; for (const dx of [-0.5, 0, 0.5]) { g.beginPath(); g.moveTo(cx + dx * u, top + u * 3.8); g.lineTo(cx + dx * u * 1.1, top + u * 4.8); g.stroke(); } }
  // crowns and hat
  const gold = () => { const cg = g.createLinearGradient(0, top - u * 1.6, 0, top + u * 0.9); cg.addColorStop(0, '#fbe38a'); cg.addColorStop(0.5, '#e2b84a'); cg.addColorStop(1, '#a97a1c'); g.fillStyle = cg; };
  if (rank === 13) { gold(); g.beginPath(); g.moveTo(cx - u * 1.75, top + u * 0.85); g.lineTo(cx - u * 1.9, top - u * 0.9); g.lineTo(cx - u * 0.9, top + u * 0.05); g.lineTo(cx, top - u * 1.5); g.lineTo(cx + u * 0.9, top + u * 0.05); g.lineTo(cx + u * 1.9, top - u * 0.9); g.lineTo(cx + u * 1.75, top + u * 0.85); g.closePath(); g.fill(); g.strokeStyle = '#7d5a10'; g.lineWidth = 0.8; g.stroke();
    g.fillStyle = '#c9962a'; g.fillRect(cx - u * 1.8, top + u * 0.55, u * 3.6, u * 0.35); for (const [dx, c] of [[-1.0, '#c8203a'], [0, '#3a7bd5'], [1.0, '#2e8b57']]) { g.fillStyle = c; g.beginPath(); g.arc(cx + dx * u, top + u * 0.72, u * 0.17, 0, 6.283); g.fill(); } g.fillStyle = '#c8203a'; for (const dx of [-1.9, 1.9]) { g.beginPath(); g.arc(cx + dx * u, top - u * 0.95, u * 0.18, 0, 6.283); g.fill(); } g.fillStyle = '#3a7bd5'; g.beginPath(); g.arc(cx, top - u * 1.55, u * 0.2, 0, 6.283); g.fill(); }
  else if (rank === 12) { gold(); g.beginPath(); g.moveTo(cx - u * 1.45, top + u * 0.8); g.quadraticCurveTo(cx - u * 1.6, top - u * 0.2, cx - u * 1.15, top - u * 1.0); g.lineTo(cx - u * 0.45, top - u * 0.1); g.lineTo(cx, top - u * 1.45); g.lineTo(cx + u * 0.45, top - u * 0.1); g.lineTo(cx + u * 1.15, top - u * 1.0); g.quadraticCurveTo(cx + u * 1.6, top - u * 0.2, cx + u * 1.45, top + u * 0.8); g.closePath(); g.fill(); g.strokeStyle = '#7d5a10'; g.lineWidth = 0.8; g.stroke();
    g.fillRect(cx - u * 1.5, top + u * 0.55, u * 3.0, u * 0.3); for (const [dx, dy, c] of [[-1.15, -1.05, '#c8203a'], [0, -1.5, '#3a7bd5'], [1.15, -1.05, '#c8203a']]) { g.fillStyle = c; g.beginPath(); g.arc(cx + dx * u, top + dy * u, u * 0.17, 0, 6.283); g.fill(); } for (const dx of [-0.6, 0, 0.6]) { g.fillStyle = '#fffaf0'; g.beginPath(); g.arc(cx + dx * u, top + u * 0.7, u * 0.09, 0, 6.283); g.fill(); } }
  else { g.fillStyle = robe; g.beginPath(); g.moveTo(cx - u * 2.0, top + u * 1.05); g.quadraticCurveTo(cx - u * 1.4, top - u * 1.0, cx + u * 0.6, top - u * 0.75); g.quadraticCurveTo(cx + u * 2.1, top - u * 0.5, cx + u * 1.9, top + u * 0.9); g.quadraticCurveTo(cx, top + u * 0.35, cx - u * 2.0, top + u * 1.05); g.closePath(); g.fill(); g.strokeStyle = '#0006'; g.lineWidth = 0.7; g.stroke();
    g.fillStyle = trim; g.beginPath(); g.moveTo(cx - u * 2.0, top + u * 1.05); g.quadraticCurveTo(cx, top + u * 0.35, cx + u * 1.9, top + u * 0.9); g.lineTo(cx + u * 1.85, top + u * 1.15); g.quadraticCurveTo(cx, top + u * 0.62, cx - u * 1.95, top + u * 1.3); g.closePath(); g.fill();
    g.fillStyle = '#fbf7ee'; g.beginPath(); g.moveTo(cx + u * 0.9, top - u * 0.7); g.quadraticCurveTo(cx + u * 2.6, top - u * 2.4, cx + u * 1.5, top - u * 0.2); g.quadraticCurveTo(cx + u * 1.2, top - u * 0.4, cx + u * 0.9, top - u * 0.7); g.fill(); g.strokeStyle = '#c9b98f'; g.lineWidth = 0.6; g.stroke(); g.fillStyle = '#c8203a'; g.beginPath(); g.arc(cx + u * 0.95, top - u * 0.55, u * 0.16, 0, 6.283); g.fill(); }
  // held items: king holds a sword upright, queen a rose, jack a halberd
  if (rank === 13) { const sx = fx + w - u * 1.25; g.fillStyle = '#e4e9f0'; g.beginPath(); g.moveTo(sx - u * 0.22, fy + h * 0.9); g.lineTo(sx - u * 0.22, fy + h * 0.36); g.lineTo(sx, fy + h * 0.28); g.lineTo(sx + u * 0.22, fy + h * 0.36); g.lineTo(sx + u * 0.22, fy + h * 0.9); g.closePath(); g.fill(); g.strokeStyle = '#8d97a8'; g.lineWidth = 0.6; g.stroke();
    g.fillStyle = trim; g.fillRect(sx - u * 0.75, fy + h * 0.9, u * 1.5, u * 0.28); g.fillStyle = '#6b4423'; g.fillRect(sx - u * 0.15, fy + h * 0.93, u * 0.3, u * 0.9); g.fillStyle = trim; g.beginPath(); g.arc(sx, fy + h * 0.93 + u * 1.0, u * 0.22, 0, 6.283); g.fill(); g.fillStyle = skin; g.beginPath(); g.arc(sx, fy + h * 0.97, u * 0.42, 0, 6.283); g.fill(); }
  else if (rank === 12) { const sx = fx + u * 1.3; g.strokeStyle = '#3c8a4a'; g.lineWidth = Math.max(1, u * 0.14); g.beginPath(); g.moveTo(sx, fy + h * 0.98); g.quadraticCurveTo(sx + u * 0.2, fy + h * 0.8, sx, fy + h * 0.66); g.stroke(); g.fillStyle = '#3c8a4a'; g.beginPath(); g.ellipse(sx + u * 0.45, fy + h * 0.84, u * 0.4, u * 0.18, -0.5, 0, 6.283); g.fill();
    for (const [r, c] of [[0.62, '#a8163a'], [0.42, '#d8324f'], [0.22, '#f06a7c']]) { g.fillStyle = c; g.beginPath(); g.arc(sx, fy + h * 0.62, u * r, 0, 6.283); g.fill(); } g.strokeStyle = '#7a0f28'; g.lineWidth = 0.6; g.beginPath(); g.arc(sx, fy + h * 0.62, u * 0.3, 0.3, 4.5); g.stroke(); g.fillStyle = skin; g.beginPath(); g.arc(sx, fy + h * 0.95, u * 0.4, 0, 6.283); g.fill(); }
  else { const sx = fx + u * 1.25; g.strokeStyle = '#7a5430'; g.lineWidth = Math.max(1.2, u * 0.24); g.beginPath(); g.moveTo(sx, fy + h + u); g.lineTo(sx, fy + h * 0.3); g.stroke(); g.fillStyle = '#d8dde6'; g.beginPath(); g.moveTo(sx - u * 0.18, fy + h * 0.36); g.lineTo(sx, fy + h * 0.2); g.lineTo(sx + u * 0.18, fy + h * 0.36); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(sx + u * 0.1, fy + h * 0.34); g.quadraticCurveTo(sx + u * 1.1, fy + h * 0.42, sx + u * 0.1, fy + h * 0.58); g.closePath(); g.fill(); g.strokeStyle = '#8d97a8'; g.lineWidth = 0.6; g.stroke(); g.fillStyle = skin; g.beginPath(); g.arc(sx, fy + h * 0.8, u * 0.4, 0, 6.283); g.fill(); }
  g.restore();
  // ornate frame: gold band, inner line, corner flourishes
  g.strokeStyle = '#a97a1c'; g.lineWidth = Math.max(2, u * 0.45); g.strokeRect(fx, fy, w, h); g.strokeStyle = '#f6dd8c'; g.lineWidth = 0.8; g.strokeRect(fx - u * 0.12, fy - u * 0.12, w + u * 0.24, h + u * 0.24); g.strokeStyle = '#fff4cf'; g.lineWidth = 0.8; g.strokeRect(fx + u * 0.3, fy + u * 0.3, w - u * 0.6, h - u * 0.6);
  g.fillStyle = '#fff1b8'; for (let xx = fx + u * 0.8; xx < fx + w - u * 0.5; xx += u * 0.55) for (const yy of [fy, fy + h]) { g.beginPath(); g.arc(xx, yy, u * 0.1, 0, 6.283); g.fill(); }
  for (let yy = fy + u * 0.8; yy < fy + h - u * 0.5; yy += u * 0.55) for (const xx of [fx, fx + w]) { g.beginPath(); g.arc(xx, yy, u * 0.1, 0, 6.283); g.fill(); }
  g.fillStyle = '#f6dd8c'; g.strokeStyle = '#7d5a10'; g.lineWidth = 0.6; for (const [px, py] of [[fx, fy], [fx + w, fy], [fx, fy + h], [fx + w, fy + h]]) { g.save(); g.translate(px, py); g.rotate(Math.PI / 4); g.fillRect(-u * 0.36, -u * 0.36, u * 0.72, u * 0.72); g.strokeRect(-u * 0.36, -u * 0.36, u * 0.72, u * 0.72); g.restore(); g.fillStyle = '#c8203a'; g.beginPath(); g.arc(px, py, u * 0.14, 0, 6.283); g.fill(); g.fillStyle = '#f6dd8c'; }
  for (const [px, py] of [[fx + w / 2, fy], [fx + w / 2, fy + h], [fx, fy + h / 2], [fx + w, fy + h / 2]]) { g.fillStyle = '#fff6dc'; g.beginPath(); g.arc(px, py, u * 0.42, 0, 6.283); g.fill(); g.strokeStyle = '#7d5a10'; g.stroke(); suitPath(suit, px, py, u * 0.26); g.fillStyle = red ? '#c8203a' : '#1d1d28'; g.fill(); }
  g.restore();
}function cardFace(x, y, c) {
  rr(x, y, cw, ch, cw * 0.1); const gr = g.createLinearGradient(x, y, x, y + ch); gr.addColorStop(0, '#fffdf7'); gr.addColorStop(1, '#f1e9d6'); g.fillStyle = gr; g.shadowColor = '#0006'; g.shadowBlur = 5; g.shadowOffsetY = 2; g.fill(); g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0; g.strokeStyle = '#bfb49a'; g.lineWidth = 1; g.stroke();
  const suit = R.suitOf(c), rank = R.rankOf(c), red = suit === 1 || suit === 2, col = red ? '#c8203a' : '#1d1d28', fs = Math.max(9, Math.round(cw * 0.3));
  if (rank >= 11) { face(suit, rank, x, y, false); }
  // corner indices go on top of the court portrait and stay inside the top strip, so a stacked card always shows its rank and suit
  const idx = () => { const band = ch * 0.2; g.fillStyle = '#fffdf7e6'; rr(cw * 0.035, ch * 0.018, cw * 0.5, band - ch * 0.03, cw * 0.05); if (rank >= 11) g.fill(); g.fillStyle = col; g.font = '800 ' + Math.round(fs * 0.92) + 'px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(RANK[rank], cw * (rank === 10 ? 0.18 : 0.14), band * 0.5); pip(suit, cw * 0.39, band * 0.5, fs * 0.72); };
  g.save(); g.translate(x, y); idx(); g.restore(); g.save(); g.translate(x + cw, y + ch); g.rotate(Math.PI); idx(); g.restore();
  if (rank === 1) { pip(suit, x + cw / 2, y + ch / 2, cw * 0.62); }
  else if (rank !== 1 && rank < 11) { const P = { 2: [[0, -1], [0, 1]], 3: [[0, -1], [0, 0], [0, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]], 7: [[-1, -1], [1, -1], [0, -0.5], [-1, 0], [1, 0], [-1, 1], [1, 1]], 8: [[-1, -1], [1, -1], [0, -0.5], [-1, 0], [1, 0], [0, 0.5], [-1, 1], [1, 1]], 9: [[-1, -1], [1, -1], [-1, -0.33], [1, -0.33], [0, 0], [-1, 0.33], [1, 0.33], [-1, 1], [1, 1]], 10: [[-1, -1], [1, -1], [0, -0.66], [-1, -0.33], [1, -0.33], [-1, 0.33], [1, 0.33], [0, 0.66], [-1, 1], [1, 1]] }[rank];
    for (const [px, py] of P) { g.save(); if (py > 0.2) { g.translate(x + cw / 2 + px * cw * 0.19, y + ch / 2 + py * ch * 0.3); g.rotate(Math.PI); g.translate(-(x + cw / 2 + px * cw * 0.19), -(y + ch / 2 + py * ch * 0.3)); } pip(suit, x + cw / 2 + px * cw * 0.19, y + ch / 2 + py * ch * 0.3, cw * 0.24); g.restore(); } }
}
function slot(x, y, label) { rr(x, y, cw, ch, cw * 0.1); const sg = g.createLinearGradient(x, y, x, y + ch); sg.addColorStop(0, '#00000038'); sg.addColorStop(1, '#00000018'); g.fillStyle = sg; g.fill(); g.save(); rr(x + 1.5, y + 1.5, cw - 3, ch - 3, cw * 0.09); g.clip(); g.strokeStyle = '#00000055'; g.lineWidth = 3; rr(x, y, cw, ch * 0.2, cw * 0.1); g.stroke(); g.restore(); g.strokeStyle = '#e8dcb8aa'; g.lineWidth = 1.5; rr(x, y, cw, ch, cw * 0.1); g.stroke(); g.strokeStyle = '#e8dcb833'; g.lineWidth = 1; rr(x + 4, y + 4, cw - 8, ch - 8, cw * 0.07); g.stroke(); if (label) { g.fillStyle = '#e8dcb855'; g.font = Math.round(cw * 0.42) + 'px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, x + cw / 2, y + ch / 2); } }
function glow(x, y, col) { g.save(); g.shadowColor = col; g.shadowBlur = 14; g.strokeStyle = col; g.lineWidth = 3; rr(x - 2, y - 2, cw + 4, ch + 4, cw * 0.12); g.stroke(); g.restore(); }
function burst(x, y, col, n = 16) { for (let i = 0; i < (reduce ? 4 : n); i++) { const a = Math.random() * 6.283, v = 50 + Math.random() * 160; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.9, col, r: 2 + Math.random() * 3 }); } }

function paint(t) {
  table(t); if (!s) return; if (MODES && MODES.isMode()) { MODES.paint(g, s, t, hintM, hintUntil / 1000); return; } const P = places();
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

function hud() { if (MODES && MODES.isMode()) { MODES.hud(); if (s) { const m = Math.floor(s.time / 60), sec = Math.floor(s.time % 60); $('time').textContent = m + ':' + String(sec).padStart(2, '0'); $('moves').textContent = 'Moves ' + s.moves; $('undo').disabled = !s.history.length; } return; } if (!s) return; $('score').textContent = 'Score ' + s.score; const b = +store.get(BEST(s.draw)) || 0; $('best').textContent = 'Best ' + (b || '-'); $('moves').textContent = 'Moves ' + s.moves; const m = Math.floor(s.time / 60), sec = Math.floor(s.time % 60); $('time').textContent = m + ':' + String(sec).padStart(2, '0'); $('undo').disabled = !s.history.length; $('sub').textContent = (daily ? 'Daily deal' : 'Free deal') + ' · draw ' + s.draw; }
function events() { for (const e of s.events) { if (e.n <= seenEv) continue; seenEv = e.n;
  if (e.type === 'move') { beep(e.to[0] === 'f' ? 880 : 600); if (e.to[0] === 'f') { const p = places().find((q) => q.pile === e.to); if (p) burst(p.x + cw / 2, p.y + ch / 2, '#ffe08a', 12); } }
  else if (e.type === 'flip') beep(720, 0.05); else if (e.type === 'draw') beep(420, 0.05); else if (e.type === 'recycle') { beep(300, 0.1); $('msg').textContent = 'Deck turned over (pass ' + e.passes + ')'; }
  else if (e.type === 'won') win(); } saveGame(); hud(); }
function win() { autoRun = false; const b = +store.get(BEST(s.draw)) || 0, bonus = Math.max(0, 700 - Math.floor(s.time) * 2), total = s.score + bonus, isBest = total > b; if (isBest) store.set(BEST(s.draw), total); store.set(WINS, (+store.get(WINS) || 0) + 1);
  for (let i = 0; i < 6; i++) burst(W * (0.15 + i * 0.14), H * 0.35, ['#ffe08a', '#ff8aa8', '#8ad8ff'][i % 3], 26);
  panel(isBest ? 'You won. New best: ' + total : 'You won. Score ' + total, s.moves + ' moves in ' + $('time').textContent + '. Wins so far: ' + store.get(WINS) + '.', [['Deal again', () => newDeal()], ['Daily deal', () => { daily = true; newDeal(); }]]); beep(1046, 0.3); }
function afterMove() { events(); if (s.phase === 'play' && R.canAuto(s)) { autoRun = true; $('msg').textContent = 'All cards are face up: finishing for you.'; } }

// ---------- input
function hitAt(x, y) { if (MODES && MODES.isMode() && s) return MODES.hitAt(s, x, y); const P = places(); let best = null; for (const p of P) if (x >= p.x && x <= p.x + cw && y >= p.y && y <= p.y + ch) best = p; return best; }
function tryMove(from, i, to) { if (R.move(s, from, i, to)) { sel = null; afterMove(); return true; } return false; }
function tapPile(p) {
  if (!started) return;
  if (MODES.isMode()) { MODES.tap(p); return; }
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
cv.addEventListener('pointermove', (e) => { if (!downAt || !downAt.p) return; const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; if (!downAt.moved && Math.hypot(x - downAt.x, y - downAt.y) > 7) { const p = downAt.p; const run = p.i >= 0 && p.pile !== 'stock' && !(p.pile[0] === 't' && !p.up) ? R.runAt(s, p.pile, p.i) : null; if (MODES.isMode()) { const d = MODES.startDrag(p); if (d) { drag = { ...d, dx: downAt.x - p.x, dy: downAt.y - p.y, x: 0, y: 0, mode: true }; } downAt.moved = true; return; } if (run) { drag = { from: p.pile, i: p.i, cards: run, dx: downAt.x - p.x, dy: downAt.y - p.y, x: 0, y: 0 }; sel = null; } downAt.moved = true; } if (drag) { drag.x = x - drag.dx; drag.y = y - drag.dy; } });
cv.addEventListener('pointerup', (e) => { if (!downAt) return; const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
  if (drag && drag.mode) { MODES.endDrag(drag, drag.x + cw / 2, drag.y + ch / 2); drag = null; }
  else if (drag) { const cx = drag.x + cw / 2, cy = drag.y + ch / 2; let target = null, bd = 1e9; for (const to of ['f0', 'f1', 'f2', 'f3', 't0', 't1', 't2', 't3', 't4', 't5', 't6']) { if (!R.legal(s, drag.from, drag.i, to)) continue; const pile = R.pileOf(s, to); let tx, ty; if (to[0] === 'f') { tx = colX(3 + +to[1]); ty = yTop; } else { tx = colX(+to[1]); ty = yTab; let yy = yTab; for (let i = 0; i < pile.length; i++) yy += step(pile, i); ty = pile.length ? yy - step(pile, pile.length - 1) : yTab; } const d = Math.hypot(cx - tx - cw / 2, cy - ty - ch / 2); if (d < bd) { bd = d; target = to; } }
    if (target && bd < cw * 1.6) tryMove(drag.from, drag.i, target); drag = null; }
  else if (!downAt.moved && downAt.p) tapPile(downAt.p);
  downAt = null; });
cv.addEventListener('pointercancel', () => { drag = null; downAt = null; });

$('new').onclick = () => { if (MODES.isMode()) { daily = false; MODES.newDeal(); return; } daily = false; store.set('a2m.patience.daily', '0'); $('daily').setAttribute('aria-pressed', false); newDeal(); };
$('daily').onclick = () => { daily = !daily; store.set('a2m.patience.daily', daily ? '1' : '0'); $('daily').setAttribute('aria-pressed', daily); newDeal(); };
$('draw').onclick = () => { if (MODES.isMode()) { MODES.cycleSpider(); return; } setDraw(draw === 1 ? 3 : 1); newDeal(); };
$('undo').onclick = () => { if (MODES.isMode()) { MODES.undo(); return; } if (s && R.undo(s)) { sel = null; autoRun = false; events(); } };
$('hint').onclick = () => { if (MODES.isMode()) { if (s && started) MODES.hint(); return; } if (!s || !started) return; hintM = R.hint(s); hintUntil = performance.now() / 1000 + 2.2; $('msg').textContent = hintM ? (hintM.from === 'stock' ? 'Turn a card from the deck.' : 'Try the glowing card.') : 'No moves left. Undo, or deal again.'; };
$('sound').onclick = (e) => { soundOn = !soundOn; e.target.textContent = soundOn ? 'Sound on' : 'Sound off'; beep(700); };
addEventListener('resize', layout);
addEventListener('keydown', (e) => { if (e.key === 'z' && (e.ctrlKey || e.metaKey)) { $('undo').click(); e.preventDefault(); } if (e.key === 'h') $('hint').click(); if (e.key === ' ' || e.key === 'd') { if (s && started) { if (MODES.isMode()) MODES.tap({ pile: 'stock', i: 0 }); else { R.drawCard(s); events(); } } e.preventDefault(); } });

let last = performance.now(), autoAt = 0;
function frame(now) { const dt = Math.min(0.05, (now - last) / 1000), t = now / 1000; last = now; if (s && started && s.phase === 'play') s.time += dt; if (autoRun && s && now > autoAt) { autoAt = now + (reduce ? 40 : 110); if (!R.autoStep(s)) autoRun = false; events(); } if (s) hud(); paint(t); requestAnimationFrame(frame); }

let MODES = null;
MODES = createModes({ cv, $, panel, store, panel0: () => { ov.hidden = true; },
  draw: { cardBack: (x, y) => cardBack(x, y), cardFace: (x, y, c) => cardFace(x, y, c), slot: (x, y, l) => slot(x, y, l), glow: (x, y, c) => glow(x, y, c) },
  baseEvents: () => { for (const e of s.events) { if (e.n <= seenEv) continue; seenEv = e.n; if (e.type === 'move' || e.type === 'remove') beep(640); else if (e.type === 'flip') beep(720, 0.05); else if (e.type === 'draw') beep(420, 0.05); else if (e.type === 'won') MODES.won(); } },
  get: () => ({ s, daily, draw, size: (w, h) => { cw = w; ch = h; }, setState: (st) => { s = st; }, reset: (keep) => { sel = null; hintM = null; anim = []; parts = []; seenEv = 0; if (!keep) started = true; autoRun = false; $('msg').textContent = ''; }, started: (v) => { started = v; }, layout: () => layout(), saveKlondike: () => saveGame(), klondikeIntro: () => { s = R.deal((Math.random() * 4294967296) >>> 0, draw); started = false; intro(); }, setHint: (h) => { hintM = h; hintUntil = performance.now() + 2200; } }) });
$('games').onclick = () => MODES.picker();
// resume a saved game
setDraw(draw); $('daily').setAttribute('aria-pressed', daily); layout();
try { const raw = store.get(SAVE); if (raw && !q.get('new')) { const o = JSON.parse(raw); s = R.deal(1, o.draw); R.load(s, o.g); draw = o.draw; daily = !!o.daily; setDraw(draw); started = s.phase === 'play'; if (!started) intro(); } } catch (e) { console.debug('patience resume', e && e.message); }
if (!s) { s = R.deal(R.seedOf('patience|first'), draw); intro(); }
if (q.get('mode') && q.get('mode') !== 'klondike') MODES.setMode(q.get('mode'), !q.get('seed'));
else if (!q.get('mode') && MODES.savedMode() && MODES.savedMode() !== 'klondike' && !q.get('new')) MODES.setMode(MODES.savedMode(), false);
if (q.get('seed') && MODES.isMode()) { MODES.newDeal(+q.get('seed')); started = true; }
window.patience = { get mode() { return MODES.mode; }, setMode: (m) => MODES.setMode(m, true), modeMove: (f, i, t) => MODES, get state() { return s; }, get started() { return started; }, newDeal, hint: () => R.hint(s), move: (f, i, t) => { const ok = R.move(s, f, i, t); afterMove(); return ok; }, draw: () => { const ok = R.drawCard(s); events(); return ok; }, undo: () => R.undo(s), places: () => { const b = cv.getBoundingClientRect(); return places().map((p) => ({ ...p, x: b.left + p.x, y: b.top + p.y, w: cw, h: ch })); }, moves: () => (MODES.isMode() ? MODES.M.allMoves(s) : R.allMoves(s)) };
requestAnimationFrame(frame);
// one state shape for agents and the readout panel (games/verse-play.js)
window.verseGame && window.verseGame.register({ title: 'Patience', state: () => ({ phase: s.phase, over: s.phase === 'won', score: s.score, moves: s.moves, draw: s.draw, foundations: s.found.map((f) => f.length), daily, mode: MODES.mode, positions: { tab: s.tab, stock: s.stock, waste: s.waste, found: s.found } }) });

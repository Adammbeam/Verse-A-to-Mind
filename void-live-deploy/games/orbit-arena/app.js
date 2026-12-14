// Orbit Arena page: draws the arena, reads keys, touch and the pad, keeps bests. The rules live in /lib/orbit-arena/engine.js.
// Built on Verse's own games: the shared arcade sound setting and square-wave beep, Starfall Stacks' page layout and Verse Pong's
// head-to-head idea, widened to the whole duel family (Spacewar!, Computer Space, Tank, Combat). window.orbitArena gives agents the same game.
import { createArena, SIZE, PHYS, MODES } from '/lib/orbit-arena/engine.js';

const $ = (id) => document.getElementById(id);
const cv = $('c'), cx = cv.getContext('2d'), stage = $('stage'), overlay = $('overlay'), panel = $('panel');
const STATS_KEY = 'a2m.orbit-arena.stats.v1', SOUND_KEY = 'a2m.void.arcade.sound.v1';
const store = (() => { try { return window.localStorage; } catch (_) { return null; } })();
const readJ = (k, d) => { try { return JSON.parse(store.getItem(k)) || d; } catch (_) { return d; } };
const writeJ = (k, v) => { try { store.setItem(k, JSON.stringify(v)); } catch (_) {} };
let stats = readJ(STATS_KEY, { games: 0, best: {} });
const calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const COL = [{ main: '#6ff3ff', deep: '#0a6c8a', hi: '#e8fdff', glow: '#39d9ff' }, { main: '#ff8ad8', deep: '#7a1f6a', hi: '#fff0fa', glow: '#ff5fc8' }];
let mode = 'duel', foe = 'normal', g = createArena({ mode, p2: 'verse', level: foe }), paused = true, last = 0, acc = 0, shake = 0, side = 560, k = 0.7, dpr = 1;
let fx = [], rings = [], seen = new WeakSet(), bg = null, mazeLayer = null, mazeFor = null, banner = null;

let audio = null, muted = true;
try { muted = store.getItem(SOUND_KEY) !== '1'; } catch (_) {}
const beep = (f, d = 0.07, type = 'square') => { if (muted) return; try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); const o = audio.createOscillator(), v = audio.createGain(); o.type = type; o.frequency.value = f; v.gain.value = 0.04; v.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + d); o.connect(v).connect(audio.destination); o.start(); o.stop(audio.currentTime + d); } catch (_) {} };
const soundBtn = $('sound'); soundBtn.textContent = muted ? 'Sound off' : 'Sound on';
soundBtn.onclick = () => { muted = !muted; soundBtn.textContent = muted ? 'Sound off' : 'Sound on'; try { store.setItem(SOUND_KEY, muted ? '0' : '1'); } catch (_) {} beep(700); };

function fit() {
  const r = stage.getBoundingClientRect(); side = Math.max(200, Math.floor(Math.min(r.width, r.height)));
  dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.round(side * dpr); cv.height = Math.round(side * dpr); cv.style.width = cv.style.height = side + 'px'; k = side / SIZE; bg = null; mazeLayer = null;
}
// a painted sky: nebula clouds and three layers of stars, made once per size
function sky() {
  const c = document.createElement('canvas'); c.width = c.height = Math.round(SIZE * k * dpr); const x = c.getContext('2d'); x.scale(k * dpr, k * dpr);
  const base = x.createLinearGradient(0, 0, SIZE, SIZE); base.addColorStop(0, '#0b0820'); base.addColorStop(1, '#03030b'); x.fillStyle = base; x.fillRect(0, 0, SIZE, SIZE);
  const blob = (bx, by, r, col) => { const gr = x.createRadialGradient(bx, by, 0, bx, by, r); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, SIZE, SIZE); };
  blob(160, 180, 300, 'rgba(120,60,220,.22)'); blob(660, 640, 320, 'rgba(20,160,200,.16)'); blob(620, 160, 220, 'rgba(255,90,180,.12)'); blob(200, 650, 200, 'rgba(255,200,90,.07)');
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 260; i++) { const r = rnd() < 0.85 ? 0.6 + rnd() * 0.6 : 1.2 + rnd(); x.globalAlpha = 0.25 + rnd() * 0.6; x.fillStyle = rnd() < 0.2 ? '#ffd9f4' : rnd() < 0.3 ? '#cfe9ff' : '#ffffff'; x.beginPath(); x.arc(rnd() * SIZE, rnd() * SIZE, r, 0, 7); x.fill(); }
  x.globalAlpha = 1; return c;
}
const twinkles = Array.from({ length: 34 }, (_, i) => ({ x: (i * 211) % SIZE, y: (i * 389 + 97) % SIZE, p: i * 1.7, r: 1 + (i % 3) * 0.5 }));
function maze() { // Tank Maze is set in a sunny garden: mown grass, dirt patches, flowers and clipped hedge walls, drawn once per maze
  const c = document.createElement('canvas'); c.width = c.height = Math.round(SIZE * k * dpr); const x = c.getContext('2d'); x.scale(k * dpr, k * dpr);
  const gr = x.createLinearGradient(0, 0, SIZE, SIZE); gr.addColorStop(0, '#7ccf5b'); gr.addColorStop(1, '#4fa94a'); x.fillStyle = gr; x.fillRect(0, 0, SIZE, SIZE);
  for (let i = 0; i < SIZE; i += 80) { x.fillStyle = (i / 80) % 2 ? 'rgba(255,255,255,.06)' : 'rgba(0,60,0,.05)'; x.fillRect(i, 0, 80, SIZE); }
  let seed = g.state.seed * 7 + 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 9; i++) { const px = rnd() * SIZE, py = rnd() * SIZE, r = 30 + rnd() * 50, d = x.createRadialGradient(px, py, 4, px, py, r); d.addColorStop(0, 'rgba(160,110,60,.55)'); d.addColorStop(1, 'rgba(160,110,60,0)'); x.fillStyle = d; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); }
  for (let i = 0; i < 420; i++) { x.strokeStyle = rnd() < 0.5 ? 'rgba(40,110,30,.5)' : 'rgba(170,230,120,.45)'; const px = rnd() * SIZE, py = rnd() * SIZE; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (rnd() - 0.5) * 4, py - 5); x.stroke(); }
  for (let i = 0; i < 60; i++) { const px = rnd() * SIZE, py = rnd() * SIZE, col = ['#ffffff', '#ffd84a', '#ff8fc8', '#9fd2ff'][i % 4]; if (g.state.walls.some((w) => px > w.x - 8 && px < w.x + w.w + 8 && py > w.y - 8 && py < w.y + w.h + 8)) continue;
    x.fillStyle = col; for (let a = 0; a < 5; a++) { x.beginPath(); x.arc(px + Math.cos(a * 1.26) * 2.6, py + Math.sin(a * 1.26) * 2.6, 2, 0, 7); x.fill(); } x.fillStyle = '#f6b21b'; x.beginPath(); x.arc(px, py, 1.5, 0, 7); x.fill(); }
  for (const w of g.state.walls) {
    x.fillStyle = 'rgba(0,40,0,.28)'; x.beginPath(); if (x.roundRect) x.roundRect(w.x + 6, w.y + 8, w.w - 4, w.h - 4, 12); else x.rect(w.x + 6, w.y + 8, w.w - 4, w.h - 4); x.fill();
    const hg = x.createLinearGradient(w.x, w.y, w.x, w.y + w.h); hg.addColorStop(0, '#3f9b3a'); hg.addColorStop(1, '#1f6a2a'); x.fillStyle = hg; x.beginPath(); if (x.roundRect) x.roundRect(w.x + 2, w.y + 2, w.w - 4, w.h - 4, 12); else x.rect(w.x + 2, w.y + 2, w.w - 4, w.h - 4); x.fill();
    x.save(); x.clip(); for (let n = 0; n < w.w * w.h / 60; n++) { const lx = w.x + rnd() * w.w, ly = w.y + rnd() * w.h; x.fillStyle = rnd() < 0.5 ? 'rgba(120,200,90,.55)' : 'rgba(10,70,20,.45)'; x.beginPath(); x.ellipse(lx, ly, 3.2, 2, rnd() * 3, 0, 7); x.fill(); } x.restore();
    x.strokeStyle = 'rgba(190,255,150,.55)'; x.lineWidth = 2; x.beginPath(); x.moveTo(w.x + 8, w.y + 4); x.lineTo(w.x + w.w - 8, w.y + 4); x.stroke();
  }
  mazeFor = g.state.walls; return c;
}
const puff = (x, y, n, col, sp = 160, life = 0.7, r = 2.2, kind = 'dot') => { n = Math.round(n * (calm ? 0.35 : 1)); for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = sp * (0.2 + Math.random()); fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life * (0.5 + Math.random() * 0.7), max: life, c: col, r: r * (0.6 + Math.random()), kind, rot: a, spin: (Math.random() - 0.5) * 12 }); } if (fx.length > 900) fx.splice(0, fx.length - 900); };

function drawShip(sh, i, t) {
  const C = COL[i]; cx.save(); cx.translate(sh.x, sh.y); cx.rotate(sh.a); cx.scale(1.45, 1.45);
  if (sh.thrusting) { const L = 16 + (calm ? 4 : Math.random() * 10); for (const [len, w, col] of [[L, 6, 'rgba(255,120,200,.55)'], [L * 0.75, 4, '#ffb347'], [L * 0.45, 2.2, '#fffbe8']]) { cx.fillStyle = col; cx.beginPath(); cx.moveTo(-13, -w); cx.quadraticCurveTo(-13 - len * 0.6, -w * 0.6, -13 - len, 0); cx.quadraticCurveTo(-13 - len * 0.6, w * 0.6, -13, w); cx.fill(); } }
  cx.shadowColor = C.glow; cx.shadowBlur = 12;
  const wing = cx.createLinearGradient(0, -18, 0, 18); wing.addColorStop(0, C.deep); wing.addColorStop(0.5, C.main); wing.addColorStop(1, C.deep);
  cx.fillStyle = wing;
  if (i === 0) { for (const m of [-1, 1]) { cx.beginPath(); cx.moveTo(4, 4 * m); cx.lineTo(-8, 17 * m); cx.lineTo(-15, 16 * m); cx.lineTo(-10, 5 * m); cx.closePath(); cx.fill(); } }
  else { for (const m of [-1, 1]) { cx.beginPath(); cx.moveTo(-2, 5 * m); cx.lineTo(16, 15 * m); cx.lineTo(10, 18 * m); cx.lineTo(-14, 10 * m); cx.closePath(); cx.fill(); } }
  const hull = cx.createLinearGradient(-14, 0, 22, 0); hull.addColorStop(0, C.deep); hull.addColorStop(0.6, C.main); hull.addColorStop(1, C.hi); cx.fillStyle = hull;
  cx.beginPath(); cx.moveTo(i ? 18 : 23, 0); cx.lineTo(6, -5.5); cx.lineTo(-10, -7); cx.lineTo(-14, -3.5); cx.lineTo(-14, 3.5); cx.lineTo(-10, 7); cx.lineTo(6, 5.5); cx.closePath(); cx.fill(); cx.shadowBlur = 0;
  cx.strokeStyle = 'rgba(255,255,255,.55)'; cx.lineWidth = 0.8; cx.beginPath(); cx.moveTo(-9, -3); cx.lineTo(4, -2.5); cx.moveTo(-9, 3); cx.lineTo(4, 2.5); cx.stroke();
  const pit = cx.createRadialGradient(7, -1, 0.5, 6, 0, 6); pit.addColorStop(0, '#ffffff'); pit.addColorStop(1, C.glow); cx.fillStyle = pit; cx.beginPath(); cx.ellipse(6, 0, 5, 2.6, 0, 0, 7); cx.fill();
  cx.fillStyle = '#1b1340'; cx.fillRect(-15, -4.5, 3, 3); cx.fillRect(-15, 1.5, 3, 3);
  const blink = Math.sin(t * 6 + i) > 0.2; cx.fillStyle = blink ? '#ff5470' : '#5a1a2a'; cx.beginPath(); cx.arc(i ? 12 : -12, -16, 1.6, 0, 7); cx.fill(); cx.fillStyle = blink ? '#6dff9e' : '#1a4a2a'; cx.beginPath(); cx.arc(i ? 12 : -12, 16, 1.6, 0, 7); cx.fill();
  if (sh.safe > 0) { cx.strokeStyle = 'rgba(200,240,255,' + (0.3 + 0.3 * Math.sin(t * 20)) + ')'; cx.lineWidth = 1.5; cx.beginPath(); cx.arc(0, 0, 22, 0, 7); cx.stroke(); }
  cx.restore();
}
function drawTank(sh, i, t) {
  const C = COL[i]; cx.save(); cx.translate(sh.x, sh.y); cx.rotate(sh.a); cx.scale(1.35, 1.35); cx.fillStyle = 'rgba(0,40,0,.3)'; cx.fillRect(-16, -13, 36, 30); sh._tread = (sh._tread || 0) + (sh.moving ? 0.6 : 0); sh._recoil = Math.max(0, (sh._recoil || 0) - 0.5);
  cx.shadowColor = C.glow; cx.shadowBlur = sh.spin > 0 ? 24 : 10;
  for (const m of [-1, 1]) { cx.fillStyle = '#17132e'; cx.fillRect(-17, m * 10 - 5, 34, 10); cx.fillStyle = C.deep; for (let x = -17 + (sh._tread % 6); x < 17; x += 6) cx.fillRect(x, m * 10 - 5, 3, 10); cx.strokeStyle = C.main; cx.lineWidth = 1; cx.strokeRect(-17, m * 10 - 5, 34, 10); }
  const body = cx.createLinearGradient(0, -9, 0, 9); body.addColorStop(0, C.main); body.addColorStop(1, C.deep); cx.fillStyle = body; cx.beginPath(); if (cx.roundRect) cx.roundRect(-14, -8, 28, 16, 4); else cx.rect(-14, -8, 28, 16); cx.fill(); cx.shadowBlur = 0;
  cx.strokeStyle = 'rgba(255,255,255,.35)'; cx.lineWidth = 0.8; cx.strokeRect(-10, -5, 8, 10); cx.beginPath(); cx.moveTo(4, -6); cx.lineTo(12, -6); cx.stroke();
  cx.fillStyle = '#e9e4ff'; cx.fillRect(4 - sh._recoil, -2, 18, 4); cx.fillStyle = C.main; cx.fillRect(20 - sh._recoil, -2.6, 4, 5.2);
  const tur = cx.createRadialGradient(-1, -2, 1, 0, 0, 8); tur.addColorStop(0, C.hi); tur.addColorStop(1, C.deep); cx.fillStyle = tur; cx.beginPath(); cx.arc(0, 0, 7.5, 0, 7); cx.fill();
  cx.fillStyle = C.glow; cx.beginPath(); cx.arc(0, 0, 2, 0, 7); cx.fill(); cx.restore();
}
function drawStar(t) {
  const X = SIZE / 2, Y = SIZE / 2;
  for (let j = 0; j < 3; j++) { const p = calm ? 0.5 + j * 0.2 : ((t * 0.35 + j / 3) % 1), r = 230 * (1 - p) + 34; cx.strokeStyle = 'rgba(255,190,120,' + (0.16 * p) + ')'; cx.lineWidth = 2; cx.beginPath(); cx.arc(X, Y, r, 0, 7); cx.stroke(); }
  const halo = cx.createRadialGradient(X, Y, 10, X, Y, 120); halo.addColorStop(0, 'rgba(255,220,140,.55)'); halo.addColorStop(0.4, 'rgba(255,120,80,.18)'); halo.addColorStop(1, 'rgba(255,80,160,0)'); cx.fillStyle = halo; cx.fillRect(X - 120, Y - 120, 240, 240);
  cx.save(); cx.translate(X, Y); cx.rotate(calm ? 0 : t * 0.15); cx.globalCompositeOperation = 'lighter';
  for (let j = 0; j < 8; j++) { cx.rotate(Math.PI / 4); const L = 52 + (calm ? 0 : Math.sin(t * 3 + j * 1.3) * 12); const gr = cx.createLinearGradient(0, 0, L, 0); gr.addColorStop(0, 'rgba(255,240,200,.7)'); gr.addColorStop(1, 'rgba(255,140,80,0)'); cx.fillStyle = gr; cx.beginPath(); cx.moveTo(0, -4); cx.lineTo(L, 0); cx.lineTo(0, 4); cx.fill(); }
  cx.globalCompositeOperation = 'source-over'; cx.restore();
  const core = cx.createRadialGradient(X - 6, Y - 6, 2, X, Y, PHYS.star + 4); core.addColorStop(0, '#ffffff'); core.addColorStop(0.45, '#fff0a8'); core.addColorStop(0.8, '#ffa24a'); core.addColorStop(1, '#ff5a7a'); cx.fillStyle = core; cx.beginPath(); cx.arc(X, Y, PHYS.star + (calm ? 0 : Math.sin(t * 5) * 1.5), 0, 7); cx.fill();
}
function events() {
  for (const e of g.state.events) { if (seen.has(e)) continue; seen.add(e); const C = COL[e.side] || COL[0];
    if (e.type === 'fire') { const sh = g.state.ships[e.side]; sh._recoil = 5; puff(sh.x + Math.cos(sh.a) * 20, sh.y + Math.sin(sh.a) * 20, 6, '#fff3b0', 120, 0.18, 1.6); beep(mode === 'duel' ? 880 : 520, 0.05); }
    else if (e.type === 'boom') { puff(e.x, e.y, 46, C.main, 240, 0.9, 2.6); puff(e.x, e.y, 22, '#ffffff', 320, 0.5, 1.8); puff(e.x, e.y, 10, C.hi, 140, 1.4, 5, 'shard'); rings.push({ x: e.x, y: e.y, t: 0, c: C.glow }); shake = calm ? 0 : 1; beep(110, 0.35, 'sawtooth'); }
    else if (e.type === 'hit') { banner = { text: (e.side === 0 ? (g.state.p2 === 'human' ? 'Player 1' : 'You') : (g.state.p2 === 'human' ? 'Player 2' : 'Verse')) + ' scores' + (e.why === 'star' ? ' · into the star' : e.why === 'own' ? ' · own torpedo' : ''), c: C.main, t: 1.4 }; beep(660, 0.12, 'triangle'); }
    else if (e.type === 'hyper') { puff(e.x, e.y, 24, '#c9b8ff', 90, 0.6, 1.8); rings.push({ x: e.x, y: e.y, t: 0, c: '#c9b8ff' }); const sh = g.state.ships[e.side]; rings.push({ x: sh.x, y: sh.y, t: 0.2, c: '#c9b8ff' }); beep(300, 0.2, 'sine'); }
    else if (e.type === 'bounce' || e.type === 'spark') { puff(e.x, e.y, 8, '#ffe38a', 150, 0.3, 1.4); beep(1200, 0.02); }
    else if (e.type === 'swallow') puff(e.x, e.y, 10, '#ffd27a', 60, 0.5, 2);
    else if (e.type === 'round') banner = { text: 'Round ' + e.round, c: '#f2eeff', t: 1 };
    else if (e.type === 'over') finish(e.winner);
  }
}
function paint(t, dt) {
  const s = g.state; cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, side, side);
  bg ||= sky(); cx.drawImage(bg, 0, 0, side, side);
  const sx = shake > 0 ? (Math.random() - 0.5) * shake * 10 : 0, sy = shake > 0 ? (Math.random() - 0.5) * shake * 10 : 0; shake = Math.max(0, shake - dt * 2.5);
  cx.setTransform(dpr * k, 0, 0, dpr * k, sx * dpr, sy * dpr);
  if (s.mode !== 'tanks') for (const w of twinkles) { cx.globalAlpha = calm ? 0.6 : 0.3 + 0.7 * Math.abs(Math.sin(t * 1.3 + w.p)); cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(w.x, w.y, w.r, 0, 7); cx.fill(); } cx.globalAlpha = 1;
  if (s.mode === 'tanks') { if (!mazeLayer || mazeFor !== s.walls) mazeLayer = maze(); cx.setTransform(dpr * k, 0, 0, dpr * k, sx * dpr, sy * dpr); cx.drawImage(mazeLayer, 0, 0, SIZE, SIZE); } else drawStar(t);
  for (const p of fx) if (p.kind === 'mark') { cx.globalAlpha = Math.max(0, p.life / p.max) * 0.25; cx.fillStyle = p.c; cx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3); } cx.globalAlpha = 1;
  for (const o of s.shots) { const C = COL[o.from]; (o._tr ||= []).push([o.x, o.y]); if (o._tr.length > 12) o._tr.shift();
    for (let j = 1; j < o._tr.length; j++) { const [ax, ay] = o._tr[j - 1], [bx, by] = o._tr[j]; if (Math.abs(ax - bx) > 100 || Math.abs(ay - by) > 100) continue; cx.strokeStyle = C.glow; cx.globalAlpha = j / o._tr.length * 0.7; cx.lineWidth = 1 + j * 0.25; cx.beginPath(); cx.moveTo(ax, ay); cx.lineTo(bx, by); cx.stroke(); }
    cx.globalAlpha = 1; const gl = cx.createRadialGradient(o.x, o.y, 0, o.x, o.y, 9); gl.addColorStop(0, '#ffffff'); gl.addColorStop(0.35, C.main); gl.addColorStop(1, 'rgba(0,0,0,0)'); cx.fillStyle = gl; cx.beginPath(); cx.arc(o.x, o.y, 9, 0, 7); cx.fill(); }
  s.ships.forEach((sh, i) => { if (!sh.alive) return; if (s.mode === 'tanks') { drawTank(sh, i, t); if (sh.moving && Math.random() < 0.5) fx.push({ x: sh.x - Math.cos(sh.a) * 16, y: sh.y - Math.sin(sh.a) * 16, vx: 0, vy: 0, life: 5, max: 5, c: '#5a3d1e', r: 1, kind: 'mark' }); }
    else { drawShip(sh, i, t); if (sh.thrusting && !calm) fx.push({ x: sh.x - Math.cos(sh.a) * 18, y: sh.y - Math.sin(sh.a) * 18, vx: -Math.cos(sh.a) * 90 + (Math.random() - 0.5) * 40, vy: -Math.sin(sh.a) * 90 + (Math.random() - 0.5) * 40, life: 0.45, max: 0.45, c: i ? '#ffb0e6' : '#9ff6ff', r: 2, kind: 'dot' }); } });
  cx.globalCompositeOperation = 'lighter';
  for (const p of fx) { if (p.kind === 'mark') continue; const a = Math.max(0, p.life / p.max); cx.globalAlpha = a; cx.fillStyle = p.c;
    if (p.kind === 'shard') { cx.save(); cx.translate(p.x, p.y); cx.rotate(p.rot); cx.fillRect(-p.r, -1, p.r * 2, 2); cx.restore(); } else { cx.beginPath(); cx.arc(p.x, p.y, p.r * (0.5 + a * 0.5), 0, 7); cx.fill(); } }
  cx.globalCompositeOperation = 'source-over'; cx.globalAlpha = 1;
  for (const r of rings) { const a = 1 - r.t / 0.6; if (a <= 0) continue; cx.strokeStyle = r.c; cx.globalAlpha = a; cx.lineWidth = 3 * a; cx.beginPath(); cx.arc(r.x, r.y, 10 + r.t * 140, 0, 7); cx.stroke(); } cx.globalAlpha = 1;
  if (s.mode === 'duel') s.ships.forEach((sh, i) => { const C = COL[i], x0 = i ? SIZE - 20 - PHYS.ammo * 11 : 20; for (let j = 0; j < PHYS.ammo; j++) { cx.fillStyle = j < sh.ammo ? C.main : 'rgba(255,255,255,.12)'; cx.beginPath(); cx.arc(x0 + j * 11 + 4, SIZE - 18, 3.5, 0, 7); cx.fill(); }
    cx.strokeStyle = sh.hyper > 0 ? 'rgba(201,184,255,.35)' : '#c9b8ff'; cx.lineWidth = 2.5; cx.beginPath(); cx.arc(i ? SIZE - 20 - PHYS.ammo * 11 - 16 : 20 + PHYS.ammo * 11 + 14, SIZE - 18, 7, -Math.PI / 2, -Math.PI / 2 + 7 * (1 - sh.hyper / PHYS.hyper)); cx.stroke(); });
  if (banner && banner.t > 0) { cx.globalAlpha = Math.min(1, banner.t * 2); cx.fillStyle = banner.c; cx.font = '800 34px system-ui'; cx.textAlign = 'center'; cx.shadowColor = banner.c; cx.shadowBlur = 16; cx.fillText(banner.text, SIZE / 2, s.mode === 'duel' ? 150 : 60); cx.shadowBlur = 0; cx.globalAlpha = 1; }
}
function step(dt) {
  if (!paused) { acc += dt; while (acc >= 1 / 120) { g.tick(1 / 120); acc -= 1 / 120; } } else acc = 0;
  for (const p of fx) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.985; p.vy *= 0.985; p.rot += p.spin * dt; } fx = fx.filter((p) => p.life > 0);
  for (const r of rings) r.t += dt; rings = rings.filter((r) => r.t < 0.6); if (banner) banner.t -= dt; events(); hud();
}
function loop(now) { const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; step(dt); paint(now / 1000, dt); requestAnimationFrame(loop); }
const name = (i) => (g.state.p2 === 'human' ? 'Player ' + (i + 1) : i ? 'Verse' : 'You');
function hud() { const s = g.state; $('s1').textContent = name(0) + ' ' + s.ships[0].score; $('s2').textContent = name(1) + ' ' + s.ships[1].score;
  $('clock').textContent = s.mode === 'tanks' ? Math.floor(s.clock / 60) + ':' + String(Math.floor(s.clock % 60)).padStart(2, '0') : 'First to ' + s.to;
  const b = stats.best[s.mode + ':' + s.p2 + ':' + s.level] || {}; $('best').textContent = 'Wins ' + (b.wins || 0) + (b.bestStreak ? ' · Streak ' + b.bestStreak : ''); }
function finish(w) {
  const s = g.state, key = s.mode + ':' + s.p2 + ':' + s.level, b = (stats.best[key] ||= { wins: 0, losses: 0, streak: 0, bestStreak: 0, fastest: 0 }); stats.games++;
  if (s.p2 !== 'human') { if (w === 0) { b.wins++; b.streak++; b.bestStreak = Math.max(b.bestStreak, b.streak); if (!b.fastest || s.t < b.fastest) b.fastest = Math.round(s.t); } else { b.losses++; b.streak = 0; } } writeJ(STATS_KEY, stats);
  paused = true; const [a, c] = s.ships.map((o) => o.score); const head = w === 2 ? 'Draw ' + a + '–' + c : name(w) + (w === 0 && s.p2 !== 'human' ? ' win ' : ' wins ') + Math.max(a, c) + '–' + Math.min(a, c);
  overlay.querySelector('h2').textContent = head; $('go').textContent = 'Play again'; overlay.hidden = false; beep(w === 0 ? 990 : 220, 0.4, 'triangle');
}
function start(m = mode, f = foe) {
  mode = m; foe = f; g = createArena({ mode, seed: (Date.now() % 1e6) + 1, p2: foe === 'human' ? 'human' : 'verse', level: foe === 'human' ? 'normal' : foe });
  fx = []; rings = []; seen = new WeakSet(); mazeLayer = null; banner = { text: MODES[mode].label, c: '#f2eeff', t: 1.2 };
  $('sub').textContent = MODES[mode].label + (foe === 'human' ? ' · 2 players' : ' · Verse ' + foe); $('b-alt').textContent = mode === 'duel' ? 'Hyper' : 'Back'; $('b-alt').setAttribute('aria-label', mode === 'duel' ? 'Hyperspace' : 'Reverse');
  $('how').textContent = mode === 'duel' ? 'Turn ⟲ ⟳ · Thrust · Fire · Hyper. Keys: A D W, F fire, G hyper (player 2: arrows, Enter, Shift).' : 'Turn ⟲ ⟳ · Drive · Fire · Back. Keys: A D W S, F fire (player 2: arrows, Enter).';
  overlay.hidden = true; panel.hidden = true; paused = false; hud();
}
overlay.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => { mode = b.dataset.mode; overlay.querySelectorAll('[data-mode]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); });
overlay.querySelectorAll('[data-foe]').forEach((b) => b.onclick = () => { foe = b.dataset.foe; overlay.querySelectorAll('[data-foe]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); });
$('go').onclick = () => start(); $('new').onclick = () => { paused = true; overlay.querySelector('h2').textContent = 'Orbit Arena'; $('go').textContent = 'Play'; overlay.hidden = false; };
$('pause').onclick = () => { if (!overlay.hidden) return; paused = !paused; $('pause').textContent = paused ? 'Resume' : 'Pause'; };
$('stats').onclick = () => { if (!panel.hidden) { panel.hidden = true; return; } // built from text nodes, never inserted HTML
  const el = (tag, text) => { const n = document.createElement(tag); if (text != null) n.textContent = text; return n; }, table = el('table');
  const add = (a, b) => { const tr = el('tr'); tr.append(el('td', a), el('td', b)); table.append(tr); };
  for (const [key, b] of Object.entries(stats.best)) { const [m, p, l] = key.split(':'); if (!MODES[m]) continue; add(MODES[m].label + ' · ' + (p === 'human' ? '2 players' : 'Verse ' + l), b.wins + ' won · streak ' + b.bestStreak + (b.fastest ? ' · fastest ' + b.fastest + 's' : '')); }
  if (!table.rows.length) add('No matches yet', '');
  const row = el('div'), close = el('button', 'Close'); row.className = 'row'; close.onclick = () => { panel.hidden = true; }; row.append(close); panel.replaceChildren(el('h2', 'Bests'), table, row); panel.hidden = false; };
// keys: player 1 on A D W S F G; player 2 on the arrows, Enter and Shift. Against Verse, the arrows and Space drive player 1 too.
const KEYS = { KeyA: [0, 'left'], KeyD: [0, 'right'], KeyW: [0, 'thrust'], KeyS: [0, 'back'], KeyF: [0, 'fire'], KeyG: [0, 'hyper'], Space: [0, 'fire'],
  ArrowLeft: [1, 'left'], ArrowRight: [1, 'right'], ArrowUp: [1, 'thrust'], ArrowDown: [1, 'back'], Enter: [1, 'fire'], ShiftRight: [1, 'hyper'], ShiftLeft: [1, 'hyper'] };
function key(e, down) { if (e.code === 'KeyP' && down) { $('pause').click(); return; } const m = KEYS[e.code]; if (!m) return; e.preventDefault(); let [i, n] = m; if (g.state.p2 !== 'human') i = 0; if (n === 'back' && mode === 'duel') return; (down ? g.press : g.release)(i, n); }
addEventListener('keydown', (e) => key(e, true)); addEventListener('keyup', (e) => key(e, false));
document.querySelectorAll('#pad [data-k]').forEach((b) => { const n = () => (b.dataset.k === 'alt' ? (mode === 'duel' ? 'hyper' : 'back') : b.dataset.k);
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (_) {} g.press(0, n()); b.setAttribute('aria-pressed', 'true'); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => { g.release(0, n()); b.setAttribute('aria-pressed', 'false'); }); b.addEventListener('contextmenu', (e) => e.preventDefault()); });
addEventListener('resize', fit); addEventListener('blur', () => { if (!overlay.hidden) return; paused = true; $('pause').textContent = 'Resume'; });
window.orbitArena = { get state() { return g.state; }, get effects() { return fx.length; }, start, press: (n, i = 0) => g.press(i, n), release: (n, i = 0) => g.release(i, n), step: (sec) => { for (let i = 0; i < Math.round(sec * 60); i++) step(1 / 60); }, get paused() { return paused; } };
const want = new URLSearchParams(location.search).get('mode'); if (MODES[want]) overlay.querySelector('[data-mode="' + want + '"]').click();
fit(); hud(); requestAnimationFrame(loop);

// Comet Chase in the browser: draws lib/comet-chase's state on a canvas and feeds it keys, swipes and buttons.
// The rules live in the engine; this page only paints, listens, keeps the best score and autosaves the run on this device.
// Agents: window.cometChase.state is the whole game as plain data; input(dir), pause(), resume(), newGame(opts), step(ticks) drive it.
import { createGame, WISPS, TICK, dailySeed } from '/lib/comet-chase/engine.js';

const $ = (id) => document.getElementById(id);
const store = { get: (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) { /* private window: still playable */ } }, del: (k) => { try { localStorage.removeItem(k); } catch (_) { /* fine */ } } };
const K = { save: 'a2m.comet-chase.save.v1', best: 'a2m.comet-chase.best.v1', relaxed: 'a2m.comet-chase.relaxed.v1', sound: 'a2m.comet-chase.sound.v1', day: 'a2m.comet-chase.daily.' };
const qs = new URLSearchParams(location.search);
const cv = $('c'), ctx = cv.getContext('2d'), stage = $('stage');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let g = null, paused = true, started = false, tile = 20, dpr = 1, wallsFor = '', walls = null, sky = null, trail = [], best = +store.get(K.best) || 0;
let soundOn = store.get(K.sound) === '1', relaxed = store.get(K.relaxed) === '1', daily = qs.has('daily'), seen = 0, fps = 0;

// ---- sound: short original blips, off until asked for (as in Maze Dash)
let audio = null;
function blip(f, len = 0.07, type = 'sine', vol = 0.035) { if (!soundOn) return; try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); const o = audio.createOscillator(), v = audio.createGain(); o.type = type; o.frequency.value = f; v.gain.value = vol; o.connect(v).connect(audio.destination); o.start(); o.stop(audio.currentTime + len); } catch (_) { /* no audio */ } }
const SOUNDS = { power: () => { blip(520, 0.09); setTimeout(() => blip(780, 0.12), 80); }, caught: () => blip(980, 0.1, 'triangle'), hit: () => { blip(300, 0.2, 'sawtooth', 0.03); setTimeout(() => blip(180, 0.3, 'sawtooth', 0.03), 160); }, bonus: () => blip(1200, 0.12, 'triangle'), cleared: () => [660, 880, 1100].forEach((f, i) => setTimeout(() => blip(f, 0.1), i * 90)), 'extra-life': () => blip(1320, 0.15), 'bonus-appears': () => blip(900, 0.05) };

// ---- a game: free play gets a fresh seed; Daily uses today's date, so everyone gets the same maze order
function newGame(opts = {}) {
  daily = opts.daily ?? daily;
  const seed = opts.seed ?? (qs.has('seed') ? +qs.get('seed') : daily ? dailySeed() : Math.floor(Math.random() * 1e9));
  g = createGame({ seed, relaxed, daily }); seen = 0; trail = []; started = true; store.del(K.save); hideOverlay(); setPaused(false); paint();
}
function resumeFrom(text) { g = createGame().load(text); g.setRelaxed(relaxed); seen = g.state.evN || 0; started = true; daily = g.state.daily; paint(); }
function setPaused(p) { paused = p; $('pause').setAttribute('aria-pressed', String(p)); $('pause').textContent = p ? 'Play' : 'Pause'; if (p && g && started) autosave(); }
function autosave() { if (!g) return; const s = g.state; if (s.phase === 'over') store.del(K.save); else store.set(K.save, g.save()); }
function overlay(title, text, buttons) {
  $('otitle').textContent = title; $('otext').textContent = text; const row = $('obtns'); row.textContent = '';
  for (const [label, fn] of buttons) { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = fn; row.append(b); }
  $('overlay').hidden = false;
}
const hideOverlay = () => { $('overlay').hidden = true; };
function pauseNow() { if (!g || g.state.phase === 'over') return; setPaused(true); overlay('Paused', 'Level ' + g.state.level + ', score ' + g.state.score + '. Your run is saved on this device.', [['Resume', resumeNow], ['New game', () => newGame()]]); }
function resumeNow() { if (!g) return newGame(); hideOverlay(); setPaused(false); }

// ---- input: a direction is remembered until the lane opens, so a turn pressed early still happens
function steer(d) { if (!g || (!started)) return newGame(); if (paused && g.state.phase !== 'over') resumeNow(); g.input(d); }
const KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
addEventListener('keydown', (e) => {
  if (e.target.closest && e.target.closest('a,button') && (e.code === 'Enter' || e.code === 'Space')) return;
  const d = KEYS[e.code];
  if (d) { e.preventDefault(); steer(d); return; }
  if (e.code === 'KeyP' || e.code === 'Escape' || e.code === 'Space') { e.preventDefault(); if (paused) resumeNow(); else pauseNow(); }
});
for (const b of document.querySelectorAll('#pad [data-d]')) b.addEventListener('pointerdown', (e) => { e.preventDefault(); steer(b.dataset.d); });
// swipes anywhere on the maze: each 16 px of travel is a turn, so one long drag can make two turns
let sw = null;
stage.addEventListener('pointerdown', (e) => { if (e.target.closest('#overlay')) return; sw = { x: e.clientX, y: e.clientY }; });
stage.addEventListener('pointermove', (e) => {
  if (!sw) return; const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 16) return;
  steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up')); sw = { x: e.clientX, y: e.clientY };
});
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) stage.addEventListener(ev, () => { sw = null; });
$('pause').onclick = () => (paused ? resumeNow() : pauseNow());
$('new').onclick = () => newGame();
$('relaxed').onclick = () => { relaxed = !relaxed; store.set(K.relaxed, relaxed ? '1' : '0'); g?.setRelaxed(relaxed); paint(); };
$('daily').onclick = () => { daily = !daily; newGame({ daily }); };
$('sound').onclick = () => { soundOn = !soundOn; store.set(K.sound, soundOn ? '1' : '0'); paint(); blip(700); };
document.addEventListener('visibilitychange', () => { if (document.hidden && !paused) pauseNow(); });
addEventListener('pagehide', autosave);

// ---- drawing
function fit() {
  const r = stage.getBoundingClientRect(), W = 19, H = 21;
  tile = Math.max(8, Math.floor(Math.min((r.width - 4) / W, (r.height - 4) / H)));
  dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = W * tile * dpr; cv.height = H * tile * dpr; cv.style.width = W * tile + 'px'; cv.style.height = H * tile + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); wallsFor = ''; sky = null;
}
new ResizeObserver(fit).observe(stage);
function layer(w, h, draw) { const c = document.createElement('canvas'); c.width = w * dpr; c.height = h * dpr; const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); draw(x); return c; }
function drawSky() {
  const w = 19 * tile, h = 21 * tile;
  sky = layer(w, h, (x) => { const gr = x.createRadialGradient(w * 0.7, h * 0.2, 0, w * 0.7, h * 0.2, w); gr.addColorStop(0, '#1a1240'); gr.addColorStop(1, '#05040c'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
    let a = 7; const r = () => ((a = (a * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 90; i++) { x.globalAlpha = 0.25 + r() * 0.5; x.fillStyle = '#cdd8ff'; x.fillRect(r() * w, r() * h, 1, 1); } });
}
// walls: the solid lanes are filled deep violet, with a soft blue edge only where they meet open space
function drawWalls(m) {
  const at = (x, y) => (y < 0 || y >= m.length || x < 0 || x >= m[0].length ? '#' : m[y][x]);
  walls = layer(19 * tile, 21 * tile, (x) => {
    for (let y = 0; y < m.length; y++) for (let i = 0; i < m[0].length; i++) {
      const c = at(i, y), px = i * tile, py = y * tile;
      if (c === '#') { x.fillStyle = '#1d1840'; x.fillRect(px, py, tile, tile);
        x.strokeStyle = '#7aa7ff'; x.lineWidth = Math.max(1.5, tile / 10); x.beginPath();
        if (at(i, y - 1) !== '#') { x.moveTo(px, py + 1); x.lineTo(px + tile, py + 1); }
        if (at(i, y + 1) !== '#') { x.moveTo(px, py + tile - 1); x.lineTo(px + tile, py + tile - 1); }
        if (at(i - 1, y) !== '#' && i > 0) { x.moveTo(px + 1, py); x.lineTo(px + 1, py + tile); }
        if (at(i + 1, y) !== '#' && i < m[0].length - 1) { x.moveTo(px + tile - 1, py); x.lineTo(px + tile - 1, py + tile); }
        x.stroke(); }
      if (c === '-') { x.fillStyle = '#a58bff'; x.fillRect(px + 2, py + tile / 2 - 2, tile - 4, 4); }
      if (c === 't') { x.fillStyle = '#7aa7ff22'; x.fillRect(px, py + tile * 0.2, tile, tile * 0.6); }
    }
  });
}
function star(x, cx, cy, r, points, inner) { x.beginPath(); for (let i = 0; i < points * 2; i++) { const a = -Math.PI / 2 + (i * Math.PI) / points, rr = i % 2 ? r * inner : r; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } x.closePath(); }
function shape(x, kind, cx, cy, r) {
  x.beginPath();
  if (kind === 'triangle') { x.moveTo(cx, cy - r); x.lineTo(cx + r, cy + r * 0.8); x.lineTo(cx - r, cy + r * 0.8); }
  else if (kind === 'diamond') { x.moveTo(cx, cy - r); x.lineTo(cx + r, cy); x.lineTo(cx, cy + r); x.lineTo(cx - r, cy); }
  else if (kind === 'square') x.rect(cx - r * 0.82, cy - r * 0.82, r * 1.64, r * 1.64);
  else for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
  x.closePath();
}
const DIRV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
function draw(now) {
  const s = g.state, T = tile, m = s.maze, key = s.level + s.mazeName + T;
  if (!sky) drawSky(); if (wallsFor !== key) { drawWalls(m); wallsFor = key; }
  ctx.drawImage(sky, 0, 0, 19 * T, 21 * T); ctx.drawImage(walls, 0, 0, 19 * T, 21 * T);
  const tw = still ? 1 : 0.75 + 0.25 * Math.sin(now / 260);
  for (let y = 0; y < m.length; y++) for (let x = 0; x < m[y].length; x++) {
    const c = m[y][x], cx = (x + 0.5) * T, cy = (y + 0.5) * T;
    if (c === '.') { ctx.fillStyle = '#cfe3ff'; star(ctx, cx, cy, T * 0.13, 4, 0.4); ctx.fill(); }
    else if (c === 'o') { ctx.fillStyle = '#ffd86b'; ctx.shadowColor = '#ffd86b'; ctx.shadowBlur = 10; star(ctx, cx, cy, T * 0.38 * tw, 5, 0.45); ctx.fill(); ctx.shadowBlur = 0; }
  }
  if (s.bonus) { const bx = (s.bonus.x + 0.5) * T, by = (s.bonus.y + 0.5) * T; ctx.fillStyle = '#ff9b5c'; ctx.beginPath(); ctx.arc(bx, by, T * 0.28, 0, 7); ctx.fill(); ctx.strokeStyle = '#ffcf9e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bx - T * 0.2, by - T * 0.2); ctx.lineTo(bx - T * 0.6, by - T * 0.55); ctx.stroke(); }
  // the comet: a white-blue head with a fading tail along the lane it came from
  const c = s.comet, hx = (c.x + 0.5) * T, hy = (c.y + 0.5) * T;
  trail.push([hx, hy]); if (trail.length > 9) trail.shift();
  for (let i = 0; i < trail.length - 1; i++) { const [tx, ty] = trail[i]; if (Math.hypot(tx - hx, ty - hy) > T * 3) continue; ctx.globalAlpha = (i + 1) / trail.length * 0.45; ctx.fillStyle = '#7aa7ff'; ctx.beginPath(); ctx.arc(tx, ty, T * 0.12 + i * T * 0.025, 0, 7); ctx.fill(); }
  ctx.globalAlpha = s.phase === 'dying' ? Math.max(0.15, (s.phaseT / 1.6)) : 1;
  const hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, T * 0.42); hg.addColorStop(0, '#ffffff'); hg.addColorStop(0.45, '#bfeaff'); hg.addColorStop(1, '#7aa7ff00');
  ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(hx, hy, T * 0.42, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
  // the wisps: four shapes in four colours, so colour is never the only clue; pale when catchable, only eyes on the way home
  s.wisps.forEach((w, i) => {
    const d = WISPS[i], wx = (w.x + 0.5) * T, wy = (w.y + 0.5) * T, [ex, ey] = DIRV[w.dir] || [0, 0];
    if (w.mode !== 'eyes' && w.mode !== 'home') {
      const flash = w.mode === 'pale' && s.paleT < 2 && Math.floor(now / 180) % 2;
      ctx.fillStyle = w.mode === 'pale' ? (flash ? '#ffffff' : '#8fb3ff') : d.color; ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 8;
      shape(ctx, d.shape, wx, wy + (still ? 0 : Math.sin(now / 200 + i) * T * 0.04), T * 0.4); ctx.fill(); ctx.shadowBlur = 0;
    }
    ctx.fillStyle = '#07060f'; for (const k of [-1, 1]) { ctx.beginPath(); ctx.arc(wx + k * T * 0.13 + ex * T * 0.06, wy - T * 0.02 + ey * T * 0.06, T * 0.075, 0, 7); ctx.fill(); }
    if (w.mode === 'eyes' || w.mode === 'home') { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; for (const k of [-1, 1]) { ctx.beginPath(); ctx.arc(wx + k * T * 0.13, wy, T * 0.1, 0, 7); ctx.stroke(); } }
  });
  if (s.phase === 'ready' || s.phase === 'cleared' || s.phase === 'over') {
    const t = s.phase === 'ready' ? 'Ready' : s.phase === 'cleared' ? 'Lanes clear!' : 'Game over';
    ctx.font = '700 ' + Math.round(T * 0.9) + 'px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffd86b'; ctx.fillText(t, 9.5 * T, (s.start[1] - 2.2) * T + T * 0.8);
  }
}
function paint() {
  if (!g) return; const s = g.state;
  if (s.score > best) { best = s.score; store.set(K.best, String(best)); }
  if (s.daily) { const k = K.day + s.seed; if (s.score > (+store.get(k) || 0)) store.set(k, String(s.score)); }
  $('score').textContent = 'Score ' + s.score; $('best').textContent = 'Best ' + (best || '—') + (s.daily ? ' · today ' + (store.get(K.day + s.seed) || 0) : '');
  $('lives').textContent = 'Lives ' + s.lives; $('level').textContent = 'Level ' + s.level; $('mazename').textContent = s.mazeName + (s.daily ? ' · daily' : '');
  $('relaxed').setAttribute('aria-pressed', String(relaxed)); $('daily').setAttribute('aria-pressed', String(!!s.daily));
  $('sound').setAttribute('aria-pressed', String(soundOn)); $('sound').textContent = soundOn ? 'Sound on' : 'Sound off';
}
function events() {
  for (const e of g.state.events) if (e.n > seen) { SOUNDS[e.type]?.(); seen = e.n; }
  if (g.state.phase === 'over' && !paused) { setPaused(true); store.del(K.save); overlay('Game over', 'Score ' + g.state.score + ' on level ' + g.state.level + '. Best ' + best + '.', [['Play again', () => newGame()]]); }
}
// ---- the loop: fixed 60 Hz steps so speed is the same on every screen, drawn once per frame
let last = 0, acc = 0, frames = 0, fpsT = 0, saveT = 0;
function loop(now) {
  const dt = Math.min(0.1, (now - (last || now)) / 1000); last = now;
  frames++; fpsT += dt; if (fpsT >= 1) { fps = Math.round(frames / fpsT); frames = 0; fpsT = 0; }
  if (g && !paused) { acc += dt; let n = 0; while (acc >= TICK && n++ < 6) { g.tick(TICK); acc -= TICK; } if (n >= 6) acc = 0; events(); saveT += dt; if (saveT > 1) { saveT = 0; autosave(); } }
  if (g) { draw(now); paint(); }
  requestAnimationFrame(loop);
}

// ---- start: offer the saved run back, or a fresh one
fit();
const saved = store.get(K.save);
if (saved && !qs.has('seed')) {
  try { resumeFrom(saved); const s = g.state; setPaused(true); overlay('Welcome back', 'Your run is where you left it: level ' + s.level + ', score ' + s.score + ', ' + s.lives + ' lives.', [['Resume', resumeNow], ['New game', () => newGame()]]); } catch (_) { store.del(K.save); }
}
if (!g) { g = createGame({ seed: qs.has('seed') ? +qs.get('seed') : daily ? dailySeed() : 1, relaxed, daily }); started = false; setPaused(true); paint();
  overlay('Comet Chase', 'Four void wisps hunt the lanes. ' + WISPS.map((w) => w.name + ' ' + w.habit).join('; ') + '.', [['Start', () => newGame()], ['Daily maze', () => newGame({ daily: true })]]); }
requestAnimationFrame(loop);

const snap = () => { const s = g.state; return { title: 'Comet Chase', phase: s.phase, paused, started, score: s.score, best, lives: s.lives, level: s.level, maze: s.maze.slice(), mazeName: s.mazeName, dustLeft: s.dustLeft,
  comet: { x: +s.comet.x.toFixed(3), y: +s.comet.y.toFixed(3), dir: s.comet.dir, want: s.comet.want }, wisps: s.wisps.map((w, i) => ({ name: w.name, habit: WISPS[i].habit, x: +w.x.toFixed(3), y: +w.y.toFixed(3), mode: w.mode === 'pale' ? 'frightened' : w.mode })),
  mode: s.mode, frightenedLeft: +s.paleT.toFixed(2), bonus: s.bonus, seed: s.seed, daily: !!s.daily, relaxed, fps, tile, events: s.events.slice(-10), savedRun: !!store.get(K.save) }; };
window.cometChase = { get state() { return snap(); }, input: steer, pause: pauseNow, resume: resumeNow, newGame, step(n = 1) { for (let i = 0; i < n; i++) g.tick(TICK); events(); paint(); return snap(); }, legend: WISPS.map((w) => ({ name: w.name, habit: w.habit, color: w.color, shape: w.shape })) };

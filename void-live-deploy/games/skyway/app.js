// Verse Skyway page: draws the course, reads keys, drag and the pad, keeps bests. Rules in /lib/skyway/engine.js, art in /lib/skyway/art.js.
// Built on Sky Garden Guard's page (the shared arcade sound setting, the daily seed, bests built from text). window.skyway gives agents the game.
import { createRun, MODES, W, H, PY, dailySeed } from '/lib/skyway/engine.js';
import { paint } from '/lib/skyway/art.js';

const $ = (id) => document.getElementById(id);
const cv = $('c'), cx = cv.getContext('2d'), stage = $('stage'), overlay = $('overlay'), panel = $('panel');
const STATS_KEY = 'a2m.skyway.stats.v1', SOUND_KEY = 'a2m.void.arcade.sound.v1';
const store = (() => { try { return window.localStorage; } catch (_) { return null; } })();
const readJ = (k, d) => { try { return JSON.parse(store.getItem(k)) || d; } catch (_) { return d; } };
const writeJ = (k, v) => { try { store.setItem(k, JSON.stringify(v)); } catch (_) {} };
const stats = readJ(STATS_KEY, { games: 0, best: {} });
const calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
let mode = 'raid', g = createRun({ mode }), paused = true, last = 0, acc = 0, fx = [], seen = new WeakSet(), k = 1, dpr = 1, shake = 0, audio = null, muted = true;
try { muted = store.getItem(SOUND_KEY) !== '1'; } catch (_) {}
const beep = (f, d = 0.06, type = 'square') => { if (muted) return; try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); const o = audio.createOscillator(), v = audio.createGain(); o.type = type; o.frequency.value = f; v.gain.value = 0.035; v.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + d); o.connect(v).connect(audio.destination); o.start(); o.stop(audio.currentTime + d); } catch (_) {} };
const sb = $('sound'); sb.textContent = muted ? 'Sound off' : 'Sound on'; sb.onclick = () => { muted = !muted; sb.textContent = muted ? 'Sound off' : 'Sound on'; try { store.setItem(SOUND_KEY, muted ? '0' : '1'); } catch (_) {} beep(700); };
function fit() { const r = stage.getBoundingClientRect(); const h = Math.max(240, Math.min(r.height, r.width * H / W)); k = h / H; dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(W * k * dpr); cv.height = Math.round(h * dpr); cv.style.width = W * k + 'px'; cv.style.height = h + 'px'; }
const burst = (x, y, n, cols) => { n = Math.round(n * (calm ? 0.35 : 1)); for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = 60 + Math.random() * 170; fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: 0.4 + Math.random() * 0.5, c: cols[i % cols.length], r: 2 + Math.random() * 4 }); } };
const best = () => (stats.best[mode] || {}).score || 0;
function events() { const s = g.state; for (const e of s.events) { if (seen.has(e)) continue; seen.add(e);
  if (e.type === 'fire') beep(900, 0.025); else if (e.type === 'boom') { burst(e.x, e.y, e.kind === 'fuel' ? 26 : 16, ['#ffd35a', '#ff8a3d', '#fff', '#ff4d6d']); beep(220 + Math.random() * 120, 0.12, 'sawtooth'); }
  else if (e.type === 'pts' && e.n >= 100) fx.push({ text: '+' + e.n, x: e.x, y: e.y, vx: 0, vy: -50, age: 0, life: 1 });
  else if (e.type === 'bridge') { burst(W / 2, e.y || PY - 300, 40, ['#b07a4f', '#ffd35a', '#fff']); shake = calm ? 0 : 0.8; beep(160, 0.35, 'sawtooth'); fx.push({ text: 'Bridge ' + e.n, x: W / 2, y: 260, vx: 0, vy: -10, age: 0, life: 1.4 }); }
  else if (e.type === 'crash') { burst(e.x, e.y, 46, ['#ffd35a', '#ff6a3d', '#fff', '#7fe0ff']); shake = calm ? 0 : 1; beep(120, 0.45, 'sawtooth'); }
  else if (e.type === 'refuel') beep(660, 0.15, 'triangle'); else if (e.type === 'rescue') { burst(e.x, e.y, 18, ['#ff6a8a', '#fff', '#ffd35a']); beep(1100, 0.2, 'triangle'); }
  else if (e.type === 'world') { fx.push({ text: { river: 'Jungle River', sky: 'Cloud Canyons', reef: 'Coral Reef' }[e.world], x: W / 2, y: 300, vx: 0, vy: -10, age: 0, life: 1.8 }); beep(520, 0.25, 'triangle'); }
  else if (e.type === 'life') beep(1320, 0.3, 'triangle'); else if (e.type === 'over') finish(); } }
function step(dt) { if (!paused) { acc += dt; while (acc >= 1 / 120) { g.tick(1 / 120); acc -= 1 / 120; } } else acc = 0;
  for (const p of fx) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; } fx = fx.filter((p) => p.age < p.life); shake = Math.max(0, shake - dt * 2.5); events(); hud(); }
function loop(now) { const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; step(dt); const sx = shake ? (Math.random() - 0.5) * shake * 8 : 0;
  cx.setTransform(dpr * k, 0, 0, dpr * k, sx * dpr, 0); paint(cx, g, g.state, now / 1000, fx, calm); requestAnimationFrame(loop); }
function hud() { const s = g.state; $('score').textContent = 'Score ' + s.score; $('wave').textContent = 'Stretch ' + (s.stretch + 1); $('best').textContent = 'Best ' + Math.max(best(), s.score); }
function finish() { const s = g.state, b = (stats.best[mode] ||= { score: 0, bridges: 0 }); stats.games++; const better = s.score > b.score; b.score = Math.max(b.score, s.score); b.bridges = Math.max(b.bridges, s.stats.bridges); writeJ(STATS_KEY, stats);
  paused = true; overlay.querySelector('h2').textContent = (better ? 'New best ' : 'Score ') + s.score + ' · ' + s.stats.bridges + ' bridges'; overlay.hidden = false; }
function start(m = mode) { mode = m; g = createRun({ mode, seed: mode === 'daily' ? dailySeed() : (Date.now() % 1e6) + 1 }); fx = []; seen = new WeakSet(); overlay.hidden = true; panel.hidden = true; paused = false; $('pause').textContent = 'Pause'; $('sub').textContent = MODES[mode].label; hud(); }
overlay.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => start(b.dataset.mode));
$('new').onclick = () => { paused = true; overlay.querySelector('h2').textContent = 'Verse Skyway'; overlay.hidden = false; };
$('pause').onclick = () => { if (!overlay.hidden) return; paused = !paused; $('pause').textContent = paused ? 'Resume' : 'Pause'; };
$('stats').onclick = () => { if (!panel.hidden) { panel.hidden = true; return; } // built from text nodes, never inserted HTML
  const el = (tag, text) => { const n = document.createElement(tag); if (text != null) n.textContent = text; return n; }, table = el('table');
  for (const [m, v] of Object.entries(MODES)) { const b = stats.best[m] || {}, tr = el('tr'); tr.append(el('td', v.label), el('td', (b.score || 0) + ' · ' + (b.bridges || 0) + ' bridges')); table.append(tr); }
  const row = el('div'), close = el('button', 'Close'); row.className = 'row'; close.onclick = () => { panel.hidden = true; }; row.append(close); panel.replaceChildren(el('h2', 'Bests'), table, row); panel.hidden = false; };
const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'fire', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' };
addEventListener('keydown', (e) => { if (e.code === 'KeyP') { $('pause').click(); return; } const n = KEYS[e.code]; if (!n) return; e.preventDefault(); if (n === 'left' || n === 'right') g.aim(null); g.press(n); });
addEventListener('keyup', (e) => { const n = KEYS[e.code]; if (n) g.release(n); });
// drag anywhere on the picture: the flyer follows the finger and fires while it is down
const held = new Set(); const toX = (e) => { const r = cv.getBoundingClientRect(); return (e.clientX - r.left) / r.width * W; };
stage.addEventListener('pointerdown', (e) => { if (e.target !== cv && e.target !== stage) return; held.add(e.pointerId); g.aim(toX(e)); g.press('fire'); });
stage.addEventListener('pointermove', (e) => { if (held.has(e.pointerId)) g.aim(toX(e)); });
for (const t of ['pointerup', 'pointercancel']) stage.addEventListener(t, (e) => { if (held.delete(e.pointerId) && !held.size) g.release('fire'); });
document.querySelectorAll('#pad [data-k]').forEach((b) => { const n = b.dataset.k; b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (n === 'left' || n === 'right') g.aim(null); g.press(n); b.setAttribute('aria-pressed', 'true'); });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => { g.release(n); b.setAttribute('aria-pressed', 'false'); }); b.addEventListener('contextmenu', (e) => e.preventDefault()); });
addEventListener('resize', fit); if (window.ResizeObserver) new ResizeObserver(fit).observe(stage); addEventListener('blur', () => { if (!overlay.hidden) return; paused = true; $('pause').textContent = 'Resume'; });
const want = new URLSearchParams(location.search).get('mode'); if (MODES[want]) mode = want;
window.skyway = { get state() { return g.state; }, get paused() { return paused; }, get effects() { return fx.length; }, start, press: (n) => g.press(n), release: (n) => g.release(n), aim: (x) => g.aim(x), rowAt: (wy) => g.rowAt(wy), sy: (wy) => g.sy(wy), step: (sec) => { for (let i = 0; i < Math.round(sec * 60); i++) step(1 / 60); } };
fit(); hud(); requestAnimationFrame(loop);

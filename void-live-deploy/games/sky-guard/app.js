// Sky Garden Guard page: draws the garden, reads keys, drag and the pad, keeps bests. Rules in /lib/sky-guard/engine.js, art in /lib/sky-guard/art.js.
// Built on Verse's own games: the shared arcade sound setting, Starfall Stacks' page layout and daily seed. window.skyGuard gives agents the game.
import { createGame, MODES, W, H, dailySeed } from '/lib/sky-guard/engine.js';
import { paint } from '/lib/sky-guard/art.js';

const $ = (id) => document.getElementById(id);
const cv = $('c'), cx = cv.getContext('2d'), stage = $('stage'), overlay = $('overlay'), panel = $('panel');
const STATS_KEY = 'a2m.sky-guard.stats.v1', SOUND_KEY = 'a2m.void.arcade.sound.v1';
const store = (() => { try { return window.localStorage; } catch (_) { return null; } })();
const readJ = (k, d) => { try { return JSON.parse(store.getItem(k)) || d; } catch (_) { return d; } };
const writeJ = (k, v) => { try { store.setItem(k, JSON.stringify(v)); } catch (_) {} };
const stats = readJ(STATS_KEY, { games: 0, best: {} });
const calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
let mode = 'waves', g = createGame({ mode }), paused = true, last = 0, acc = 0, fx = [], seen = new WeakSet(), k = 1, dpr = 1, shake = 0;
let audio = null, muted = true;
try { muted = store.getItem(SOUND_KEY) !== '1'; } catch (_) {}
const beep = (f, d = 0.06, type = 'square') => { if (muted) return; try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); const o = audio.createOscillator(), v = audio.createGain(); o.type = type; o.frequency.value = f; v.gain.value = 0.035; v.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + d); o.connect(v).connect(audio.destination); o.start(); o.stop(audio.currentTime + d); } catch (_) {} };
const sb = $('sound'); sb.textContent = muted ? 'Sound off' : 'Sound on'; sb.onclick = () => { muted = !muted; sb.textContent = muted ? 'Sound off' : 'Sound on'; try { store.setItem(SOUND_KEY, muted ? '0' : '1'); } catch (_) {} beep(700); };
function fit() { const r = stage.getBoundingClientRect(); const h = Math.max(240, Math.min(r.height, r.width * H / W)); k = h / H; dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(W * k * dpr); cv.height = Math.round(h * dpr); cv.style.width = W * k + 'px'; cv.style.height = h + 'px'; }
const burst = (x, y, n, cols) => { n = Math.round(n * (calm ? 0.35 : 1)); for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = 60 + Math.random() * 160; fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, age: 0, life: 0.5 + Math.random() * 0.5, c: cols[i % cols.length], r: 2 + Math.random() * 3, rot: a, spin: (Math.random() - 0.5) * 10 }); } };
const COLS = { jelly: ['#9ef0ff', '#ffffff', '#3aa0e0'], puff: ['#ffd1e8', '#ff8fc4', '#ffffff'], beetle: ['#b0ff7a', '#2f9b5a', '#ffe14d'] };
const best = () => (stats.best[mode] || {}).score || 0;
function events() { const s = g.state; for (const e of s.events) { if (seen.has(e)) continue; seen.add(e);
  if (e.type === 'fire') beep(880, 0.03); else if (e.type === 'pop') { burst(e.x, e.y, 16, COLS[e.kind] || COLS.puff); beep(520 + Math.random() * 200, 0.05, 'triangle'); }
  else if (e.type === 'split') { burst(e.x, e.y, 8, ['#fff', '#9ef0ff']); beep(700, 0.04); } else if (e.type === 'pts' && e.n >= 100) fx.push({ text: '+' + e.n, x: e.x, y: e.y, vx: 0, vy: -40, age: 0, life: 1 });
  else if (e.type === 'down') { burst(e.x, e.y, 40, ['#ffd35a', '#ff8fc4', '#6b4fd8', '#fff']); shake = calm ? 0 : 1; beep(140, 0.4, 'sawtooth'); }
  else if (e.type === 'bossdown') { burst(e.x, e.y, 80, ['#ff5a5a', '#ff9f43', '#ffe14d', '#6ee36e', '#4fc3ff', '#a979ff']); shake = calm ? 0 : 1; beep(990, 0.5, 'triangle'); }
  else if (e.type === 'chip' || e.type === 'bosshit') { burst(e.x, e.y, 5, ['#ffe14d', '#fff']); beep(300, 0.03); } else if (e.type === 'flyer') { burst(e.x, 50, 24, ['#ffcf5a', '#ff6a8a', '#fff']); beep(1200, 0.2, 'triangle'); }
  else if (e.type === 'wave' && e.wave > 1) { fx.push({ text: 'Wave ' + e.wave, x: W / 2, y: 300, vx: 0, vy: -10, age: 0, life: 1.6 }); beep(660, 0.2, 'triangle'); } else if (e.type === 'life') beep(1320, 0.3, 'triangle');
  else if (e.type === 'beat') beep(70 + (s.t * 10 % 4) * 8, 0.04, 'triangle'); else if (e.type === 'over') finish(); } }
function step(dt) { if (!paused) { acc += dt; while (acc >= 1 / 120) { g.tick(1 / 120); acc -= 1 / 120; } } else acc = 0;
  for (const p of fx) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 120 * dt; p.rot = (p.rot || 0) + (p.spin || 0) * dt; } fx = fx.filter((p) => p.age < p.life); shake = Math.max(0, shake - dt * 2.5); events(); hud(); }
function loop(now) { const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; step(dt); const sx = shake ? (Math.random() - 0.5) * shake * 8 : 0;
  cx.setTransform(dpr * k, 0, 0, dpr * k, sx * dpr, 0); paint(cx, g.state, now / 1000, fx, calm); requestAnimationFrame(loop); }
function hud() { const s = g.state; $('score').textContent = 'Score ' + s.score; $('wave').textContent = 'Wave ' + s.wave; $('best').textContent = 'Best ' + Math.max(best(), s.score); }
function finish() { const s = g.state, b = (stats.best[mode] ||= { score: 0, wave: 0 }); stats.games++; const better = s.score > b.score; b.score = Math.max(b.score, s.score); b.wave = Math.max(b.wave, s.wave); writeJ(STATS_KEY, stats);
  paused = true; overlay.querySelector('h2').textContent = (better ? 'New best ' : 'Score ') + s.score + ' · wave ' + s.wave; overlay.hidden = false; }
function start(m = mode) { mode = m; g = createGame({ mode, seed: mode === 'daily' ? dailySeed() : (Date.now() % 1e6) + 1 }); fx = []; seen = new WeakSet(); overlay.hidden = true; panel.hidden = true; paused = false; $('pause').textContent = 'Pause'; $('sub').textContent = MODES[mode].label; hud(); }
overlay.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => start(b.dataset.mode));
$('new').onclick = () => { paused = true; overlay.querySelector('h2').textContent = 'Sky Garden Guard'; overlay.hidden = false; };
$('pause').onclick = () => { if (!overlay.hidden) return; paused = !paused; $('pause').textContent = paused ? 'Resume' : 'Pause'; };
$('stats').onclick = () => { if (!panel.hidden) { panel.hidden = true; return; } // built from text nodes, never inserted HTML
  const el = (tag, text) => { const n = document.createElement(tag); if (text != null) n.textContent = text; return n; }, table = el('table');
  for (const [m, v] of Object.entries(MODES)) { const b = stats.best[m] || {}, tr = el('tr'); tr.append(el('td', v.label), el('td', (b.score || 0) + ' · wave ' + (b.wave || 0))); table.append(tr); }
  const row = el('div'), close = el('button', 'Close'); row.className = 'row'; close.onclick = () => { panel.hidden = true; }; row.append(close); panel.replaceChildren(el('h2', 'Bests'), table, row); panel.hidden = false; };
const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'fire', ArrowUp: 'fire', KeyW: 'fire' };
addEventListener('keydown', (e) => { if (e.code === 'KeyP') { $('pause').click(); return; } const n = KEYS[e.code]; if (!n) return; e.preventDefault(); g.aim(null); g.press(n); });
addEventListener('keyup', (e) => { const n = KEYS[e.code]; if (n) g.release(n); });
// drag anywhere on the picture: the cannon follows the finger and fires while it is down
const held = new Set(); const toX = (e) => { const r = cv.getBoundingClientRect(); return (e.clientX - r.left) / r.width * W; };
stage.addEventListener('pointerdown', (e) => { if (e.target !== cv && e.target !== stage) return; held.add(e.pointerId); g.aim(toX(e)); g.press('fire'); });
stage.addEventListener('pointermove', (e) => { if (held.has(e.pointerId)) g.aim(toX(e)); });
for (const t of ['pointerup', 'pointercancel']) stage.addEventListener(t, (e) => { if (held.delete(e.pointerId) && !held.size) g.release('fire'); });
document.querySelectorAll('#pad [data-k]').forEach((b) => { const n = b.dataset.k; b.addEventListener('pointerdown', (e) => { e.preventDefault(); g.aim(null); g.press(n); b.setAttribute('aria-pressed', 'true'); });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => { g.release(n); b.setAttribute('aria-pressed', 'false'); }); b.addEventListener('contextmenu', (e) => e.preventDefault()); });
addEventListener('resize', fit); addEventListener('blur', () => { if (!overlay.hidden) return; paused = true; $('pause').textContent = 'Resume'; });
const want = new URLSearchParams(location.search).get('mode'); if (MODES[want]) mode = want;
window.skyGuard = { get state() { return g.state; }, get paused() { return paused; }, get effects() { return fx.length; }, start, press: (n) => g.press(n), release: (n) => g.release(n), aim: (x) => g.aim(x), step: (sec) => { for (let i = 0; i < Math.round(sec * 60); i++) step(1 / 60); } };
fit(); hud(); requestAnimationFrame(loop);

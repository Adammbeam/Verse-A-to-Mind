// Verse Speedway page: draws the race, reads keys and the pad, keeps bests. Rules in /lib/speedway/engine.js, art in /lib/speedway/art.js.
// Built on Verse Climb's page (the shared arcade sound setting, the daily seed, bests built from text). window.verseSpeedway gives agents the game.
import { createRace, MODES, W, H, dailySeed } from '/lib/speedway/engine.js';
import { paint } from '/lib/speedway/art.js';

const $ = (id) => document.getElementById(id);
const cv = $('c'), cx = cv.getContext('2d'), stage = $('stage'), overlay = $('overlay'), panel = $('panel');
const STATS_KEY = 'a2m.speedway.stats.v1', SOUND_KEY = 'a2m.void.arcade.sound.v1';
const store = (() => { try { return window.localStorage; } catch (_) { return null; } })();
const readJ = (k, d) => { try { return JSON.parse(store.getItem(k)) || d; } catch (_) { return d; } };
const writeJ = (k, v) => { try { store.setItem(k, JSON.stringify(v)); } catch (_) {} };
const stats = readJ(STATS_KEY, { games: 0, best: {} });
const calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
let mode = 'circuit', g = createRace({ mode }), paused = true, last = 0, acc = 0, fx = [], seen = new WeakSet(), k = 1, dpr = 1, shake = 0, audio = null, muted = true;
try { muted = store.getItem(SOUND_KEY) !== '1'; } catch (_) {}
const beep = (f, d = 0.06, type = 'square') => { if (muted) return; try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); const o = audio.createOscillator(), v = audio.createGain(); o.type = type; o.frequency.value = f; v.gain.value = 0.035; v.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + d); o.connect(v).connect(audio.destination); o.start(); o.stop(audio.currentTime + d); } catch (_) {} };
const sb = $('sound'); sb.textContent = muted ? 'Sound off' : 'Sound on'; sb.onclick = () => { muted = !muted; sb.textContent = muted ? 'Sound off' : 'Sound on'; try { store.setItem(SOUND_KEY, muted ? '0' : '1'); } catch (_) {} beep(700); };
let VW = W; // wide screens get a wider picture (up to twice the width), with the chase camera and roadside scenery filling it
function fit() { const r = stage.getBoundingClientRect(); const wide = matchMedia('(min-width:900px) and (min-height:520px) and (min-aspect-ratio:5/4)').matches; k = wide ? r.height / H : Math.max(240, Math.min(r.height, r.width * H / W)) / H; dpr = Math.min(2, window.devicePixelRatio || 1);
  VW = wide ? Math.max(W, Math.round(r.width / k)) : W; const h = k * H;
  cv.width = Math.round(VW * k * dpr); cv.height = Math.round(h * dpr); cv.style.width = VW * k + 'px'; cv.style.height = h + 'px'; }
const cam = { x: W / 2, y: H / 2, z: 1, a: 0, hz: 1 };
function view(dt) { const s = g.state, p = s.cars[0]; if (s.road !== 'circuit') { const tz = (VW > W ? 2.25 : 1.35) * (1 - Math.min(0.1, Math.max(0, p.v) / 3000)), e = Math.min(1, dt * 4); cam.hx = (cam.hx ?? W / 2) + (W / 2 + (p.x - W / 2) * 0.35 - (cam.hx ?? W / 2)) * e; cam.hz += (tz - cam.hz) * e; return { VW, cam, z: cam.hz, hx: cam.hx }; }
  const tz = (VW > W ? 1.75 : 1.5) * (1 - Math.min(0.18, Math.max(0, p.v) / 2200)) * (p.boost > 0 ? 0.95 : 1), ahead = 70 + Math.max(0, p.v) * 0.25;
  const tx = p.x + Math.cos(p.a) * ahead, ty = p.y + Math.sin(p.a) * ahead, e = Math.min(1, dt * 4); cam.x += (tx - cam.x) * e; cam.y += (ty - cam.y) * e; cam.z += (tz - cam.z) * e;
  let d = p.a - cam.a; d = Math.atan2(Math.sin(d), Math.cos(d)); cam.a += d * Math.min(1, dt * 6);
  return { VW, cam, z: cam.z, turn: d }; }
const burst = (x, y, n, cols) => { n = Math.round(n * (calm ? 0.35 : 1)); for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = 60 + Math.random() * 170; fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: 0.4 + Math.random() * 0.5, c: cols[i % cols.length], r: 2 + Math.random() * 4 }); } };
const best = () => (stats.best[mode] || {}).score || 0;
const PLACE = ['1st', '2nd', '3rd', '4th'];
function events() { const s = g.state; for (const e of s.events) { if (seen.has(e)) continue; seen.add(e);
  if (e.type === 'beep') beep(440, 0.15, 'triangle'); else if (e.type === 'go') beep(880, 0.3, 'triangle'); else if (e.type === 'boost') beep(990, 0.12, 'triangle'); else if (e.type === 'spin') beep(160, 0.3, 'sawtooth');
  else if (e.type === 'bump') { burst(e.x, e.y, 6, ['#fff', '#ffd35a']); shake = calm ? 0 : 0.4; beep(220, 0.05); }
  else if (e.type === 'lap' && e.who === 'you') { fx.push({ text: 'Lap ' + Math.min(e.lap + 1, s.laps), x: W / 2, y: 300, vx: 0, vy: -20, age: 0, life: 1.2 }); beep(660, 0.15, 'triangle'); }
  else if (e.type === 'quota') { fx.push({ text: 'Quota met', x: W / 2, y: 300, vx: 0, vy: -20, age: 0, life: 1.4 }); beep(1200, 0.25, 'triangle'); }
  else if (e.type === 'day') { burst(W / 2, 300, 40, ['#ff5a5a', '#ffd35a', '#6ee36e', '#4fc3ff']); fx.push({ text: 'Day ' + e.day, x: W / 2, y: 300, vx: 0, vy: -10, age: 0, life: 1.6 }); }
  else if (e.type === 'over') { if (s.road === 'circuit' && e.place === 1) burst(W / 2, 300, 60, ['#ff5a5a', '#ffd35a', '#6ee36e', '#4fc3ff', '#a979ff']); finish(); } } }
function step(dt) { if (!paused) { acc += dt; while (acc >= 1 / 120) { g.tick(1 / 120); acc -= 1 / 120; } } else acc = 0;
  for (const p of fx) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; } fx = fx.filter((p) => p.age < p.life); shake = Math.max(0, shake - dt * 2.5); events(); hud(); }
function loop(now) { const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; step(dt); const sx = shake ? (Math.random() - 0.5) * shake * 8 : 0;
  const vw = view(dt); cx.setTransform(dpr * k, 0, 0, dpr * k, sx * dpr, 0); paint(cx, g.state, now / 1000, fx, calm, vw); requestAnimationFrame(loop); }
function hud() { const s = g.state; $('score').textContent = 'Score ' + s.score; $('wave').textContent = s.road === 'circuit' ? 'Speed ' + Math.round(Math.max(0, s.cars[0].v) / 2) : 'Day ' + s.day; $('best').textContent = 'Best ' + Math.max(best(), s.score); }
function finish() { const s = g.state, b = (stats.best[mode] ||= { score: 0, top: 0 }); stats.games++; const better = s.score > b.score; b.score = Math.max(b.score, s.score);
  b.top = s.road === 'circuit' ? (b.top ? Math.min(b.top, s.final) : s.final) : Math.max(b.top, s.day); writeJ(STATS_KEY, stats); paused = true;
  overlay.querySelector('h2').textContent = (better ? 'New best ' : 'Score ') + s.score + ' · ' + (s.road === 'circuit' ? PLACE[s.final - 1] : 'day ' + s.day); overlay.hidden = false; }
function start(m = mode) { mode = m; g = createRace({ mode, seed: mode === 'daily' ? dailySeed() : (Date.now() % 1e6) + 1 }); fx = []; seen = new WeakSet(); overlay.hidden = true; panel.hidden = true; paused = false; $('pause').textContent = 'Pause'; $('sub').textContent = MODES[mode].label; hud(); }
overlay.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => start(b.dataset.mode));
$('new').onclick = () => { paused = true; overlay.querySelector('h2').textContent = 'Verse Speedway'; overlay.hidden = false; };
$('pause').onclick = () => { if (!overlay.hidden) return; paused = !paused; $('pause').textContent = paused ? 'Resume' : 'Pause'; };
$('stats').onclick = () => { if (!panel.hidden) { panel.hidden = true; return; } // built from text nodes, never inserted HTML
  const el = (tag, text) => { const n = document.createElement(tag); if (text != null) n.textContent = text; return n; }, table = el('table');
  for (const [m, v] of Object.entries(MODES)) { const b = stats.best[m] || {}, tr = el('tr'); tr.append(el('td', v.label), el('td', (b.score || 0) + (b.top ? ' · ' + (v.road === 'circuit' ? PLACE[b.top - 1] : 'day ' + b.top) : ''))); table.append(tr); }
  const row = el('div'), close = el('button', 'Close'); row.className = 'row'; close.onclick = () => { panel.hidden = true; }; row.append(close); panel.replaceChildren(el('h2', 'Bests'), table, row); panel.hidden = false; };
const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'gas', KeyW: 'gas', Space: 'gas', ArrowDown: 'brake', KeyS: 'brake' };
addEventListener('keydown', (e) => { if (e.code === 'KeyP') { $('pause').click(); return; } const n = KEYS[e.code]; if (!n) return; e.preventDefault(); g.press(n); });
addEventListener('keyup', (e) => { const n = KEYS[e.code]; if (n) g.release(n); });
document.querySelectorAll('#pad [data-k]').forEach((b) => { const n = b.dataset.k; b.addEventListener('pointerdown', (e) => { e.preventDefault(); g.press(n); b.setAttribute('aria-pressed', 'true'); });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => { g.release(n); b.setAttribute('aria-pressed', 'false'); }); b.addEventListener('contextmenu', (e) => e.preventDefault()); });
addEventListener('resize', fit); if (window.ResizeObserver) new ResizeObserver(fit).observe(stage); addEventListener('blur', () => { if (!overlay.hidden) return; paused = true; $('pause').textContent = 'Resume'; });
const want = new URLSearchParams(location.search).get('mode'); if (MODES[want]) mode = want;
window.verseSpeedway = { get state() { return g.state; }, get paused() { return paused; }, get effects() { return fx.length; }, start, press: (n) => g.press(n), release: (n) => g.release(n), steer: (v) => g.steerTo(v), step: (sec) => { for (let i = 0; i < Math.round(sec * 60); i++) step(1 / 60); } };
fit(); hud(); requestAnimationFrame(loop);

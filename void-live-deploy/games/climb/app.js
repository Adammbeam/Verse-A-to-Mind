// Verse Climb page: draws the stages, reads keys, taps and the pad, keeps bests. Rules in /lib/climb/engine.js, art in /lib/climb/art.js.
// Built on Verse Skyway's page (the shared arcade sound setting, the daily seed, bests built from text). window.verseClimb gives agents the game.
import { createRun, MODES, W, H, dailySeed } from '/lib/climb/engine.js';
import { paint, backdrop } from '/lib/climb/art.js';

const $ = (id) => document.getElementById(id);
const cv = $('c'), cx = cv.getContext('2d'), stage = $('stage'), overlay = $('overlay'), panel = $('panel');
const STATS_KEY = 'a2m.climb.stats.v1', SOUND_KEY = 'a2m.void.arcade.sound.v1';
const store = (() => { try { return window.localStorage; } catch (_) { return null; } })();
const readJ = (k, d) => { try { return JSON.parse(store.getItem(k)) || d; } catch (_) { return d; } };
const writeJ = (k, v) => { try { store.setItem(k, JSON.stringify(v)); } catch (_) {} };
const stats = readJ(STATS_KEY, { games: 0, best: {} });
const calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
let mode = 'story', g = createRun({ mode }), paused = true, last = 0, acc = 0, fx = [], seen = new WeakSet(), k = 1, dpr = 1, shake = 0, audio = null, muted = true;
try { muted = store.getItem(SOUND_KEY) !== '1'; } catch (_) {}
const beep = (f, d = 0.06, type = 'triangle') => { if (muted) return; try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); const o = audio.createOscillator(), v = audio.createGain(); o.type = type; o.frequency.value = f; v.gain.value = 0.035; v.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + d); o.connect(v).connect(audio.destination); o.start(); o.stop(audio.currentTime + d); } catch (_) {} };
const sb = $('sound'); sb.textContent = muted ? 'Sound off' : 'Sound on'; sb.onclick = () => { muted = !muted; sb.textContent = muted ? 'Sound off' : 'Sound on'; try { store.setItem(SOUND_KEY, muted ? '0' : '1'); } catch (_) {} beep(700); };
let VW = W, OX = 0; // on wide screens the picture is wider than the 480 playfield and the sides show more scenery
// the scenery beside the playfield on wide screens: the same dusk backdrop as the stage, so it reads as one wide view
function sides(x, s, t, calm) { const tt = calm ? 0 : t; backdrop(x, s.stage, s.room, tt, -OX, 0, true); backdrop(x, s.stage, s.room, tt, W, W + OX, true); }
function fit() { const r = stage.getBoundingClientRect(); const h = Math.max(240, Math.min(r.height, r.width * H / W)); k = h / H; dpr = Math.min(2, window.devicePixelRatio || 1); const wide = matchMedia('(min-width:900px) and (min-height:520px) and (min-aspect-ratio:5/4)').matches;
  VW = wide ? Math.max(W, Math.round(r.width / k)) : W; OX = (VW - W) / 2;
  cv.width = Math.round(VW * k * dpr); cv.height = Math.round(h * dpr); cv.style.width = VW * k + 'px'; cv.style.height = h + 'px'; }
const burst = (x, y, n, cols) => { n = Math.round(n * (calm ? 0.35 : 1)); for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = 60 + Math.random() * 170; fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: 0.4 + Math.random() * 0.5, c: cols[i % cols.length], r: 1.5 + Math.random() * 2.5 }); } };
const best = () => (stats.best[mode] || {}).score || 0;
function events() { const s = g.state; for (const e of s.events) { if (seen.has(e)) continue; seen.add(e);
  if (e.type === 'jump') beep(520, 0.06, 'triangle'); else if (e.type === 'punch') beep(260, 0.04); else if (e.type === 'pts' && e.n >= 100) fx.push({ text: '+' + e.n, x: e.x, y: e.y - 30, vx: 0, vy: -50, age: 0, life: 1 });
  else if (e.type === 'ko' || e.type === 'smash') { burst(e.x, (e.y || 540) - 30, 18, ['#ffd35a', '#fff', '#ff6a8a']); beep(700, 0.1, 'triangle'); } else if (e.type === 'hit' || e.type === 'block') { burst(e.x, (e.y || 540) - 40, 6, ['#fff']); beep(e.type === 'block' ? 180 : 420, 0.05); }
  else if (e.type === 'down') { burst(e.x, e.y - 20, 30, ['#f2c777', '#c9566b', '#e8eaf2']); shake = calm ? 0 : 1; beep(140, 0.4, 'sawtooth'); } else if (e.type === 'ouch') { shake = calm ? 0 : 0.5; beep(200, 0.12, 'sawtooth'); }
  else if (e.type === 'treasure') { burst(e.x, e.y, 22, ['#f2c777', '#3fb6a8', '#e8eaf2']); beep(1200, 0.25, 'triangle'); } else if (e.type === 'mallet' || e.type === 'vine') beep(880, 0.12, 'triangle');
  else if (e.type === 'clear') { burst(W / 2, 260, 50, ['#f2c777', '#fff1c9', '#e8eaf2']); beep(990, 0.4, 'triangle'); }
  else if (e.type === 'stage') fx.push({ text: { tower: 'Treehouse', jungle: 'Jungle', dojo: 'Dojo' }[e.stage], x: W / 2, y: 300, vx: 0, vy: -10, age: 0, life: 1.8 }); else if (e.type === 'boss') fx.push({ text: 'Big Panda!', x: W / 2, y: 300, vx: 0, vy: -10, age: 0, life: 1.6 });
  else if (e.type === 'life') beep(1320, 0.3, 'triangle'); else if (e.type === 'over') finish(); } }
function step(dt) { if (!paused) { acc += dt; while (acc >= 1 / 120) { g.tick(1 / 120); acc -= 1 / 120; } } else acc = 0;
  for (const p of fx) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; } fx = fx.filter((p) => p.age < p.life); shake = Math.max(0, shake - dt * 2.5); events(); hud(); }
function loop(now) { const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; step(dt); const sx = shake ? (Math.random() - 0.5) * shake * 8 : 0;
  cx.setTransform(dpr * k, 0, 0, dpr * k, (sx + OX) * dpr * k, 0); if (OX) sides(cx, g.state, now / 1000, calm); paint(cx, g.state, now / 1000, fx, calm); requestAnimationFrame(loop); }
function hud() { const s = g.state; document.body.dataset.stage = s.stage; $('score').textContent = 'Score ' + s.score; $('wave').textContent = ({ tower: 'Treehouse', jungle: 'Jungle', dojo: 'Dojo' })[s.stage] + (s.loop ? ' · loop ' + (s.loop + 1) : ''); $('best').textContent = 'Best ' + Math.max(best(), s.score); }
function finish() { const s = g.state, b = (stats.best[mode] ||= { score: 0, clears: 0 }); stats.games++; const better = s.score > b.score; b.score = Math.max(b.score, s.score); b.clears = Math.max(b.clears, s.stats.clears); writeJ(STATS_KEY, stats);
  paused = true; overlay.querySelector('h2').textContent = (better ? 'New best ' : 'Score ') + s.score + ' · ' + s.stats.clears + ' stages'; overlay.hidden = false; }
function start(m = mode) { mode = m; g = createRun({ mode, seed: mode === 'daily' ? dailySeed() : (Date.now() % 1e6) + 1 }); fx = []; seen = new WeakSet(); overlay.hidden = true; panel.hidden = true; paused = false; $('pause').textContent = 'Pause'; $('sub').textContent = MODES[mode].label; hud(); }
overlay.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => start(b.dataset.mode));
$('new').onclick = () => { paused = true; overlay.querySelector('h2').textContent = 'Verse Climb'; overlay.hidden = false; };
$('pause').onclick = () => { if (!overlay.hidden) return; paused = !paused; $('pause').textContent = paused ? 'Resume' : 'Pause'; };
$('stats').onclick = () => { if (!panel.hidden) { panel.hidden = true; return; } // built from text nodes, never inserted HTML
  const el = (tag, text) => { const n = document.createElement(tag); if (text != null) n.textContent = text; return n; }, table = el('table');
  for (const [m, v] of Object.entries(MODES)) { const b = stats.best[m] || {}, tr = el('tr'); tr.append(el('td', v.label), el('td', (b.score || 0) + ' · ' + (b.clears || 0) + ' stages')); table.append(tr); }
  const row = el('div'), close = el('button', 'Close'); row.className = 'row'; close.onclick = () => { panel.hidden = true; }; row.append(close); panel.replaceChildren(el('h2', 'Bests'), table, row); panel.hidden = false; };
const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', Space: 'jump', KeyF: 'punch', KeyJ: 'punch', KeyX: 'punch' };
addEventListener('keydown', (e) => { if (e.code === 'KeyP') { $('pause').click(); return; } const n = KEYS[e.code]; if (!n) return; e.preventDefault(); if (e.repeat && (n === 'jump' || n === 'punch')) return; g.aim(null); g.press(n); });
addEventListener('keyup', (e) => { const n = KEYS[e.code]; if (n) g.release(n); });
// a tap on the picture jumps (or lets go of a vine)
stage.addEventListener('pointerdown', (e) => { if (e.target !== cv) return; e.preventDefault(); g.press('jump'); });
document.querySelectorAll('#pad [data-k]').forEach((b) => { const n = b.dataset.k; b.addEventListener('pointerdown', (e) => { e.preventDefault(); g.aim(null); g.press(n); b.setAttribute('aria-pressed', 'true'); });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => { g.release(n); b.setAttribute('aria-pressed', 'false'); }); b.addEventListener('contextmenu', (e) => e.preventDefault()); });
addEventListener('resize', fit); if (window.ResizeObserver) new ResizeObserver(fit).observe(stage); addEventListener('blur', () => { if (!overlay.hidden) return; paused = true; $('pause').textContent = 'Resume'; });
const want = new URLSearchParams(location.search).get('mode'); if (MODES[want]) mode = want;
window.verseClimb = { get state() { return g.state; }, get paused() { return paused; }, get effects() { return fx.length; }, start, press: (n) => g.press(n), release: (n) => g.release(n), aim: (x) => g.aim(x), stage: (n) => g.stage(n), step: (sec) => { for (let i = 0; i < Math.round(sec * 60); i++) step(1 / 60); } };
fit(); hud(); requestAnimationFrame(loop);

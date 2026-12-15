// Verse Cubes page: draws Pyramid and Claim, reads keys, taps and the pad, keeps bests. Rules in /lib/cubes/, art in /lib/cubes/art.js.
// Built on Verse Speedway's page (the shared arcade sound setting, the daily seed, bests built from text). window.verseCubes gives agents the game.
import { createCubes, MODES, W, H, dailySeed } from '/lib/cubes/engine.js';
import { pos } from '/lib/cubes/pyramid.js';
import { paint, pyrScale, pyrTop } from '/lib/cubes/art.js';

const $ = (id) => document.getElementById(id);
const cv = $('c'), cx = cv.getContext('2d'), stage = $('stage'), overlay = $('overlay'), panel = $('panel');
const STATS_KEY = 'a2m.cubes.stats.v1', SOUND_KEY = 'a2m.void.arcade.sound.v1';
const store = (() => { try { return window.localStorage; } catch (_) { return null; } })();
const readJ = (k, d) => { try { return JSON.parse(store.getItem(k)) || d; } catch (_) { return d; } };
const writeJ = (k, v) => { try { store.setItem(k, JSON.stringify(v)); } catch (_) {} };
const stats = readJ(STATS_KEY, { games: 0, best: {} });
const calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
let VW = W, OX = 0; // wide screens: the picture is wider than the 480 playfield
let mode = 'mix', g = createCubes({ mode }), paused = true, last = 0, acc = 0, fx = [], seen = new WeakSet(), k = 1, dpr = 1, shake = 0, freeze = 0, audio = null, muted = true;
try { muted = store.getItem(SOUND_KEY) !== '1'; } catch (_) {}
const beep = (f, d = 0.06, type = 'triangle') => { if (muted) return; try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); const o = audio.createOscillator(), v = audio.createGain(); o.type = type; o.frequency.value = f; v.gain.value = 0.035; v.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + d); o.connect(v).connect(audio.destination); o.start(); o.stop(audio.currentTime + d); } catch (_) {} };
const sb = $('sound'); sb.textContent = muted ? 'Sound off' : 'Sound on'; sb.onclick = () => { muted = !muted; sb.textContent = muted ? 'Sound off' : 'Sound on'; try { store.setItem(SOUND_KEY, muted ? '0' : '1'); } catch (_) {} beep(700); };
function fit() { const r = stage.getBoundingClientRect(); const h = Math.max(240, Math.min(r.height, r.width * H / W)); k = h / H; dpr = Math.min(2, window.devicePixelRatio || 1); const wide = matchMedia('(min-width:900px) and (min-height:520px) and (min-aspect-ratio:5/4)').matches;
  VW = wide ? Math.max(W, Math.round(r.width / k)) : W; OX = (VW - W) / 2;
  cv.width = Math.round(VW * k * dpr); cv.height = Math.round(h * dpr); cv.style.width = VW * k + 'px'; cv.style.height = h + 'px'; }
const toS = (p) => (g.state.game === 'pyramid' ? { x: 240 + (p.x - 240) * pyrScale(VW), y: pyrTop(VW) + (p.y - 318) * pyrScale(VW) } : p); // the pyramid art is scaled, so effects use the same scale
const burst = (x, y, n, cols) => { n = Math.round(n * (calm ? 0.35 : 1)); for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = 60 + Math.random() * 170; fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: 0.4 + Math.random() * 0.5, c: cols[i % cols.length], r: 1.5 + Math.random() * 2.5, g: 160 }); } };
const pop = (text, x, y, life = 1.2) => fx.push({ text, x, y, vx: 0, vy: -30, age: 0, life });
const best = () => (stats.best[mode] || {}).score || 0;
function events() { const s = g.state; for (const e of s.events) { if (seen.has(e)) continue; seen.add(e);
  if (e.type === 'paint') { const p = toS(pos(e.r, e.c)); burst(p.x, p.y - 4, 5, ['#fff1c9', '#f2c777']); beep(520 + e.r * 40, 0.05, 'triangle'); }
  else if (e.type === 'disc') { beep(900, 0.4, 'triangle'); pop('Rise', 240, 200); } else if (e.type === 'coilfall') { const p = toS(pos(e.r, e.c)); burst(p.x, p.y, 24, ['#7d6bc4', '#e8eaf2']); pop('+500', p.x, p.y - 20); beep(1100, 0.3, 'triangle'); }
  else if (e.type === 'catch') { const p = toS(pos(e.r, e.c)); burst(p.x, p.y, 14, ['#3fb6a8', '#e8eaf2']); pop('+300', p.x, p.y - 20); beep(1000, 0.15, 'triangle'); } else if (e.type === 'slush') beep(300, 0.1);
  else if (e.type === 'down') { shake = calm ? 0 : 0.8; freeze = calm ? 0 : 0.06; beep(150, 0.4, 'sawtooth'); const p = toS(pos(e.r, e.c)); burst(p.x, p.y, 20, ['#c9566b', '#e8eaf2']); }
  else if (e.type === 'claim') { burst(240, 300, 24, ['#f2c777', '#fff1c9', '#e8eaf2']); pop('+' + e.add, 240, 300); beep(660 + Math.min(600, e.n * 3), 0.2, 'triangle'); }
  else if (e.type === 'pop') { shake = calm ? 0 : 0.8; freeze = calm ? 0 : 0.06; burst((e.x + 0.5) * 12, 8 + (e.y + 0.5) * 12, 20, ['#c9566b', '#f2c777']); beep(160, 0.35, 'sawtooth'); }
  else if (e.type === 'clear') { burst(240, 300, 60, ['#f2c777', '#fff1c9', '#e8eaf2']); pop('Stage cleared', 240, 280, 1.6); beep(990, 0.4, 'triangle'); }
  else if (e.type === 'stage') { pop('Stage ' + e.stage, 240, 300, 1.4); setPad(); } else if (e.type === 'over') finish(); } }
function setPad() { document.body.dataset.game = g.state.game; $('how').textContent = g.state.game === 'pyramid' ? 'Hop ↖ ↗ ↙ ↘ (arrows or Q E Z C) to paint every cube. Tap the side you want to hop.' : 'Arrows draw a fence into the meadow; close it to keep the side without wisps.'; }
function step(dt) { const sd = freeze > 0 ? (freeze -= dt, 0) : dt; if (!paused) { acc += sd; while (acc >= 1 / 120) { g.tick(1 / 120); acc -= 1 / 120; } } else acc = 0;
  for (const p of fx) { p.age += dt; p.x += p.vx * dt; p.vy += (p.g || 0) * dt; p.y += p.vy * dt; } fx = fx.filter((p) => p.age < p.life); shake = Math.max(0, shake - dt * 2.5); events(); hud(); }
function loop(now) { const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; step(dt); const sx = shake ? (Math.random() - 0.5) * shake * 8 : 0;
  cx.setTransform(dpr * k, 0, 0, dpr * k, (sx + OX) * dpr * k, 0); paint(cx, g.state, now / 1000, fx, calm, VW); requestAnimationFrame(loop); }
function hud() { const s = g.state; $('score').textContent = 'Score ' + s.score; $('wave').textContent = s.game === 'pyramid' ? 'Pyramid ' + s.stage : 'Claim ' + s.pct + '%'; $('best').textContent = 'Best ' + Math.max(best(), s.score); }
function finish() { const s = g.state, b = (stats.best[mode] ||= { score: 0, stage: 0 }); stats.games++; const better = s.score > b.score; b.score = Math.max(b.score, s.score); b.stage = Math.max(b.stage, g.stageNo); writeJ(STATS_KEY, stats);
  paused = true; overlay.querySelector('h2').textContent = (better ? 'New best ' : 'Score ') + s.score + ' · stage ' + g.stageNo; overlay.hidden = false; }
function start(m = mode) { mode = m; g = createCubes({ mode, seed: mode === 'daily' ? dailySeed() : (Date.now() % 1e6) + 1 }); fx = []; seen = new WeakSet(); overlay.hidden = true; panel.hidden = true; paused = false; $('pause').textContent = 'Pause'; $('sub').textContent = MODES[mode].label; setPad(); hud(); }
overlay.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => start(b.dataset.mode));
$('new').onclick = () => { paused = true; overlay.querySelector('h2').textContent = 'Verse Cubes'; overlay.hidden = false; };
$('pause').onclick = () => { if (!overlay.hidden) return; paused = !paused; $('pause').textContent = paused ? 'Resume' : 'Pause'; };
$('stats').onclick = () => { if (!panel.hidden) { panel.hidden = true; return; } // built from text nodes, never inserted HTML
  const el = (tag, text) => { const n = document.createElement(tag); if (text != null) n.textContent = text; return n; }, table = el('table');
  for (const [m, v] of Object.entries(MODES)) { const b = stats.best[m] || {}, tr = el('tr'); tr.append(el('td', v.label), el('td', (b.score || 0) + ' · stage ' + (b.stage || 0))); table.append(tr); }
  const row = el('div'), close = el('button', 'Close'); row.className = 'row'; close.onclick = () => { panel.hidden = true; }; row.append(close); panel.replaceChildren(el('h2', 'Bests'), table, row); panel.hidden = false; };
const DIAG = { ArrowLeft: 'ul', KeyA: 'ul', KeyQ: 'ul', ArrowUp: 'ur', KeyW: 'ur', KeyE: 'ur', ArrowDown: 'dl', KeyS: 'dl', KeyZ: 'dl', ArrowRight: 'dr', KeyD: 'dr', KeyC: 'dr' };
const STRAIGHT = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' };
const keyOf = (code) => (g.state.game === 'pyramid' ? DIAG : STRAIGHT)[code];
const held = new Map();
addEventListener('keydown', (e) => { if (e.code === 'KeyP') { $('pause').click(); return; } const n = keyOf(e.code); if (!n) return; e.preventDefault(); if (e.repeat && g.state.game === 'pyramid') return; held.set(e.code, n); g.press(n); });
addEventListener('keyup', (e) => { const n = held.get(e.code); if (n) { g.release(n); held.delete(e.code); } });
// a tap on the picture hops toward that side of the explorer (Pyramid)
stage.addEventListener('pointerdown', (e) => { if (e.target !== cv || g.state.game !== 'pyramid') return; e.preventDefault(); const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k, h = g.state.hero, p = pos(h.r, h.c); g.press(y < p.y - 4 ? (x < p.x ? 'ul' : 'ur') : (x < p.x ? 'dl' : 'dr')); });
document.querySelectorAll('#pad [data-k]').forEach((b) => { const n = b.dataset.k; b.addEventListener('pointerdown', (e) => { e.preventDefault(); g.press(n); b.setAttribute('aria-pressed', 'true'); });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => { g.release(n); b.setAttribute('aria-pressed', 'false'); }); b.addEventListener('contextmenu', (e) => e.preventDefault()); });
addEventListener('resize', fit); if (window.ResizeObserver) new ResizeObserver(fit).observe(stage); addEventListener('blur', () => { if (!overlay.hidden) return; paused = true; $('pause').textContent = 'Resume'; });
const want = new URLSearchParams(location.search).get('mode'); if (MODES[want]) mode = want;
window.verseCubes = { get state() { return g.state; }, get stageNo() { return g.stageNo; }, get paused() { return paused; }, get effects() { return fx.length; }, start, press: (n) => g.press(n), release: (n) => g.release(n), step: (sec) => { for (let i = 0; i < Math.round(sec * 60); i++) step(1 / 60); } };
fit(); setPad(); hud(); requestAnimationFrame(loop);

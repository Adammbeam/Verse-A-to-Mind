// Verse Breaker Courts: the paddle games beside Breaker's Duel (the old Verse Pong), for the Paddle & Ball family. Rules in /lib/pong/engine.js, the drawn settings in /lib/pong/art.js.
// Built on the first Verse Pong (its best rally carries into Classic) and Orbit Arena's page: shared sound setting, two players on one keyboard.
// window.versePong gives agents the same game a person sees.
import { createMatch, MODES, W, H, PHYS } from '/lib/pong/engine.js';
import { paint, TEAM } from '/lib/pong/art.js';

const $ = (id) => document.getElementById(id);
const cv = $('c'), cx = cv.getContext('2d'), stage = $('stage'), overlay = $('overlay'), panel = $('panel');
const STATS_KEY = 'a2m.pong.stats.v2', OLD_BEST = 'a2m.pong.best.v1', SOUND_KEY = 'a2m.void.arcade.sound.v1';
const store = (() => { try { return window.localStorage; } catch (_) { return null; } })();
const readJ = (k, d) => { try { return JSON.parse(store.getItem(k)) || d; } catch (_) { return d; } };
const writeJ = (k, v) => { try { store.setItem(k, JSON.stringify(v)); } catch (_) {} };
const stats = readJ(STATS_KEY, { games: 0, best: {} });
const old = (() => { try { return +store.getItem(OLD_BEST) || 0; } catch (_) { return 0; } })(); // the first Verse Pong's best rally
if (old && !(stats.best['classic'] && stats.best['classic'].rally >= old)) { (stats.best['classic'] ||= { wins: 0, losses: 0, rally: 0 }).rally = old; writeJ(STATS_KEY, stats); }
const calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
let mode = 'classic', foe = 'normal', g = createMatch({ mode, p2: 'verse' }), paused = true, last = 0, acc = 0, fx = [], trail = [], seen = new WeakSet(), banner = null, cheer = 0, shake = 0, k = 1, dpr = 1;

let audio = null, muted = true;
try { muted = store.getItem(SOUND_KEY) !== '1'; } catch (_) {}
const beep = (f, d = 0.06, type = 'square') => { if (muted) return; try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); const o = audio.createOscillator(), v = audio.createGain(); o.type = type; o.frequency.value = f; v.gain.value = 0.04; v.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + d); o.connect(v).connect(audio.destination); o.start(); o.stop(audio.currentTime + d); } catch (_) {} };
const mute = $('mute'); mute.textContent = muted ? 'Sound off' : 'Sound on';
mute.onclick = () => { muted = !muted; mute.textContent = muted ? 'Sound off' : 'Sound on'; try { store.setItem(SOUND_KEY, muted ? '0' : '1'); } catch (_) {} beep(700); };

function fit() { const r = stage.getBoundingClientRect(); const w = Math.max(240, Math.min(r.width, r.height * W / H)); k = w / W; dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(w * dpr); cv.height = Math.round(w * H / W * dpr); cv.style.width = w + 'px'; cv.style.height = w * H / W + 'px'; }
const spray = (x, y, n, c, sp = 140, r = 2.4) => { n = Math.round(n * (calm ? 0.35 : 1)); for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = sp * (0.3 + Math.random()); fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: 0.3 + Math.random() * 0.4, c, r: r * (0.5 + Math.random()) }); } };
const name = (i) => (g.state.p2 === 'human' ? 'Player ' + (i + 1) : i ? 'Verse' : 'You');
function events() { const s = g.state;
  for (const e of s.events) { if (seen.has(e)) continue; seen.add(e);
    if (e.type === 'hit') { const C = TEAM[e.side]; spray(e.x, e.y, 14, mode === 'hockey' ? '#ffffff' : C.main); fx.push({ ring: true, x: e.x, y: e.y, age: 0, life: 0.35, c: C.main }); beep(420 + Math.min(20, s.rally) * 18); if (mode === 'tennis') s.pads[e.side].swing = 1; }
    else if (e.type === 'wall' || e.type === 'bounce') { spray(e.x, e.y, 5, mode === 'tennis' ? '#d8f5c4' : '#c9b8ff', 90, 1.6); beep(300, 0.03); }
    else if (e.type === 'net') beep(150, 0.08);
    else if (e.type === 'point') { banner = { text: name(e.side) + ' ' + (e.why === 'goal' ? 'scores a goal' : 'wins the point') + (e.rally > 4 ? ' · rally ' + e.rally : ''), t: 1.3 }; cheer = 1.5; shake = calm ? 0 : 0.6; beep(e.side ? 200 : 880, 0.18, 'triangle'); hud(); }
    else if (e.type === 'over') finish(e.winner); } }
function step(dt) { const s = g.state;
  if (!paused) { acc += dt; while (acc >= 1 / 120) { g.tick(1 / 120); acc -= 1 / 120; } } else acc = 0;
  if (s.ball.live) { trail.push([s.ball.x, s.ball.y]); if (trail.length > (calm ? 3 : 10)) trail.shift(); } else trail = [];
  for (const p of fx) { p.age += dt; if (!p.ring) { p.x += p.vx * dt; p.y += p.vy * dt; } } fx = fx.filter((p) => p.age < p.life);
  for (const p of s.pads) if (p.swing) p.swing = Math.max(0, p.swing - dt * 4);
  if (banner) banner.t -= dt; cheer -= dt; shake = Math.max(0, shake - dt * 3); events(); $('rally').textContent = 'Rally ' + s.rally; }
function loop(now) { const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; step(dt);
  const sx = shake ? (Math.random() - 0.5) * shake * 8 : 0; cx.setTransform(dpr * k, 0, 0, dpr * k, sx * dpr, 0);
  paint(cx, g.state, now / 1000, fx, trail, { calm, banner, cheer }); requestAnimationFrame(loop); }
function hud() { const s = g.state, b = stats.best[s.mode] || {}; $('score').textContent = name(0) + ' ' + s.score[0] + ' · ' + name(1) + ' ' + s.score[1];
  $('best').textContent = 'Best rally ' + Math.max(b.rally || 0, s.longest) + (b.wins ? ' · Wins ' + b.wins : ''); }
function finish(w) { const s = g.state, b = (stats.best[s.mode] ||= { wins: 0, losses: 0, rally: 0 }); stats.games++; b.rally = Math.max(b.rally || 0, s.longest);
  if (s.p2 !== 'human') { if (w === 0) b.wins++; else b.losses++; } writeJ(STATS_KEY, stats); if (s.mode === 'classic') try { store.setItem(OLD_BEST, String(b.rally)); } catch (_) {}
  paused = true; overlay.querySelector('h2').textContent = name(w) + (w === 0 && s.p2 !== 'human' ? ' win ' : ' wins ') + Math.max(...s.score) + '–' + Math.min(...s.score); $('go').textContent = 'Play again'; overlay.hidden = false; hud(); beep(w ? 220 : 990, 0.4, 'triangle'); }
function start(m = mode, f = foe) { mode = m; foe = f; g = createMatch({ mode, seed: (Date.now() % 1e6) + 1, p2: foe === 'human' ? 'human' : 'verse', level: foe === 'human' ? 'normal' : foe });
  fx = []; trail = []; seen = new WeakSet(); banner = { text: MODES[mode].label, t: 1 }; $('sub').textContent = MODES[mode].label + (foe === 'human' ? ' · 2 players' : ' · Verse ' + foe);
  $('how').textContent = mode === 'tennis' ? 'Drag or W A S D to move the racket in your half (player 2: arrows). Move up to hit deep, run in to hit hard.' : mode === 'squash' ? 'Drag or W/S. Take turns hitting the front wall; the faded racket waits.' : 'Drag or W/S to move (player 2: arrows). A moving paddle curves the ball.';
  overlay.hidden = true; panel.hidden = true; paused = false; $('pause').textContent = 'Pause'; hud(); }
overlay.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => { mode = b.dataset.mode; overlay.querySelectorAll('[data-mode]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); });
overlay.querySelectorAll('[data-foe]').forEach((b) => b.onclick = () => { foe = b.dataset.foe; overlay.querySelectorAll('[data-foe]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); });
$('go').onclick = () => start(); $('again').onclick = () => { paused = true; overlay.querySelector('h2').textContent = 'Courts'; $('go').textContent = 'Play'; overlay.hidden = false; };
$('pause').onclick = () => { if (!overlay.hidden) return; paused = !paused; $('pause').textContent = paused ? 'Resume' : 'Pause'; };
$('stats').onclick = () => { if (!panel.hidden) { panel.hidden = true; return; } // built from text nodes, never inserted HTML
  const el = (tag, text) => { const n = document.createElement(tag); if (text != null) n.textContent = text; return n; }, table = el('table');
  for (const [m, v] of Object.entries(MODES)) { const b = stats.best[m] || {}, tr = el('tr'); tr.append(el('td', v.label), el('td', (b.wins || 0) + ' won · best rally ' + (b.rally || 0))); table.append(tr); }
  const row = el('div'), close = el('button', 'Close'); row.className = 'row'; close.onclick = () => { panel.hidden = true; }; row.append(close); panel.replaceChildren(el('h2', 'Bests'), table, row); panel.hidden = false; };
const KEYS = { KeyW: [0, 'up'], KeyS: [0, 'down'], KeyA: [0, 'left'], KeyD: [0, 'right'], ArrowUp: [1, 'up'], ArrowDown: [1, 'down'], ArrowLeft: [1, 'left'], ArrowRight: [1, 'right'] };
function key(e, down) { if (e.code === 'KeyP' && down) { $('pause').click(); return; } const m = KEYS[e.code]; if (!m) return; e.preventDefault(); let [i, n] = m; if (g.state.p2 !== 'human') i = 0; (down ? g.press : g.release)(i, n); }
addEventListener('keydown', (e) => key(e, true)); addEventListener('keyup', (e) => key(e, false));
// touch and mouse: drag anywhere on the stage; with two players, the left half drives player 1 and the right half player 2
const pointers = new Map();
function aim(e) { const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H; let side = g.state.p2 === 'human' && x > W / 2 ? 1 : 0;
  if (g.state.mode === 'squash' && g.state.p2 === 'human') side = x > W / 2 ? 1 : 0; g.setTarget(side, x, y); }
stage.addEventListener('pointerdown', (e) => { if (e.target !== cv && e.target !== stage) return; pointers.set(e.pointerId, 1); aim(e); });
stage.addEventListener('pointermove', (e) => { if (pointers.has(e.pointerId) || e.pointerType === 'mouse') aim(e); });
for (const t of ['pointerup', 'pointercancel']) stage.addEventListener(t, (e) => pointers.delete(e.pointerId));
addEventListener('resize', fit); addEventListener('blur', () => { if (!overlay.hidden) return; paused = true; $('pause').textContent = 'Resume'; });
const want = new URLSearchParams(location.search).get('mode'); if (MODES[want]) overlay.querySelector('[data-mode="' + want + '"]').click();
window.versePong = { get state() { return g.state; }, get paused() { return paused; }, get effects() { return fx.length; }, start, aim: (x, y, side = 0) => g.setTarget(side, x, y), press: (n, i = 0) => g.press(i, n), release: (n, i = 0) => g.release(i, n), step: (sec) => { for (let i = 0; i < Math.round(sec * 60); i++) step(1 / 60); } };
fit(); hud(); requestAnimationFrame(loop);

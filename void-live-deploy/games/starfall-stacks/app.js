// Starfall Stacks page: draws the well, reads keys, touch and the pad, keeps saves and stats. The rules live in /lib/starfall/engine.js.
// Built on Verse's own games: saves through lib/game-kit.js (like the Studio games), tile colours from Merge Verse, its square-wave beep and the
// shared arcade sound setting, and Stack Tower's card look. Stack Tower itself now lives here as the Tower mode (/lib/starfall/tower.js), its old
// best kept. From Muse's Nebula Stack prototype: rounded shards with a light edge, a filled see-through ghost and faint row lines.
// window.starfallStacks gives agents the same game a person sees.
import { createGame, cellsOf, MODES, COLS, ROWS, HIDDEN, KINDS, dailySeed, TIMING } from '/lib/starfall/engine.js';
import { saveOf, loadOf, forgetOf } from '/lib/game-kit.js';
import { createTower } from '/lib/starfall/tower.js';
import { tileFill } from '/games/merge-void/color.js';

const $ = (id) => document.getElementById(id);
const cv = $('c'), cx = cv.getContext('2d'), stage = $('stage'), overlay = $('overlay'), panel = $('panel');
const COLOR = Object.fromEntries(KINDS.map((k, i) => [k, tileFill(2 ** (i + 2))])); // Merge Verse's palette, one hue per shard
const STATS_KEY = 'a2m.starfall.stats.v1', HAND_KEY = 'a2m.starfall.handling.v1', SOUND_KEY = 'a2m.void.arcade.sound.v1';
const store = (() => { try { return window.localStorage; } catch (_) { return null; } })();
const readJ = (k, d) => { try { return JSON.parse(store.getItem(k)) || d; } catch (_) { return d; } };
const writeJ = (k, v) => { try { store.setItem(k, JSON.stringify(v)); } catch (_) {} };
let stats = readJ(STATS_KEY, { games: 0, lines: 0, quads: 0, twists: 0, pieces: 0, bestCombo: 0, best: {}, days: {} });
const hand = readJ(HAND_KEY, { das: TIMING.das, arr: TIMING.arr });
let mode = 'marathon', daily = false, paused = true, started = false, fx = [], flash = [], shake = 0, last = 0, acc = 0, saveT = 0;
const g = createGame({ seed: Date.now() % 1e9 }); g.setHandling(hand);
const tw = createTower(), LABEL = { ...Object.fromEntries(Object.entries(MODES).map(([k, v]) => [k, v.label])), tower: 'Tower' };
const isTower = () => mode === 'tower', live = () => (isTower() ? tw.state : g.state);
const towerBest = () => Math.max(stats.best.tower || 0, +(store && store.getItem('a2m.stack-tower.best.v1')) || 0); // Stack Tower's best carries over

let audio = null, muted = true;
try { muted = store.getItem(SOUND_KEY) !== '1'; } catch (_) {}
const beep = (f, d = 0.07) => { if (muted) return; try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); const o = audio.createOscillator(), v = audio.createGain(); o.type = 'square'; o.frequency.value = f; v.gain.value = 0.04; o.connect(v).connect(audio.destination); o.start(); o.stop(audio.currentTime + d); } catch (_) {} };
const soundBtn = $('sound'); soundBtn.textContent = muted ? 'Sound off' : 'Sound on';
soundBtn.onclick = () => { muted = !muted; soundBtn.textContent = muted ? 'Sound off' : 'Sound on'; try { store.setItem(SOUND_KEY, muted ? '0' : '1'); } catch (_) {} beep(700); };

// layout: hold on the left, the well, five next shards on the right
const HU = ROWS - HIDDEN + 0.6;
let u = 20, dpr = 1, SIDE = 3.4, WU = SIDE * 2 + COLS + 0.8;
function fit() {
  const r = stage.getBoundingClientRect(); SIDE = r.width / r.height < 0.85 ? 2.7 : 3.4; WU = SIDE * 2 + COLS + 0.8; /* narrower side columns on a phone, so the well can be bigger */ u = Math.max(8, Math.floor(Math.min(r.width / WU, r.height / HU)));
  dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.round(WU * u * dpr); cv.height = Math.round(HU * u * dpr);
  cv.style.width = WU * u + 'px'; cv.style.height = HU * u + 'px'; paint();
}
const wellX = () => (SIDE + 0.4) * u, wellY = () => 0.3 * u;
const rr = (x, y, w, h, r) => { cx.beginPath(); if (cx.roundRect) cx.roundRect(x, y, w, h, r); else cx.rect(x, y, w, h); cx.fill(); };
function block(x, y, k, a = 1, s = u, w = s) { cx.globalAlpha = a; cx.fillStyle = COLOR[k] || '#556'; rr(x + 1, y + 1, w - 2, s - 2, s * 0.22); cx.fillStyle = 'rgba(255,255,255,.3)'; rr(x + s * 0.16, y + s * 0.12, w - s * 0.32, Math.max(2, s * 0.2), s * 0.1); cx.globalAlpha = 1; }
function mini(kind, ox, oy, a = 1) { if (!kind) return; const c = cellsOf(kind, 0, 0, 0), s = u * 0.62, xs = c.map((p) => p[0]), ys = c.map((p) => p[1]);
  const w = (Math.max(...xs) - Math.min(...xs) + 1) * s, h = (Math.max(...ys) - Math.min(...ys) + 1) * s;
  for (const [x, y] of c) block(ox + (SIDE * u - w) / 2 + (x - Math.min(...xs)) * s, oy + (1.9 * u - h) / 2 + (y - Math.min(...ys)) * s, kind, a, s); }
const stars = Array.from({ length: 40 }, (_, i) => ({ x: (i * 97) % 100 / 100, y: (i * 61) % 100 / 100, v: 0.01 + (i % 5) * 0.006 }));
function paintTower(dt, X, Y) {
  const s = tw.state, VIS = ROWS - HIDDEN, off = Math.max(0, s.tower.length - (VIS - 6));
  s.tower.forEach((b, i) => { const row = VIS - 1 - (i - off); if (row >= 0 && row < VIS) block(X + b.x * u, Y + row * u, KINDS[i % 7], s.phase === 'play' ? 1 : 0.55, u, b.w * u); });
  if (s.phase === 'play') { const row = VIS - 1 - (s.tower.length - off), top = s.tower[s.tower.length - 1]; cx.fillStyle = 'rgba(255,255,255,.08)'; cx.fillRect(X + top.x * u, Y + (row + 1) * u - 2, top.w * u, 2);
    block(X + s.cur.x * u, Y + row * u, KINDS[s.tower.length % 7], 1, u, s.cur.w * u); }
  cx.fillStyle = '#b9b3d9'; cx.font = '600 ' + Math.round(u * 0.55) + 'px system-ui'; cx.textAlign = 'center';
  cx.fillText('HEIGHT', SIDE * u / 2, u * 0.9); cx.fillText('STREAK', wellX() + COLS * u + 0.4 * u + SIDE * u / 2, u * 0.9);
  cx.fillStyle = '#f2eeff'; cx.font = '800 ' + Math.round(u * 1.1) + 'px system-ui'; cx.fillText(String(s.height), SIDE * u / 2, u * 2.3); cx.fillText(String(s.streak), wellX() + COLS * u + 0.4 * u + SIDE * u / 2, u * 2.3);
}
function paint(dt = 0) {
  const s = g.state; cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, WU * u, HU * u);
  const sx = shake > 0 ? (Math.random() - 0.5) * shake * 6 : 0; shake = Math.max(0, shake - dt * 4);
  cx.fillStyle = '#cfd8ff'; for (const st of stars) { st.y = (st.y + st.v * dt) % 1; cx.globalAlpha = 0.35; cx.fillRect(st.x * WU * u, st.y * HU * u, 1.5, 1.5); } cx.globalAlpha = 1;
  const X = wellX() + sx, Y = wellY();
  cx.fillStyle = '#0b0a1d'; cx.fillRect(X, Y, COLS * u, (ROWS - HIDDEN) * u); cx.strokeStyle = '#2f2a55'; cx.lineWidth = 1;
  for (let i = 1; i < COLS; i++) { cx.beginPath(); cx.moveTo(X + i * u + 0.5, Y); cx.lineTo(X + i * u + 0.5, Y + (ROWS - HIDDEN) * u); cx.stroke(); }
  cx.globalAlpha = 0.4; for (let i = 1; i < ROWS - HIDDEN; i++) { cx.beginPath(); cx.moveTo(X, Y + i * u + 0.5); cx.lineTo(X + COLS * u, Y + i * u + 0.5); cx.stroke(); } cx.globalAlpha = 1;
  cx.strokeStyle = '#7aa7ff'; cx.lineWidth = 2; cx.strokeRect(X - 1, Y - 1, COLS * u + 2, (ROWS - HIDDEN) * u + 2);
  if (isTower()) { paintTower(dt, X, Y); drawFx(dt, X, Y); return; }
  s.board.forEach((r, y) => { if (y < HIDDEN) return; for (let x = 0; x < COLS; x++) if (r[x] !== '.') block(X + x * u, Y + (y - HIDDEN) * u, r[x], s.phase === 'play' ? 1 : 0.55); });
  const p = s.piece;
  if (p) { const gy = g.ghostY(); cx.strokeStyle = COLOR[p.kind]; cx.lineWidth = 2; for (const [x, y] of cellsOf(p.kind, p.rot, p.x, gy)) if (y >= HIDDEN) block(X + x * u, Y + (y - HIDDEN) * u, p.kind, 0.18); for (const [x, y] of cellsOf(p.kind, p.rot, p.x, gy)) if (y >= HIDDEN) cx.strokeRect(X + x * u + 3, Y + (y - HIDDEN) * u + 3, u - 6, u - 6);
    const lockA = s.lockT > 0 ? 1 - Math.min(0.45, s.lockT) : 1; for (const [x, y] of cellsOf(p.kind, p.rot, p.x, p.y)) if (y >= HIDDEN) block(X + x * u, Y + (y - HIDDEN) * u, p.kind, lockA); }
  flash = flash.filter((f) => (f.t -= dt) > 0); for (const f of flash) { cx.fillStyle = 'rgba(255,255,240,' + f.t * 3 + ')'; for (const y of f.rows) if (y >= HIDDEN) cx.fillRect(X, Y + (y - HIDDEN) * u, COLS * u, u); }
  cx.fillStyle = '#b9b3d9'; cx.font = '600 ' + Math.round(u * 0.55) + 'px system-ui'; cx.textAlign = 'center';
  cx.fillText('HOLD', SIDE * u / 2, u * 0.9); mini(s.hold, 0, u * 1.1, s.held ? 0.35 : 1);
  const NX = wellX() + COLS * u + 0.4 * u; cx.fillStyle = '#b9b3d9'; cx.fillText('NEXT', NX + SIDE * u / 2, u * 0.9); s.queue.slice(0, 5).forEach((k, i) => mini(k, NX, u * 1.1 + i * 2.1 * u, i ? 0.8 : 1));
  if (s.b2b > 0 || s.combo > 0) { cx.fillStyle = '#ffd86b'; cx.fillText(s.b2b > 0 ? 'B2B ×' + s.b2b : '', SIDE * u / 2, u * 4.2); cx.fillText(s.combo > 0 ? 'Combo ' + s.combo : '', SIDE * u / 2, u * 5.1); }
  drawFx(dt, X, Y);
}
function drawFx(dt, X, Y) {
  cx.textAlign = 'center'; fx = fx.filter((f) => (f.t -= dt) > 0); fx.forEach((f, i) => { cx.globalAlpha = Math.min(1, f.t * 2); cx.fillStyle = f.c; cx.font = '800 ' + Math.round(u * (i ? 0.7 : 0.95)) + 'px system-ui'; cx.fillText(f.text, X + COLS * u / 2, Y + u * (7 + i * 1.2) - (1.2 - f.t) * u); }); cx.globalAlpha = 1;
}
const fmt = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0') + (mode === 'sprint' ? '.' + String(Math.floor((t % 1) * 10)) : '');
const bestKey = () => (daily ? 'daily-' + dailySeed() + '-' : '') + mode;
function hud() {
  if (isTower()) { const t = tw.state; $('score').textContent = 'Score ' + t.score; $('lines').textContent = 'Height ' + t.height; $('level').textContent = 'Perfect ' + t.perfects; $('clock').textContent = fmt(t.time); $('best').textContent = 'Best ' + (Math.max(towerBest(), t.score) || '—');
    $('live').textContent = 'Width ' + t.cur.w.toFixed(1) + ' · Streak ' + t.streak + ' (3 in a row grows it back) · Best streak ' + t.bestStreak; return; }
  const s = g.state, b = stats.best[bestKey()];
  $('score').textContent = 'Score ' + s.score; $('lines').textContent = 'Lines ' + s.lines + (mode === 'sprint' ? '/40' : ''); $('level').textContent = 'Level ' + s.level;
  $('clock').textContent = mode === 'ultra' ? fmt(Math.max(0, MODES.ultra.seconds - s.time)) : fmt(s.time);
  $('best').textContent = 'Best ' + (b == null ? '—' : mode === 'sprint' ? fmt(b) : b);
  const pps = s.time > 1 ? (s.stats.pieces / s.time).toFixed(2) : '0';
  $('live').textContent = 'Shards/sec ' + pps + ' · Quads ' + s.stats.quads + ' · Twists ' + (s.stats.twists + s.stats.minis) + ' · Best combo ' + Math.max(0, s.stats.maxCombo) + ' · All clears ' + s.stats.perfect;
}
const NAMES = ['', 'Single', 'Double', 'Triple', 'Quad'];
function towerEvents() {
  for (const e of tw.state.events) { if (e.n <= (events.n || 0)) continue; events.n = e.n;
    if (e.type === 'drop') { shake = Math.min(1, shake + (e.perfect ? 0.1 : 0.3)); beep(e.perfect ? 660 + e.streak * 60 : 330, 0.06); if (e.perfect) fx = [{ text: e.grew ? 'Perfect · it grew!' : 'Perfect ×' + e.streak, c: e.grew ? '#7dffb0' : '#7af5ff', t: 1 }]; }
    else if (e.type === 'over') { beep(160, 0.3); const t = tw.state, better = t.score > towerBest(); if (better) stats.best.tower = t.score; stats.games++; writeJ(STATS_KEY, stats); paused = true;
      showOverlay('The stack fell', 'Height ' + t.height + ' · Score ' + t.score + ' · Perfect drops ' + t.perfects + (better ? ' · New best' : '')); }
  }
  fx = fx.slice(0, 3);
}
function events() {
  if (isTower()) return towerEvents();
  for (const e of g.state.events) { if (e.n <= (events.n || 0)) continue; events.n = e.n;
    if (e.type === 'lock') { shake = Math.min(1, shake + 0.25); beep(220 + e.lines * 120, 0.05);
      if (e.lines) flash.push({ rows: e.rows, t: 0.3 });
      const name = e.twist ? (e.twist === 'mini' ? 'Mini twist ' : 'Twist ') + (NAMES[e.lines] || '') : e.lines ? NAMES[e.lines] : '';
      if (name) fx = [{ text: name.trim() + (e.b2b ? ' · B2B' : ''), c: e.twist ? '#d9a7ff' : e.lines === 4 ? '#7af5ff' : '#f2eeff', t: 1.2 }];
      if (e.combo > 0) fx.push({ text: 'Combo ' + e.combo + '  +' + e.gain, c: '#ffd86b', t: 1 }); if (e.perfect) fx.unshift({ text: 'All clear', c: '#7dffb0', t: 1.6 });
      if (e.lines === 4 || e.twist) beep(880, 0.12); }
    else if (e.type === 'hold') beep(520, 0.03); else if (e.type === 'level') { fx.unshift({ text: 'Level ' + e.level, c: '#7aa7ff', t: 1.2 }); beep(990, 0.1); }
    else if (e.type === 'done' || e.type === 'topout' || e.type === 'lockout') end(e.type);
  }
  fx = fx.slice(0, 3);
}
function end(why) {
  const s = g.state, k = bestKey(), b = stats.best[k];
  const better = why === 'done' && mode === 'sprint' ? (b == null || s.time < b) : mode !== 'sprint' && (b == null || s.score > b);
  if (better) stats.best[k] = mode === 'sprint' ? +s.time.toFixed(2) : s.score;
  stats.games++; stats.lines += s.lines; stats.quads += s.stats.quads; stats.twists += s.stats.twists + s.stats.minis; stats.pieces += s.stats.pieces; stats.bestCombo = Math.max(stats.bestCombo, s.stats.maxCombo);
  writeJ(STATS_KEY, stats); forgetOf(store, 'starfall-stacks'); paused = true;
  const title = why === 'done' ? (mode === 'sprint' ? '40 lines in ' + fmt(s.time) : mode === 'ultra' ? 'Time. ' + s.score + ' points' : 'Marathon cleared') : 'The well is full';
  showOverlay(title, 'Score ' + s.score + ' · Lines ' + s.lines + ' · Quads ' + s.stats.quads + ' · Twists ' + (s.stats.twists + s.stats.minis) + (better ? ' · New best' : ''));
}
function showOverlay(title, text) { overlay.querySelector('h2').textContent = title; overlay.querySelector('p').textContent = text; $('resume').hidden = !(started && live().phase === 'play'); overlay.hidden = false; }
function start(m, o = {}) {
  if (m === 'daily') { daily = true; m = mode === 'tower' ? 'marathon' : mode; } else if (o.daily != null) daily = o.daily;
  if (m === 'tower') { mode = 'tower'; daily = false; tw.newGame(); events.n = tw.state.evN; started = true; paused = false; overlay.hidden = true; panel.hidden = true; fx = [{ text: 'Tower', c: '#7aa7ff', t: 1.2 }]; labels(); return; }
  mode = m; g.newGame({ mode, seed: o.seed ?? (daily ? dailySeed() : Math.floor(Math.random() * 1e9)) }); g.setHandling(hand);
  if (daily) stats.days[dailySeed()] = (stats.days[dailySeed()] || 0) + 1;
  events.n = g.state.evN; started = true; paused = false; overlay.hidden = true; panel.hidden = true; fx = [{ text: LABEL[mode] + (daily ? ' · daily' : ''), c: '#7aa7ff', t: 1.2 }]; labels(); persist();
}
const HOW = 'Fill lines. Tap turns, drag moves, flick down drops.', HOW_TOWER = 'Tap, Space or Drop lands the sliding shard. Line it up.';
function labels() { $('how').textContent = isTower() ? HOW_TOWER : HOW; $('mode').textContent = LABEL[mode]; $('sub').textContent = LABEL[mode] + (daily ? ' · daily seed ' + dailySeed() : ''); $('daily').setAttribute('aria-pressed', String(daily)); $('pause').textContent = paused && started ? 'Play' : 'Pause'; hud(); }
function persist() { if (started && !isTower() && g.state.phase === 'play') saveOf(store, 'starfall-stacks', { mode, daily, game: g.save() }, 1); }
function setPause(v) { if (!started || live().phase !== 'play') return; paused = v; if (!isTower()) for (const k of ['left', 'right', 'soft']) g.release(k); if (v) { persist(); showOverlay('Paused', 'Your game is saved on this device.'); } else overlay.hidden = true; labels(); }

function act(k, down = true) { if (paused || live().phase !== 'play') return;
  if (isTower()) { if (down && ['hard', 'cw', 'ccw', 'soft', 'hold'].includes(k)) { tw.drop(); events(); } return; } /* Tower: every drop control drops */
  if (down) g.press(k); else g.release(k); paint(); }
const KEYS = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowDown: 'soft', s: 'soft', ' ': 'hard', ArrowUp: 'cw', x: 'cw', w: 'cw', z: 'ccw', Control: 'ccw', q: 'ccw', c: 'hold', Shift: 'hold' };
addEventListener('keydown', (e) => { const k = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  if (e.key === 'p' || e.key === 'Escape') { setPause(!paused); return; } if (!k) return; e.preventDefault(); if (e.repeat) return; act(k, true); });
addEventListener('keyup', (e) => { const k = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (k) act(k, false); });
for (const b of document.querySelectorAll('#pad [data-k]')) { const k = b.dataset.k, held = ['left', 'right', 'soft'].includes(k);
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); act(k, true); if (!held) act(k, false); });
  if (held) for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => act(k, false)); }
// touch on the well: tap turns (two fingers turn the other way), drag moves cell by cell, a slow pull down is soft drop, a flick down drops, a flick up holds
let touch = null, fingers = 0;
stage.addEventListener('pointerdown', (e) => { if (e.target !== cv) return; fingers++; touch = { x: e.clientX, y: e.clientY, ax: e.clientX, t: performance.now(), moved: false, soft: false, two: fingers > 1 }; });
stage.addEventListener('pointermove', (e) => { if (!touch) return; const dx = e.clientX - touch.ax, dy = e.clientY - touch.y;
  while (Math.abs(e.clientX - touch.ax) > u * 0.85) { const dir = e.clientX > touch.ax ? 'right' : 'left'; act(dir, true); act(dir, false); touch.ax += (dir === 'right' ? 1 : -1) * u * 0.85; touch.moved = true; }
  if (!touch.soft && dy > u * 1.5 && Math.abs(dx) < u && performance.now() - touch.t > 180) { touch.soft = true; touch.moved = true; act('soft', true); } });
const lift = (e) => { fingers = Math.max(0, fingers - 1); if (!touch) return; const t = touch; touch = null; if (t.soft) { act('soft', false); return; }
  const dy = e.clientY - t.y, dt = performance.now() - t.t, dist = Math.hypot(e.clientX - t.x, dy);
  if (dy > u * 2 && dt < 260) act('hard'); else if (-dy > u * 2 && dt < 300) act('hold'); else if (!t.moved && dist < 12 && dt < 350) act(t.two || fingers > 0 ? 'ccw' : 'cw'); };
stage.addEventListener('pointerup', lift); stage.addEventListener('pointercancel', () => { fingers = 0; if (touch && touch.soft) act('soft', false); touch = null; });

for (const b of overlay.querySelectorAll('[data-mode]')) b.onclick = () => start(b.dataset.mode, { daily: false });
$('resume').onclick = () => setPause(false);
$('pause').onclick = () => (started ? setPause(!paused) : null);
$('new').onclick = () => { if (started && live().phase === 'play' && !paused) setPause(true); started = false; showOverlay('Starfall Stacks', 'Pick a mode. The daily seed gives everyone the same shards today.'); };
$('mode').onclick = () => { const order = Object.keys(LABEL), m = order[(order.indexOf(mode) + 1) % order.length]; start(m, { daily }); };
$('daily').onclick = () => start(mode, { daily: !daily });
$('stats').onclick = () => { if (!panel.hidden) { panel.hidden = true; return; } if (started && !paused) setPause(true);
  const b = stats.best, el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const rows = [['Games', stats.games], ['Lines', stats.lines], ['Quads', stats.quads], ['Twists', stats.twists], ['Best combo', stats.bestCombo], ['Best Marathon', b.marathon ?? '—'],
    ['Best Sprint 40', b.sprint != null ? fmt(b.sprint) : '—'], ['Best Ultra', b.ultra ?? '—'], ['Best Tower', towerBest() || '—'], ['Daily games', Object.values(stats.days).reduce((a, c) => a + c, 0)]];
  const slider = (key, label, min, max) => { const v = Math.round(hand[key] * 1000), out = el('b', { id: 'v-' + key, textContent: v + ' ms' }), inp = el('input', { id: 'h-' + key, type: 'range', min, max, step: 1, value: v });
    inp.oninput = (e) => { hand[key] = e.target.value / 1000; out.textContent = e.target.value + ' ms'; g.setHandling(hand); writeJ(HAND_KEY, hand); }; return el('label', {}, label + ' ', inp, out); };
  panel.replaceChildren(el('h2', { textContent: 'Your stats' }), el('table', {}, el('thead', {}, el('tr', {}, el('th', { scope: 'col', textContent: 'What' }), el('th', { scope: 'col', textContent: 'You' }))),
    el('tbody', {}, ...rows.map(([k, v]) => el('tr', {}, el('td', { textContent: k }), el('td', { textContent: String(v) }))))),
    el('p', { textContent: 'Handling (how held keys repeat)', style: 'margin-top:8px' }), slider('das', 'Wait before repeat', 50, 300), slider('arr', 'Repeat speed', 0, 100), el('div', { className: 'row' }, el('button', { id: 'close', textContent: 'Close' })));
  panel.hidden = false; $('close').onclick = () => { panel.hidden = true; };
};
document.addEventListener('visibilitychange', () => { if (document.hidden) setPause(true); });
addEventListener('pagehide', persist);

function frame(now) {
  const dt = Math.min(0.1, (now - (last || now)) / 1000); last = now;
  if (started && !paused && live().phase === 'play') { acc += dt; while (acc >= 1 / 60) { if (isTower()) tw.tick(1 / 60); else g.tick(1 / 60); acc -= 1 / 60; } saveT += dt; if (saveT > 1) { saveT = 0; persist(); } }
  if (started) events(); hud(); paint(dt); requestAnimationFrame(frame);
}
const snap = () => { if (isTower()) { const t = tw.state; return { mode, paused, phase: started ? t.phase : 'title', score: t.score, height: t.height, perfects: t.perfects, streak: t.streak, time: +t.time.toFixed(2), cur: { ...t.cur }, top: { ...t.tower[t.tower.length - 1] }, best: { ...stats.best, tower: towerBest() }, events: t.events.slice(-10) }; }
  const s = g.state, p = s.piece; return { mode, daily, paused, phase: started ? s.phase : 'title', score: s.score, lines: s.lines, level: s.level, time: +s.time.toFixed(2),
  piece: p && { kind: p.kind, rot: p.rot, x: p.x, y: p.y, cells: cellsOf(p.kind, p.rot, p.x, p.y) }, ghostY: g.ghostY(), hold: s.hold, held: s.held, next: s.queue.slice(0, 5),
  board: s.board.slice(HIDDEN), b2b: s.b2b, combo: s.combo, stats: { ...s.stats }, das: s.das, arr: s.arr, best: { ...stats.best }, events: s.events.slice(-10) }; };
window.starfallStacks = { get state() { return snap(); }, press: (k) => act(k, true), release: (k) => act(k, false), tap: (k) => { act(k, true); act(k, false); },
  newGame: (o = {}) => start(o.mode || mode, o), pause: () => setPause(true), resume: () => setPause(false), setHandling: (o) => { Object.assign(hand, o); g.setHandling(hand); },
  drop: () => act('hard'), step: (n = 1) => { for (let i = 0; i < n && live().phase === 'play'; i++) (isTower() ? tw : g).tick(1 / 60); events(); paint(); return snap(); } };

const saved = loadOf(store, 'starfall-stacks', 1);
if (saved && saved.game) { try { g.load(saved.game); mode = saved.mode || 'marathon'; daily = !!saved.daily; events.n = g.state.evN; started = true; paused = true; showOverlay('Welcome back', 'Your ' + MODES[mode].label + ' game is saved. Resume or start a new one.'); } catch (_) { forgetOf(store, 'starfall-stacks'); } }
const askMode = new URLSearchParams(location.search).get('mode');
if (askMode === 'tower' && !started) { mode = 'tower'; showOverlay('Tower', 'Stack Tower lives here now. Drop the sliding shard on the tower; overhang is cut off, and three perfect drops in a row grow it back. Your old best is kept.'); }
else if (askMode && LABEL[askMode] && !started) mode = askMode;
addEventListener('resize', fit); fit(); labels(); requestAnimationFrame(frame);

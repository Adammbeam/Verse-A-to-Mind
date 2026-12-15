// Comet Chase in the browser: draws lib/comet-chase's state on a canvas and feeds it keys, swipes and buttons.
// The rules live in the engine; this page only paints, listens, keeps the best score and autosaves the run on this device.
// Agents: window.cometChase.state is the whole game as plain data; input(dir), pause(), resume(), newGame(opts), step(ticks) drive it.
import { createGame, WISPS, POINTS, speeds, TICK, dailySeed, DASH, DRIFT } from '/lib/comet-chase/engine.js';
import { createArt } from '/games/comet-chase/art.js';

const $ = (id) => document.getElementById(id);
const store = { get: (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) { /* private window: still playable */ } }, del: (k) => { try { localStorage.removeItem(k); } catch (_) { /* fine */ } } };
const K = { mode: 'a2m.comet-chase.mode.v1', stats: 'a2m.comet-chase.stats.v1', save: 'a2m.comet-chase.save.v1', best: 'a2m.comet-chase.best.v1', relaxed: 'a2m.comet-chase.relaxed.v1', zoom: 'a2m.comet-chase.zoom.v1', sound: 'a2m.comet-chase.sound.v1', day: 'a2m.comet-chase.daily.' };
const qs = new URLSearchParams(location.search);
const cv = $('c'), ctx = cv.getContext('2d'), stage = $('stage');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let view = { w: 0, h: 0 }, zoomOn = true, g = null, paused = true, started = false, tile = 20, dpr = 1, best = +store.get(K.best) || 0;
const art = createArt(ctx, still); // all the drawing lives in art.js
let soundOn = store.get(K.sound) === '1', relaxed = store.get(K.relaxed) === '1', daily = qs.has('daily'), seen = 0, fps = 0;
let legendHtml = '', hintKey = '', wasDrawing = false;
let play = qs.get('mode') || store.get(K.mode) || 'classic';
const MODES = ['classic', 'rush', 'drift', 'duel', 'dash', 'mouse'], MODE_NAME = { classic: 'Classic', rush: 'Rush 5:00', drift: 'Drift', duel: 'Duel', dash: 'Dash', mouse: 'Mouse Maze' };
if (!MODES.includes(play)) play = 'classic';

// ---- sound: short original blips, off until asked for (as in Maze Dash)
let audio = null;
function blip(f, len = 0.07, type = 'sine', vol = 0.035) { if (!soundOn) return; try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); const o = audio.createOscillator(), v = audio.createGain(); o.type = type; o.frequency.value = f; v.gain.value = vol; o.connect(v).connect(audio.destination); o.start(); o.stop(audio.currentTime + len); } catch (_) { /* no audio */ } }
const SOUNDS = { cheese: () => blip(1250, 0.04, 'triangle', 0.025), squeak: () => blip(1900, 0.09, 'sine', 0.03), pen: () => blip(520, 0.05, 'square', 0.02), release: () => [660, 990].forEach((f, i) => setTimeout(() => blip(f, 0.1, 'triangle'), i * 80)), beacon: () => [880, 1320].forEach((f, i) => setTimeout(() => blip(f, 0.1, 'triangle'), i * 70)), burst: () => [400, 300, 200].forEach((f, i) => setTimeout(() => blip(f, 0.12, 'square', 0.025), i * 60)), surge: () => blip(1500, 0.2, 'triangle'), woke: () => blip(240, 0.06, 'triangle'), refill: () => blip(1000, 0.1), near: () => blip(160, 0.12, 'sine', 0.05), 'time-up': () => blip(220, 0.4), power: () => { blip(520, 0.09); setTimeout(() => blip(780, 0.12), 80); }, caught: () => blip(980, 0.1, 'triangle'), hit: () => { blip(300, 0.2, 'sawtooth', 0.03); setTimeout(() => blip(180, 0.3, 'sawtooth', 0.03), 160); }, bonus: () => blip(1200, 0.12, 'triangle'), cleared: () => [660, 880, 1100].forEach((f, i) => setTimeout(() => blip(f, 0.1), i * 90)), 'extra-life': () => blip(1320, 0.15), 'bonus-appears': () => blip(900, 0.05) };

// ---- a game: free play gets a fresh seed; Daily uses today's date, so everyone gets the same maze order
const LAYOUT = document.documentElement.dataset.layout === 'wide' ? 'wide' : 'tall'; // set before the play kit loads, and written into the address so a replay records which maze shape was played
const KIT = window.verseGame; let nth = 0; // the play kit's seed makes every free-play game repeatable: the same seed and the same inputs give the same run (exact replay)
function newGame(opts = {}) {
  daily = opts.daily ?? daily;
  const seed = opts.seed ?? (qs.has('seed') ? +qs.get('seed') : daily ? dailySeed() : KIT ? (KIT.seed + ++nth * 7919) % 1e9 : Math.floor(Math.random() * 1e9));
  play = opts.mode ?? play; store.set(K.mode, play); if (play === 'duel') daily = false;
  legendHtml = ''; art.reset(); $('meter').hidden = true; best = bestFor(); // nothing from the last mode's HUD carries over
  g = createGame({ seed, relaxed, daily, mode: ['rush', 'dash', 'drift', 'mouse'].includes(play) ? play : 'classic', duel: play === 'duel', layout: LAYOUT }); seen = 0; stat((t) => { t.games++; const d = dailySeed(); if (!t.days.includes(d)) t.days = [...t.days.slice(-60), d]; }); started = true; store.del(K.save); hideOverlay(); setPaused(false); paint();
}
function resumeFrom(text) { g = createGame({ layout: LAYOUT }).load(text); g.setRelaxed(relaxed); seen = g.state.evN || 0; started = true; daily = g.state.daily; play = g.state.duel ? 'duel' : g.state.play === 'rush' ? 'rush' : 'classic'; best = bestFor(g.state); paint(); }
function setPaused(p) { paused = p; $('pause').setAttribute('aria-pressed', String(p)); $('pause').textContent = p ? 'Play' : 'Pause'; if (p && g && started) autosave(); }
function autosave() { if (!g || (KIT && KIT.mode === 'replay')) return; const s = g.state; if (s.phase === 'over') store.del(K.save); else store.set(K.save, g.save()); }
function overlay(title, text, buttons) {
  $('otitle').textContent = title; $('otext').textContent = text; const row = $('obtns'); row.textContent = '';
  for (const [label, fn] of buttons) { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = fn; row.append(b); }
  $('overlay').hidden = false;
}
const hideOverlay = () => { $('overlay').hidden = true; };
function pauseNow() { if (!g || g.state.phase === 'over') return; setPaused(true); overlay('Paused', 'Level ' + g.state.level + ', score ' + g.state.score + '. Your run is saved on this device.', [['Resume', resumeNow], ['New game', () => newGame()]]); }
function resumeNow() { if (!g) return newGame(); hideOverlay(); setPaused(false); }

// ---- input: a direction is remembered until the lane opens, so a turn pressed early still happens
// a dialog or menu open (ours or the page's) means the game is stopped: steering, swiping and Space leave it alone
const ownDialog = () => !$('overlay').hidden && $('otitle').textContent !== 'Paused';
const anyDialog = () => ownDialog() || !!document.querySelector('dialog[open],[role="dialog"]:not([hidden]),[aria-modal="true"]');
function steer(d) { if (!g || (!started)) return newGame(); if (g.state.phase !== 'over' && anyDialog()) return; if (paused && g.state.phase !== 'over') resumeNow(); g.input(d); }
const KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
addEventListener('keydown', (e) => {
  if (e.target.closest && e.target.closest('a,button') && (e.code === 'Enter' || e.code === 'Space')) return;
  if (g?.state.drawing && (e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); g.release(); return; }
  const d = KEYS[e.code];
  if (d && g?.state.duel && e.code.startsWith('Arrow')) { e.preventDefault(); if (!paused) g.inputNova(d); return; }
  if (d) { e.preventDefault(); steer(d); return; }
  if (e.code === 'KeyB') { e.preventDefault(); g?.burst(); return; }
  if (e.code === 'KeyP' || e.code === 'Escape' || e.code === 'Space') { e.preventDefault(); if (e.code === 'Space' && ownDialog()) return; if (paused) resumeNow(); else pauseNow(); }
});
addEventListener('touchstart', () => document.documentElement.classList.add('touch'), { once: true, passive: true }); // a touch on a big screen brings the arrow pad back
for (const b of document.querySelectorAll('#pad [data-d]')) b.addEventListener('pointerdown', (e) => { e.preventDefault(); steer(b.dataset.d); });
// swipes anywhere on the maze: each 16 px of travel is a turn, so one long drag can make two turns
let sw = null;
stage.addEventListener('pointerdown', (e) => { if (e.target.closest('#overlay')) return; if (g?.state.drawing && !paused) { const b = cv.getBoundingClientRect(), t = art.tileAt(e.clientX - b.left, e.clientY - b.top); if (g.pen(t[0], t[1])) SOUNDS.pen(); return; } sw = { x: e.clientX, y: e.clientY }; });
stage.addEventListener('pointermove', (e) => {
  if (!sw) return; const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 16) return;
  steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up')); sw = { x: e.clientX, y: e.clientY };
});
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) stage.addEventListener(ev, () => { sw = null; });
$('pause').onclick = () => (paused ? resumeNow() : pauseNow());
$('new').onclick = () => newGame();
// Mode opens a small picker; leaving a run that is under way asks first
const PICKS = [['Classic', { mode: 'classic', daily: false }], ['Rush 5:00', { mode: 'rush', daily: false }], ['Drift', { mode: 'drift', daily: false }], ['Dash', { mode: 'dash', daily: false }], ['Mouse Maze', { mode: 'mouse', daily: false }], ['Duel', { mode: 'duel', daily: false }], ['Daily', { mode: 'classic', daily: true }]];
const underway = () => !!(g && started && g.state.phase !== 'over' && (g.state.score > 0 || g.state.lives < (g.state.play === 'rush' ? 6 : 3)));
function choose(label, opts) {
  if (!underway()) return newGame(opts);
  overlay('Leave this run?', 'Your ' + (g.state.daily ? 'Daily' : MODE_NAME[play]) + ' run at score ' + g.state.score + ' will end.', [['Yes, start ' + label, () => newGame(opts)], ['Keep playing', resumeNow]]);
}
function pickMode() {
  if (g && started && !paused) setPaused(true);
  overlay('Pick a mode', 'Classic: clear the lanes level by level. Rush: five minutes, score all you can. Drift: endless, the maze keeps refilling, the wisps get faster every 20 seconds and ' + DRIFT.waveEvery + ' grains in a row send them home. Dash: race to twenty beacon stars against par time for a medal; hunters join from beacon 11 (Maze Dash lives here now). Mouse Maze: draw up to six walls with your pointer as a light pen (after the 1959 Mouse in the Maze), then let the mouse loose to run the maze for cheese while you chase it too. Duel: a second person steers Nova. Daily: today’s maze, the same for everyone.',
    [...PICKS.map(([label, opts]) => [label, () => choose(label, opts)]), ['Cancel', () => (started ? resumeNow() : titleCard())]]);
}
$('mode').onclick = pickMode;
$('dashmode').onclick = () => choose('Dash', { mode: 'dash', daily: false });
$('burst').onclick = () => { if (g?.state.drawing) g.release(); else g?.burst(); };
$('stats').onclick = () => { setPaused(true); const t = stats(); overlay('Your stats', 'Games ' + t.games + ' · best Classic ' + (t.best.classic || 0) + ' · best Rush ' + (t.best.rush || 0) + ' · best Duel ' + (t.best.duel || 0) + ' · best Drift ' + (t.best.drift || 0) + ' · best Dash ' + (t.best.dash || 0) + (t.medal ? ' (' + t.medal + ' medal)' : '') + (t.mazeDashBest ? ' · Maze Dash best (before the merge) ' + t.mazeDashBest : '') + ' · highest level ' + t.bestLevel + ' · wisps caught ' + t.caught + ' · longest chain ' + t.bestChain + ' · days played ' + t.days.length + ' · daily streak ' + streak(t), [['Resume', resumeNow]]); };
$('zoom').onclick = () => { zoomOn = !zoomOn; store.set(K.zoom, zoomOn ? '1' : '0'); $('zoom').setAttribute('aria-pressed', String(zoomOn)); fit(); art.reset(); };
$('relaxed').onclick = () => { relaxed = !relaxed; store.set(K.relaxed, relaxed ? '1' : '0'); g?.setRelaxed(relaxed); paint(); };
$('daily').onclick = () => (g?.state.daily ? choose('Classic', { mode: 'classic', daily: false }) : choose('Daily', { mode: 'classic', daily: true }));
$('sound').onclick = () => { soundOn = !soundOn; store.set(K.sound, soundOn ? '1' : '0'); paint(); blip(700); };
document.addEventListener('visibilitychange', () => { if (document.hidden && !paused) pauseNow(); });
addEventListener('blur', () => { if (!paused && started) pauseNow(); }); // the Ask bar, a keyboard or another window took focus
const vv = window.visualViewport, fitView = () => document.documentElement.style.setProperty('--vh', (vv ? vv.height : innerHeight) + 'px');
vv?.addEventListener('resize', fitView); addEventListener('resize', fitView); fitView(); // controls stay inside what is actually visible
addEventListener('pagehide', autosave);

// ---- stats kept on this device
function stats() { let t = null; try { t = JSON.parse(store.get(K.stats) || 'null'); } catch (_) { /* reset */ } const o = { games: 0, caught: 0, bestChain: 0, bestLevel: 1, bestRush: 0, days: [], ...(t || {}) }; o.best = { classic: +store.get(K.best) || 0, rush: o.bestRush || 0, drift: 0, duel: 0, dash: 0, ...(o.best || {}) }; o.mazeDashBest = +store.get('a2m.maze-dash.best.v1') || 0; return o; }
// each mode keeps its own best; the daily keeps today's best under its own key
const kindOf = (st) => (st ? (['rush', 'dash', 'drift', 'mouse'].includes(st.play) ? st.play : st.duel ? 'duel' : 'classic') : MODES.includes(play) ? play : 'classic');
function bestFor(st) { return stats().best[kindOf(st)] || 0; }
function keepBest(st) { const k = kindOf(st); if (st.score <= (stats().best[k] || 0)) return; stat((t) => { t.best[k] = st.score; if (k === 'rush') t.bestRush = st.score; }); if (k === 'classic') store.set(K.best, String(st.score)); }
function stat(fn) { const t = stats(); fn(t); store.set(K.stats, JSON.stringify(t)); }
function streak(t) { let n = 0; for (let d = new Date(); t.days.includes(dailySeedOf(d)); d.setDate(d.getDate() - 1)) n++; return n; }
const dailySeedOf = (d) => dailySeed(d);
// ---- drawing
function fit() {
  if (LAYOUT === 'wide') { const b = Math.max(...['lside', 'rside'].map((k) => document.getElementById(k).getBoundingClientRect().bottom)); document.documentElement.style.setProperty('--topbar', Math.ceil(b + 8) + 'px'); } // wide mazes start below the top bars
  const r = stage.getBoundingClientRect(), W = g ? g.state.maze[0].length : 19, H = g ? g.state.maze.length : 21;
  dpr = Math.min(2, devicePixelRatio || 1);
  if (zoomOn && !(g && g.state.drawing) && r.width <= 600 && r.width > 100) { // phones: about ten lanes across, the camera follows the comet, so everything is big
    tile = Math.max(24, Math.floor((r.width - 4) / 10.5)); view = { w: Math.floor(r.width - 4), h: Math.max(120, Math.floor(r.height - 4)) };
  } else if (LAYOUT === 'wide') { tile = Math.max(8, Math.floor(Math.min((r.width - 4) / W, (r.height - 4) / H))); view = { w: Math.floor(r.width - 4), h: Math.floor(r.height - 4) }; } // wide mazes: full stage width, the sides hold the world's scenery
  else { tile = Math.max(8, Math.floor(Math.min((r.width - 4) / W, (r.height - 4) / H))); view = { w: Math.min(Math.floor(r.width - 4), Math.round(W * tile * 2.6)), h: H * tile }; } // wide screens: the maze in the middle, its world all around
  cv.width = view.w * dpr; cv.height = view.h * dpr; cv.style.width = view.w + 'px'; cv.style.height = view.h + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
zoomOn = store.get(K.zoom) !== '0'; $('zoom').setAttribute('aria-pressed', String(zoomOn)); fit();
new ResizeObserver(fit).observe(stage);
// the scoreboard: neon digits that count up, a big clock or level in the middle, comets for lives, and the frame glows in the world's colour
let shownScore = 0, glowNow = '';
let shelf = [], shelfKey = '';
const SHELF = ['🟠', '🌙', '🛸', '🚀', '💎'];
function strip(s) { // wide mazes: big clock, speed, train and the bonus shelf in the top strip
  if (LAYOUT !== 'wide' || !$('sp-clock')) return;
  const clock = s.play === 'rush' ? Math.floor(s.timeLeft / 60) + ':' + String(Math.floor(s.timeLeft % 60)).padStart(2, '0') : s.play === 'dash' ? Math.min(DASH.beacons, s.beacons + 1) + '/' + DASH.beacons : s.play === 'drift' ? '' + s.heat : 'LV ' + s.level;
  const name = s.play === 'rush' ? 'Time' : s.play === 'dash' ? 'Beacon' : s.play === 'drift' ? 'Heat' : 'Level';
  const sp = speeds(s.level, s.relaxed), pct = Math.round(100 * sp.comet / 7.6 * (1 + 0.04 * (s.heat || 0)) * (s.paleT > 0 ? 1.08 : 1));
  const zs = s.sleepers || [], tr = zs.filter((z) => z.state === 'trail' || z.state === 'pale').length;
  const set = (id, v) => { const el = $(id); if (el.textContent !== v) el.textContent = v; };
  set('sp-clock', clock); $('sp-clock').previousElementSibling.textContent = name; set('sp-speed', String(pct)); set('sp-train', String(tr));
  $('sp-clock').style.color = s.play === 'rush' && s.timeLeft < 30 ? '#ff8a9c' : '';
  const k = shelf.join(','); if (k !== shelfKey) { shelfKey = k; $('sp-bonus').textContent = shelf.map((v) => SHELF[Math.max(0, POINTS.bonus.indexOf(v)) % 5]).join('') || '·'; }
  $('sp-heat').firstElementChild.style.width = Math.round(Math.min(1, (s.heat || 0) / 8) * 100) + '%';
  $('sp-train').parentElement.hidden = !zs.length;
}
function hud(s) {
  shownScore = s.score < shownScore || still ? s.score : Math.abs(s.score - shownScore) < 2 ? s.score : shownScore + (s.score - shownScore) * 0.35;
  const sc = $('scorefx'), txt = String(Math.round(shownScore)); if (sc.textContent !== txt) { if (Math.round(shownScore) > +sc.textContent && !still) { sc.classList.remove('bump'); void sc.offsetWidth; sc.classList.add('bump'); } sc.textContent = txt; }
  const mm = s.play === 'rush' ? Math.floor(s.timeLeft / 60) + ':' + String(Math.floor(s.timeLeft % 60)).padStart(2, '0') : '';
  const mid = s.play === 'rush' ? [mm, 'Rush · heat ' + s.heat] : s.play === 'dash' ? [Math.min(DASH.beacons, s.beacons + 1) + '/' + DASH.beacons, 'Beacon · ' + s.dashT.toFixed(1) + 's'] : s.play === 'drift' ? ['' + s.heat, 'Drift heat · ' + (s.streak % DRIFT.waveEvery) + '/' + DRIFT.waveEvery] : s.duel ? ['' + s.novaCatches, 'Nova caught you'] : ['' + s.level, 'Level'];
  $('midfx').textContent = mid[0]; $('midlabel').textContent = mid[1]; $('midcell').classList.toggle('low', s.play === 'rush' && s.timeLeft < 30);
  $('bestfx').textContent = $('best').textContent.replace(/^[^0-9—]*/, '') || '—'; $('hearts').textContent = s.play === 'dash' && s.beacons < 10 ? '' : '● '.repeat(Math.max(0, s.lives)).trim();
  const wc = art.world(); if (wc !== glowNow) { glowNow = wc; document.documentElement.style.setProperty('--glow', wc); }
}
function paint() {
  if (!g) return; const s = g.state; if (!!s.drawing !== wasDrawing) { wasDrawing = !!s.drawing; fit(); } hud(s); // Mouse Maze: the whole maze shows while you draw, even on a phone
  strip(s);
  if (!s.daily && s.score > best) { best = s.score; keepBest(s); }
  if (s.daily) { const k = K.day + s.seed; if (s.score > (+store.get(k) || 0)) store.set(k, String(s.score)); }
  $('score').textContent = 'Score ' + s.score; $('best').textContent = s.daily ? 'Today’s best ' + (store.get(K.day + s.seed) || 0) : 'Best ' + { classic: 'Classic', rush: 'Rush', drift: 'Drift', duel: 'Duel', dash: 'Dash', mouse: 'Mouse Maze' }[kindOf(s)] + ' ' + (best || '—');
  $('lives').textContent = s.play === 'dash' && s.beacons < 10 ? '' : 'Lives ' + s.lives; $('burst').hidden = s.play === 'dash'; $('level').textContent = s.play === 'dash' ? 'Beacon ' + Math.min(DASH.beacons, s.beacons + 1) + '/' + DASH.beacons + ' · ' + s.dashT.toFixed(1) + 's · par ' + (s.dashPar0 || 0).toFixed(1) : s.play === 'drift' ? 'Drift · heat ' + s.heat + ' · streak ' + (s.streak % DRIFT.waveEvery) + '/' + DRIFT.waveEvery : s.play === 'rush' ? Math.floor(s.timeLeft / 60) + ':' + String(Math.floor(s.timeLeft % 60)).padStart(2, '0') + ' · heat ' + s.heat : s.duel ? 'Nova caught you ' + s.novaCatches : 'Level ' + s.level;
  const word = { out: s.mode === 'chase' ? 'hunting' : 'scatter', pale: 'pale', eyes: 'going home', home: 'home', pen: 'in pen', leave: 'leaving' };
  const tags = s.wisps.map((w, i) => [WISPS[i].color, { triangle: '▲', diamond: '◆', square: '■', hexagon: '⬢' }[WISPS[i].shape] + ' ' + w.name, ' ' + word[w.mode]]), train = (s.sleepers || []).filter((z) => z.state === 'trail').length;
  if (train) tags.push(['', '', 'train ' + train]);
  const leg = JSON.stringify(tags);
  if (leg !== legendHtml) { legendHtml = leg; $('legend').replaceChildren(...tags.map(([c, name, what]) => { const sp = document.createElement('span'), b = document.createElement('b'); if (c) { sp.style.borderColor = c; b.style.color = c; } b.textContent = name; sp.append(b, what); return sp; })); }
  const hotMode = s.play === 'rush' || s.play === 'drift'; $('meter').hidden = !hotMode; if (hotMode) $('heatbar').style.width = Math.round((s.heat / 8) * 100) + '%';
  $('mode').textContent = MODE_NAME[play]; $('burst').textContent = s.drawing ? 'Release' : 'Burst ×' + s.bursts; $('burst').disabled = !s.drawing && !s.bursts; if (s.drawing) { $('mazename').textContent = 'Draw walls: ' + s.penLeft + ' left'; if (hintKey !== s.level + ':' + s.seed) { hintKey = s.level + ':' + s.seed; art.banner('Tap lanes to draw walls'); } } $('mazename').textContent = s.mazeName + (s.daily ? ' · daily' : '');
  $('relaxed').setAttribute('aria-pressed', String(relaxed)); $('daily').setAttribute('aria-pressed', String(!!s.daily));
  $('sound').setAttribute('aria-pressed', String(soundOn)); $('sound').textContent = soundOn ? 'Sound on' : 'Sound off';
}
function events() {
  for (const e of g.state.events) if (e.n > seen) {
    SOUNDS[e.type]?.(); seen = e.n; art.event(e, g.state);
    if (LAYOUT === 'wide' && e.type === 'bonus') { shelf.push(e.value); if (shelf.length > 10) shelf.shift(); }
    if (LAYOUT === 'wide' && (e.type === 'start' || e.type === 'new')) shelf = [];
    if (e.type === 'surge' || e.type === 'burst' || e.type === 'near') art.banner({ surge: g.state.play === 'drift' ? 'Drift wave! ' + DRIFT.waveEvery + ' in a row' : 'Surge! 150 in a row', burst: 'Nova Burst', near: 'Close call' }[e.type]);
    if (e.type === 'caught') stat((t) => { t.caught++; t.bestChain = Math.max(t.bestChain, e.chain || 0); });
    if (e.type === 'over') stat((t) => { t.bestLevel = Math.max(t.bestLevel, g.state.level); if (g.state.play === 'dash' && g.state.medal) { const rank = ['Finisher', 'Bronze', 'Silver', 'Gold']; t.medal = rank[Math.max(rank.indexOf(t.medal || 'Finisher'), rank.indexOf(g.state.medal))]; }
      if (g.state.play === 'rush' && !g.state.daily) { t.bestRush = Math.max(t.bestRush, g.state.score); t.best.rush = Math.max(t.best.rush || 0, g.state.score); } const d = dailySeed(); if (!t.days.includes(d)) t.days = [...t.days.slice(-60), d]; });
  }
  if (g.state.phase === 'over' && !paused) { setPaused(true); store.del(K.save); overlay(g.state.play === 'dash' ? 'All ' + DASH.beacons + ' beacons!' : 'Game over', (g.state.play === 'dash' ? (g.state.medal || 'Finisher') + ' medal: ' + DASH.beacons + ' beacons in ' + g.state.dashTotal.toFixed(1) + 's (par ' + g.state.dashPar.toFixed(1) + 's). Score ' + g.state.score : 'Score ' + g.state.score + ' on level ' + g.state.level) + '. Best ' + (g.state.daily ? 'today ' + (store.get(K.day + g.state.seed) || 0) : best) + '.', [['Play again', () => newGame()]]); }
}
// ---- the loop: fixed 60 Hz steps so speed is the same on every screen, drawn once per frame
let last = 0, acc = 0, frames = 0, fpsT = 0, saveT = 0;
function loop(now) {
  const dt = Math.min(0.1, (now - (last || now)) / 1000); last = now;
  frames++; fpsT += dt; if (fpsT >= 1) { fps = Math.round(frames / fpsT); frames = 0; fpsT = 0; }
  if (g && !paused && anyDialog()) pauseNow();
  if (g && !paused) { acc += dt; let n = 0; while (acc >= TICK && n++ < 6) { g.tick(TICK); acc -= TICK; } if (n >= 6) acc = 0; events(); saveT += dt; if (saveT > 1) { saveT = 0; autosave(); } }
  if (g) { art.draw(now, g.state, tile, dpr, view.w, view.h); paint(); }
  requestAnimationFrame(loop);
}

// ---- start: offer the saved run back, or a fresh one
fit();
const saved = store.get(K.save);
if (saved && !qs.has('seed') && !(KIT && (KIT.mode === 'replay' || new URLSearchParams(location.search).has('vseed')))) { // a replay or a rerun starts clean, so it begins where the recording began
  try { resumeFrom(saved); const s = g.state; setPaused(true); overlay('Welcome back', 'Your run is where you left it: level ' + s.level + ', score ' + s.score + ', ' + s.lives + ' lives.', [['Resume', resumeNow], ['New game', () => newGame()]]); } catch (_) { store.del(K.save); }
}
if (!g) { g = createGame({ seed: qs.has('seed') ? +qs.get('seed') : daily ? dailySeed() : 1, relaxed, daily, mode: ['rush', 'dash', 'drift', 'mouse'].includes(play) ? play : 'classic', duel: play === 'duel', layout: LAYOUT }); started = false; best = bestFor(g.state); setPaused(true); paint();
  titleCard(); }
function titleCard() { overlay('Comet Chase', 'Four void wisps hunt the lanes. ' + WISPS.map((w) => w.name + ' ' + w.habit).join('; ') + '.', [[play === 'dash' ? 'Start Dash' : 'Start', () => newGame({ mode: play === 'dash' ? 'dash' : 'classic', daily: false })], ['Rush 5:00', () => newGame({ mode: 'rush', daily: false })], ...(play === 'dash' ? [['Classic', () => newGame({ mode: 'classic', daily: false })]] : [['Dash', () => newGame({ mode: 'dash', daily: false })]]), ['Daily maze', () => newGame({ mode: 'classic', daily: true })], ['Duel (2 people)', () => newGame({ mode: 'duel', daily: false })]]); }
requestAnimationFrame(loop);

const snap = () => { const s = g.state; return { title: 'Comet Chase', phase: s.phase, paused, started, score: s.score, best, lives: s.lives, level: s.level, maze: s.maze.slice(), mazeName: s.mazeName, dustLeft: s.dustLeft,
  comet: { x: +s.comet.x.toFixed(3), y: +s.comet.y.toFixed(3), dir: s.comet.dir, want: s.comet.want }, wisps: s.wisps.map((w, i) => ({ name: w.name, habit: WISPS[i].habit, x: +w.x.toFixed(3), y: +w.y.toFixed(3), dir: w.dir, mode: w.mode === 'pale' ? 'frightened' : w.mode })),
  play: s.play, drawing: !!s.drawing, penLeft: s.penLeft, penned: Object.keys(s.penned || {}), cheese: s.cheese, start: s.start, mouse: s.mouse ? { x: +s.mouse.fx.toFixed(2), y: +s.mouse.fy.toFixed(2) } : null, duel: !!s.duel, goal: s.goal, beacons: s.beacons, dashTime: s.play === 'dash' ? +s.dashT.toFixed(2) : null, timeLeft: s.timeLeft, heat: s.heat, bursts: s.bursts, streak: s.streak, slowMotion: s.slowT > 0, novaCatches: s.novaCatches, sleepers: (s.sleepers || []).map((z) => ({ x: +z.x.toFixed(3), y: +z.y.toFixed(3), state: z.state })), stats: stats(),
  mode: s.mode, frightenedLeft: +s.paleT.toFixed(2), bonus: s.bonus, seed: s.seed, daily: !!s.daily, relaxed, fps, tile, zoomed: zoomOn && view.w < g.state.maze[0].length * tile, events: s.events.slice(-10), savedRun: !!store.get(K.save) }; };
window.cometChase = { get state() { return snap(); }, pen: (x, y) => g.pen(x, y), release: () => g.release(), tilePos: (x, y) => art.tilePos(x, y), input: steer, inputNova: (d) => g.inputNova(d), burst: () => g.burst(), pause: pauseNow, resume: resumeNow, newGame, step(n = 1) { for (let i = 0; i < n; i++) g.tick(TICK); events(); paint(); return snap(); }, legend: WISPS.map((w) => ({ name: w.name, habit: w.habit, color: w.color, shape: w.shape })) };

if (qs.get('showcase') === '1' && LAYOUT === 'wide') { // test hook, off by default: a long train behind the comet and bonuses up both side edges, for screenshots
  const setup = () => { const s = g.state; if (!s) return; const c = s.comet, back = { left: [1, 0], right: [-1, 0], up: [0, 1], down: [0, -1] }[c.dir] || [1, 0];
    s.sleepers = []; for (let k = 1; k <= 8; k++) s.sleepers.push({ x: c.x + back[0] * k * 0.9, y: c.y + back[1] * k * 0.9, state: 'trail', k, id: k });
    s.sleepers.push({ x: c.x + back[0] * 9, y: c.y + back[1] * 9, state: 'doze', id: 9 });
    art.showcase([100, 300, 500, 700, 1000, 2000, 3000, 5000, 500, 100]); if (qs.get('combo') === '1') art.comboBanner('COMBO ×8   +3200'); };
  setup(); setTimeout(setup, 1500);
}

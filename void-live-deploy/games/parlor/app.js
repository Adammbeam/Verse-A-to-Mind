
// Verse Puzzle Parlor page: draws the parlour, reads taps, keys and the pad, keeps bests. Rules in /lib/parlor/. window.verseParlor gives agents the game.
import { createParlor, MODES, W, H, dailySeed } from '/lib/parlor/engine.js';
import { paint, boxes } from '/lib/parlor/art.js';
const $ = (id) => document.getElementById(id);
const cv = $('c'), cx = cv.getContext('2d'), stage = $('stage'), overlay = $('overlay'), panel = $('panel');
const STATS_KEY = 'a2m.parlor.stats.v1', SOUND_KEY = 'a2m.void.arcade.sound.v1';
const store = (() => { try { return window.localStorage; } catch (_) { return null; } })();
const readJ = (k, d) => { try { return JSON.parse(store.getItem(k)) || d; } catch (_) { return d; } };
const writeJ = (k, v) => { try { store.setItem(k, JSON.stringify(v)); } catch (_) {} };
const stats = readJ(STATS_KEY, { games: 0, best: {} });
const calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
let mode = 'mix', g = createParlor({ mode }), paused = true, last = 0, acc = 0, k = 1, dpr = 1, VW = W, OX = 0, audio = null, muted = true, seen = new WeakSet();
try { muted = store.getItem(SOUND_KEY) !== '1'; } catch (_) {}
const beep = (f, d = 0.06, type = 'triangle') => { if (muted) return; try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); const o = audio.createOscillator(), v = audio.createGain(); o.type = type; o.frequency.value = f; v.gain.value = 0.035; v.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + d); o.connect(v).connect(audio.destination); o.start(); o.stop(audio.currentTime + d); } catch (_) {} };
const sb = $('sound'); sb.textContent = muted ? 'Sound off' : 'Sound on'; sb.onclick = () => { muted = !muted; sb.textContent = muted ? 'Sound off' : 'Sound on'; try { store.setItem(SOUND_KEY, muted ? '0' : '1'); } catch (_) {} beep(700); };
function fit() { const r = stage.getBoundingClientRect(); const h = Math.max(240, Math.min(r.height, r.width * H / W)); k = h / H; dpr = Math.min(2, window.devicePixelRatio || 1); const wide = matchMedia('(min-width:900px) and (min-height:520px) and (min-aspect-ratio:5/4)').matches;
  VW = wide ? Math.max(W, Math.round(r.width / k)) : W; OX = (VW - W) / 2; cv.width = Math.round(VW * k * dpr); cv.height = Math.round(h * dpr); cv.style.width = VW * k + 'px'; cv.style.height = h + 'px'; }
const HOW = { quiz: 'Tap an answer or press 1 to 4.', math: 'Work out the sum. Tap an answer or press 1 to 4.', words: 'Guess letters to grow the word. Each miss wilts a flower.', code: 'Crack the colour code. Black peg: right colour, right spot. White: right colour.', catch: 'Move the cart to catch tiles, then drop them. Line up three to clear.', memory: 'Turn cards two at a time and find the pairs.', slide: 'Slide the tiles to put the picture back together.', gems: 'Swap gems to line up three or more. Reach the goal before your swaps run out.', cube: 'Twist the little cube until each side is one colour.' };
const best = () => (stats.best[mode] || {}).score || 0;
function hud() { const s = g.state; $('score').textContent = 'Score ' + s.score; $('wave').textContent = MODES[s.game]?.label || ''; $('best').textContent = 'Best ' + Math.max(best(), s.score); $('sub').textContent = MODES[mode].label; if (HOW[s.game]) $('how').textContent = HOW[s.game]; document.body.dataset.game = s.game; }
function sounds() { for (const e of g.state.events) { if (seen.has(e)) continue; seen.add(e); if (['right', 'solved', 'cracked', 'match', 'line', 'memdone'].includes(e.type)) beep(880, 0.12); else if (['wrong', 'miss', 'timeout', 'missed', 'lostword', 'uncracked'].includes(e.type)) beep(200, 0.18, 'sawtooth'); else if (['flip', 'peg', 'catch', 'drop', 'letter'].includes(e.type)) beep(600, 0.04); if (e.type === 'over') finish(); } }
function step(dt) { if (!paused) { acc += dt; while (acc >= 1 / 120) { g.tick(1 / 120); acc -= 1 / 120; } } else acc = 0; sounds(); hud(); }
function loop(now) { const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; step(dt); cx.setTransform(dpr * k, 0, 0, dpr * k, OX * dpr * k, 0); paint(cx, g.state, now / 1000, calm, VW); requestAnimationFrame(loop); }
function finish() { const s = g.state, b = (stats.best[mode] ||= { score: 0 }); stats.games++; const better = s.score > b.score; b.score = Math.max(b.score, s.score); writeJ(STATS_KEY, stats); paused = true; overlay.querySelector('h2').textContent = (better ? 'New best ' : 'Score ') + s.score; overlay.hidden = false; }
function start(m = mode) { mode = m; g = createParlor({ mode, seed: mode === 'daily' ? dailySeed() : (Date.now() % 1e6) + 1 }); seen = new WeakSet(); overlay.hidden = true; panel.hidden = true; paused = false; $('pause').textContent = 'Pause'; hud(); }
overlay.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => start(b.dataset.mode));
$('new').onclick = () => { paused = true; overlay.querySelector('h2').textContent = 'Verse Puzzle Parlor'; overlay.hidden = false; };
$('pause').onclick = () => { if (!overlay.hidden) return; paused = !paused; $('pause').textContent = paused ? 'Resume' : 'Pause'; };
$('stats').onclick = () => { if (!panel.hidden) { panel.hidden = true; return; } const el = (tag, t) => { const n = document.createElement(tag); if (t != null) n.textContent = t; return n; }, table = el('table');
  for (const [m, v] of Object.entries(MODES)) { const b = stats.best[m] || {}, tr = el('tr'); tr.append(el('td', v.label), el('td', String(b.score || 0))); table.append(tr); }
  const row = el('div'), close = el('button', 'Close'); row.className = 'row'; close.onclick = () => { panel.hidden = true; }; row.append(close); panel.replaceChildren(el('h2', 'Bests'), table, row); panel.hidden = false; };
function act(id) { if (paused) return; if (id.startsWith('ans')) g.answer(+id.slice(3)); else if (id.startsWith('key')) g.guess(id.slice(3)); else if (id.startsWith('peg')) g.codeTap(+id.slice(3)); else if (id === 'del') g.codeTap('del'); else if (id === 'ok') g.codeCheck(); else if (id.startsWith('card')) g.flip(+id.slice(4)); else if (id.startsWith('slide')) g.slideTap(+id.slice(5)); else if (id.startsWith('gem')) g.gemsTap(+id.slice(3)); else if (id.startsWith('cube')) g.cubeMove(id[4], id[5] === '-' ? 3 : 1);
  else if (id.startsWith('lane')) { const l = +id.slice(4); if (l === g.state.cat.paddle) g.drop(); else g.moveTo(l); } sounds(); }
stage.addEventListener('pointerdown', (e) => { if (e.target !== cv) return; e.preventDefault(); const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / k - OX, y = (e.clientY - r.top) / k; for (const b of boxes) if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { act(b.id); break; } });
function press(key) { const s = g.state; if (paused) return; if (s.game === 'catch') { if (key === 'left') g.move(-1); else if (key === 'right') g.move(1); else if (key === 'drop' || key === 'down') g.drop(); else if (key === 'up') g.toss(); } else if (key === 'drop' && s.game === 'code') g.codeCheck(); }
document.querySelectorAll('#pad [data-k]').forEach((b) => { b.addEventListener('pointerdown', (e) => { e.preventDefault(); press(b.dataset.k); }); b.addEventListener('contextmenu', (e) => e.preventDefault()); });
addEventListener('keydown', (e) => { const s = g.state; if (e.code === 'KeyP') { $('pause').click(); return; } if (paused) return;
  if (s.game === 'quiz' || s.game === 'math') { const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code); if (n >= 0) g.answer(n); }
  else if (s.game === 'words') { if (/^Key[A-Z]$/.test(e.code)) g.guess(e.code.slice(3)); }
  else if (s.game === 'code') { const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'].indexOf(e.code); if (n >= 0) g.codeTap(n); else if (e.code === 'Backspace') { e.preventDefault(); g.codeTap('del'); } else if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); g.codeCheck(); } }
  else if (s.game === 'cube') { const f = { KeyU: 'U', KeyR: 'R', KeyF: 'F', KeyD: 'D', KeyL: 'L', KeyB: 'B' }[e.code]; if (f) g.cubeMove(f, e.shiftKey ? 3 : 1); }
  else if (s.game === 'slide') { const d = { ArrowUp: 1, ArrowDown: -1, ArrowLeft: 1, ArrowRight: -1 }[e.code]; if (d) { e.preventDefault(); const S = s.slide, q = S.t.indexOf(0), n = S.n, j = e.code === 'ArrowUp' || e.code === 'ArrowDown' ? q + d * n : q + d; if (j >= 0 && j < n * n && (Math.abs(d) === n || Math.floor(j / n) === Math.floor(q / n))) g.slideTap(j); } }
  else if (s.game === 'gems') { const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.code]; if (m) { e.preventDefault(); const G = s.gems, n = G.n; let q = G.cur ?? 0; const c = q % n + m[0], r = Math.floor(q / n) + m[1]; if (c >= 0 && c < n && r >= 0 && r < n) q = r * n + c; G.cur = q; } else if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); g.gemsTap(s.gems.cur ?? 0); } }
  else if (s.game === 'catch') { const m = { ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'drop', Space: 'drop', ArrowUp: 'toss' }[e.code]; if (m) { e.preventDefault(); press(m); } } });
addEventListener('resize', fit); if (window.ResizeObserver) new ResizeObserver(fit).observe(stage); addEventListener('blur', () => { if (!overlay.hidden) return; paused = true; $('pause').textContent = 'Resume'; });
const want = new URLSearchParams(location.search).get('mode'); if (MODES[want]) mode = want;
window.verseParlor = { get state() { return g.state; }, get paused() { return paused; }, get boxes() { return boxes; }, start, answer: (i) => g.answer(i), guess: (c) => g.guess(c), codeTap: (c) => g.codeTap(c), codeCheck: () => g.codeCheck(), flip: (i) => g.flip(i), drop: () => g.drop(), move: (d) => g.move(d), slideTap: (i) => g.slideTap(i), gemsTap: (i) => g.gemsTap(i), cubeMove: (f, t) => g.cubeMove(f, t), step: (sec) => { for (let i = 0; i < Math.round(sec * 60); i++) step(1 / 60); } };
fit(); hud(); requestAnimationFrame(loop);


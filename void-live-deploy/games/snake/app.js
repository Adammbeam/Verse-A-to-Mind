// Verse Snake, full-viewport edition. Verse's own rules: the edges wrap and golden fruit is worth three.
import { howToStart, playing } from '/lib/how-to-start.js';
import { makeArt } from './art.js';
const c = document.getElementById('c'), g = c.getContext('2d'), reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, art = makeArt(c, g, reduce);
let GW = 20, GH = 12; // the board fits the screen: about 34 px a cell, more cells on a bigger window
const scoreEl = document.getElementById('score'), bestEl = document.getElementById('best'), lenEl = document.getElementById('len'), msg = document.getElementById('msg');
const top = () => (innerWidth < 600 ? 96 : 60), bottom = () => (innerWidth < 600 ? 196 : 124); // desktop: room for the mode row and the hint under the board // clear of the score box, the buttons and the hint
const fit = () => art.resize(GW, GH, top(), bottom());
addEventListener('resize', fit);
let audio = null, muted = true;
try { muted = localStorage.getItem('a2m.void.arcade.sound.v1') !== '1'; } catch (_) {}
const beep = (f, d = 0.05) => { if (muted) return; try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); const o = audio.createOscillator(), v = audio.createGain(); o.type = 'square'; o.frequency.value = f; v.gain.value = 0.04; o.connect(v).connect(audio.destination); o.start(); o.stop(audio.currentTime + d); } catch (_) {} };
document.getElementById('mute').onclick = (e) => { muted = !muted; e.target.textContent = muted ? 'Sound off' : 'Sound on'; try { localStorage.setItem('a2m.void.arcade.sound.v1', muted ? '0' : '1'); } catch (_) {} if (!muted) beep(720); };
document.getElementById('mute').textContent = muted ? 'Sound off' : 'Sound on';

const KEY = 'a2m.snake.best.v1';
const S = { body: [], dir: [1, 0], next: [1, 0], food: null, golden: false, score: 0, best: 0, paused: false, tick: 0, over: false, overAt: 0, grew: false, walls: new Map(), mode: 'meadow', stage: 1, wrap: true };
try { S.best = Number(localStorage.getItem(KEY) || 0) || 0; } catch (_) {}
const hud = () => { scoreEl.textContent = 'Score ' + S.score; bestEl.textContent = 'Best ' + S.best; lenEl.textContent = 'Length ' + S.body.length; };
const wallAt = (x, y) => S.walls.has(x + ',' + y);
const place = () => { let p; do { p = [Math.floor(Math.random() * GW), Math.floor(Math.random() * GH)]; } while (S.body.some((b) => b[0] === p[0] && b[1] === p[1]) || wallAt(p[0], p[1])); S.food = p; S.golden = S.score > 0 && S.score % 15 < 5; };
// Modes: Meadow (open, edges wrap), Garden (hedges), Rocks, Ponds, and Maze (hedges, rocks and ponds together, edges are walls).
// Stages: in every mode but Meadow the obstacles grow into the next layout each time the score passes 8, 16, 24 ...
const MODES = ['meadow', 'garden', 'rocks', 'ponds', 'maze'];
const NAMES = { meadow: 'Meadow', garden: 'Garden hedges', rocks: 'Rocks', ponds: 'Ponds', maze: 'Maze' };
try { const m = localStorage.getItem('a2m.snake.mode.v1'); if (MODES.includes(m)) S.mode = m; } catch (_) {}
function buildWalls() {
  S.walls = new Map(); S.wrap = S.mode !== 'maze'; if (S.mode === 'meadow') return;
  const put = (x, y, kind) => { if (x >= 0 && y >= 0 && x < GW && y < GH) S.walls.set(x + ',' + y, kind); };
  const st = S.stage, kinds = S.mode === 'maze' ? ['garden', 'rocks', 'ponds'] : [S.mode];
  const y0 = Math.floor(GH / 2), x0 = Math.floor(GW / 3);
  for (const k of kinds) {
    if (k === 'garden') { const n = Math.min(4, 1 + st); for (let i = 0; i < n; i++) { const vert = i % 2 === 0, len = 2 + ((st + i) % 3); const bx = Math.floor(GW * (i + 1) / (n + 1)), by = 1 + ((i * 3 + st) % Math.max(1, GH - len - 2)); for (let j = 0; j < len; j++) put(vert ? bx : bx - 1 + j, vert ? by + j : by, 'hedge'); } }
    if (k === 'rocks') { const n = Math.min(9, 3 + st); for (let i = 0; i < n; i++) put(1 + ((i * 7 + st * 3) % (GW - 2)), 1 + ((i * 5 + st * 2 + 1) % (GH - 2)), 'rock'); }
    if (k === 'ponds') { const n = Math.min(3, 1 + Math.floor(st / 2)); for (let i = 0; i < n; i++) { const px = 2 + ((i * 9 + st * 2) % Math.max(1, GW - 5)), py = 1 + ((i * 4 + st) % Math.max(1, GH - 3)); for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) put(px + dx, py + dy, 'pond'); } }
  }
  // keep the snake's start and the lane ahead of it clear
  for (let x = x0 - 3; x <= x0 + 4; x++) for (let y = y0 - 1; y <= y0 + 1; y++) S.walls.delete(x + ',' + y);
}
const modeBtn = document.getElementById('mode');
const showMode = () => { if (modeBtn) modeBtn.textContent = 'Mode: ' + NAMES[S.mode] + (S.mode === 'meadow' ? '' : ' · stage ' + S.stage); };
if (modeBtn) modeBtn.onclick = () => { S.mode = MODES[(MODES.indexOf(S.mode) + 1) % MODES.length]; try { localStorage.setItem('a2m.snake.mode.v1', S.mode); } catch (_) {} reset(); msg.textContent = NAMES[S.mode] + (S.mode === 'meadow' ? ': open field, edges wrap.' : S.mode === 'maze' ? ': hedges, rocks and ponds, and the edges are walls. Obstacles are deadly.' : ': obstacles are deadly, edges wrap. New stages arrive as you score.'); };
const reset = () => { S.stage = 1; GW = Math.max(10, Math.min(26, Math.floor((innerWidth - 16) / 34))); GH = Math.max(8, Math.min(20, Math.floor((innerHeight - top() - bottom()) / 34))); fit(); const y0 = Math.floor(GH / 2), x0 = Math.floor(GW / 3); S.over = false; S.grew = false; S.body = [[x0, y0], [x0 - 1, y0], [x0 - 2, y0]]; S.dir = [1, 0]; S.next = [1, 0]; S.score = 0; buildWalls(); showMode(); S.paused = false; document.getElementById('pause').textContent = 'Pause'; place(); hud(); };
const turn = (dx, dy) => { if (S.dir[0] * -1 === dx && S.dir[1] * -1 === dy) return; S.next = [dx, dy]; };
function step() {
  S.dir = S.next; S.grew = false; const h = S.body[0]; let n = [h[0] + S.dir[0], h[1] + S.dir[1]];
  const endRun = (why) => { S.over = true; S.overAt = performance.now() / 1000; beep(150, 0.2); msg.textContent = why + ' Run over — score ' + S.score + '. Press New run to try again.'; };
  if (S.wrap) n = [(n[0] + GW) % GW, (n[1] + GH) % GH]; else if (n[0] < 0 || n[1] < 0 || n[0] >= GW || n[1] >= GH) { endRun('Hit the edge.'); return; }
  if (wallAt(n[0], n[1])) { endRun('Hit an obstacle.'); return; }
  if (S.body.some((b, i) => i < S.body.length - 1 && b[0] === n[0] && b[1] === n[1])) { endRun('Bit your own tail.'); return; }
  S.body.unshift(n);
  if (n[0] === S.food[0] && n[1] === S.food[1]) { const add = S.golden ? 3 : 1; S.grew = true; art.eat(n[0], n[1], S.golden); S.score += add; beep(S.golden ? 900 : 560); if (S.score > S.best) { S.best = S.score; try { localStorage.setItem(KEY, String(S.best)); } catch (_) {} msg.textContent = 'New best: ' + S.best + '. Keep going.'; } place(); hud(); if (S.mode !== 'meadow' && S.score >= S.stage * 8) { S.stage++; buildWalls(); showMode(); msg.textContent = 'Stage ' + S.stage + '! The layout changed.'; } }
  else S.body.pop();
}
let last = 0;
let prevT = 0, prog = 0;
function loop(now) {
  const iv = Math.max(48, 88 - S.score * 2) * (reduce ? 1 : 1.5); // a little slower than the old blocky pace: the head glides now
  if (playing() && !S.paused && !S.over) { if (now - last > iv) { last = now; step(); } prog = Math.min(1, (now - last) / iv); }
  const dt = Math.min(0.05, (now - prevT) / 1000 || 0.016); prevT = now;
  art.draw(S, now / 1000, reduce ? 1 : prog, dt); requestAnimationFrame(loop);
}
addEventListener('keydown', (e) => { const k = e.key.toLowerCase(); if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (k === 'arrowup' || k === 'w') turn(0, -1); if (k === 'arrowdown' || k === 's') turn(0, 1); if (k === 'arrowleft' || k === 'a') turn(-1, 0); if (k === 'arrowright' || k === 'd') turn(1, 0); });
let start = null;
c.addEventListener('pointerdown', (e) => { start = { x: e.clientX, y: e.clientY }; });
c.addEventListener('pointerup', (e) => { if (!start) return; const dx = e.clientX - start.x, dy = e.clientY - start.y; start = null; if (Math.abs(dx) > Math.abs(dy)) turn(dx > 0 ? 1 : -1, 0); else turn(0, dy > 0 ? 1 : -1); });
document.getElementById('pause').onclick = (e) => { S.paused = !S.paused; e.target.textContent = S.paused ? 'Resume' : 'Pause'; };
document.getElementById('again').onclick = () => { reset(); msg.textContent = 'Arrows or WASD to turn, or swipe. Edges wrap. Golden fruit is worth three.'; };
howToStart('snake');
reset(); last = performance.now(); requestAnimationFrame(loop);
// one state shape for agents and the readout panel (games/verse-play.js)
window.verseGame && window.verseGame.register({ title: 'Verse Snake', state: () => ({ score: S.score, best: S.best, paused: S.paused, over: S.over, positions: { head: S.body[0], body: S.body, food: S.food, walls: [...S.walls].map(([k, v]) => k + ':' + v) }, mode: S.mode, stage: S.stage, golden: S.golden, dir: S.dir, length: S.body.length, grid: { w: GW, h: GH }, gliding: !reduce }) });

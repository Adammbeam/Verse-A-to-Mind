// Verse Snake, full-viewport edition. Verse's own rules: the edges wrap and golden fruit is worth three.
import { howToStart, playing } from '/lib/how-to-start.js';
import { makeArt } from './art.js';
const c = document.getElementById('c'), g = c.getContext('2d'), reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, art = makeArt(c, g, reduce);
let GW = 20, GH = 12; // the board fits the screen: about 34 px a cell, more cells on a bigger window
const scoreEl = document.getElementById('score'), bestEl = document.getElementById('best'), lenEl = document.getElementById('len'), msg = document.getElementById('msg');
const top = () => (innerWidth < 600 ? 96 : 60), bottom = () => (innerWidth < 600 ? 140 : 72); // clear of the score box, the buttons and the hint
const fit = () => art.resize(GW, GH, top(), bottom());
addEventListener('resize', fit);
let audio = null, muted = true;
try { muted = localStorage.getItem('a2m.void.arcade.sound.v1') !== '1'; } catch (_) {}
const beep = (f, d = 0.05) => { if (muted) return; try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); const o = audio.createOscillator(), v = audio.createGain(); o.type = 'square'; o.frequency.value = f; v.gain.value = 0.04; o.connect(v).connect(audio.destination); o.start(); o.stop(audio.currentTime + d); } catch (_) {} };
document.getElementById('mute').onclick = (e) => { muted = !muted; e.target.textContent = muted ? 'Sound off' : 'Sound on'; try { localStorage.setItem('a2m.void.arcade.sound.v1', muted ? '0' : '1'); } catch (_) {} if (!muted) beep(720); };
document.getElementById('mute').textContent = muted ? 'Sound off' : 'Sound on';

const KEY = 'a2m.snake.best.v1';
const S = { body: [], dir: [1, 0], next: [1, 0], food: null, golden: false, score: 0, best: 0, paused: false, tick: 0, over: false, overAt: 0, grew: false };
try { S.best = Number(localStorage.getItem(KEY) || 0) || 0; } catch (_) {}
const hud = () => { scoreEl.textContent = 'Score ' + S.score; bestEl.textContent = 'Best ' + S.best; lenEl.textContent = 'Length ' + S.body.length; };
const place = () => { let p; do { p = [Math.floor(Math.random() * GW), Math.floor(Math.random() * GH)]; } while (S.body.some((b) => b[0] === p[0] && b[1] === p[1])); S.food = p; S.golden = S.score > 0 && S.score % 15 < 5; };
const reset = () => { GW = Math.max(10, Math.min(26, Math.floor((innerWidth - 16) / 34))); GH = Math.max(8, Math.min(20, Math.floor((innerHeight - top() - bottom()) / 34))); fit(); const y0 = Math.floor(GH / 2), x0 = Math.floor(GW / 3); S.over = false; S.grew = false; S.body = [[x0, y0], [x0 - 1, y0], [x0 - 2, y0]]; S.dir = [1, 0]; S.next = [1, 0]; S.score = 0; S.paused = false; document.getElementById('pause').textContent = 'Pause'; place(); hud(); };
const turn = (dx, dy) => { if (S.dir[0] * -1 === dx && S.dir[1] * -1 === dy) return; S.next = [dx, dy]; };
function step() {
  S.dir = S.next; S.grew = false; const h = S.body[0], n = [(h[0] + S.dir[0] + GW) % GW, (h[1] + S.dir[1] + GH) % GH];
  if (S.body.some((b, i) => i < S.body.length - 1 && b[0] === n[0] && b[1] === n[1])) { S.over = true; S.overAt = performance.now() / 1000; beep(150, 0.2); msg.textContent = 'Run over — score ' + S.score + '. Press New run to try again.'; return; }
  S.body.unshift(n);
  if (n[0] === S.food[0] && n[1] === S.food[1]) { const add = S.golden ? 3 : 1; S.grew = true; art.eat(n[0], n[1], S.golden); S.score += add; beep(S.golden ? 900 : 560); if (S.score > S.best) { S.best = S.score; try { localStorage.setItem(KEY, String(S.best)); } catch (_) {} msg.textContent = 'New best: ' + S.best + '. Keep going.'; } place(); hud(); }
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
window.verseGame && window.verseGame.register({ title: 'Verse Snake', state: () => ({ score: S.score, best: S.best, paused: S.paused, over: S.over, positions: { head: S.body[0], body: S.body, food: S.food }, golden: S.golden, dir: S.dir, length: S.body.length, grid: { w: GW, h: GH }, gliding: !reduce }) });

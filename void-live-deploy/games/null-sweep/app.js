// Null Sweep, full-viewport edition. Verse's own rules: the first reveal is always safe and there is no timer.
import { clearedCount } from './count.js';
import { howToStart, playing } from '/lib/how-to-start.js';
import { makeArt } from './art.js';
const c = document.getElementById('c'), g = c.getContext('2d'), reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, art = makeArt(c, g, reduce);
let GW = 12, GH = 8; // a tall board on a phone held upright, a wide one otherwise (the same 96 cells)
const clearedEl = document.getElementById('cleared'), streakEl = document.getElementById('streak'), minesEl = document.getElementById('mines'), msg = document.getElementById('msg');
const top = () => (innerWidth < 600 ? 96 : 60), bottom = () => (innerWidth < 600 ? 140 : 72); // clear of the score box, the buttons and the hint
const fit = () => art.resize(GW, GH, top(), bottom());
addEventListener('resize', fit);
let audio = null, muted = true;
try { muted = localStorage.getItem('a2m.void.arcade.sound.v1') !== '1'; } catch (_) {}
const beep = (f, d = 0.05) => { if (muted) return; try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); const o = audio.createOscillator(), v = audio.createGain(); o.type = 'square'; o.frequency.value = f; v.gain.value = 0.035; o.connect(v).connect(audio.destination); o.start(); o.stop(audio.currentTime + d); } catch (_) {} };
document.getElementById('mute').onclick = (e) => { muted = !muted; e.target.textContent = muted ? 'Sound off' : 'Sound on'; try { localStorage.setItem('a2m.void.arcade.sound.v1', muted ? '0' : '1'); } catch (_) {} if (!muted) beep(700); };
document.getElementById('mute').textContent = muted ? 'Sound off' : 'Sound on';

const KEY = 'a2m.sweep.streak.v1', MINES = 12;
const S = { grid: [], first: true, flags: 0, cleared: 0, streak: 0, flagMode: false, over: false, lost: false, boom: null };
try { S.streak = Number(localStorage.getItem(KEY) || 0) || 0; } catch (_) {}
const hud = () => { clearedEl.textContent = 'Cleared ' + S.cleared; streakEl.textContent = 'Streak ' + S.streak; minesEl.textContent = 'Mines ' + (MINES - S.flags); };
const neighbours = (x, y) => { const out = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const a = x + dx, b = y + dy; if ((dx || dy) && a >= 0 && a < GW && b >= 0 && b < GH) out.push([a, b]); } return out; };
function reset() { if (innerWidth < innerHeight * 0.8) { GW = 8; GH = 12; } else { GW = 12; GH = 8; } fit(); S.lost = false; S.boom = null; S.grid = Array.from({ length: GH }, () => Array.from({ length: GW }, () => ({ mine: false, open: false, flag: false, n: 0 }))); S.first = true; S.flags = 0; S.cleared = 0; S.over = false; hud(); }
function plant(x, y) { let left = MINES; const safe = new Set([x + ',' + y, ...neighbours(x, y).map((p) => p[0] + ',' + p[1])]); const cells = []; for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) if (!safe.has(i + ',' + j)) cells.push([i, j]); for (let i = cells.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [cells[i], cells[k]] = [cells[k], cells[i]]; } for (const [i, j] of cells.slice(0, left)) S.grid[j][i].mine = true;
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) S.grid[j][i].n = neighbours(i, j).filter(([a, b]) => S.grid[b][a].mine).length; }
function open(x, y) {
  const cell = S.grid[y][x]; if (!cell || cell.open || cell.flag || S.over) return;
  if (S.first) { plant(x, y); S.first = false; }
  if (cell.mine) { S.over = true; S.lost = true; cell.open = true; S.boom = { x, y, at: performance.now() }; S.streak = 0; try { localStorage.setItem(KEY, '0'); } catch (_) {} beep(150, 0.2); msg.textContent = 'A null. Streak lost — New board to try again.'; hud(); return; }
  cell.open = true; cell.at = performance.now(); beep(470);
  if (cell.n === 0) for (const [a, b] of neighbours(x, y)) open(a, b);
  S.cleared = clearedCount(S.grid);
  const left = S.grid.flat().filter((v) => !v.open && !v.mine).length;
  if (left === 0) { S.over = true; S.streak++; try { localStorage.setItem(KEY, String(S.streak)); } catch (_) {} beep(880, 0.18); msg.textContent = 'Board cleared — ' + S.cleared + ' safe cells, streak ' + S.streak + '.'; }
  hud();
}
function flag(x, y) { const cell = S.grid[y] && S.grid[y][x]; if (!cell || cell.open || S.over) return; cell.flag = !cell.flag; S.flags += cell.flag ? 1 : -1; beep(620); hud(); }
const frame = (now) => { art.draw(S, now); requestAnimationFrame(frame); };
const at = (e) => { const r = c.getBoundingClientRect(); return art.cellAt(e.clientX - r.left, e.clientY - r.top); };
c.addEventListener('pointerdown', (e) => { if (!playing()) return; const [x, y] = at(e); if (e.button === 2 || S.flagMode) flag(x, y); else open(x, y); });
c.addEventListener('contextmenu', (e) => e.preventDefault());
document.getElementById('flag').onclick = (e) => { S.flagMode = !S.flagMode; e.target.textContent = S.flagMode ? 'Flag: on' : 'Flag: off'; msg.textContent = S.flagMode ? 'Flag mode: tap to mark a mine.' : 'Reveal mode: tap to open a cell.'; };
document.getElementById('new').onclick = () => { reset(); msg.textContent = 'A fresh board. The first tap is always safe.'; };
howToStart('null-sweep');
reset(); requestAnimationFrame(frame);
// one state shape for agents and the readout panel (games/verse-play.js)
window.verseGame && window.verseGame.register({ title: 'Null Sweep', state: () => ({ over: S.over, lost: S.lost, cleared: S.cleared, streak: S.streak, minesLeft: MINES - S.flags, flagMode: S.flagMode, grid: S.grid.map((r) => r.map((c) => (!c ? '#' : c.open ? String(c.n) : c.flag ? 'F' : '#'))) }) });

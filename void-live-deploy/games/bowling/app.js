// Bowling page: a top-down lane on a canvas, sliders for your spot, aim and spin, and a timing meter, around lib/bowling (rules, lane, bowlers).
// ?fast=1 plays the rolls and Verse's turns at once (tests). Agents: window.bowling.state is the match as plain data; throw({x,target,spin,power}), aim({...}), newGame({vs,bumpers,seed}).
import * as B from '/lib/bowling/game.js';
import { LANE, SPOTS, roll } from '/lib/bowling/physics.js';
import { sheet, position } from '/lib/bowling/rules.js';
const $ = (id) => document.getElementById(id), c = $('c'), g = c.getContext('2d'), W = 320, H = 480;
const FAST = new URLSearchParams(location.search).get('fast') ? 0 : 1, KEY = 'a2m.bowling.v1', SND = 'a2m.void.arcade.sound.v1';
let s, vs = 'club', bumpers = false, phase = 'aim', anim = null, view = null, timer = null, muted = true, audio = null, said = '', why = '', meter = 0;
const EMPTY = Array(10).fill(false), aimv = { x: -8, target: -4, spin: 0.5 };
try { muted = localStorage.getItem(SND) !== '1'; } catch (_) {}
let rec = { games: 0, wins: 0, best: 0 }; try { rec = { ...rec, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (_) {}
const beep = (f, d = 0.07) => { if (muted) return; try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); const o = audio.createOscillator(), v = audio.createGain(); o.type = 'square'; o.frequency.value = f; v.gain.value = 0.04; o.connect(v); v.connect(audio.destination); o.start(); o.stop(audio.currentTime + d); } catch (_) {} };
// the lane on the screen: the near part is stretched less than the pin deck, and the lane narrows with distance
const BOT = 470, py = (y) => BOT - (y <= 700 ? y * 0.36 : 252 + (y - 700) * 2.2), sc = (y) => 6.4 - 2.8 * Math.min(1.1, Math.max(0, y / 720)), px = (x, y) => 160 + x * sc(y);
const laneX = (sx, sy) => { const y = Math.max(0, Math.min(700, (BOT - sy) / 0.36)); return (sx - 160) / sc(y); };
function draw() {
  g.fillStyle = '#0b1020'; g.fillRect(0, 0, W, H);
  const half = LANE.width / 2, quad = (x0, x1, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(px(x0, 0), py(0)); g.lineTo(px(x0, 0), py(0)); g.lineTo(px(x1, 0), py(0)); g.lineTo(px(x1, 800), py(800)); g.lineTo(px(x0, 800), py(800)); g.closePath(); g.fill(); };
  quad(-LANE.gutter - 3, -half, '#05040c'); quad(half, LANE.gutter + 3, '#05040c'); quad(-half, half, '#2a2250');
  g.strokeStyle = '#4fe3e3'; g.lineWidth = 2; g.beginPath(); g.moveTo(px(-half, 0), py(0)); g.lineTo(px(half, 0), py(0)); g.stroke();
  g.fillStyle = '#7aa7ff55'; for (let i = -3; i <= 3; i++) { const x = i * 5.5, y = 180 - Math.abs(i) * 6; g.beginPath(); g.moveTo(px(x, y + 14), py(y + 14)); g.lineTo(px(x - 2, y), py(y)); g.lineTo(px(x + 2, y), py(y)); g.closePath(); g.fill(); }
  if (phase === 'aim' && !B.current(s).level) { // the path of a perfect release, so you can see the hook before you throw
    const ang = Math.atan2(aimv.target - aimv.x, 180) * 0.97, r = roll(EMPTY, { x: aimv.x, angle: ang, speed: 333, spin: aimv.spin });
    g.strokeStyle = '#ffd86b88'; g.setLineDash([4, 5]); g.lineWidth = 2; g.beginPath(); r.path.forEach(([x, y], i) => { if (y > LANE.head - 4) return; i ? g.lineTo(px(x, y), py(y)) : g.moveTo(px(x, y), py(y)); }); g.stroke(); g.setLineDash([]);
  }
  const frame = view, up = frame ? frame.pins : SPOTS.map((p, i) => [p.x, p.y, s.standing[i] ? 1 : 0]);
  up.forEach((p, i) => { if (!p[2] && !frame) return; if (!p[2]) return; const x = px(p[0], p[1]), y = py(p[1]); g.globalAlpha = p[2] === 2 ? 0.55 : 1; g.fillStyle = '#f2eeff'; g.beginPath(); g.ellipse(x, y, 8, 10, 0, 0, 7); g.fill(); g.fillStyle = '#e0445a'; g.fillRect(x - 5, y - 6, 10, 3); g.globalAlpha = 1; });
  const b = frame ? frame.ball : phase === 'aim' ? [aimv.x, 0] : null;
  if (b) { const x = px(b[0], b[1]), y = py(b[1]); g.fillStyle = '#7aa7ff'; g.beginPath(); g.arc(x, y, 11, 0, 7); g.fill(); g.fillStyle = '#07060f'; g.beginPath(); g.arc(x - 3, y - 3, 1.6, 0, 7); g.arc(x + 1, y - 4, 1.6, 0, 7); g.arc(x - 1, y, 1.6, 0, 7); g.fill(); }
  if (phase === 'aim') { g.fillStyle = '#4fe3e3'; g.beginPath(); g.arc(px(aimv.target, 180), py(180), 5, 0, 7); g.fill(); }
}
function paintSheet() {
  const box = $('sheet'); box.replaceChildren();
  s.players.forEach((p, i) => {
    const sh = sheet(p.rolls), row = document.createElement('div'); row.className = 'row' + (!p.level ? ' me' : '') + (i === s.turn && !s.over ? ' now' : '');
    const cell = (top, low, cls) => { const d = document.createElement('div'); if (cls) d.className = cls; d.textContent = top; if (low !== undefined) { const m = document.createElement('small'); m.textContent = low; d.append(m); } row.append(d); };
    cell(p.name, undefined, 'nm'); sh.frames.forEach((f) => cell(f.marks.join(' ') || '\u00a0', f.total === null ? '\u00a0' : f.total)); cell(String(sh.total));
    box.append(row);
  });
}
function hud() {
  paintSheet(); $('rec').textContent = rec.games ? 'Best ' + rec.best + ' · ' + rec.wins + ' of ' + rec.games + ' won' : '';
  $('msg').textContent = said; $('why').textContent = why;
  const pos = position(B.current(s).rolls); $('throw').hidden = false; $('throw').disabled = phase !== 'aim' || !!B.current(s).level || s.over;
  $('throw').textContent = s.over ? 'Game over: New game' : phase === 'aim' && !B.current(s).level ? 'Throw!  ·  ' + B.current(s).name + ', frame ' + pos.frame + ', ball ' + pos.ball : 'Rolling…';
  $('log').replaceChildren(...s.log.slice(-5).reverse().map((t) => { const d = document.createElement('div'); d.textContent = t; return d; }));
  draw();
}
const after = (ms, fn) => { clearTimeout(timer); timer = setTimeout(fn, ms * FAST); };
function doBowl(thr) {
  phase = 'rolling'; $('throw').disabled = true; $('throw').textContent = 'Rolling…'; const name = B.current(s).name, r = B.bowl(s, thr), tr = r.result.track;
  const done = () => { anim = null; view = null; phase = 'between'; said = name + ': ' + r.said + (s.last.knocked && !/Strike|Spare/.test(r.said) ? '' : ''); if (r.said === 'Strike!' || r.said === 'Spare!') beep(880); else if (s.last.knocked) beep(330); else beep(140); next(); };
  if (FAST === 0) { view = null; done(); return r; }
  anim = { tr, t0: performance.now() }; requestAnimationFrame(function step(now) { if (!anim) return; const i = Math.min(tr.length - 1, Math.floor(((now - anim.t0) / 1000) * 30 * 1.5)); view = tr[i]; draw(); if (i >= tr.length - 1) return done(); requestAnimationFrame(step); });
  return r;
}
function next() {
  if (s.over) { endGame(); hud(); return; }
  if (B.current(s).level) { phase = 'verse'; hud(); after(1100, () => { const t = B.verseAim(s); why = t.why; doBowl(t); }); } else { phase = 'aim'; why = ''; hud(); }
}
function endGame() {
  phase = 'over'; const totals = s.players.map((p) => sheet(p.rolls).total), mine = totals[0], won = totals.length > 1 && mine >= Math.max(...totals.slice(1)) && mine > Math.max(...totals.slice(1));
  rec.games++; rec.best = Math.max(rec.best, mine); if (won) rec.wins++; try { localStorage.setItem(KEY, JSON.stringify(rec)); } catch (_) {}
  said = (totals.length > 1 ? (won ? 'You win ' : mine === Math.max(...totals) ? 'A tie at ' : 'Verse wins ') : 'Final score ') + totals.join(' to '); why = '';
}
function newGame(o = {}) {
  vs = o.vs || vs; bumpers = o.bumpers ?? bumpers; clearTimeout(timer); anim = null; view = null;
  const players = vs === 'solo' ? [{ name: 'You' }] : vs === 'pass' ? [{ name: 'Player 1' }, { name: 'Player 2' }] : [{ name: 'You' }, { name: 'Verse ' + B.LEVELS[vs].name, level: vs }];
  s = B.create({ seed: o.seed, players, bumpers }); phase = 'aim'; said = ''; why = vs in B.LEVELS ? 'Verse ' + B.LEVELS[vs].name + ': ' + B.LEVELS[vs].blurb : ''; $('vs').value = vs; $('bumpers').setAttribute('aria-pressed', String(bumpers)); $('bumpers').textContent = bumpers ? 'Bumpers on' : 'Bumpers off';
  hud(); return state();
}
function throwNow(spec = {}) {
  if (phase !== 'aim' || B.current(s).level || s.over) return null;
  const thr = B.release(s, { x: spec.x ?? aimv.x, target: spec.target ?? aimv.target, spin: spec.spin ?? aimv.spin, power: spec.power ?? meter });
  return doBowl(thr);
}
// ---- controls ----
for (const [id, k] of [['sx', 'x'], ['tg', 'target'], ['sp', 'spin']]) $(id).oninput = () => { aimv[k] = +$(id).value; if (phase === 'aim') draw(); };
const setAim = (o) => { Object.assign(aimv, o); $('sx').value = aimv.x; $('tg').value = aimv.target; $('sp').value = aimv.spin; if (phase === 'aim') draw(); };
$('throw').onclick = () => { if (s.over) return newGame(); throwNow(); };
$('new').onclick = () => newGame(); $('vs').onchange = () => newGame({ vs: $('vs').value }); $('bumpers').onclick = () => newGame({ bumpers: !bumpers });
$('sound').onclick = () => { muted = !muted; try { localStorage.setItem(SND, muted ? '0' : '1'); } catch (_) {} $('sound').textContent = muted ? 'Sound off' : 'Sound on'; $('sound').setAttribute('aria-pressed', String(!muted)); beep(660); };
const pick = (e) => { if (phase !== 'aim') return; const r = c.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H, lx = Math.max(-19, Math.min(19, laneX(x, y))); if (y > py(120)) setAim({ x: Math.round(lx * 2) / 2 }); else setAim({ target: Math.round(Math.max(-20, Math.min(20, lx)) * 2) / 2 }); };
c.addEventListener('pointerdown', (e) => { c.setPointerCapture?.(e.pointerId); pick(e); }); c.addEventListener('pointermove', (e) => { if (e.buttons) pick(e); });
c.addEventListener('keydown', (e) => { const d = { ArrowLeft: -0.5, ArrowRight: 0.5 }[e.key]; if (d) { e.preventDefault(); setAim(e.shiftKey ? { target: aimv.target + d } : { x: aimv.x + d }); } else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); throwNow(); } });
// the timing meter swings by itself; the throw takes wherever it is
const tick = (now) => { meter = 0.5 - 0.5 * Math.cos((now / 1000) * 4.5); $('meter').lastElementChild.style.left = meter * 100 + '%'; requestAnimationFrame(tick); }; if (FAST) requestAnimationFrame(tick); else meter = 0.7;
// ---- the readout ----
function state() {
  const p = B.current(s), pos = position(p.rolls);
  return { title: 'Bowling', seed: s.seed, phase, over: s.over, frame: pos.frame, roll: pos.ball, turn: s.turn, bumpers, vs, pinsStanding: s.standing.slice(), pinsUp: s.standing.filter(Boolean).length,
    scores: s.players.map((q) => sheet(q.rolls).total), players: s.players.map((q) => ({ name: q.name, level: q.level, rolls: q.rolls.slice(), total: sheet(q.rolls).total, frames: sheet(q.rolls).frames.map((f) => ({ marks: f.marks.join(' '), total: f.total })) })),
    ball: view ? { x: view.ball[0], y: view.ball[1] } : null, lane: { width: LANE.width, head: LANE.head }, aim: { ...aimv }, last: s.last && { name: s.last.name, frame: s.last.frame, ball: s.last.ball, knocked: s.last.knocked, said: s.last.said }, why, record: { ...rec } };
}
window.bowling = { get state() { return state(); }, throw: (spec) => { const r = throwNow(spec); return r && { knocked: r.result.knocked, said: r.said, mark: r.mark }; }, aim: (o) => { setAim(o || {}); return { ...aimv }; }, newGame, legend: B.LEVELS };
newGame();

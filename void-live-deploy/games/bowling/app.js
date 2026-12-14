// Bowling page: a top-down lane on a canvas, sliders for your spot, aim and spin, and a timing meter, around lib/bowling (rules, lane, bowlers).
// ?fast=1 plays the rolls and Verse's turns at once (tests). Agents: window.bowling.state is the match as plain data; throw({x,target,spin,power}), aim({...}), newGame({vs,bumpers,seed}).
import * as B from '/lib/bowling/game.js';
import { LANE, SPOTS, roll } from '/lib/bowling/physics.js';
import { sheet, position } from '/lib/bowling/rules.js';
import { makeArt } from './art.js';
const $ = (id) => document.getElementById(id), c = $('c'), g = c.getContext('2d'), W = 320, H = 480;
const FAST = new URLSearchParams(location.search).get('fast') ? 0 : 1, KEY = 'a2m.bowling.v1', SND = 'a2m.void.arcade.sound.v1';
let s, vs = 'club', bumpers = false, phase = 'aim', anim = null, view = null, timer = null, muted = true, audio = null, said = '', why = '', meter = 0, timing = '';
const EMPTY = Array(10).fill(false), aimv = { x: -8, target: -4, spin: 0.5 };
try { muted = localStorage.getItem(SND) !== '1'; } catch (_) {}
let rec = { games: 0, wins: 0, best: 0 }; try { rec = { ...rec, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (_) {}
const beep = (f, d = 0.07) => { if (muted) return; try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); const o = audio.createOscillator(), v = audio.createGain(); o.type = 'square'; o.frequency.value = f; v.gain.value = 0.04; o.connect(v); v.connect(audio.destination); o.start(); o.stop(audio.currentTime + d); } catch (_) {} };
// the lane on the screen: the near part is stretched less than the pin deck, and the lane narrows with distance
const BOT = 470, py = (y) => BOT - (y <= 700 ? y * 0.36 : 252 + (y - 700) * 2.2), sc = (y) => 6.4 - 2.8 * Math.min(1.1, Math.max(0, y / 720)), px = (x, y) => 160 + x * sc(y);
const DPR = Math.min(2, devicePixelRatio || 1); c.width = W * DPR; c.height = H * DPR; g.setTransform(DPR, 0, 0, DPR, 0, 0); // sharp on phones
const art = makeArt(g, W, H, DPR, { px, py, sc, LANE }); let lastDraw = performance.now(), fxLoop = false, spinNow = 0;
const laneX = (sx, sy) => { const y = Math.max(0, Math.min(700, (BOT - sy) / 0.36)); return (sx - 160) / sc(y); };
function draw() {
  art.lane(); // the glossy lane, painted once (./art.js)
  if (phase === 'aim' && !B.current(s).level) { // the path of a perfect release, so you can see the hook before you throw
    const ang = Math.atan2(aimv.target - aimv.x, 180) * 0.97, r = roll(EMPTY, { x: aimv.x, angle: ang, speed: 333, spin: aimv.spin });
    g.strokeStyle = 'rgba(30,20,60,0.45)'; g.lineWidth = 6; g.beginPath(); r.path.forEach(([x, y], i) => { if (y > LANE.head - 4) return; i ? g.lineTo(px(x, y), py(y)) : g.moveTo(px(x, y), py(y)); }); g.stroke();
    g.strokeStyle = '#ffd86b'; g.setLineDash([7, 5]); g.lineWidth = 2.5; g.beginPath(); r.path.forEach(([x, y], i) => { if (y > LANE.head - 4) return; i ? g.lineTo(px(x, y), py(y)) : g.moveTo(px(x, y), py(y)); }); g.stroke(); g.setLineDash([]);
    const end = r.path.filter(([, y]) => y <= LANE.head - 4).pop(); if (end) { g.strokeStyle = '#ffd86b'; g.lineWidth = 2; g.beginPath(); g.arc(px(end[0], end[1]), py(end[1]), 6, 0, 7); g.stroke(); }
    const spot = (v) => (v === 0 ? 'centre' : Math.abs(v) + (v < 0 ? ' left' : ' right')), turn = aimv.spin > 0.05 ? 'hooks right' : aimv.spin < -0.05 ? 'hooks left' : 'rolls straight';
    g.font = '12px system-ui,sans-serif'; g.textAlign = 'left'; const txt = 'Spot ' + spot(aimv.x) + ' · aim ' + spot(aimv.target) + ' · ' + turn; const tw = g.measureText(txt).width + 12; g.fillStyle = 'rgba(8,10,24,0.78)'; g.fillRect(6, 6, tw, 18); g.fillStyle = '#f2eeff'; g.fillText(txt, 12, 19);
  }
  const frame = view, up = frame ? frame.pins : SPOTS.map((p, i) => [p.x, p.y, s.standing[i] ? 1 : 0]);
  art.pins(up, SPOTS);
  const b = frame ? frame.ball : phase === 'aim' ? [aimv.x, 0] : null;
  if (b) art.ball(b[0], b[1], frame ? spinNow : aimv.spin, !!frame);
  if (phase === 'aim') { g.fillStyle = '#4fe3e3'; g.beginPath(); g.arc(px(aimv.target, 180), py(180), 5, 0, 7); g.fill(); }
  const now = performance.now(), more = art.overlay(now, Math.min(0.1, (now - lastDraw) / 1000)); lastDraw = now;
  if (more && !anim && !fxLoop) { fxLoop = true; requestAnimationFrame(() => { fxLoop = false; draw(); }); } // a strike or spare burst keeps drawing until it fades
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
  const pos = position(B.current(s).rolls); $('throw').hidden = false; $('throw').disabled = !s.over && (phase !== 'aim' || !!B.current(s).level); // at the end it is the New game button, so it stays live
  $('throw').textContent = s.over ? 'Game over: New game' : phase === 'aim' && !B.current(s).level ? 'Throw!  ·  ' + B.current(s).name + ', frame ' + pos.frame + ', ball ' + pos.ball : 'Rolling…';
  $('log').replaceChildren(...s.log.slice(-5).reverse().map((t) => { const d = document.createElement('div'); d.textContent = t; return d; }));
  draw();
}
const after = (ms, fn) => { clearTimeout(timer); timer = setTimeout(fn, ms * FAST); };
function doBowl(thr) {
  phase = 'rolling'; $('throw').disabled = true; $('throw').textContent = 'Rolling…'; const name = B.current(s).name, r = B.bowl(s, thr), tr = r.result.track; spinNow = thr.spin || 0;
  const done = () => { anim = null; view = null; phase = 'between'; said = name + ': ' + r.said + (s.last.knocked && !/Strike|Spare/.test(r.said) ? '' : ''); if (r.said === 'Strike!' || r.said === 'Spare!') { beep(880); art.celebrate(r.said); } else if (s.last.knocked) beep(330); else beep(140); next(); };
  if (FAST === 0) { view = null; done(); return r; }
  anim = { tr, t0: performance.now() }; requestAnimationFrame(function step(now) { if (!anim) return; const i = Math.min(tr.length - 1, Math.floor(((now - anim.t0) / 1000) * 30 * 1.5)); view = tr[i]; draw(); if (i >= tr.length - 1) return done(); requestAnimationFrame(step); });
  return r;
}
function next() {
  if (s.over) { endGame(); hud(); return; }
  if (B.current(s).level) { phase = 'verse'; hud(); after(1100, () => { const t = B.verseAim(s); why = t.why; doBowl(t); }); } else { phase = 'aim'; why = timing; timing = ''; hud(); }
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
  const power = spec.power ?? meter, off = power - B.SWEET, thr = B.release(s, { x: spec.x ?? aimv.x, target: spec.target ?? aimv.target, spin: spec.spin ?? aimv.spin, power });
  timing = Math.abs(off) <= 0.06 ? 'Timing: clean release, the ball went where you aimed.' : 'Timing: ' + (off < 0 ? 'early' : 'late') + ' by ' + Math.round(Math.abs(off) * 100) + '%, so the ball drifted off your line. Release in the green band.';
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
$('meter').firstElementChild.style.cssText = 'left:' + (B.SWEET - 0.06) * 100 + '%;width:12%;background:#4fe3e366'; // the green band is exactly the clean-release window
const tick = (now) => { meter = 0.5 - 0.5 * Math.cos((now / 1000) * 2.6); $('meter').lastElementChild.style.left = meter * 100 + '%'; requestAnimationFrame(tick); }; if (FAST) requestAnimationFrame(tick); else meter = 0.7;
// ---- the readout ----
function state() {
  const p = B.current(s), pos = position(p.rolls);
  return { title: 'Bowling', seed: s.seed, phase, over: s.over, frame: pos.frame, roll: pos.ball, turn: s.turn, bumpers, vs, pinsStanding: s.standing.slice(), pinsUp: s.standing.filter(Boolean).length,
    scores: s.players.map((q) => sheet(q.rolls).total), players: s.players.map((q) => ({ name: q.name, level: q.level, rolls: q.rolls.slice(), total: sheet(q.rolls).total, frames: sheet(q.rolls).frames.map((f) => ({ marks: f.marks.join(' '), total: f.total })) })),
    ball: view ? { x: view.ball[0], y: view.ball[1] } : null, lane: { width: LANE.width, head: LANE.head }, aim: { ...aimv }, last: s.last && { name: s.last.name, frame: s.last.frame, ball: s.last.ball, knocked: s.last.knocked, said: s.last.said }, why, record: { ...rec } };
}
window.bowling = { get state() { return state(); }, throw: (spec) => { const r = throwNow(spec); return r && { knocked: r.result.knocked, said: r.said, mark: r.mark }; }, aim: (o) => { setAim(o || {}); return { ...aimv }; }, newGame, legend: B.LEVELS };
newGame();

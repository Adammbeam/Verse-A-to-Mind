// Baseball page: a canvas strike zone, your pitch buttons and one Swing button, around the rules in lib/baseball/engine.js. ?fast=1 plays the pitches 20x faster (tests).
import * as E from '/lib/baseball/engine.js';
const $ = (id) => document.getElementById(id), c = $('c'), g = c.getContext('2d'), W = 320, H = 400;
const FAST = new URLSearchParams(location.search).get('fast') ? 0.25 : 1, KEY = 'a2m.baseball.v1', SND = 'a2m.void.arcade.sound.v1';
let s, flight = null, pause = null, sel = 'fast', muted = true, audio = null, ghost = null;
try { muted = localStorage.getItem(SND) !== '1'; } catch (_) {}
let rec = { w: 0, l: 0, t: 0 }; try { rec = { ...rec, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (_) {}
const beep = (f, d = 0.06) => { if (muted) return; try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); const o = audio.createOscillator(), v = audio.createGain(); o.type = 'square'; o.frequency.value = f; v.gain.value = 0.04; o.connect(v); v.connect(audio.destination); o.start(); o.stop(audio.currentTime + d); } catch (_) {} };
$('sound').onclick = () => { muted = !muted; try { localStorage.setItem(SND, muted ? '0' : '1'); } catch (_) {} paintSound(); beep(660); };
const paintSound = () => { $('sound').textContent = muted ? 'Sound off' : 'Sound on'; $('sound').setAttribute('aria-pressed', String(!muted)); };
// the strike zone: a 5 by 5 target, the middle 3 by 3 is the zone; the plate view is x 40..280, y 80..320
const GX = 40, GY = 80, CELL = 48, cellOf = (x, y) => ({ x: Math.floor((x - GX) / CELL), y: Math.floor((y - GY) / CELL) });
function draw() {
  g.fillStyle = '#0b1020'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#1a1633'; g.fillRect(GX + CELL, GY + CELL, CELL * 3, CELL * 3);
  g.strokeStyle = '#2f2a55'; g.lineWidth = 1; for (let i = 0; i <= 5; i++) { g.beginPath(); g.moveTo(GX + i * CELL, GY); g.lineTo(GX + i * CELL, GY + 5 * CELL); g.moveTo(GX, GY + i * CELL); g.lineTo(GX + 5 * CELL, GY + i * CELL); g.stroke(); }
  g.strokeStyle = '#7aa7ff'; g.lineWidth = 2; g.strokeRect(GX + CELL, GY + CELL, CELL * 3, CELL * 3);
  g.fillStyle = '#e8e6f5'; g.beginPath(); g.moveTo(130, 372); g.lineTo(190, 372); g.lineTo(190, 382); g.lineTo(160, 392); g.lineTo(130, 382); g.closePath(); g.fill();
  const bats = s.batting === 'you';
  g.fillStyle = '#b9b4d8'; g.font = '13px system-ui'; g.textAlign = 'center'; g.fillText(bats ? 'You bat: swing as the ball reaches the plate' : 'You pitch: pick a pitch, then tap where it goes', W / 2, 24);
  if (flight) { const t = Math.min(1, (performance.now() - flight.t0) / (flight.p.ms * FAST)), p = flight.p, gx = GX + (p.x + 0.5) * CELL, gy = GY + (p.y + 0.5) * CELL;
    const curve = p.type === 'curve' ? (1 - t) * -30 : p.type === 'slider' ? (1 - t) * 20 : 0, drop = p.type === 'change' ? Math.sin(t * Math.PI) * -10 : 0;
    const x = W / 2 + (gx - W / 2) * t + curve * (1 - t), y = 60 + (gy - 60) * t * t * (p.type === 'fast' ? 0.9 : 1) + drop; g.fillStyle = '#ffd86b'; g.beginPath(); g.arc(x, y, 3 + 11 * t, 0, 7); g.fill();
    g.strokeStyle = '#4fe3e3'; g.lineWidth = 2; g.beginPath(); g.arc(W / 2, 336, 16, 0, 7); g.stroke(); }
  if (ghost && !flight) { g.fillStyle = ghost.zone ? '#4fe3e3' : '#ff8aa1'; g.globalAlpha = 0.6; g.beginPath(); g.arc(GX + (ghost.x + 0.5) * CELL, GY + (ghost.y + 0.5) * CELL, 12, 0, 7); g.fill(); g.globalAlpha = 1; }
  [[286, 360, 0], [262, 336, 1], [238, 360, 2]].forEach(([x, y, i]) => { g.fillStyle = s.bases[i] ? '#ffd86b' : '#2f2a55'; g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillRect(-7, -7, 14, 14); g.restore(); });
}
function hud() {
  $('inn').textContent = (s.half === 'top' ? 'Top ' : 'Bottom ') + E.ordinal(s.inning); $('outs').textContent = s.outs + ' out'; $('count').textContent = s.balls + '-' + s.strikes;
  $('score').textContent = 'You ' + s.score.you + ' · Verse ' + s.score.verse; $('bases').textContent = 'Runners ' + (s.bases.map((b, i) => (b ? ['1st', '2nd', '3rd'][i] : '')).filter(Boolean).join(', ') || 'none');
  $('rec').textContent = 'Record ' + rec.w + '-' + rec.l + (rec.t ? '-' + rec.t : '');
  const pitching = s.batting === 'verse' && !s.over && !flight && !pause; $('pitchbar').hidden = !pitching; $('swing').hidden = s.batting !== 'you' || !!s.over;
  $('log').replaceChildren(...s.log.slice(-6).reverse().map((t) => { const d = document.createElement('div'); d.textContent = t; return d; }));
}
function say(msg, why) { $('msg').textContent = msg; $('why').textContent = why || ''; }
function after(ms, fn) { clearTimeout(pause); pause = setTimeout(() => { pause = null; fn(); }, ms * FAST); }
function finish(p, swing, why) {
  flight = null; const before = { ...s.score }; E.resolve(s, p, swing); ghost = { x: p.x, y: p.y, zone: E.inZone(p.x, p.y) };
  say(s.last.text, why); beep(s.last.kind === 'homer' ? 880 : s.last.kind === 'whiff' || s.last.kind === 'strikeout' ? 180 : 440);
  if (s.over) return over(); hud(); after(1300, nextPitch);
}
function over() {
  const r = s.over; if (r === 'you') rec.w++; else if (r === 'verse') rec.l++; else rec.t++; try { localStorage.setItem(KEY, JSON.stringify(rec)); } catch (_) {}
  say(r === 'tie' ? 'Called a tie.' : r === 'you' ? 'You win ' + s.score.you + ' to ' + s.score.verse + '!' : 'Verse wins ' + s.score.verse + ' to ' + s.score.you + '.', 'Press New game to play again.'); hud();
}
function nextPitch() {
  if (s.over) return; ghost = null; hud();
  if (s.batting === 'you') { const p = E.verseThrows(s); flight = { p, t0: performance.now(), swung: false, mode: 'bat' }; say('Here it comes…', ''); beep(300, 0.03); setTimeout(() => { if (flight && flight.p === p && !flight.swung) finish(p, null, p.why); }, (p.ms + 170) * FAST); }
  else say('Pick a pitch, then tap the target. Count ' + s.balls + '-' + s.strikes + '.', '');
}
function swing(err) {
  if (!flight || flight.mode !== 'bat' || flight.swung) return; flight.swung = true; const p = flight.p;
  err = err === undefined ? Math.round((performance.now() - flight.t0) / FAST - p.ms) : err; beep(520, 0.04);
  finish(p, { err }, p.why + (Math.abs(err) <= 140 ? ' · you were ' + Math.abs(err) + ' ms ' + (err < 0 ? 'early' : 'late') : ' · ' + Math.abs(err) + ' ms ' + (err < 0 ? 'early' : 'late')));
}
function pitch(o) {
  if (s.over || s.batting !== 'verse' || flight || pause) return null; const p = E.throwPitch(s, o), v = E.verseSwing(s, p); flight = { p, t0: performance.now(), mode: 'pitch' }; hud(); say(E.PITCHES[p.type].name + '…', ''); beep(300, 0.03);
  setTimeout(() => finish(p, v.swing ? { err: v.err } : null, v.why + (p.aimX !== p.x || p.aimY !== p.y ? ' · it missed your target a little' : '')), p.ms * FAST); return p;
}
function start(o = {}) { clearTimeout(pause); pause = null; flight = null; ghost = null; s = E.create({ innings: +(o.innings || $('innings').value), level: o.level || $('level').value, seed: o.seed }); if (o.level) $('level').value = o.level; if (o.innings) $('innings').value = String(o.innings); hud(); say('Play ball! You bat first.', ''); after(700, nextPitch); }
$('pitchbar').replaceChildren(...Object.entries(E.PITCHES).map(([k, v]) => { const b = document.createElement('button'); b.textContent = v.name; b.dataset.pitch = k; b.setAttribute('aria-pressed', String(k === sel)); b.onclick = () => { sel = k; for (const x of $('pitchbar').children) x.setAttribute('aria-pressed', String(x.dataset.pitch === k)); }; return b; }));
c.addEventListener('pointerdown', (e) => { if (s.batting === 'you') return swing(); const r = c.getBoundingClientRect(), cl = { x: Math.floor(((e.clientX - r.left) / r.width * W - GX) / CELL), y: Math.floor(((e.clientY - r.top) / r.height * H - GY) / CELL) }; if (cl.x >= 0 && cl.x < 5 && cl.y >= 0 && cl.y < 5) pitch({ type: sel, x: cl.x, y: cl.y }); });
addEventListener('keydown', (e) => { if (e.code === 'Space' || e.code === 'Enter') { if (document.activeElement && document.activeElement.tagName === 'BUTTON') return; e.preventDefault(); if (s.batting === 'you') swing(); } const n = +e.key; if (s.batting === 'verse' && n >= 1 && n <= 4) $('pitchbar').children[n - 1].click(); });
$('swing').addEventListener('pointerdown', (e) => { e.preventDefault(); swing(); }); $('new').onclick = () => start(); $('level').onchange = $('innings').onchange = () => start();
// agents: window.baseball.state reads the game; swing(errMs) bats (err = your swing time minus the ball's arrival time, ms); pitch({type,x,y}) pitches; take() lets it go; newGame({seed,innings,level})
const view = () => ({ phase: s.over ? 'over' : flight ? 'pitch-in-flight' : s.batting === 'you' ? 'waiting-for-pitch' : 'your-pitch', over: s.over, batting: s.batting, inning: s.inning, half: s.half, outs: s.outs, balls: s.balls, strikes: s.strikes, bases: s.bases.slice(), score: { ...s.score }, innings: s.innings, level: s.level, seed: s.seed,
  incoming: flight && flight.mode === 'bat' ? { type: flight.p.type, x: flight.p.x, y: flight.p.y, ms: flight.p.ms } : null, last: s.last ? { kind: s.last.kind, text: s.last.text, runs: s.last.runs, by: s.last.by } : null, legal: s.over ? [] : s.batting === 'you' ? (flight ? ['swing', 'take'] : []) : (flight || pause ? [] : ['pitch']), stats: { ...s.stats }, pitches: Object.keys(E.PITCHES) });
window.baseball = { get state() { return view(); }, swing, take: () => { if (flight && flight.mode === 'bat' && !flight.swung) { flight.swung = true; finish(flight.p, null, flight.p.why); } }, pitch, newGame: (o) => { start(o || {}); return view(); } };
paintSound(); start();
(function loop() { draw(); requestAnimationFrame(loop); })();

// Verse, the game (Atom named it): one run across many worlds where every stop is a Verse game, played for real but short. Score, lives, the combo meter and
// power stars carry from planet to planet, and what you leave behind in one game falls into the next (the crossover).
// Pacing learned from WarioWare's speed-ups and boss stages, Rhythm Heaven's remixes and Tetris 99's garbage; no code, text or art taken.
// Zones live in lib/verse-game/ (zones-a.js, zones-b.js, finale.js); each one plays the real rules from lib/ (Starfall Stacks, Comet Chase, Bowling, Baseball).
import { sky, world, glowText, heart, star5, debris, rr } from '/lib/verse-game/art.js';
import { rng, seedOf } from '/lib/game-kit.js';

const W = 360, H = 600, TOP = 58, ZH = H - TOP;
// On a wide desktop screen the canvas grows sideways past the 360-wide play area: the world's own scenery fills the sides, with a route panel on the left and a run panel on the right. Phones keep the 360 layout.
let VW = W, OX = 0, MW = W, ZX = 0; // MW: width of the middle play column on desktop, ZX: where the 360-wide game sits inside it
const cv = document.getElementById('c'), g = cv.getContext('2d'), $ = (s) => document.querySelector(s);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const BEST_KEY = 'a2m.void.studio.verse-game.best.v1';
const MODES = { full: 'Full run', endless: 'Endless', daily: 'Daily seed', practice: 'Practice' };
let ZONES = [], FINALE = null;

let run = null, zone = null, hop = null, paused = false, last = performance.now(), clock = 0, snap = null, sound = false, ac = null;
const fx = [], pops = [];
let shakeT = 0;

// ---- bests on this device ----
const bests = () => { try { return JSON.parse(localStorage.getItem(BEST_KEY)) || {}; } catch (_) { return {}; } };
function saveBest(mode, score, zoneId) {
  const b = bests(), key = mode === 'practice' ? 'practice:' + zoneId : mode === 'daily' ? 'daily:' + todaySeed() : mode;
  const was = b[key] || 0; if (score > was) { b[key] = score; try { localStorage.setItem(BEST_KEY, JSON.stringify(b)); } catch (_) { /* full */ } }
  return { best: Math.max(was, score), fresh: score > was };
}
const todaySeed = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };

// ---- sound: small blips, off until asked ----
function beep(f = 440, d = 0.08, type = 'square', v = 0.04) {
  if (!sound) return; try { ac = ac || new AudioContext(); const o = ac.createOscillator(), a = ac.createGain(); o.type = type; o.frequency.value = f; a.gain.value = v; a.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + d); o.connect(a).connect(ac.destination); o.start(); o.stop(ac.currentTime + d); } catch (_) { /* no audio */ }
}

// ---- what a zone can reach: the shared run ----
const api = {
  W, H: ZH, still, beep,
  get t() { return clock; }, get seed() { return run ? run.seed : 1; }, get viewW() { return MW; }, get runScore() { return run ? run.score : 0; }, get runLives() { return run ? run.lives : 0; }, get speed() { return run ? run.speed : 1; }, get lap() { return run ? run.lap : 1; }, get left() { return run ? run.left : 0; },
  rand: () => (run ? run.rand() : Math.random()),
  score(pts, x, y, label) { if (!run) return 0; const v = Math.round(pts * run.mult); run.score += v; run.zonePts += v; if (run.score >= run.nextLife) { run.lives = Math.min(6, run.lives + 1); run.nextLife += 25000; pop(W / 2, 120, '1UP', '#5dff9b'); beep(990, 0.2); }
    if (x != null) pop(x, y + TOP, label || '+' + v, '#fff'); return v; },
  good(n = 0.2) { if (!run) return; run.meter += n; run.idle = 0; while (run.meter >= 1) { run.meter -= 0.7; if (run.mult < 8) { run.mult++; pop(W / 2, TOP + 30, 'Combo ×' + run.mult, '#ffd86b'); beep(660 + run.mult * 60, 0.12); } } },
  star(x, y) { if (!run) return; if (run.stars < 2) { run.stars++; pop(x ?? W / 2, (y ?? 100) + TOP, '★ power star', '#ffd86b'); beep(1200, 0.15, 'triangle'); } else api.score(1000, x, y, '★ +1000'); },
  clear() { if (run && run.phase === 'zone' && !run.ending) end('clear'); },
  fail(why) { if (run && run.phase === 'zone' && !run.ending) end('fail', why); },
  hurt(why) { if (!run || run.ending) return; if (run.lives <= 1) return end('fail', why); run.lives--; run.mult = 1; run.meter = 0; api.say(why || 'Ouch!', '#ff5d73'); api.shake(0.4); beep(140, 0.35, 'sawtooth'); },
  burst(x, y, color, n = 14, sp = 120, size = 3) { const k = still ? Math.ceil(n / 3) : n; for (let i = 0; i < k; i++) { const a = Math.random() * 6.283, v = sp * (0.3 + Math.random()); fx.push({ x, y: y + TOP, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.5, t: 0, color, size }); } },
  penalize(sec) { if (run) run.left = Math.max(1, run.left - sec); },
  shake(n = 0.25) { if (!still) shakeT = Math.max(shakeT, n); },
  say(text, color) { pop(W / 2, TOP + ZH * 0.4, text, color || '#fff', 20); },
};
function pop(x, y, text, color, size = 15) { pops.push({ x, y, text, color, size, t: 0 }); if (pops.length > 12) pops.shift(); }

// ---- the run ----
function startRun(mode, opts = {}) {
  const seed = mode === 'daily' ? todaySeed() : opts.seed ?? ((Math.random() * 4294967296) >>> 0);
  run = { mode, seed, rand: rng(seedOf('verse-game' + seed)), score: 0, lives: 4, mult: 1, meter: 0, idle: 0, stars: 0, nextLife: 25000, lap: 1, speed: 1, index: -1, seq: [], played: {}, carry: null, phase: 'zone', zonePts: 0, ending: null, left: 0, practice: opts.zone || null, history: [] };
  $('#overlay').hidden = true; $('#sub').textContent = MODES[mode]; paused = false; fx.length = 0; pops.length = 0;
  nextZone();
}
function lapOrder() { const ids = ZONES.map((z) => z.id), r = run.rand; for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  if (run.seq.length && ids[0] === run.seq[run.seq.length - 1]) ids.push(ids.shift()); return ids; }
function nextZone() {
  if (!run.seq.length || run.index >= run.seq.length - 1) {
    if (run.mode === 'practice') run.seq.push(run.practice);
    else if (run.mode === 'endless') { if (run.seq.length && run.seq.length % (ZONES.length * 2) === 0 && FINALE && run.seq[run.seq.length - 1] !== 'finale') run.seq.push('finale'); else run.seq.push(...lapOrder()); }
    else if (run.seq.length === 0) { run.seq.push(...lapOrder()); run.seq.push(...lapOrder()); if (FINALE) run.seq.push('finale'); }
    else return finish(true);
  }
  run.index++;
  const id = run.seq[run.index], per = run.mode === 'practice' ? 3 : ZONES.length;
  run.lap = 1 + Math.floor(run.index / per); run.speed = Math.min(2.2, 1 + (run.lap - 1) * (run.mode === 'endless' ? 0.2 : 0.25) + (run.index % per) * 0.03);
  const def = id === 'finale' ? FINALE : ZONES.find((z) => z.id === id);
  const prev = zone; zone = def.make(api); zone.def = def;
  run.left = id === 'finale' ? 70 : Math.round(Math.max(18, 34 - (run.speed - 1) * 16) * (def.time || 1)); run.total = run.left; run.zonePts = 0; run.ending = null;
  const carry = run.carry; zone.start(carry || { debris: 0, kind: null, from: null });
  if (prev) { run.phase = 'hop'; hop = { t: 0, dur: still ? 0.9 : 1.7, from: prev.def, to: def, carry, text: carry && carry.debris ? (zone.crossText ? zone.crossText(carry) : '') : '', speedUp: run.index % per === 0 && run.lap > 1 }; beep(330, 0.3, 'sawtooth', 0.03); }
  else run.phase = 'zone';
}
function end(how, why) {
  run.ending = { how, t: 0, why };
  const id = zone.def.id, rec = run.played[id] || (run.played[id] = { name: zone.def.name, game: zone.def.game, pts: 0, plays: 0, clears: 0 });
  rec.plays++; rec.pts += run.zonePts;
  if (how === 'clear') { rec.clears++; const bonus = api.score(Math.round(run.left) * 50); api.say('Clear! +' + bonus, '#5dff9b'); api.good(0.35); beep(880, 0.25, 'triangle'); }
  else if (how === 'fail') { run.lives--; run.mult = 1; run.meter = 0; api.say(why || 'Ouch!', '#ff5d73'); api.shake(0.4); beep(140, 0.35, 'sawtooth'); }
  else { api.say('Time!', '#7aa7ff'); run.meter *= 0.6; }
  run.history.push({ zone: id, how, pts: run.zonePts });
  const res = zone.result ? zone.result() : { debris: 0, kind: null }; run.carry = { ...res, debris: Math.max(2, Math.min(8, res.debris | 0)), from: id };
}
function finish(won) {
  const zid = run.practice; const b = saveBest(run.mode, run.score, zid); run.phase = 'over'; run.won = won;
  const liked = Object.entries(run.played).filter(([id]) => id !== 'finale').sort((a, b2) => (b2[1].pts / b2[1].plays + b2[1].clears * 500) - (a[1].pts / a[1].plays + a[1].clears * 500)).slice(0, 3);
  const o = $('#overlay'); o.hidden = false;
  o.querySelector('h2').textContent = (won ? 'Run complete · ' : 'Game over · ') + run.score.toLocaleString();
  $('#zones').hidden = true;
  $('#full').innerHTML = '';
  const p = document.createElement('p'); p.textContent = (b.fresh ? 'New best' : 'Best ' + b.best.toLocaleString()) + ' · ' + MODES[run.mode]; $('#full').append(p);
  if (liked.length) { const row = document.createElement('div'); row.className = 'row'; for (const [, r] of liked) { const a = document.createElement('a'); a.href = r.game; a.textContent = 'Play the full ' + r.name; row.append(a); } $('#full').append(row); }
}

// ---- input: one set of controls for every planet ----
const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', KeyX: 'up', ArrowDown: 'down', KeyS: 'down', Space: 'act', Enter: 'act', KeyZ: 'ccw', KeyC: 'alt', ShiftLeft: 'alt', ShiftRight: 'alt', KeyE: 'star', KeyQ: 'star' };
function press(k) {
  if (!run || run.phase !== 'zone' || paused || run.ending) return;
  if (k === 'star') { if (run.stars > 0 && zone.usePower && zone.usePower()) { run.stars--; api.say('★ Power star!', '#ffd86b'); api.burst(W / 2, ZH / 2, '#ffd86b', 30, 220); beep(1400, 0.3, 'triangle'); } return; }
  zone.press && zone.press(k);
}
function release(k) { if (run && zone && zone.release) zone.release(k); }
addEventListener('keydown', (e) => {
  if (zone && zone.type && run && run.phase === 'zone' && !paused && !run.ending && e.code !== 'Escape' && !e.ctrlKey && !e.metaKey) { if (e.key === '*') press('star'); else if (zone.type(e.key)) e.preventDefault(); return; } // a typing planet takes the keys
  if (e.code === 'KeyP' || e.code === 'Escape') { togglePause(); return; }
  const k = KEYS[e.code]; if (!k) return; e.preventDefault(); if (!e.repeat) press(k);
});
addEventListener('keyup', (e) => { const k = KEYS[e.code]; if (k) release(k); });
for (const b of document.querySelectorAll('#pad button')) {
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); press(b.dataset.k); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => release(b.dataset.k));
}
let ptr = null;
const fitOf = (z) => (z && MW > W && z.fit ? z.fit() : null);
const local = (e) => { const r = cv.getBoundingClientRect(); let x = ((e.clientX - r.left) / r.width) * VW - OX - (zone && zone.wide && zone.wide() ? 0 : ZX), y = ((e.clientY - r.top) / r.height) * H - TOP; const f = fitOf(zone); if (f) { x = (x - f.ox) / f.sx; y = (y - f.oy) / f.sy; } return [x, y]; };
cv.addEventListener('pointerdown', (e) => { e.preventDefault(); const [x, y] = local(e); ptr = { x, y, t: performance.now(), moved: false }; if (run && run.phase === 'zone' && !run.ending && !paused && zone.pointer) zone.pointer('down', x, y); });
cv.addEventListener('pointermove', (e) => { if (!ptr) return; const [x, y] = local(e); if (Math.hypot(x - ptr.x, y - ptr.y) > 10) ptr.moved = true; if (run && run.phase === 'zone' && !paused && zone.pointer) zone.pointer('move', x, y); });
cv.addEventListener('pointerup', (e) => {
  if (!ptr) return; const [x, y] = local(e), dx = x - ptr.x, dy = y - ptr.y, dt = performance.now() - ptr.t; const p = ptr; ptr = null;
  if (!run || run.phase !== 'zone' || paused || run.ending) return;
  if (zone.pointer && zone.pointer('up', x, y, { dx, dy, dt, moved: p.moved })) return;
  if (!p.moved && dt < 400) return press('act');
  if (Math.hypot(dx, dy) > 24) { const k = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up'; press(k); setTimeout(() => release(k), 60); }
});
function togglePause() { if (!run || run.phase === 'over') return; paused = !paused; $('#pause').textContent = paused ? 'Resume' : 'Pause'; }
$('#pause').addEventListener('click', togglePause);
addEventListener('blur', () => { if (run && run.phase !== 'over' && !paused) togglePause(); });
$('#sound').addEventListener('click', () => { sound = !sound; $('#sound').textContent = sound ? 'Sound on' : 'Sound off'; beep(660, 0.1); });
$('#modes').addEventListener('click', (e) => {
  const m = e.target.dataset && e.target.dataset.mode; if (!m) return;
  if (m !== 'practice') return startRun(m);
  const z = $('#zones'); z.innerHTML = ''; z.hidden = false;
  for (const d of ZONES) { const b = document.createElement('button'); b.textContent = d.name; b.onclick = () => startRun('practice', { zone: d.id }); z.append(b); }
});

// ---- drawing ----
let goalPill = null;
// a long goal that would run into the world name sits on its own small pill at the top of the play area
function pill() { if (!goalPill || !run || run.phase === 'hop') return; g.font = '700 11px system-ui, sans-serif'; const w = g.measureText(goalPill).width + 18; rr(g, MW / 2 - w / 2, TOP + 5, w, 19, 9); g.fillStyle = 'rgba(8,6,24,.78)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 1; g.stroke(); glowText(g, goalPill, MW / 2, TOP + 15, 11, '#f2eeff', 'center', 'transparent'); }
function hud() {
  const gr = g.createLinearGradient(0, 0, 0, TOP); gr.addColorStop(0, 'rgba(10,8,30,.95)'); gr.addColorStop(1, 'rgba(10,8,30,.6)'); g.fillStyle = gr; g.fillRect(0, 0, MW, TOP);
  glowText(g, run.score.toLocaleString(), 10, 15, 16, '#fff', 'left', '#7aa7ff');
  for (let i = 0; i < run.lives; i++) heart(g, 14 + i * 16, 36, 7);
  for (let i = 0; i < 2; i++) star5(g, MW - 18 - i * 20, 15, 8, i < run.stars ? '#ffd86b' : 'rgba(255,255,255,.15)', clock * (i < run.stars ? 1 : 0));
  const mx = 130 + (MW - W) / 2, mw = 120; rr(g, mx, 8, mw, 10, 5); g.fillStyle = 'rgba(255,255,255,.1)'; g.fill(); rr(g, mx, 8, Math.max(6, mw * Math.min(1, run.meter)), 10, 5); const mg = g.createLinearGradient(mx, 0, mx + mw, 0); mg.addColorStop(0, '#ff7ad9'); mg.addColorStop(1, '#ffd86b'); g.fillStyle = mg; g.fill();
  glowText(g, '×' + run.mult, mx + mw + 14, 13, 14, '#ffd86b');
  const d = zone.def, nm = d.name + (run.lap > 1 ? ' · lap ' + run.lap : ''), gl = zone.goal ? zone.goal() : '';
  g.font = '700 12px system-ui, sans-serif'; const nw = g.measureText(nm).width; g.font = '700 11px system-ui, sans-serif'; const gw = gl ? g.measureText(gl).width : 0;
  if (!gl || nw / 2 + gw + 12 <= MW / 2 - 64) { glowText(g, nm, mx + mw / 2, 33, 12, d.color); if (gl) glowText(g, gl, MW - 10, 36, 11, '#d9d3f7', 'right', 'transparent'); goalPill = null; }
  else { glowText(g, nm, MW / 2, 33, 12, d.color); goalPill = gl; }
  const f = Math.max(0, run.left / run.total); g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(0, TOP - 5, MW, 4); g.fillStyle = f < 0.25 ? '#ff5d73' : d.color; g.fillRect(0, TOP - 5, MW * f, 4);
}
function drawZone(z) { g.save(); g.translate(0, TOP); const f = fitOf(z); if (f) { g.translate(f.ox, f.oy); g.scale(f.sx, f.sy); } g.beginPath(); if (z.wide && z.wide()) g.rect(0, 0, MW, ZH); else g.rect(0, 0, W, ZH); g.clip(); z.draw(g); g.restore(); }
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; if (!paused) clock += dt;
  const sx = shakeT > 0 ? (Math.random() - 0.5) * 8 * shakeT : 0, sy = shakeT > 0 ? (Math.random() - 0.5) * 8 * shakeT : 0; shakeT = Math.max(0, shakeT - dt);
  g.setTransform(cv.width / VW, 0, 0, cv.height / H, 0, 0); g.translate(sx, sy);
  if (OX > 0) sides(true);
  g.translate(OX, 0);
  if (!run) { sky(g, MW, H, clock, 265, 0, still); const per = Math.ceil(ZONES.length / Math.ceil(ZONES.length / 6)); ZONES.forEach((z, i) => { const row = Math.floor(i / per), n = Math.min(per, ZONES.length - row * per); z.icon && z.icon(g, MW / 2 + ((i % per) - (n - 1) / 2) * 54, H * 0.8 + row * 48, clock); }); }
  else if (run.phase === 'hop') {
    hop.t += paused ? 0 : dt; const k = Math.min(1, hop.t / hop.dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    world(g, MW, H, clock, hop.to.id, hop.to.hue, still ? 0 : Math.sin(k * Math.PI), still);
    g.save(); g.translate(ZX, 0);
    if (snap) { g.save(); g.globalAlpha = 1 - e; const s = 1 - e * 0.8; g.translate(W / 2 - e * 120, TOP + ZH / 2 - e * 160); g.scale(s, s); g.drawImage(snap, -W / 2, -ZH / 2, W, ZH); g.restore(); }
    g.save(); g.globalAlpha = e; const s2 = 0.2 + e * 0.8; g.translate(W / 2 + (1 - e) * 120, TOP + ZH / 2 + (1 - e) * 160); g.scale(s2, s2); g.translate(-W / 2, -ZH / 2); g.beginPath(); g.rect(0, 0, W, ZH); g.clip(); zone.draw(g); g.restore();
    if (hop.carry && hop.carry.debris) for (let i = 0; i < hop.carry.debris; i++) { const a = (i / hop.carry.debris) * 6.283 + clock, px = W / 2 + Math.cos(a) * 90 * (1 - e) + (i - hop.carry.debris / 2) * 30 * e, py = TOP + 40 + (ZH * 0.45) * e + Math.sin(a) * 50 * (1 - e); debris(g, hop.carry.kind, px, py, 22, clock, i); }
    glowText(g, hop.speedUp ? 'Speed up!' : hop.to.name, W / 2, H * 0.2, 30, '#fff', 'center', hop.to.color);
    if (hop.text) { const parts = hop.text.split(/:\s|,\s/); const lines = parts.length > 1 ? [parts[0], parts.slice(1).join(', ')] : [hop.text]; lines.forEach((l, i) => glowText(g, l, W / 2, H * 0.27 + i * 20, 14, '#ffd86b', 'center', '#ff7ad9')); }
    g.restore();
    hud(); if (k >= 1) { run.phase = 'zone'; hop = null; }
  } else {
    if (run.phase === 'zone' && !paused) {
      if (run.ending) { run.ending.t += dt; zone.update(dt * 0.25); if (run.ending.t > 1.1) { if (run.lives <= 0) finish(false); else { snapZone(); nextZone(); } } }
      else { run.left -= dt; run.idle += dt; if (run.idle > 2) run.meter = Math.max(0, run.meter - dt * 0.12); if (run.meter <= 0 && run.mult > 1 && run.idle > 6) { run.mult--; run.meter = 0.5; run.idle = 2; }
        zone.update(dt); if (run.left <= 0 && !run.ending) end('time'); }
    }
    world(g, MW, H, clock, zone.def.id, zone.def.hue, 0, still); g.save(); g.translate(zone.wide && zone.wide() ? 0 : ZX, 0); drawZone(zone); g.restore(); hud();
    if (paused) { g.fillStyle = 'rgba(5,4,12,.6)'; g.fillRect(0, 0, MW, H); glowText(g, 'Paused', MW / 2, H / 2, 32); }
  }
  pill();
  g.translate(ZX, 0); const fp = run && run.phase !== 'hop' ? fitOf(zone) : null; if (fp) { g.translate(fp.ox - ZX, fp.oy); g.scale(fp.sx, fp.sy); }
  for (let i = fx.length - 1; i >= 0; i--) { const p = fx[i]; if (!paused) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 160 * dt; } if (p.t > p.life) { fx.splice(i, 1); continue; } g.globalAlpha = 1 - p.t / p.life; g.fillStyle = p.color; g.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size); }
  g.globalAlpha = 1;
  for (let i = pops.length - 1; i >= 0; i--) { const p = pops[i]; if (!paused) p.t += dt; if (p.t > 1.2) { pops.splice(i, 1); continue; } g.globalAlpha = Math.min(1, 2.4 - p.t * 2); glowText(g, p.text, p.x, p.y - p.t * 30, p.size, p.color); g.globalAlpha = 1; }
  if (fp) { g.scale(1 / fp.sx, 1 / fp.sy); g.translate(-(fp.ox - ZX), -fp.oy); }
  g.translate(-ZX, 0);
  g.translate(-OX, 0); if (OX > 0) sides(false);
  requestAnimationFrame(frame);
}
// side panels on wide screens: the route (every world, the ones already played ticked, the current one lit) and the run so far
function sides(back) {
  const id = zone && run ? zone.def.id : 'menu', hue = zone && run ? zone.def.hue : 265;
  if (back) { world(g, VW, H, clock, id === 'menu' ? 'comet' : id, hue, 0, still); const fade = g.createLinearGradient(0, 0, VW, 0); fade.addColorStop(0, 'rgba(5,4,12,.55)'); fade.addColorStop(Math.max(0.01, (OX - 4) / VW), 'rgba(5,4,12,.25)'); fade.addColorStop(0.5, 'rgba(5,4,12,0)'); fade.addColorStop(Math.min(0.99, (VW - OX + 4) / VW), 'rgba(5,4,12,.25)'); fade.addColorStop(1, 'rgba(5,4,12,.55)'); g.fillStyle = fade; g.fillRect(0, 0, VW, H); return; }
  for (const x0 of [0, OX + MW]) { g.save(); g.beginPath(); g.rect(x0, 0, OX, H); g.clip();
    const cx = x0 + OX / 2, wide = OX > 150, pw = Math.min(OX - 20, 250);
    if (OX < 64) { g.restore(); continue; }
    rr(g, cx - pw / 2, 70, pw, H - 130, 16); g.fillStyle = 'rgba(10,8,30,.72)'; g.fill(); g.strokeStyle = 'rgba(165,139,255,.45)'; g.lineWidth = 1.5; g.stroke();
    if (x0 === 0) { glowText(g, 'Route', cx, 96, 15, '#fff', 'center', '#7aa7ff');
      const ids = ZONES.map((z) => z.id), cur = run && zone ? zone.def.id : null, lapIds = run ? run.seq.slice(run.lap > 1 && run.mode !== 'practice' ? (run.lap - 1) * ids.length : 0) : [];
      const cols = wide ? 2 : 1, per = Math.ceil(ids.length / cols), rh = Math.min(30, (H - 190) / per);
      ids.forEach((zid, i) => { const z = ZONES[i], col = Math.floor(i / per), row = i % per, x = cx - pw / 2 + 10 + col * (pw / cols), y = 122 + row * rh;
        const played = run && run.history.some((h) => h.zone === zid), isCur = zid === cur;
        if (isCur) { rr(g, x - 4, y - rh / 2 + 1, pw / cols - 8, rh - 2, 7); g.fillStyle = 'rgba(255,216,107,.18)'; g.fill(); }
        if (z.icon) { g.save(); g.translate(x + 11, y); g.scale(0.5, 0.5); z.icon(g, 0, 0, clock); g.restore(); } if (wide || OX > 110) { g.font = (isCur ? '700 ' : '500 ') + '11px system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = isCur ? '#ffd86b' : played ? '#9d97c4' : '#e6e1ff'; const label = z.name.replace(/^Verse /, ''); g.fillText(label, x + 27, y, pw / cols - 48); }
        if (played && !isCur) { g.fillStyle = '#5dff9b'; g.font = '700 11px system-ui'; g.textAlign = 'right'; g.fillText('✓', x + pw / cols - 7, y); } });
    } else { glowText(g, 'This run', cx, 96, 15, '#fff', 'center', '#7aa7ff');
      const rows = run ? [['Score', run.score.toLocaleString()], ['Hearts', '♥ '.repeat(Math.max(0, run.lives)).trim() || '–'], ['Combo', '×' + run.mult], ['Power stars', '★'.repeat(run.stars) || '–'], ['Lap', String(run.lap)], ['World', run.practice ? 'Practice' : zone && zone.def.id === 'finale' ? 'Finale' : Math.min(ZONES.length, (run.index % ZONES.length) + 1) + ' of ' + ZONES.length]] : [['Worlds', String(ZONES.length)], ['Modes', 'Full · Endless'], ['', 'Daily · Practice']];
      rows.forEach(([k, v], i) => { const y = 128 + i * 30; glowText(g, k, cx - pw / 2 + 14, y, 12, '#b9b3d9', 'left', 'transparent'); glowText(g, v, cx + pw / 2 - 14, y, 14, k === 'Hearts' ? '#ff5d73' : '#fff', 'right', 'transparent'); });
      const cy = 128 + rows.length * 30 + 10; glowText(g, 'Brought in', cx, cy, 12, '#b9b3d9');
      const c = run && run.carry; if (c && c.debris) { for (let i = 0; i < c.debris; i++) debris(g, c.kind, cx + (i - (c.debris - 1) / 2) * Math.min(26, (pw - 30) / c.debris), cy + 34, 20, clock, i); } else glowText(g, run ? 'nothing yet' : 'play to begin', cx, cy + 30, 12, '#8d88b0');
      if (run && run.history.length) { const hy = cy + 70; glowText(g, 'Last stops', cx, hy, 12, '#b9b3d9'); run.history.slice(-4).reverse().forEach((h, i) => { const z = ZONES.find((q) => q.id === h.zone); glowText(g, (z ? z.name : 'Supernova Medley') + ' · ' + (h.how === 'clear' ? 'cleared' : h.how === 'fail' ? 'lost' : 'time') + ' +' + h.pts, cx, hy + 22 + i * 20, 11, h.how === 'clear' ? '#5dff9b' : '#d9d3f7'); }); } }
    g.restore(); }
  g.strokeStyle = 'rgba(165,139,255,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(OX - 1, 0); g.lineTo(OX - 1, H); g.moveTo(OX + MW + 1, 0); g.lineTo(OX + MW + 1, H); g.stroke();
}
function snapZone() { snap = snap || document.createElement('canvas'); snap.width = W; snap.height = ZH; const q = snap.getContext('2d'); q.fillStyle = '#05040c'; q.fillRect(0, 0, W, ZH); q.translate(0, -TOP); world(q, W, H, clock, zone.def.id, zone.def.hue, 0, true); q.translate(0, TOP); zone.draw(q); }
function fit() {
  const st = $('#stage').getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  VW = innerWidth >= 900 ? Math.max(W, Math.min(Math.round(H * st.width / Math.max(1, st.height)), Math.round(W * 2.6))) : W; MW = VW > W ? Math.max(W, Math.min(VW - 300, 640)) : W; OX = Math.round((VW - MW) / 2); ZX = Math.round((MW - W) / 2);
  const k = Math.min(st.width / VW, st.height / H);
  cv.style.width = Math.floor(VW * k) + 'px'; cv.style.height = Math.floor(H * k) + 'px'; cv.width = Math.round(VW * k * dpr); cv.height = Math.round(H * k * dpr);
}
addEventListener('resize', fit); fit();

// ---- zones: each file adds its planets; one that is missing just is not on the route ----
for (const f of ['/lib/verse-game/zones-a.js', '/lib/verse-game/zones-b.js', '/lib/verse-game/zones-c.js', '/lib/verse-game/zones-d.js', '/lib/verse-game/zones-e.js', '/lib/verse-game/zones-f.js', '/lib/verse-game/zones-g.js', '/lib/verse-game/zones-h.js', '/lib/verse-game/zones-i.js', '/lib/verse-game/zones-j.js', '/lib/verse-game/finale.js']) { try { const m = await import(f); if (m.ZONES) ZONES.push(...m.ZONES); if (m.FINALE) FINALE = m.FINALE; } catch (err) { console.warn('verse game: ' + f + ' not loaded', err); } }
requestAnimationFrame(frame);

// for agents and tests: the whole run, and the same presses a player makes
window.verseGame = {
  get state() { return run ? { mode: run.mode, phase: run.phase, zone: zone && zone.def.id, zoneName: zone && zone.def.name, index: run.index, lap: run.lap, speed: +run.speed.toFixed(2), score: run.score, lives: run.lives, mult: run.mult, meter: +run.meter.toFixed(2), stars: run.stars, left: +run.left.toFixed(1), carry: run.carry, seq: run.seq.slice(), history: run.history.slice(), crossText: hop ? hop.text : null, ending: run.ending && run.ending.how, won: run.won ?? null, zoneState: zone && zone.state ? zone.state() : null } : { phase: 'menu', zones: ZONES.map((z) => z.id), finale: !!FINALE }; },
  zones: () => ZONES.map((z) => ({ id: z.id, name: z.name, game: z.game })),
  start: (mode = 'full', opts) => startRun(mode, opts), press, release,
  skip: () => { if (run && run.phase === 'zone' && !run.ending) end('time'); },
  zone: () => zone,
};

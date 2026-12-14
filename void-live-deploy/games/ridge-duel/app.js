// Ridge Duel: drawing and play. Rules live in /lib/ridge-duel/rules.js.
import * as R from '/lib/ridge-duel/rules.js';
const $ = (id) => document.getElementById(id), cv = $('c'), g = cv.getContext('2d'), ov = $('overlay');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { console.debug('ridge storage read', e && e.message); return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { console.debug('ridge storage write', e && e.message); } } };
let level = Math.min(3, Math.max(1, +store.get('a2m.ridge-duel.level') || 1)), s = null, W = 800, H = 480, scale = 1, ox = 0, oy = 0, soundOn = false, audio = null, started = false, seenEv = 0, aiAt = 0, last = performance.now();
const parts = [], booms = [], clouds = Array.from({ length: 6 }, (_, i) => ({ x: i / 6 + 0.05, y: 0.08 + (i % 3) * 0.07, s: 0.7 + (i % 3) * 0.3, v: 0.004 + (i % 3) * 0.003 }));
const birds = Array.from({ length: 5 }, (_, i) => ({ x: i * 0.2, y: 0.12 + (i % 3) * 0.05, v: 0.02 + (i % 2) * 0.01, p: i }));
const beep = (f, d = 0.08, type = 'triangle') => { if (!soundOn) return; try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); const o = audio.createOscillator(), v = audio.createGain(); o.type = type; o.frequency.value = f; v.gain.value = 0.05; o.connect(v).connect(audio.destination); o.start(); o.stop(audio.currentTime + d); } catch (e) { console.debug('ridge sound', e && e.message); } };
function panel(title, text, buttons) { ov.hidden = false; ov.replaceChildren(); const h = document.createElement('h2'), p = document.createElement('p'), row = document.createElement('div'); h.textContent = title; p.textContent = text; row.className = 'row'; for (const [label, fn] of buttons) { const b = document.createElement('button'); b.textContent = label; b.onclick = fn; row.append(b); } ov.append(h, p, row); }
function fit() { const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); W = Math.max(240, r.width); H = Math.max(200, r.height); cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); scale = Math.min(W / R.W, H / R.H); ox = (W - R.W * scale) / 2; oy = H - R.H * scale; }
function newBattle() { s = R.createGame((Math.random() * 4294967296) >>> 0, level); seenEv = 0; started = true; ov.hidden = true; parts.length = 0; booms.length = 0; $('msg').textContent = 'Your turn. Set angle and power, then Fire.'; hud(); }
function intro() { started = false; panel('Ridge Duel', 'You and Verse each have a cannon on the ridge. Set the angle and power, watch the wind, and hit the other cannon. Each hit dents its hull; craters change the ground. First to knock the other out wins the round.', [['Start', newBattle]]); }
const ang = () => +$('ang').value, pow = () => +$('pow').value;
function fireNow() { if (!s || !started || s.phase !== 'aim' || s.turn !== 0) return; R.fire(s, ang(), pow()); events(); }
function hud() { if (!s) return; $('you').textContent = 'You ' + s.tanks[0].hp; $('cpu').textContent = 'Verse ' + s.tanks[1].hp; $('wins').textContent = 'Wins ' + s.wins[0] + ' - ' + s.wins[1]; $('wind').textContent = 'Wind ' + (s.wind === 0 ? 'calm' : (s.wind > 0 ? '→ ' : '← ') + Math.abs(s.wind)); $('sub').textContent = 'Round ' + s.round + ' · Level ' + level; $('level').textContent = 'Level ' + level; const mine = s.phase === 'aim' && s.turn === 0; $('fire').disabled = !mine; $('ang').disabled = !mine; $('pow').disabled = !mine; }
function boom(x, y, big) { booms.push({ x, y, t: 0, big }); const n = reduce ? 6 : big ? 40 : 24; for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = 40 + Math.random() * 220; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, life: 0.6 + Math.random() * 0.6, col: ['#ffd36b', '#ff8a3d', '#ff4d3d', '#6b4a3a', '#fff1c0'][i % 5], r: 2 + Math.random() * 4, smoke: i % 3 === 0 }); } }
function events() {
  for (const e of s.events) { if (e.n <= seenEv) continue; seenEv = e.n;
    if (e.type === 'fire') beep(e.by ? 180 : 220, 0.12, 'sawtooth');
    else if (e.type === 'boom') { boom(e.x, e.y, !!e.hit); beep(70, 0.3, 'square'); if (e.hit) $('msg').textContent = (e.hit.i === 0 ? 'You were hit' : 'Direct hit on Verse') + ' for ' + e.hit.dmg + '.'; else $('msg').textContent = 'Miss.'; }
    else if (e.type === 'miss') $('msg').textContent = 'The shot flew off the field.';
    else if (e.type === 'turn') { if (s.phase === 'aim') $('msg').textContent = s.turn === 0 ? 'Your turn.' : 'Verse is aiming...'; if (s.turn === 1 && s.phase === 'aim') aiAt = performance.now() + 900; }
    else if (e.type === 'roundover') { const won = e.winner === 0; panel(won ? 'You won the round!' : 'Verse won the round', 'Rounds won: you ' + s.wins[0] + ', Verse ' + s.wins[1] + '.', [['Next round', () => { R.nextRound(s); ov.hidden = true; started = true; if (s.turn === 1) aiAt = performance.now() + 900; hud(); }], ['New battle', newBattle]]); beep(won ? 880 : 200, 0.3); } }
  hud();
}
// ---------- drawing
const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
function sky(t) {
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#2b1d52'); gr.addColorStop(0.45, '#8d3f6e'); gr.addColorStop(0.75, '#f08a4b'); gr.addColorStop(1, '#ffd08a'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const sx = W * 0.66, sy = H * 0.5, sr = Math.min(W, H) * 0.11; const sg = g.createRadialGradient(sx, sy, sr * 0.2, sx, sy, sr * 2.2); sg.addColorStop(0, '#fff4c8'); sg.addColorStop(0.35, '#ffd27a'); sg.addColorStop(1, '#ffd27a00'); g.fillStyle = sg; g.beginPath(); g.arc(sx, sy, sr * 2.2, 0, 6.283); g.fill(); g.fillStyle = '#fff1bf'; g.beginPath(); g.arc(sx, sy, sr, 0, 6.283); g.fill();
  for (const c of clouds) { const x = ((c.x + t * c.v) % 1.2 - 0.1) * W, y = c.y * H; g.fillStyle = '#ffd9c055'; for (const [dx, dy, r] of [[0, 0, 26], [24, -8, 20], [-24, -4, 18], [44, 2, 16]]) { g.beginPath(); g.arc(x + dx * c.s, y + dy * c.s, r * c.s * Math.min(1.4, W / 700), 0, 6.283); g.fill(); } }
  if (!reduce) for (const b of birds) { const x = ((b.x + t * b.v) % 1.1 - 0.05) * W, y = b.y * H + Math.sin(t * 2 + b.p) * 4, f = Math.sin(t * 9 + b.p) * 5; g.strokeStyle = '#2a1a30cc'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x - 8, y + f * 0.3); g.quadraticCurveTo(x - 4, y - 4 - f, x, y); g.quadraticCurveTo(x + 4, y - 4 - f, x + 8, y + f * 0.3); g.stroke(); }
}
function hillsFar() { // two parallax ridges behind the battlefield
  for (const [col, base, amp, f, ph] of [['#6e3a63', 0.62, 40, 2.2, 1], ['#4d2c55', 0.7, 30, 3.4, 3]]) { g.fillStyle = col; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 8) g.lineTo(x, H * base + Math.sin(x / W * 6.283 * f + ph) * amp * (H / 600) + Math.sin(x / W * 20 + ph) * 8); g.lineTo(W, H); g.closePath(); g.fill(); }
}
function terrain() {
  // the ground runs on past both edges of the field, so wide screens have no bare side strips
  g.beginPath(); g.moveTo(0, H + 2); g.lineTo(0, oy + s.terrain[0] * scale); if (ox > 0) g.lineTo(ox, oy + s.terrain[0] * scale); for (let x = 0; x <= R.W; x += 3) g.lineTo(ox + x * scale, oy + s.terrain[x] * scale); if (ox > 0) g.lineTo(W, oy + s.terrain[R.W] * scale); g.lineTo(W, H + 2); g.closePath();
  const top = oy + 250 * scale, gr = g.createLinearGradient(0, top, 0, oy + R.H * scale); gr.addColorStop(0, '#7a5230'); gr.addColorStop(0.25, '#5b3a22'); gr.addColorStop(1, '#2c1a10'); g.fillStyle = gr; g.fill();
  // grass cap and rim light
  g.beginPath(); g.moveTo(0, oy + s.terrain[0] * scale); for (let x = 0; x <= R.W; x += 3) g.lineTo(ox + x * scale, oy + s.terrain[x] * scale); g.lineTo(W, oy + s.terrain[R.W] * scale); g.strokeStyle = '#6cc35a'; g.lineWidth = Math.max(3, 7 * scale); g.stroke();
  g.beginPath(); g.moveTo(0, oy + s.terrain[0] * scale + 4 * scale); for (let x = 0; x <= R.W; x += 3) g.lineTo(ox + x * scale, oy + s.terrain[x] * scale + 4 * scale); g.lineTo(W, oy + s.terrain[R.W] * scale + 4 * scale); g.strokeStyle = '#3f8a3a'; g.lineWidth = Math.max(2, 5 * scale); g.stroke();
  // rocks and grass tufts
  for (let x = 20; x < R.W; x += 37) { const y = oy + s.terrain[x] * scale; g.fillStyle = '#00000030'; g.beginPath(); g.ellipse(ox + x * scale, y + 26 * scale, 9 * scale, 5 * scale, 0, 0, 6.283); g.fill(); if (x % 74 === 20) { g.strokeStyle = '#8fe07a'; g.lineWidth = 1.4; for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(ox + x * scale, y); g.lineTo(ox + (x + k * 3) * scale, y - (8 + Math.abs(k)) * scale); g.stroke(); } } }
  // strata lines
  g.strokeStyle = '#00000022'; g.lineWidth = 1.5; for (let k = 1; k <= 4; k++) { g.beginPath(); for (let x = 0; x <= R.W; x += 6) { const y = oy + (s.terrain[x] + k * 34) * scale; if (x === 0) g.moveTo(ox, y); else g.lineTo(ox + x * scale, y); } g.stroke(); }
}
function cannon(k, i, t) {
  const x = ox + k.x * scale, y = oy + k.y * scale, u = Math.max(0.6, scale * 1.15), col = i ? '#b8323a' : '#2f6fd0', col2 = i ? '#e0595a' : '#5b9bf0', face = i ? -1 : 1;
  g.save(); g.translate(x, y);
  g.fillStyle = '#0005'; g.beginPath(); g.ellipse(0, 2 * u, 34 * u, 7 * u, 0, 0, 6.283); g.fill();
  // treads
  g.fillStyle = '#2b2b33'; rr(-32 * u, -12 * u, 64 * u, 14 * u, 7 * u); g.fill(); g.fillStyle = '#4a4a56'; for (let w = -26; w <= 26; w += 10) { g.beginPath(); g.arc(w * u, -5 * u, 4 * u, 0, 6.283); g.fill(); }
  // hull
  const hg = g.createLinearGradient(0, -30 * u, 0, -10 * u); hg.addColorStop(0, col2); hg.addColorStop(1, col); g.fillStyle = hg; rr(-28 * u, -28 * u, 56 * u, 18 * u, 6 * u); g.fill(); g.strokeStyle = '#0006'; g.lineWidth = 1.2; g.stroke();
  // turret and barrel
  g.fillStyle = col; g.beginPath(); g.arc(0, -28 * u, 13 * u, Math.PI, 0); g.fill();
  const a = (i === 0 && s.phase === 'aim' && s.turn === 0 && started ? ang() : k.angle) * Math.PI / 180; g.save(); g.translate(0, -30 * u); g.rotate(-a); const bg = g.createLinearGradient(0, -5 * u, 0, 5 * u); bg.addColorStop(0, '#9aa3b5'); bg.addColorStop(0.5, '#5a6272'); bg.addColorStop(1, '#2f3440'); g.fillStyle = bg; rr(0, -4.5 * u, 36 * u, 9 * u, 3 * u); g.fill(); g.fillStyle = '#1d212a'; rr(32 * u, -5.5 * u, 6 * u, 11 * u, 2 * u); g.fill(); g.restore();
  // face
  g.fillStyle = '#fff'; g.beginPath(); g.arc(-4 * u, -32 * u, 3.2 * u, 0, 6.283); g.fill(); g.beginPath(); g.arc(5 * u, -32 * u, 3.2 * u, 0, 6.283); g.fill(); g.fillStyle = '#1a1a22'; const look = i ? -1 : 1; g.beginPath(); g.arc(-4 * u + look * 1.2 * u, -32 * u, 1.6 * u, 0, 6.283); g.fill(); g.beginPath(); g.arc(5 * u + look * 1.2 * u, -32 * u, 1.6 * u, 0, 6.283); g.fill();
  // flag
  g.strokeStyle = '#ddd'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-face * 22 * u, -28 * u); g.lineTo(-face * 22 * u, -52 * u); g.stroke(); g.fillStyle = col2; g.beginPath(); const fx = -face * 22 * u, fy = -52 * u, wave = Math.sin(t * 5 + i) * 2 * u; g.moveTo(fx, fy); g.quadraticCurveTo(fx - face * 9 * u, fy + 3 * u + wave, fx - face * 18 * u, fy + wave); g.lineTo(fx - face * 18 * u, fy + 10 * u + wave); g.quadraticCurveTo(fx - face * 9 * u, fy + 7 * u + wave, fx, fy + 10 * u); g.fill();
  // health bar
  g.fillStyle = '#0008'; rr(-26 * u, -66 * u, 52 * u, 7 * u, 3 * u); g.fill(); g.fillStyle = k.hp > 50 ? '#5fe08a' : k.hp > 25 ? '#ffd15a' : '#ff5a5a'; rr(-26 * u, -66 * u, 52 * u * k.hp / 100, 7 * u, 3 * u); g.fill();
  g.restore();
}
function trajectory() { // faint preview of the shot for the player while aiming
  if (!s || s.phase !== 'aim' || s.turn !== 0 || !started) return; const k = s.tanks[0], a = ang() * Math.PI / 180, v = 60 + pow() * 4.2; let x = k.x + Math.cos(a) * 30, y = k.y - 14 - Math.sin(a) * 30, vx = Math.cos(a) * v, vy = -Math.sin(a) * v;
  g.fillStyle = '#ffffffaa'; for (let n = 0; n < 26; n++) { for (let j = 0; j < 4; j++) { vy += R.G * 0.02; vx += s.wind * 0.35 * 0.02; x += vx * 0.02; y += vy * 0.02; } if (y > R.groundAt(s.terrain, x) || x > R.W) break; g.beginPath(); g.arc(ox + x * scale, oy + y * scale, Math.max(1.5, 2.6 * scale), 0, 6.283); g.fill(); }
}
function paint(t, dt) {
  sky(t); hillsFar();
  if (!s) return;
  // fill the side margins with the sky already painted; draw world
  terrain();
  if (s.trail.length > 1) { g.strokeStyle = '#fff6dc88'; g.lineWidth = Math.max(1.5, 2.5 * scale); g.beginPath(); s.trail.forEach((p, i) => { const x = ox + p[0] * scale, y = oy + p[1] * scale; if (i === 0) g.moveTo(x, y); else g.lineTo(x, y); }); g.stroke(); }
  trajectory();
  cannon(s.tanks[0], 0, t); cannon(s.tanks[1], 1, t);
  if (s.shot) { const x = ox + s.shot.x * scale, y = oy + s.shot.y * scale; g.save(); g.shadowColor = '#ffb347'; g.shadowBlur = 14; g.fillStyle = '#2b2b33'; g.beginPath(); g.arc(x, y, Math.max(3, 6 * scale), 0, 6.283); g.fill(); g.restore(); g.fillStyle = '#777'; g.beginPath(); g.arc(x - 1, y - 1, Math.max(1, 2 * scale), 0, 6.283); g.fill(); }
  for (let i = booms.length - 1; i >= 0; i--) { const b = booms[i]; b.t += dt; if (b.t > 0.6) { booms.splice(i, 1); continue; } const k = b.t / 0.6, x = ox + b.x * scale, y = oy + b.y * scale, r = (12 + k * 60) * scale * (b.big ? 1.3 : 1); const fg = g.createRadialGradient(x, y, 2, x, y, r); fg.addColorStop(0, 'rgba(255,250,220,' + (1 - k) + ')'); fg.addColorStop(0.4, 'rgba(255,170,60,' + (0.9 - k * 0.8) + ')'); fg.addColorStop(1, 'rgba(200,60,30,0)'); g.fillStyle = fg; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill(); g.strokeStyle = 'rgba(255,230,180,' + (0.7 - k * 0.7) + ')'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r * 1.2, 0, 6.283); g.stroke(); }
  for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.life -= dt; if (p.life <= 0) { parts.splice(i, 1); continue; } p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; g.globalAlpha = Math.min(1, p.life * 1.5); g.fillStyle = p.smoke ? '#6a5a5a' : p.col; g.beginPath(); g.arc(ox + p.x * scale, oy + p.y * scale, p.r * (p.smoke ? 1.8 : 1) * Math.max(0.6, scale), 0, 6.283); g.fill(); } g.globalAlpha = 1;
  // wind arrow
  const wx = W / 2, wy = 22; g.fillStyle = '#0006'; rr(wx - 70, wy - 14, 140, 28, 14); g.fill(); g.fillStyle = '#fff3e0'; g.font = '700 13px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s.wind === 0 ? 'wind calm' : 'wind ' + Math.abs(s.wind), wx + (s.wind > 0 ? -8 : 8), wy); if (s.wind !== 0) { const d = s.wind > 0 ? 1 : -1, ax = wx + d * 44; g.strokeStyle = '#ffd58a'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(ax - d * 12, wy); g.lineTo(ax + d * 8, wy); g.lineTo(ax + d * 2, wy - 5); g.moveTo(ax + d * 8, wy); g.lineTo(ax + d * 2, wy + 5); g.stroke(); }
}
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; const t = now / 1000;
  if (s && started) {
    if (s.phase === 'fly') { R.step(s, dt); events(); }
    else if (s.phase === 'aim' && s.turn === 1 && now > aiAt && ov.hidden) { const c = R.aiChoose(s); R.fire(s, c.angle, c.power); aiAt = now + 1e9; events(); }
  }
  paint(t, dt); requestAnimationFrame(frame);
}
$('ang').oninput = () => { $('angv').textContent = ang() + '°'; };
$('pow').oninput = () => { $('powv').textContent = pow(); };
$('fire').onclick = fireNow;
$('new').onclick = newBattle;
$('level').onclick = () => { level = level % 3 + 1; store.set('a2m.ridge-duel.level', level); newBattle(); };
$('sound').onclick = (e) => { soundOn = !soundOn; e.target.textContent = soundOn ? 'Sound on' : 'Sound off'; beep(700); };
addEventListener('keydown', (e) => { if (e.key === 'ArrowUp') { $('ang').value = Math.min(85, ang() + 1); $('ang').oninput(); } if (e.key === 'ArrowDown') { $('ang').value = Math.max(5, ang() - 1); $('ang').oninput(); } if (e.key === 'ArrowRight') { $('pow').value = Math.min(100, pow() + 1); $('pow').oninput(); } if (e.key === 'ArrowLeft') { $('pow').value = Math.max(10, pow() - 1); $('pow').oninput(); } if (e.key === ' ') { fireNow(); e.preventDefault(); } });
// drag on the field to aim: direction from your cannon sets the angle, distance sets the power
let dragAim = null;
cv.addEventListener('pointerdown', (e) => { if (!s || !started || s.phase !== 'aim' || s.turn !== 0) return; dragAim = true; aimTo(e); });
cv.addEventListener('pointermove', (e) => { if (dragAim) aimTo(e); });
cv.addEventListener('pointerup', () => { dragAim = null; });
function aimTo(e) { const b = cv.getBoundingClientRect(), k = s.tanks[0], x = (e.clientX - b.left - ox) / scale, y = (e.clientY - b.top - oy) / scale; const dx = x - k.x, dy = k.y - 20 - y; if (dx < 5) return; const a = Math.round(Math.atan2(dy, dx) * 180 / Math.PI); $('ang').value = Math.max(5, Math.min(85, a)); $('ang').oninput(); const pw = Math.round(Math.hypot(dx, dy) / 4); $('pow').value = Math.max(10, Math.min(100, pw)); $('pow').oninput(); }
addEventListener('resize', fit);
fit(); s = R.createGame(7, level); intro(); hud();
window.ridge = { get state() { return s; }, get started() { return started; }, newBattle, fire: (a, p) => { $('ang').value = a; $('pow').value = p; fireNow(); }, ai: () => R.aiChoose(s), setAim: (a, p) => { $('ang').value = a; $('pow').value = p; $('ang').oninput(); $('pow').oninput(); } };
window.verseGame && window.verseGame.register({ title: 'Ridge Duel', state: () => ({ phase: s.phase, turn: s.turn, you: s.tanks[0].hp, verse: s.tanks[1].hp, wins: s.wins, wind: s.wind, round: s.round, over: s.phase === 'roundover' }) });
requestAnimationFrame(frame);

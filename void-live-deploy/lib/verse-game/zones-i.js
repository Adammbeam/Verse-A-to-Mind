// Verse planets 19-20: Orbit Catch (catch the falling stars, dodge the rocks, move left and right) and Verse Climb (the real
// run-jump-climb-punch game on lib/climb/engine.js with its own drawn stages: Treehouse, Jungle and Dojo, one stage per visit).
// Orbit Catch keeps the original's rules (stars every 0.8 s, rocks every 1.3 s, both falling faster as the score grows, 320 px/s of run)
// and draws them properly: a glass catcher ship with a tractor glow, glowing stars with tails, tumbling cratered rocks, a nebula sky.
import { createRun } from '../climb/engine.js';
import { paint as paintClimb } from '../climb/art.js';
import { debris, glowText, star5, rr } from './art.js';
import { NAMES } from './zones-a.js';
const plural = (n, k) => n + ' ' + (NAMES[k] || 'piece') + (n === 1 ? '' : 's');

// ---- Orbit Catch ----
function orbitCatch(api) {
  const ZH = api.H, PY = ZH - 46, goal = 10 + 4 * api.lap;
  const FW = () => Math.max(360, api.viewW || 360);
  let px = FW() / 2, held = { left: false, right: false }, target = null, stars = [], rocks = [], starT = 0.4, rockT = 1.2, caught = 0, missed = 0, kind = null, carry = 0, flash = 0, combo = 0, bg = [];
  for (let i = 0; i < 110; i++) bg.push({ x: api.rand() * 1000 - 320, y: api.rand() * ZH, z: 0.3 + api.rand() });
  const fall = () => caught + missed;
  function catchStar(s) { caught++; combo++; const v = (s.gold ? 300 : 100) + Math.min(combo, 10) * 10; api.score(v, s.x, s.y, s.gold ? 'Carried star!' : combo > 3 ? 'Combo ' + combo : undefined); api.good(0.08 + (s.gold ? 0.08 : 0)); api.burst(s.x, s.y, '#ffe08a', 12, 130); api.beep(760 + combo * 25, 0.06, 'triangle'); if (caught >= goal) api.clear(); }
  return {
    goal: () => 'Stars ' + Math.min(caught, goal) + '/' + goal + (missed ? ' · missed ' + missed : ''),
    start(c) { kind = c.kind; carry = Math.min(5, c.debris || 0); },
    crossText: (c) => plural(c.debris, c.kind) + ' fall as golden stars: catch them for triple',
    update(dt) {
      const sp = 300 * Math.min(1.3, api.speed); if (held.left) { px -= sp * dt; target = null; } if (held.right) { px += sp * dt; target = null; }
      if (target != null) px += Math.max(-sp * dt * 1.4, Math.min(sp * dt * 1.4, target - px));
      px = Math.max(34, Math.min(FW() - 34, px)); flash = Math.max(0, flash - dt);
      starT -= dt; if (starT <= 0) { starT = 0.8; const gold = carry > 0; if (gold) carry--; stars.push({ x: 30 + api.rand() * (FW() - 60), y: -20, vy: (120 + api.rand() * 90 + fall() * 2) * Math.min(1.4, api.speed), gold, t: 0 }); }
      rockT -= dt; if (rockT <= 0) { rockT = 1.3; rocks.push({ x: 30 + api.rand() * (FW() - 60), y: -20, vy: (140 + api.rand() * 80 + fall() * 2) * Math.min(1.4, api.speed), r: api.rand() * 6, spin: (api.rand() - 0.5) * 4 }); }
      for (const s of stars) { s.y += s.vy * dt; s.t += dt; if (!s.dead && s.y > PY - 22 && s.y < PY + 14 && Math.abs(s.x - px) < 40) { s.dead = true; catchStar(s); } else if (s.y > ZH + 20) { s.dead = true; if (!s.gold) { missed++; combo = 0; } } }
      for (const r of rocks) { r.y += r.vy * dt; r.r += r.spin * dt; if (!r.dead && r.y > PY - 24 && r.y < PY + 14 && Math.abs(r.x - px) < 38) { r.dead = true; flash = 0.4; combo = 0; api.burst(r.x, r.y, '#ff6b6b', 22, 180); api.hurt('Hit by a rock'); } else if (r.y > ZH + 20) r.dead = true; }
      stars = stars.filter((s) => !s.dead); rocks = rocks.filter((r) => !r.dead);
    },
    wide: () => (api.viewW || 360) > 360,
    draw(g) {
      const t = api.t; let sky = g.createLinearGradient(0, 0, 0, ZH); sky.addColorStop(0, '#0a0f2c'); sky.addColorStop(0.6, '#141a44'); sky.addColorStop(1, '#1c1a3e'); const vw = FW(), vl = 0; g.fillStyle = sky; g.fillRect(vl, 0, vw, ZH);
      for (const [cx, cy, r, c] of [[70, 120, 150, 'rgba(140,90,255,.16)'], [300, 330, 170, 'rgba(60,200,255,.13)'], [180, 480, 160, 'rgba(255,110,200,.10)']]) { const n = g.createRadialGradient(cx, cy, 0, cx, cy, r); n.addColorStop(0, c); n.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = n; g.fillRect(vl, 0, vw, ZH); }
      for (const b of bg) { const y = (b.y + t * 14 * b.z) % ZH; g.fillStyle = 'rgba(255,255,255,' + (0.25 + 0.5 * b.z * Math.abs(Math.sin(t * 1.5 + b.x))) + ')'; g.beginPath(); g.arc(b.x, y, b.z * 1.1, 0, 7); g.fill(); }
      // the planet below
      const cx = vw / 2; const pl = g.createRadialGradient(cx, ZH + 150, 120, cx, ZH + 150, 230); pl.addColorStop(0, '#3a6fd8'); pl.addColorStop(0.8, '#1d3a86'); pl.addColorStop(1, 'rgba(29,58,134,0)'); g.fillStyle = pl; g.beginPath(); g.arc(cx, ZH + 150, 230, 0, 7); g.fill();
      for (const s of stars) { g.strokeStyle = s.gold ? 'rgba(255,200,90,.55)' : 'rgba(255,236,160,.45)'; g.lineWidth = 3; g.beginPath(); g.moveTo(s.x, s.y - 26); g.lineTo(s.x, s.y - 6); g.stroke();
        if (s.gold && kind) debris(g, kind, s.x, s.y, 26, t, 1); else { g.shadowColor = '#ffe08a'; g.shadowBlur = 14; star5(g, s.x, s.y, 12, '#ffe680', t * 2 + s.x); g.shadowBlur = 0; star5(g, s.x, s.y, 5, '#fffbe0', t * 2); } }
      for (const r of rocks) { g.save(); g.translate(r.x, r.y); g.rotate(r.r); g.shadowColor = '#ff6b6b'; g.shadowBlur = 10; const rg = g.createRadialGradient(-4, -5, 2, 0, 0, 16); rg.addColorStop(0, '#c9b8b0'); rg.addColorStop(0.6, '#8a6f6a'); rg.addColorStop(1, '#4a3a3c'); g.fillStyle = rg;
        g.beginPath(); g.moveTo(0, -15); g.lineTo(13, -7); g.lineTo(15, 6); g.lineTo(6, 15); g.lineTo(-9, 13); g.lineTo(-15, 2); g.lineTo(-10, -11); g.closePath(); g.fill(); g.shadowBlur = 0; g.fillStyle = 'rgba(40,25,30,.45)'; for (const [cx, cy, cr] of [[-4, -3, 3.5], [5, 4, 2.6], [2, -7, 2]]) { g.beginPath(); g.arc(cx, cy, cr, 0, 7); g.fill(); } g.restore(); }
      // catcher ship
      g.save(); g.translate(px, PY); if (flash > 0) g.globalAlpha = 0.5 + 0.5 * Math.sin(t * 40);
      const tg = g.createRadialGradient(0, -14, 2, 0, -14, 46); tg.addColorStop(0, 'rgba(143,211,255,.45)'); tg.addColorStop(1, 'rgba(143,211,255,0)'); g.fillStyle = tg; g.beginPath(); g.ellipse(0, -14, 46, 26, 0, 0, 7); g.fill();
      g.fillStyle = '#ffb347'; g.globalAlpha *= 0.7 + 0.3 * Math.sin(t * 30); g.beginPath(); g.moveTo(-9, 12); g.lineTo(0, 24 + Math.sin(t * 25) * 4); g.lineTo(9, 12); g.fill(); g.globalAlpha = flash > 0 ? 0.6 : 1;
      const hg = g.createLinearGradient(0, -12, 0, 14); hg.addColorStop(0, '#d8f4ff'); hg.addColorStop(0.5, '#6cc4ff'); hg.addColorStop(1, '#2a6fb8'); g.fillStyle = hg; g.shadowColor = '#8fd3ff'; g.shadowBlur = 14;
      g.beginPath(); g.moveTo(-36, 8); g.quadraticCurveTo(-30, -10, -12, -11); g.lineTo(12, -11); g.quadraticCurveTo(30, -10, 36, 8); g.quadraticCurveTo(0, 16, -36, 8); g.fill(); g.shadowBlur = 0;
      const dg = g.createRadialGradient(-3, -20, 1, 0, -16, 14); dg.addColorStop(0, '#ffffff'); dg.addColorStop(1, '#7fd0ff'); g.fillStyle = dg; g.beginPath(); g.ellipse(0, -15, 13, 11, 0, Math.PI, 0); g.fill();
      g.fillStyle = '#ffe08a'; for (const lx of [-24, 24]) { g.beginPath(); g.arc(lx, 4, 3, 0, 7); g.fill(); } g.restore();
      glowText(g, 'Move left and right · catch stars, dodge rocks', cx, ZH - 10, 11, '#cfe6ff', 'center', 'transparent');
    },
    press(k) { if (k === 'left' || k === 'right') { held[k] = true; target = null; } },
    release(k) { if (k === 'left' || k === 'right') held[k] = false; },
    pointer(type, x) { if (type === 'down' || type === 'move') target = x; return true; },
    usePower() { rocks = []; api.say('Rocks cleared!', '#9ff6ff'); return true; },
    result: () => ({ debris: Math.max(2, Math.ceil(caught / 2)), kind: 'shard' }),
    state: () => ({ caught, missed, goal, stars: stars.length, rocks: rocks.length, x: Math.round(px), carry }),
  };
}

// ---- Verse Climb ----
const K = 0.75, STAGE = ['tower', 'jungle', 'dojo'], LABEL = { tower: 'Treehouse', jungle: 'Jungle', dojo: 'Dojo' };
function climb(api) {
  const G = createRun({ mode: 'story', seed: (api.rand() * 1e6 | 0) + 1 }), s = G.state, seen = new WeakSet(), stage = STAGE[(api.lap - 1 + Math.floor(api.rand() * 3)) % 3];
  if (stage !== 'tower') G.stage(stage);
  s.lives = 99;
  let lastScore = 0, progress = 0, carried = [], kind = null, downs = 0;
  const goalN = stage === 'tower' ? 1 : stage === 'jungle' ? 3 : 6;
  function events() { for (const e of s.events) { if (seen.has(e)) continue; seen.add(e);
      if (e.type === 'jump') api.beep(520, 0.06, 'triangle'); else if (e.type === 'punch') api.beep(260, 0.04);
      else if (e.type === 'smash') { api.burst(e.x * K, e.y * K, '#ffb347', 12, 140); api.good(0.1); }
      else if (e.type === 'ko') { progress++; api.burst(e.x * K, e.y * K, '#ffd86b', 12, 140); api.good(0.1); api.beep(300, 0.08, 'sawtooth'); }
      else if (e.type === 'treasure') { api.say('Treasure!', '#ffd86b'); api.good(0.15); }
      else if (e.type === 'room') { progress++; api.say('Room ' + (e.room + 1), '#9ff6ff'); }
      else if (e.type === 'mallet') api.say('Mallet!', '#ffb347');
      else if (e.type === 'clear') { api.score(1500, 180, 200, 'Stage clear!'); api.good(0.4); if (stage !== 'jungle' || true) api.clear(); }
      else if (e.type === 'down') { downs++; api.burst(e.x * K, e.y * K, '#ff6a3d', 24, 200); api.hurt(e.why === 'log' ? 'Hit by a rolling log' : e.why === 'fall' ? 'Fell' : 'Knocked down'); } } }
  return {
    goal: () => LABEL[stage] + (stage === 'tower' ? ' · reach the top' : stage === 'jungle' ? ' · rooms ' + Math.min(progress, goalN) + '/' + goalN : ' · KO ' + Math.min(progress, goalN) + '/' + goalN),
    start(c) { kind = c.kind; carried = []; const n = Math.min(5, c.debris || 0); for (let i = 0; i < n; i++) carried.push({ x: 60 + i * 60, y: stage === 'tower' ? 560 - (i % 3) * 104 : 500, i }); },
    crossText: (c) => plural(c.debris, c.kind) + ' lie along the way: pick them up for bonus points',
    update(dt) { for (let r = dt; r > 0; r -= 1 / 120) G.tick(Math.min(1 / 120, r)); const d = s.score - lastScore; lastScore = s.score; if (d > 0) api.score(Math.round(d * 0.5)); events();
      if (stage === 'jungle' && progress >= goalN) api.clear(); if (stage === 'dojo' && progress >= goalN) api.clear();
      const me = s.me; for (const c of carried) if (!c.got && Math.abs(c.x - me.x) < 20 && Math.abs(c.y - me.y) < 30) { c.got = true; api.score(250, c.x * K, c.y * K, 'Bonus!'); api.good(0.12); api.burst(c.x * K, c.y * K, '#ffd86b', 12, 130); } },
    draw(g) { g.save(); const vw = Math.max(360, api.viewW || 360), kk = api.H / 640, ox = (vw - 480 * kk) / 2; g.translate(ox, 0); g.scale(kk, kk); g.beginPath(); if (ox >= 0) g.rect(0, 0, 480, 640); else g.rect(-ox / kk, 0, 480 + 2 * ox / kk + 1, 640); g.clip(); // fills the height; on a phone the sides run past the edges a little
      const ft = g.fillText; g.fillText = function (t, ...r) { if (/^\d{6}$/.test(String(t)) || /^Lives /.test(String(t))) return; return ft.call(this, t, ...r); };
      try { paintClimb(g, s, api.t, [], api.still); } finally { g.fillText = ft; }
      for (const c of carried) if (!c.got) debris(g, kind, c.x, c.y - 14 + Math.sin(api.t * 3 + c.i) * 3, 26, api.t, c.i);
      g.restore(); },
    press(k) { if (k === 'act') G.press('jump'); else if (k === 'alt') G.press('punch'); else if (['left', 'right', 'up', 'down'].includes(k)) { G.aim(null); G.press(k); } },
    release(k) { if (['left', 'right', 'up', 'down'].includes(k)) G.release(k); },
    pointer(type, x, y) { if (type === 'down') { if (y < 200) G.press('punch'); else G.press('jump'); } return true; },
    wide: () => (api.viewW || 360) > 360,
    usePower() { s.me.safe = 6; s.me.hammer = Math.max(s.me.hammer, 6); return true; },
    result: () => ({ debris: Math.max(2, 2 + progress + s.stats.treasure), kind: 'flag' }),
    state: () => ({ stage, progress, downs, x: Math.round(s.me.x), y: Math.round(s.me.y), carried: carried.filter((c) => !c.got).length }),
    engine: G,
  };
}

export const ZONES = [
  { id: 'catch', name: 'Orbit Catch', game: '/games/orbit-catch/', color: '#8fd3ff', hue: 220, time: 1.3, make: orbitCatch,
    icon: (g, x, y, t) => { star5(g, x, y - 6, 8, '#ffe680', t); g.fillStyle = '#6cc4ff'; rr(g, x - 12, y + 5, 24, 6, 3); g.fill(); } },
  { id: 'vclimb', name: 'Verse Climb', game: '/games/climb/', color: '#ffb347', hue: 30, time: 1.8, make: climb,
    icon: (g, x, y) => { g.strokeStyle = '#d8a35c'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 7, y - 13); g.lineTo(x - 7, y + 13); g.moveTo(x + 7, y - 13); g.lineTo(x + 7, y + 13); g.stroke(); g.lineWidth = 2; for (let k = -9; k <= 9; k += 6) { g.beginPath(); g.moveTo(x - 7, y + k); g.lineTo(x + 7, y + k); g.stroke(); } g.fillStyle = '#ff8a5a'; g.beginPath(); g.arc(x, y - 2, 5, 0, 7); g.fill(); } },
];

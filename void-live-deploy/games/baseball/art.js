// Baseball art: a night game seen from behind home plate. A lit ballpark (stands full of a moving crowd, light towers, the
// outfield wall, mowed grass, the dirt infield and the mound), drawn players (Verse's pitcher winds up and throws, the batter
// swings, seven fielders), a seamed ball with a motion trail and a shadow, batted balls flying out with their own trail, a
// scoreboard, and fireworks with a jumping crowd on a home run. Drawn in code on one canvas; the field is painted once.
// With prefers-reduced-motion the crowd stays seated and there are no trails or fireworks.
const STILL = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export const TEAM = { you: { shirt: '#f4f1ea', trim: '#c0262b', cap: '#c0262b', n: '7' }, verse: { shirt: '#262063', trim: '#4fe3e3', cap: '#4fe3e3', n: 'V' } };
let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const SKIN = ['#f1c9a5', '#d9a47a', '#a8724e', '#7a4a30', '#5a3424'];
const crowd = []; for (let row = 0; row < 6; row++) for (let i = 0; i < 66; i++) crowd.push({ x: 4 + i * 4.8 + (row % 2) * 2.4, y: 15 + row * 6, skin: SKIN[(rnd() * 5) | 0], top: ['#c0262b', '#2a6fd6', '#ffd86b', '#f2eeff', '#4fe3e3', '#e0445a', '#7bd389', '#262063'][(rnd() * 8) | 0], p: rnd() * 6.28 });
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };
// a player, feet at (x, y), s = scale (1 is 44 px tall). pose: { bat: swing 0..1 } | { pitch: 0..1 } | {}
export function player(g, x, y, s, team, pose = {}) {
  const t = TEAM[team]; g.save(); g.translate(x, y); g.scale(s, s); g.lineCap = 'round'; g.lineJoin = 'round';
  g.fillStyle = 'rgba(0,0,0,0.28)'; g.beginPath(); g.ellipse(0, 0, 11, 3, 0, 0, 7); g.fill();
  const stride = pose.pitch != null ? Math.sin(Math.min(1, pose.pitch) * Math.PI) * 6 : pose.bat != null ? 3 : 0;
  g.strokeStyle = '#dcd8e8'; g.lineWidth = 5.5; g.beginPath(); g.moveTo(-3, -19); g.lineTo(-5 - stride, -2); g.moveTo(3, -19); g.lineTo(5 + stride, -2); g.stroke();
  g.strokeStyle = t.trim; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-1.5, -19); g.lineTo(-3.5 - stride, -4); g.moveTo(4.5, -19); g.lineTo(6.5 + stride, -4); g.stroke();
  g.fillStyle = '#15161a'; rr(g, -9 - stride, -3.5, 7, 3.5, 1.5); g.fill(); rr(g, 2 + stride, -3.5, 7, 3.5, 1.5); g.fill();
  g.fillStyle = t.shirt; rr(g, -7.5, -35, 15, 17, 5); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 0.8; g.stroke();
  g.fillStyle = t.trim; g.fillRect(-7.5, -20.5, 15, 2.2); g.font = 'bold 8px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText(t.n, 0, -24);
  // arms (and the bat): drawn from the shoulders
  g.strokeStyle = t.shirt; g.lineWidth = 4;
  if (pose.bat != null) { const a = -2.5 + pose.bat * 3.9, hx = -3 + Math.cos(a + 0.6) * 6 + pose.bat * 6, hy = -31 + Math.sin(a + 0.6) * 3;
    g.beginPath(); g.moveTo(-6, -32); g.lineTo(hx, hy); g.moveTo(6, -32); g.lineTo(hx + 1, hy + 1); g.stroke();
    g.strokeStyle = '#c99a5b'; g.lineWidth = 3.2; g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + Math.cos(a) * 24, hy + Math.sin(a) * 24); g.stroke();
    g.strokeStyle = '#8a5a2c'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + Math.cos(a) * 6, hy + Math.sin(a) * 6); g.stroke();
  } else if (pose.pitch != null) { const a = -2.6 + Math.min(1, pose.pitch) * 3.6; g.beginPath(); g.moveTo(6, -32); g.lineTo(6 + Math.cos(a) * 13, -32 + Math.sin(a) * 13); g.moveTo(-6, -32); g.lineTo(-11, -24); g.stroke();
    g.fillStyle = '#5a3a1c'; g.beginPath(); g.arc(-11, -24, 3.2, 0, 7); g.fill();
  } else { g.beginPath(); g.moveTo(-6, -32); g.lineTo(-10, -22); g.moveTo(6, -32); g.lineTo(10, -22); g.stroke(); g.fillStyle = '#5a3a1c'; g.beginPath(); g.arc(-10, -21, 3.2, 0, 7); g.fill(); }
  g.fillStyle = SKIN[team === 'you' ? 1 : 3]; g.beginPath(); g.arc(0, -40, 5.2, 0, 7); g.fill();
  g.fillStyle = t.cap; g.beginPath(); g.arc(0, -41.5, 5.4, Math.PI, 0); g.fill(); g.fillRect(-2, -42.5, 9, 2.2);
  g.restore();
}
function field(W, H, dpr) {
  const cv = document.createElement('canvas'); cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext('2d'); g.scale(dpr, dpr);
  let k = g.createLinearGradient(0, 0, 0, 60); k.addColorStop(0, '#0d1030'); k.addColorStop(1, '#1d2350'); g.fillStyle = k; g.fillRect(0, 0, W, 60);
  for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(255,255,255,' + (0.3 + rnd() * 0.5) + ')'; g.fillRect(rnd() * W, rnd() * 10, 1, 1); }
  g.fillStyle = '#2b2f4a'; g.fillRect(0, 12, W, 42); for (let y = 15; y < 52; y += 6) { g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(0, y + 3, W, 1); }
  for (const x of [14, W - 14]) { g.fillStyle = '#3a3f5c'; g.fillRect(x - 1.5, 0, 3, 54); g.fillStyle = '#fffbe0'; rr(g, x - 9, 0, 18, 7, 2); g.fill(); const l = g.createRadialGradient(x, 4, 1, x, 4, 60); l.addColorStop(0, 'rgba(255,250,210,0.55)'); l.addColorStop(1, 'rgba(255,250,210,0)'); g.fillStyle = l; g.fillRect(x - 60, 0, 120, 70); }
  g.fillStyle = '#123c2a'; g.fillRect(0, 52, W, 9); g.fillStyle = '#ffd86b'; g.fillRect(0, 52, W, 1.5); g.fillStyle = 'rgba(255,255,255,0.7)'; g.font = 'bold 6px system-ui'; g.textAlign = 'center'; g.fillText('400', W / 2, 59); g.fillText('375', 70, 59); g.fillText('375', W - 70, 59);
  for (let i = 0, y = 61; y < H; i++) { const h = 4 + i * 2.4; g.fillStyle = i % 2 ? '#2f8a3e' : '#287a36'; g.fillRect(0, y, W, h + 1); y += h; }
  const L = (x, y) => g.lineTo(x, y);
  g.fillStyle = '#7a5a3a'; g.fillRect(0, 61, W, 4); // the warning track
  g.fillStyle = '#b77d4a'; g.beginPath(); g.moveTo(160, 392); L(250, 116); g.quadraticCurveTo(160, 50, 70, 116); g.closePath(); g.fill(); // the infield skin, hugging the lines
  g.fillStyle = '#2c8440'; g.beginPath(); g.moveTo(160, 352); L(224, 124); L(160, 86); L(96, 124); g.closePath(); g.fill(); // the infield grass, with base paths left around it
  g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(160, 388); L(256, 58); g.moveTo(160, 388); L(64, 58); g.stroke();
  g.fillStyle = '#c48a55'; g.beginPath(); g.ellipse(160, 98, 22, 7, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(155, 96, 10, 2);
  g.fillStyle = '#c48a55'; g.beginPath(); g.ellipse(160, 384, 70, 22, 0, 0, 7); g.fill();
  g.fillStyle = '#fff'; for (const [x, y, w] of [[234, 120, 6], [160, 77, 5], [86, 120, 6]]) { g.beginPath(); g.moveTo(x, y - w / 2); L(x + w, y); L(x, y + w / 2); L(x - w, y); g.closePath(); g.fill(); }
  g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1.5; g.strokeRect(96, 360, 26, 34); g.strokeRect(198, 360, 26, 34);
  g.fillStyle = '#f4f1ea'; g.beginPath(); g.moveTo(130, 372); L(190, 372); L(190, 382); L(160, 392); L(130, 382); g.closePath(); g.fill();
  return cv;
}
export function makeArt(g, W, H, dpr) {
  const bg = field(W, H, dpr), trail = [], fx = []; let hit = null, swing = -1, cheer = 0, homer = 0, lastNow = performance.now();
  const ball = (x, y, r) => { g.fillStyle = '#fbfaf5'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); if (r > 3) { g.strokeStyle = '#d0353a'; g.lineWidth = Math.max(0.8, r / 6); g.beginPath(); g.arc(x - r * 0.9, y, r * 0.7, -0.9, 0.9); g.stroke(); g.beginPath(); g.arc(x + r * 0.9, y, r * 0.7, Math.PI - 0.9, Math.PI + 0.9); g.stroke(); } };
  const tail = (pts, col) => { if (STILL) return; for (let i = 1; i < pts.length; i++) { g.strokeStyle = col.replace('A', (i / pts.length * 0.6).toFixed(2)); g.lineWidth = pts[i].r * 1.4 * (i / pts.length); g.beginPath(); g.moveTo(pts[i - 1].x, pts[i - 1].y); g.lineTo(pts[i].x, pts[i].y); g.stroke(); } };
  return {
    swing() { swing = performance.now(); },
    hit(kind, scored) { const far = { homer: [rnd() * 200 + 60, 4], triple: [rnd() < 0.5 ? 40 : 280, 62], double: [rnd() < 0.5 ? 70 : 250, 66], single: [rnd() * 160 + 80, 108], foul: [rnd() < 0.5 ? -20 : 340, 200] }[kind] || [rnd() * 140 + 90, 90];
      hit = { t0: performance.now(), to: far, kind, pts: [] }; if (scored) cheer = 1.4; if (kind === 'homer') { homer = 2.2; cheer = 2.2; if (!STILL) for (let i = 0; i < 4; i++) fx.push({ x: 40 + rnd() * 240, y: 10 + rnd() * 30, t: -i * 0.35, c: ['#ffd86b', '#4fe3e3', '#ff8aa1', '#f2eeff'][i] }); } },
    draw(v, now) {
      const dt = Math.min(0.1, (now - lastNow) / 1000); lastNow = now; cheer = Math.max(0, cheer - dt); homer = Math.max(0, homer - dt);
      g.drawImage(bg, 0, 0, W, H);
      for (const c of crowd) { const j = STILL ? 0 : cheer > 0 ? -Math.abs(Math.sin(now / 110 + c.p)) * 2.6 : Math.sin(now / 900 + c.p) * 0.4; g.fillStyle = c.top; g.fillRect(c.x - 1.6, c.y + 1.5 + j, 3.2, 3); g.fillStyle = c.skin; g.fillRect(c.x - 1, c.y + j, 2, 2); }
      for (const f of fx) { f.t += dt; if (f.t < 0 || f.t > 1.2) continue; const r = f.t * 26; g.globalAlpha = 1 - f.t / 1.2; g.fillStyle = f.c; for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28; g.fillRect(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r + f.t * f.t * 6, 2, 2); } g.globalAlpha = 1; }
      if (fx.length && fx.every((f) => f.t > 1.2)) fx.length = 0;
      // the scoreboard on the wall
      const s = v.s; g.fillStyle = 'rgba(8,10,24,0.92)'; rr(g, 104, 1, 112, 24, 4); g.fill(); g.strokeStyle = '#ffd86b'; g.lineWidth = 1; g.stroke();
      g.font = 'bold 8px system-ui,sans-serif'; g.textAlign = 'left'; g.fillStyle = '#f2eeff'; g.fillText('YOU ' + s.score.you, 110, 11); g.fillText('VERSE ' + s.score.verse, 110, 21);
      g.fillStyle = '#ffd86b'; g.fillText((s.half === 'top' ? '▲' : '▼') + s.inning, 160, 11);
      const dots = (lbl, n, max, col, x, y) => { g.fillStyle = '#b9b4d8'; g.fillText(lbl, x, y); for (let i = 0; i < max; i++) { g.fillStyle = i < n ? col : '#2f2a55'; g.beginPath(); g.arc(x + 9 + i * 6, y - 3, 2.2, 0, 7); g.fill(); } };
      dots('B', s.balls, 3, '#7bd389', 178, 11); dots('S', s.strikes, 2, '#ffd86b', 178, 21); dots('O', s.outs, 2, '#ff8aa1', 160, 21);
      [[234, 120, 0], [160, 77, 1], [86, 120, 2]].forEach(([x, y, i]) => { if (s.bases[i]) player(g, x + (i === 1 ? 8 : i === 0 ? 4 : -4), y + 1, 0.3, s.batting); });
      const def = s.batting === 'you' ? 'verse' : 'you';
      for (const [x, y, k] of [[70, 70, 0.34], [160, 67, 0.33], [250, 70, 0.34], [212, 112, 0.42], [192, 90, 0.38], [128, 90, 0.38], [108, 112, 0.42]]) player(g, x, y, k, def); // seven fielders, nearer ones bigger
      const ph = v.ball ? Math.min(1, v.ball.t * 1.6 + 0.4) : 0; player(g, 160, 99, 0.62, def, { pitch: v.ball ? ph : 0 });
      if (v.hint) { g.font = '10px system-ui,sans-serif'; g.textAlign = 'center'; const hw = g.measureText(v.hint).width + 14; g.fillStyle = 'rgba(8,10,24,0.78)'; rr(g, W / 2 - hw / 2, 29, hw, 15, 7); g.fill(); g.fillStyle = '#f2eeff'; g.fillText(v.hint, W / 2, 40); }
      const C = v.cells; g.fillStyle = 'rgba(8,10,30,0.18)'; g.fillRect(C.GX + C.CELL, C.GY + C.CELL, C.CELL * 3, C.CELL * 3);
      g.strokeStyle = 'rgba(255,255,255,0.13)'; g.lineWidth = 1; for (let i = 0; i <= 5; i++) { g.beginPath(); g.moveTo(C.GX + i * C.CELL, C.GY); g.lineTo(C.GX + i * C.CELL, C.GY + 5 * C.CELL); g.moveTo(C.GX, C.GY + i * C.CELL); g.lineTo(C.GX + 5 * C.CELL, C.GY + i * C.CELL); g.stroke(); }
      g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 2; g.strokeRect(C.GX + C.CELL, C.GY + C.CELL, C.CELL * 3, C.CELL * 3);
      if (v.ghost) { g.fillStyle = v.ghost.zone ? '#4fe3e3' : '#ff8aa1'; g.globalAlpha = 0.6; g.beginPath(); g.arc(C.GX + (v.ghost.x + 0.5) * C.CELL, C.GY + (v.ghost.y + 0.5) * C.CELL, 12, 0, 7); g.fill(); g.globalAlpha = 1; }
      const sw = swing < 0 ? 0 : Math.min(1, (now - swing) / 260); if (swing > 0 && now - swing > 900) swing = -1;
      player(g, 112, 398, 2.1, s.batting, { bat: sw });
      if (v.ball) { const b = v.ball; trail.push({ x: b.x, y: b.y, r: b.r }); if (trail.length > 9) trail.shift(); tail(trail, 'rgba(255,255,255,A)');
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(b.x, 100 + (380 - 100) * b.t, b.r * 0.9, b.r * 0.3, 0, 0, 7); g.fill(); ball(b.x, b.y, b.r); } else trail.length = 0;
      if (hit) { const k = Math.min(1, (now - hit.t0) / 1100), x = 160 + (hit.to[0] - 160) * k, base = 370 + (hit.to[1] - 370) * k, y = base - Math.sin(k * Math.PI) * (hit.kind === 'single' ? 30 : 90);
        hit.pts.push({ x, y, r: 3 }); if (hit.pts.length > 12) hit.pts.shift(); tail(hit.pts, 'rgba(255,216,107,A)'); ball(x, y, 5 - 3 * k); if (k >= 1) hit = null; }
      if (homer > 0) { g.font = 'bold 28px system-ui,sans-serif'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = '#262063'; g.strokeText('HOME RUN!', W / 2, 150); g.fillStyle = '#ffd86b'; g.fillText('HOME RUN!', W / 2, 150); }
    },
  };
}

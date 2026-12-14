// Bowling art: a glossy maple lane in a lit alley. Boards in two tones with the grain, a varnish shine with the ceiling lights
// mirrored down the lane, chrome gutters, darkwood arrows, a brighter pin deck, neon strips down both sides; pins drawn as real
// pins (white with red neck stripes, a shadow and a reflection) that tilt and slide as the physics knocks them, a ball with a
// gradient shine and finger holes that roll and turn with its spin, a fading trail, and STRIKE/SPARE bursts. The lane is
// painted once. With prefers-reduced-motion there is no trail or confetti, only the word.
const STILL = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export function makeArt(g, W, H, dpr, { px, py, sc, LANE }) {
  const half = LANE.width / 2, gut = LANE.gutter + 3;
  const quad = (c, x0, x1, y0, y1) => { c.beginPath(); c.moveTo(px(x0, y0), py(y0)); c.lineTo(px(x1, y0), py(y0)); c.lineTo(px(x1, y1), py(y1)); c.lineTo(px(x0, y1), py(y1)); c.closePath(); };
  const bg = document.createElement('canvas'); bg.width = W * dpr; bg.height = H * dpr; const b = bg.getContext('2d'); b.scale(dpr, dpr);
  let k = b.createLinearGradient(0, 0, 0, H); k.addColorStop(0, '#1a1230'); k.addColorStop(1, '#07060f'); b.fillStyle = k; b.fillRect(0, 0, W, H);
  for (const [s, col] of [[-1, '#ff5fa2'], [1, '#4fe3e3']]) { const x0 = px(s * (gut + 4), 0), x1 = px(s * (gut + 4), 820); b.strokeStyle = col; b.globalAlpha = 0.25; b.lineWidth = 7; b.beginPath(); b.moveTo(x0, py(0)); b.lineTo(x1, py(820)); b.stroke(); b.globalAlpha = 1; b.lineWidth = 2; b.stroke(); }
  for (const s of [-1, 1]) { quad(b, s * half, s * gut, 0, 820); const gg = b.createLinearGradient(px(s * half, 0), 0, px(s * gut, 0), 0); gg.addColorStop(0, '#20232e'); gg.addColorStop(0.5, '#8a90a8'); gg.addColorStop(1, '#2a2d3a'); b.fillStyle = gg; b.fill(); }
  let seed = 3; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const N = 39, bw = LANE.width / N;
  for (let i = 0; i < N; i++) { const x0 = -half + i * bw; quad(b, x0, x0 + bw, 0, 820); const t = i % 2 ? 0 : 6, v = r() * 10; b.fillStyle = 'rgb(' + (226 - t - v) + ',' + (184 - t - v) + ',' + (128 - t - v) + ')'; b.fill(); b.strokeStyle = 'rgba(90,50,20,0.18)'; b.lineWidth = 0.5; b.stroke(); }
  for (let i = 0; i < 140; i++) { const x = -half + r() * LANE.width, y = r() * 800, l = 8 + r() * 30; b.strokeStyle = 'rgba(120,70,30,0.12)'; b.lineWidth = 0.6; b.beginPath(); b.moveTo(px(x, y), py(y)); b.lineTo(px(x, y + l), py(y + l)); b.stroke(); }
  quad(b, -half, half, 690, 820); b.fillStyle = 'rgba(255,240,215,0.22)'; b.fill();
  b.save(); quad(b, -half, half, 0, 820); b.clip();
  const sh = b.createLinearGradient(px(-half, 0), 0, px(half, 0), 0); sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.42, 'rgba(255,255,255,0.18)'); sh.addColorStop(0.5, 'rgba(255,255,255,0.3)'); sh.addColorStop(0.58, 'rgba(255,255,255,0.18)'); sh.addColorStop(1, 'rgba(255,255,255,0)'); b.fillStyle = sh; b.fillRect(0, 0, W, H);
  for (const y of [60, 200, 380, 560, 720]) { const x = px(0, y), yy = py(y), w = 26 * sc(y) / 4; const l = b.createRadialGradient(x, yy, 1, x, yy, w * 2); l.addColorStop(0, 'rgba(255,252,235,0.55)'); l.addColorStop(1, 'rgba(255,252,235,0)'); b.fillStyle = l; b.beginPath(); b.ellipse(x, yy, w * 2, w * 0.7, 0, 0, 7); b.fill(); }
  b.restore();
  b.strokeStyle = '#2b1a10'; b.lineWidth = 2.5; b.beginPath(); b.moveTo(px(-half, 0), py(0)); b.lineTo(px(half, 0), py(0)); b.stroke();
  b.fillStyle = '#6b3d1c'; for (let i = -3; i <= 3; i++) { const x = i * 5.5, y = 180 - Math.abs(i) * 6; b.beginPath(); b.moveTo(px(x, y + 14), py(y + 14)); b.lineTo(px(x - 1.6, y), py(y)); b.lineTo(px(x + 1.6, y), py(y)); b.closePath(); b.fill(); }
  for (let i = -2; i <= 2; i++) { b.beginPath(); b.arc(px(i * 5.5, 84), py(84), 1.6, 0, 7); b.fill(); }
  // a pin: (x, y) is where it stands on the screen, k its size, tilt in radians (0 up)
  const pin = (x, y, k, tilt = 0, alpha = 1) => {
    g.save(); g.globalAlpha = alpha; g.fillStyle = 'rgba(30,15,5,0.35)'; g.beginPath(); g.ellipse(x + Math.sin(tilt) * 6 * k, y + 1, 5 * k + Math.abs(Math.sin(tilt)) * 6 * k, 2 * k, 0, 0, 7); g.fill();
    if (!tilt) { g.globalAlpha = alpha * 0.18; g.translate(x, y); g.scale(k, -k * 0.6); shape(); g.setTransform(1, 0, 0, 1, 0, 0); g.scale(dpr, dpr); g.globalAlpha = alpha; }
    g.translate(x, y); g.rotate(tilt); g.scale(k, k); shape(); g.restore();
  };
  const shape = () => { const p = new Path2D('M0 0 C-5 0 -6 -4 -5.4 -9 C-4.8 -13 -2 -15 -2 -18 C-2 -20 -3.2 -22 -3 -24.5 C-2.8 -27 -1.6 -28 0 -28 C1.6 -28 2.8 -27 3 -24.5 C3.2 -22 2 -20 2 -18 C2 -15 4.8 -13 5.4 -9 C6 -4 5 0 0 0Z');
    const gr = g.createLinearGradient(-6, 0, 6, 0); gr.addColorStop(0, '#d8d4e4'); gr.addColorStop(0.35, '#ffffff'); gr.addColorStop(1, '#bcb8cc'); g.fillStyle = gr; g.fill(p); g.strokeStyle = 'rgba(60,40,80,0.35)'; g.lineWidth = 0.5; g.stroke(p);
    g.fillStyle = '#d0263b'; g.fillRect(-2.3, -20.6, 4.6, 1.2); g.fillRect(-2.2, -18.6, 4.4, 1.2); };
  const trail = [], fx = []; let spinA = 0, lastY = 0, word = null;
  return {
    lane() { g.drawImage(bg, 0, 0, W, H); },
    pins(list, home) { // list: [x, y, state] in lane units; state 1 standing, 2 knocked and falling
      const order = list.map((p, i) => [p, i]).filter(([p]) => p[2]).sort((a, c) => c[0][1] - a[0][1]);
      for (const [p, i] of order) { const k = sc(p[1]) / 3.4, dx = p[0] - (home[i] ? home[i].x : p[0]); pin(px(p[0], p[1]), py(p[1]), k, p[2] === 2 ? Math.sign(dx || (i % 2 ? 1 : -1)) * Math.min(1.45, 0.6 + Math.abs(dx) * 0.12) : 0, p[2] === 2 ? 0.85 : 1); }
    },
    ball(x, y, spin, rolling) { // lane units
      const R = 11 * sc(y) / 5.2, sx = px(x, y), sy = py(y);
      if (rolling) { spinA += (y - lastY) * 0.09 + (spin || 0) * 0.08; trail.push([sx, sy, R]); if (trail.length > 10) trail.shift(); } else trail.length = 0; lastY = y;
      if (!STILL) trail.forEach(([tx, ty, tr], i) => { g.fillStyle = 'rgba(122,167,255,' + (i / trail.length * 0.25) + ')'; g.beginPath(); g.arc(tx, ty, tr * (0.5 + i / trail.length / 2), 0, 7); g.fill(); });
      g.fillStyle = 'rgba(122,167,255,0.18)'; g.beginPath(); g.ellipse(sx, sy + R * 1.5, R * 0.9, R * 0.35, 0, 0, 7); g.fill();
      const gr = g.createRadialGradient(sx - R * 0.35, sy - R * 0.4, R * 0.1, sx, sy, R); gr.addColorStop(0, '#c9dcff'); gr.addColorStop(0.35, '#4d6fe0'); gr.addColorStop(1, '#141a5a'); g.fillStyle = gr; g.beginPath(); g.arc(sx, sy, R, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,95,162,0.55)'; g.lineWidth = R * 0.12; g.beginPath(); g.arc(sx, sy, R * 0.72, spinA * 0.7, spinA * 0.7 + 1.6); g.stroke();
      const ox = Math.cos(spinA) * R * 0.35, oy = Math.sin(spinA) * R * 0.2 - R * 0.15; g.fillStyle = '#07060f';
      for (const [hx, hy] of [[-0.28, -0.1], [0.28, -0.1], [0, 0.35]]) { const a = Math.cos(spinA), bx = sx + ox + (hx * a - hy * Math.sin(spinA)) * R * 0.6, by = sy + oy + (hx * Math.sin(spinA) + hy * a) * R * 0.5; g.beginPath(); g.arc(bx, by, R * 0.11, 0, 7); g.fill(); }
    },
    celebrate(kind) { word = { text: kind === 'Strike!' ? 'STRIKE!' : 'SPARE!', t0: performance.now(), col: kind === 'Strike!' ? '#ffd86b' : '#4fe3e3' };
      if (!STILL) for (let i = 0; i < 60; i++) fx.push({ x: W / 2, y: 130, vx: (Math.random() - 0.5) * 260, vy: -60 - Math.random() * 200, c: ['#ffd86b', '#ff5fa2', '#4fe3e3', '#f2eeff', '#7bd389'][i % 5], life: 1.4 }); },
    overlay(now, dt) {
      for (const f of fx) { f.life -= dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 320 * dt; if (f.life > 0) { g.globalAlpha = Math.min(1, f.life); g.fillStyle = f.c; g.fillRect(f.x, f.y, 3, 5); } }
      g.globalAlpha = 1; for (let i = fx.length - 1; i >= 0; i--) if (fx[i].life <= 0) fx.splice(i, 1);
      if (word) { const a = (now - word.t0) / 1000; if (a > 1.8) { word = null; return fx.length > 0; } const z = STILL ? 1 : Math.min(1, a * 5) * (1 + Math.max(0, 0.2 - a) * 2);
        g.save(); g.translate(W / 2, 120); g.scale(z, z); g.font = 'italic 900 44px system-ui,sans-serif'; g.textAlign = 'center'; g.lineWidth = 6; g.strokeStyle = '#1a1230'; g.strokeText(word.text, 0, 0); g.fillStyle = word.col; g.fillText(word.text, 0, 0); g.restore(); return true; }
      return fx.length > 0;
    },
  };
}

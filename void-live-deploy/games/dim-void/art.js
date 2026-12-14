// Dim the Verse's picture: a rack of glass lamps in a dark panel. A lit lamp glows warm and spills light on its neighbours; a dim one is
// dark glass with a faint rim. Lamps fade between lit and dim, and the hint lamp pulses. Drawn at the screen's own size.
// prefers-reduced-motion: lamps switch at once, the hint is a steady ring.
export function makeArt(c, g, reduce, N) {
  let W = 300, H = 300, dpr = 1, T = 60, ox = 0, oy = 0; const lv = Array.from({ length: N }, () => Array(N).fill(0));
  function resize(top, bottom) {
    dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c.style.width = W + 'px'; c.style.height = H + 'px';
    T = Math.floor(Math.min((W - 40) / N, (H - top - bottom - 10) / N, 110)); ox = Math.round((W - N * T) / 2); oy = Math.round(top + (H - top - bottom - N * T) / 2);
  }
  const cellAt = (px, py) => [Math.floor((px - ox) / T), Math.floor((py - oy) / T)];
  function draw(S, now) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = g.createRadialGradient(W / 2, H * 0.45, 10, W / 2, H / 2, Math.max(W, H) * 0.75); bg.addColorStop(0, '#1d2448'); bg.addColorStop(1, '#070a18'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const want = S.grid[y][x] ? 1 : 0; lv[y][x] = reduce ? want : lv[y][x] + (want - lv[y][x]) * 0.22; }
    g.save(); g.shadowColor = '#000b'; g.shadowBlur = 22; g.shadowOffsetY = 8; g.fillStyle = '#10163a'; g.beginPath(); g.roundRect(ox - 10, oy - 10, N * T + 20, N * T + 20, 18); g.fill(); g.restore();
    g.strokeStyle = '#33407e'; g.lineWidth = 2; g.beginPath(); g.roundRect(ox - 10, oy - 10, N * T + 20, N * T + 20, 18); g.stroke();
    g.globalCompositeOperation = 'lighter';
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const l = lv[y][x]; if (l < 0.02) continue; const cx = ox + (x + 0.5) * T, cy = oy + (y + 0.5) * T, gr = g.createRadialGradient(cx, cy, 0, cx, cy, T * 1.15); gr.addColorStop(0, 'rgba(255,200,110,' + 0.34 * l + ')'); gr.addColorStop(1, 'rgba(255,200,110,0)'); g.fillStyle = gr; g.fillRect(cx - T * 1.2, cy - T * 1.2, T * 2.4, T * 2.4); }
    g.globalCompositeOperation = 'source-over';
    const R = T * 0.37;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const l = lv[y][x], cx = ox + (x + 0.5) * T, cy = oy + (y + 0.5) * T;
      g.fillStyle = '#0b1030'; g.beginPath(); g.roundRect(cx - T * 0.45, cy - T * 0.45, T * 0.9, T * 0.9, T * 0.16); g.fill();
      const gr = g.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R * 1.05);
      gr.addColorStop(0, l > 0.5 ? '#fffbe6' : '#39447a'); gr.addColorStop(0.45, l > 0.5 ? '#ffd27a' : '#1d2652'); gr.addColorStop(1, l > 0.5 ? '#e08a1e' : '#0f1534');
      g.save(); if (l > 0.02) { g.shadowColor = '#ffb94a'; g.shadowBlur = R * 1.1 * l; } g.globalAlpha = 0.55 + 0.45 * Math.max(l, 0.0); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill(); g.restore();
      g.strokeStyle = l > 0.5 ? 'rgba(255,240,200,.8)' : 'rgba(120,140,220,.45)'; g.lineWidth = Math.max(1.5, T * 0.03); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke();
      g.fillStyle = 'rgba(255,255,255,' + (0.16 + 0.3 * l) + ')'; g.beginPath(); g.ellipse(cx - R * 0.3, cy - R * 0.42, R * 0.3, R * 0.16, -0.5, 0, 7); g.fill();
    }
    if (S.hint) { const k = reduce ? 1 : 0.6 + 0.4 * Math.sin(now / 220), [hx, hy] = S.hint; g.strokeStyle = 'rgba(122,167,255,' + k + ')'; g.shadowColor = '#7aa7ff'; g.shadowBlur = 14; g.lineWidth = 3; g.beginPath(); g.roundRect(ox + hx * T + 3, oy + hy * T + 3, T - 6, T - 6, T * 0.18); g.stroke(); g.shadowColor = 'transparent'; }
  }
  return { resize, draw, cellAt };
}

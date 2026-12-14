// Merge Verse's picture: a rounded slate board with glossy jewel tiles that slide, pop when they fuse and grow in when they appear;
// gold star tiles glow and turn slowly. Drawn at the screen's own size. prefers-reduced-motion: tiles jump, no pop, no turning.
const MOVE = 0.11, POP = 0.16;
const mix = (hex, to, k) => { const n = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const a = n(hex), b = n(to); return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
const ease = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
export function makeArt(c, g, reduce, tileFill, N) {
  let W = 300, H = 300, dpr = 1, size = 280, ox = 0, oy = 0, gap = 8, T = 60;
  function resize(top, bottom) {
    dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c.style.width = W + 'px'; c.style.height = H + 'px';
    size = Math.floor(Math.min(W - 24, H - top - bottom, 560)); gap = Math.round(size * 0.028); T = (size - gap * (N + 1)) / N; ox = (W - size) / 2; oy = top + (H - top - bottom - size) / 2;
  }
  const cellXY = (x, y) => [ox + gap + x * (T + gap), oy + gap + y * (T + gap)];
  function tile(px, py, v, scale, t) {
    const star = v < 0, col = star ? '#ffc94a' : tileFill(v), s = T * scale, x = px + (T - s) / 2, y = py + (T - s) / 2, r = s * 0.16;
    g.save(); g.shadowColor = star ? '#ffb300' : '#0008'; g.shadowBlur = star ? s * 0.35 : s * 0.12; g.shadowOffsetY = star ? 0 : s * 0.05;
    const gr = g.createLinearGradient(x, y, x, y + s); gr.addColorStop(0, mix(col, '#ffffff', 0.28)); gr.addColorStop(0.55, col); gr.addColorStop(1, mix(col, '#000000', 0.32));
    g.fillStyle = gr; g.beginPath(); g.roundRect(x, y, s, s, r); g.fill(); g.restore();
    g.save(); g.beginPath(); g.roundRect(x, y, s, s, r); g.clip(); g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.ellipse(x + s * 0.5, y - s * 0.1, s * 0.75, s * 0.42, 0, 0, 7); g.fill(); g.restore();
    g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = Math.max(1, s * 0.02); g.beginPath(); g.roundRect(x + 0.5, y + 0.5, s - 1, s - 1, r); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (star) { g.save(); g.translate(x + s / 2, y + s / 2); g.rotate(reduce ? 0 : t * 0.6); g.fillStyle = '#7a4a00'; g.font = '700 ' + s * 0.62 + 'px system-ui,sans-serif'; g.fillText('★', 0, s * 0.03); g.restore(); }
    else { const a = Math.abs(v), d = String(a).length; g.fillStyle = a < 8 ? '#f4f7ff' : '#fff'; g.shadowColor = '#0006'; g.shadowBlur = s * 0.04; g.shadowOffsetY = s * 0.02; g.font = '800 ' + s * (d > 3 ? 0.3 : d > 2 ? 0.38 : d > 1 ? 0.46 : 0.55) + 'px system-ui,sans-serif'; g.fillText(String(a), x + s / 2, y + s / 2 + s * 0.03); g.shadowColor = 'transparent'; }
  }
  function draw(S, anim, now) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = g.createRadialGradient(W / 2, H * 0.4, 20, W / 2, H / 2, Math.max(W, H) * 0.8); bg.addColorStop(0, '#26305a'); bg.addColorStop(1, '#0b0f22'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.save(); g.shadowColor = '#000a'; g.shadowBlur = 24; g.shadowOffsetY = 8; g.fillStyle = '#1a2142'; g.beginPath(); g.roundRect(ox, oy, size, size, size * 0.045); g.fill(); g.restore();
    g.strokeStyle = '#3a4880'; g.lineWidth = 2; g.beginPath(); g.roundRect(ox, oy, size, size, size * 0.045); g.stroke();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const [px, py] = cellXY(x, y); g.fillStyle = '#10152e'; g.beginPath(); g.roundRect(px, py, T, T, T * 0.16); g.fill(); }
    const t = now / 1000, k = anim ? (now - anim.t0) / 1000 : 9, sliding = !reduce && anim && k < MOVE, skip = new Set();
    if (sliding) { for (const m of anim.moves) if (!anim.merged.has(m.tx + ',' + m.ty)) skip.add(m.tx + ',' + m.ty); if (anim.spawn) skip.add(anim.spawn.join(',')); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let v = S.grid[y][x]; if (!v || skip.has(x + ',' + y)) continue; if (sliding && anim.merged.has(x + ',' + y)) v = v < 0 ? v / 2 : v / 2; const [px, py] = cellXY(x, y);
      let sc = 1; if (!reduce && anim) { if (anim.merged.has(x + ',' + y) && k >= MOVE) { const u = (k - MOVE) / POP; sc = u < 1 ? 1 + 0.16 * Math.sin(Math.min(1, u) * Math.PI) : 1; } if (anim.spawn && anim.spawn[0] === x && anim.spawn[1] === y) { const u = (k - MOVE) / POP; sc = u < 0 ? 0 : ease(u); } }
      if (sc > 0) tile(px, py, v, sc, t);
    }
    if (sliding) for (const m of anim.moves) { const u = ease(k / MOVE), [ax, ay] = cellXY(m.fx, m.fy), [bx, by] = cellXY(m.tx, m.ty); tile(ax + (bx - ax) * u, ay + (by - ay) * u, m.v, 1, t); }
  }
  return { resize, draw };
}

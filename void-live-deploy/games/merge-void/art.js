// Merge Verse's picture: a rounded slate board with cut-gem tiles (faceted, a different gem colour for each value, twinkling) that slide, pop when they fuse and grow in when they appear;
// gold star tiles are star-cut gems that glow and turn slowly. Drawn at the screen's own size. prefers-reduced-motion: tiles jump, no pop, no turning.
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
  const PAL = ['#2f7bff', '#17b862', '#f5a312', '#ef3b4a', '#a64dff', '#12bfd6', '#f0489e', '#d9c20a', '#12b79a', '#dfe8f5', '#ffd23a'];
  const poly = (p) => { g.beginPath(); g.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1]); g.closePath(); };
  const oct = (x, y, s, c) => [[x + c, y], [x + s - c, y], [x + s, y + c], [x + s, y + s - c], [x + s - c, y + s], [x + c, y + s], [x, y + s - c], [x, y + c]];
  function spark(cx, cy, r, a) { if (a <= 0.02) return; g.save(); g.globalAlpha = Math.min(1, a); g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = r; g.beginPath(); for (let i = 0; i < 8; i++) { const q = i * Math.PI / 4, rad = i % 2 ? r * 0.22 : r; g.lineTo(cx + Math.cos(q) * rad, cy + Math.sin(q) * rad); } g.closePath(); g.fill(); g.restore(); }
  function tile(px, py, v, scale, t) {
    const star = v < 0, a = Math.abs(v), k = Math.max(0, Math.round(Math.log2(a)) - 1), col = star ? '#ffc228' : PAL[k % PAL.length], s = T * scale, x = px + (T - s) / 2, y = py + (T - s) / 2, seed = k * 1.7 + (star ? 4 : 0);
    g.save(); g.shadowColor = star ? '#ffb300' : col; g.shadowBlur = s * (star ? 0.38 : 0.2); g.shadowOffsetY = star ? 0 : s * 0.04; g.fillStyle = mix(col, '#000000', 0.45); poly(star ? [[x + s / 2, y]] : oct(x, y, s, s * 0.2)); if (!star) g.fill(); g.restore();
    if (star) {
      const cx = x + s / 2, cy = y + s / 2, rot = reduce ? 0 : t * 0.5, pts = [];
      for (let i = 0; i < 16; i++) { const q = rot + i * Math.PI / 8 - Math.PI / 2; pts.push([cx + Math.cos(q) * s * (i % 2 ? 0.27 : 0.5), cy + Math.sin(q) * s * (i % 2 ? 0.27 : 0.5)]); }
      g.save(); g.shadowColor = '#ffb300'; g.shadowBlur = s * 0.35; g.fillStyle = '#b8780a'; poly(pts); g.fill(); g.restore();
      for (let i = 0; i < 16; i++) { const p0 = pts[i], p1 = pts[(i + 1) % 16], L = Math.cos((i - 5) * Math.PI / 8); g.fillStyle = mix(col, L > 0 ? '#ffffff' : '#7a3d00', Math.abs(L) * 0.6); poly([[cx, cy], p0, p1]); g.fill(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = Math.max(1, s * 0.012); g.stroke(); }
      g.fillStyle = '#fff6c8'; g.beginPath(); g.arc(cx, cy, s * 0.07, 0, 7); g.fill(); spark(x + s * 0.3, y + s * 0.3, s * 0.2, reduce ? 0.8 : 0.5 + 0.5 * Math.sin(t * 3 + seed));
      return;
    }
    const o = oct(x, y, s, s * 0.2), ins = s * 0.19, inn = oct(x + ins, y + ins, s - ins * 2, s * 0.1), cx = x + s / 2, cy = y + s / 2;
    g.fillStyle = col; poly(o); g.fill();
    for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, mx = (o[i][0] + o[j][0]) / 2 - cx, my = (o[i][1] + o[j][1]) / 2 - cy, L = Math.cos(Math.atan2(my, mx) + 2.356); g.fillStyle = mix(col, L > 0 ? '#ffffff' : '#000000', Math.abs(L) * (L > 0 ? 0.55 : 0.5)); poly([o[i], o[j], inn[j], inn[i]]); g.fill(); g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = Math.max(1, s * 0.012); g.stroke(); }
    const tg = g.createLinearGradient(x + ins, y + ins, x + s - ins, y + s - ins); tg.addColorStop(0, mix(col, '#ffffff', 0.42)); tg.addColorStop(0.5, col); tg.addColorStop(1, mix(col, '#000000', 0.28)); g.fillStyle = tg; poly(inn); g.fill();
    g.save(); poly(inn); g.clip(); g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.moveTo(x + s * 0.2, y + s * 0.62); g.lineTo(x + s * 0.55, y + s * 0.2); g.lineTo(x + s * 0.68, y + s * 0.2); g.lineTo(x + s * 0.3, y + s * 0.75); g.fill(); g.restore();
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = Math.max(1, s * 0.015); poly(o); g.stroke();
    const d = String(a).length; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 ' + s * (d > 3 ? 0.27 : d > 2 ? 0.33 : d > 1 ? 0.4 : 0.46) + 'px system-ui,sans-serif'; g.lineJoin = 'round'; g.lineWidth = s * 0.07; g.strokeStyle = mix(col, '#000000', 0.55); g.strokeText(String(a), cx, cy + s * 0.02); g.fillStyle = '#fff'; g.fillText(String(a), cx, cy + s * 0.02);
    spark(x + s * 0.22, y + s * 0.22, s * 0.2, reduce ? 0.8 : 0.45 + 0.55 * Math.sin(t * 2.6 + seed)); spark(x + s * 0.78, y + s * 0.74, s * 0.11, reduce ? 0 : 0.5 * Math.sin(t * 3.3 + seed * 2.1) );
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

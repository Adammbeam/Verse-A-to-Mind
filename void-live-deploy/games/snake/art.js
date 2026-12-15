// Verse Snake's picture: a dusk meadow board, a smooth green snake that glides between cells, dark berries, a golden apple that glows, a
// flicking tongue, bite sparkles and a dull, shaken snake when a run ends. Drawn at the screen's real pixel size (no blown-up pixels).
// prefers-reduced-motion: no tongue flick, no sparkles, no bob, no shake.
export function makeArt(c, g, reduce) {
  let GW = 20, GH = 12, cell = 32, ox = 0, oy = 0, dpr = 1, W = 300, H = 300, board = null; const parts = [];
  const rnd = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  function paintBoard() {
    board = document.createElement('canvas'); board.width = Math.ceil(GW * cell); board.height = Math.ceil(GH * cell);
    const b = board.getContext('2d');
    for (let x = 0; x < GW; x++) for (let y = 0; y < GH; y++) {
      const a = (x + y) % 2; b.fillStyle = a ? '#2e4535' : '#355040'; b.fillRect(x * cell, y * cell, cell + 1, cell + 1);
      const n = 3 + Math.floor(rnd(x * 31 + y) * 3);
      for (let i = 0; i < n; i++) { const r = rnd(x * 97 + y * 13 + i * 7), s = rnd(x * 5 + y * 71 + i * 3); b.fillStyle = a ? 'rgba(8,16,12,.35)' : 'rgba(150,200,140,.12)'; b.fillRect(x * cell + r * cell, y * cell + s * cell, Math.max(1, cell / 16), cell / 7); }
      if (rnd(x * 211 + y * 17) > 0.93) { const fx = x * cell + cell * (0.2 + 0.6 * rnd(x + y * 3)), fy = y * cell + cell * (0.2 + 0.6 * rnd(x * 3 + y)); b.fillStyle = 'rgba(232,234,242,.35)'; for (let k = 0; k < 5; k++) { b.beginPath(); b.arc(fx + Math.cos(k * 1.256) * cell * 0.07, fy + Math.sin(k * 1.256) * cell * 0.07, cell * 0.045, 0, 7); b.fill(); } b.fillStyle = '#f2c777'; b.beginPath(); b.arc(fx, fy, cell * 0.04, 0, 7); b.fill(); }
    }
  }
  function resize(gw, gh, top, bottom) {
    GW = gw; GH = gh; dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight;
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c.style.width = W + 'px'; c.style.height = H + 'px';
    cell = Math.floor(Math.min((W - 16) / GW, (H - top - bottom) / GH) * dpr) / dpr; ox = (W - GW * cell) / 2; oy = top + (H - top - bottom - GH * cell) / 2; paintBoard();
  }
  const P = (x, y) => [ox + (x + 0.5) * cell, oy + (y + 0.5) * cell];
  const wrapD = (a, b, n) => { let d = b - a; if (d > n / 2) d -= n; if (d < -n / 2) d += n; return d; };
  function eat(x, y, golden) { if (reduce) return; const [px, py] = P(x, y); for (let i = 0; i < (golden ? 22 : 12); i++) { const a = Math.random() * 6.283, v = 40 + Math.random() * 130; parts.push({ x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, life: 1, col: golden ? '#f2c777' : '#c9566b' }); } }
  function draw(S, t, prog, dt) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bgr = g.createLinearGradient(0, 0, 0, H); bgr.addColorStop(0, '#141826'); bgr.addColorStop(1, '#0b0d14'); g.fillStyle = bgr; g.fillRect(0, 0, W, H);
    const dead = S.over, sh = dead && !reduce ? Math.sin(t * 60) * Math.max(0, 1 - (t - S.overAt) * 2) * 4 : 0;
    g.save(); g.translate(sh, 0);
    g.shadowColor = '#0007'; g.shadowBlur = 18; g.shadowOffsetY = 6; g.fillStyle = '#2b3350'; g.beginPath(); g.roundRect(ox - 6, oy - 6, GW * cell + 12, GH * cell + 12, 8); g.fill(); g.shadowColor = 'transparent';
    g.beginPath(); g.roundRect(ox, oy, GW * cell, GH * cell, 4); g.save(); g.clip(); g.drawImage(board, ox, oy, GW * cell, GH * cell);
    // obstacles: trimmed garden hedges, grey rocks with moss, and ponds with a sandy rim and ripples
    if (S.walls && S.walls.size) { const kindOf = (x, y) => S.walls.get(x + ',' + y); for (const [key, kind] of S.walls) { const [x, y] = key.split(',').map(Number), px = ox + x * cell, py = oy + y * cell, m = cell * 0.08;
      if (kind === 'pond') { g.fillStyle = '#5e5a48'; g.fillRect(px, py, cell + 1, cell + 1); g.fillStyle = '#1f5a7a'; g.beginPath(); g.roundRect(px + m, py + m, cell - 2 * m + 1, cell - 2 * m + 1, cell * 0.3); g.fill(); g.strokeStyle = '#9ad0e0aa'; g.lineWidth = Math.max(1, cell * 0.04); const o = reduce ? 0 : Math.sin(t * 2 + x + y) * cell * 0.05; g.beginPath(); g.moveTo(px + cell * 0.25, py + cell * 0.45 + o); g.quadraticCurveTo(px + cell * 0.5, py + cell * 0.35 + o, px + cell * 0.75, py + cell * 0.45 + o); g.stroke(); }
      else if (kind === 'rock') { g.fillStyle = '#0004'; g.beginPath(); g.ellipse(px + cell * 0.52, py + cell * 0.8, cell * 0.36, cell * 0.1, 0, 0, 7); g.fill(); const rg = g.createLinearGradient(px, py + cell * 0.15, px, py + cell * 0.85); rg.addColorStop(0, '#6a7490'); rg.addColorStop(1, '#2e3548'); g.fillStyle = rg; g.beginPath(); g.moveTo(px + cell * 0.14, py + cell * 0.78); g.lineTo(px + cell * 0.24, py + cell * 0.34); g.lineTo(px + cell * 0.5, py + cell * 0.16); g.lineTo(px + cell * 0.78, py + cell * 0.32); g.lineTo(px + cell * 0.88, py + cell * 0.78); g.closePath(); g.fill(); g.fillStyle = '#6aa84f'; g.beginPath(); g.ellipse(px + cell * 0.42, py + cell * 0.36, cell * 0.14, cell * 0.07, -0.4, 0, 7); g.fill(); }
      else { const up = kindOf(x, y - 1) === 'hedge', dn = kindOf(x, y + 1) === 'hedge', lf = kindOf(x - 1, y) === 'hedge', rt = kindOf(x + 1, y) === 'hedge'; g.fillStyle = '#0003'; g.fillRect(px + m, py + cell * 0.8, cell - m, cell * 0.16); const hg = g.createLinearGradient(px, py, px, py + cell); hg.addColorStop(0, '#2f5f3a'); hg.addColorStop(1, '#173a24'); g.fillStyle = hg; g.beginPath(); g.roundRect(px + (lf ? 0 : m), py + (up ? 0 : m), cell - (lf ? 0 : m) - (rt ? 0 : m) + 1, cell - (up ? 0 : m) - (dn ? 0 : m), cell * 0.22); g.fill(); g.fillStyle = '#6e9a5b66'; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(px + cell * (0.25 + (i % 2) * 0.45), py + cell * (0.3 + Math.floor(i / 2) * 0.36), cell * 0.035, 0, 7); g.fill(); } }
    } }
    // the snake, as one smooth tube through the cell centres; the head and tail glide toward the next cell
    const pts = S.body.map((b) => ({ x: b[0], y: b[1] })), n = pts.length, k = dead ? 1 : prog;
    if (n > 1) { const h = pts[0], p = pts[1]; h.x = p.x + wrapD(p.x, h.x, GW) * k; h.y = p.y + wrapD(p.y, h.y, GH) * k; }
    if (n > 2 && !S.grew && !dead) { const q = pts[n - 1], r = pts[n - 2]; q.x += wrapD(q.x, r.x, GW) * k; q.y += wrapD(q.y, r.y, GH) * k; }
    const tone = dead ? ['#4a5a4a', '#6b7c6b', '#8a9a8a'] : ['#0e241c', '#3f9a70', '#a6e8c0'];
    const stroke = (w, col, dx = 0, dy = 0) => { g.lineWidth = w; g.strokeStyle = col; g.lineCap = g.lineJoin = 'round'; let open = false;
      for (let i = n - 1; i >= 0; i--) { const [x, y] = P(pts[i].x + dx, pts[i].y + dy), nx = i < n - 1 ? pts[i + 1] : null;
        if (nx && (Math.abs(nx.x - pts[i].x) > 1.5 || Math.abs(nx.y - pts[i].y) > 1.5)) { if (open) g.stroke(); open = false; }
        if (!open) { g.beginPath(); g.moveTo(x, y); open = true; } else g.lineTo(x, y); } if (open) { g.lineTo(...P(pts[0].x + dx, pts[0].y + dy)); g.stroke(); } };
    g.save(); g.globalAlpha = 0.25; stroke(cell * 0.8, '#000', 0.04, 0.1); g.restore();
    stroke(cell * 0.82, tone[0]); stroke(cell * 0.68, tone[1]); stroke(cell * 0.24, tone[2], 0, -0.1);
    g.fillStyle = tone[0]; for (let i = 2; i < n - 1; i += 2) { const [x, y] = P(pts[i].x, pts[i].y); g.globalAlpha = 0.5; g.beginPath(); g.ellipse(x, y, cell * 0.16, cell * 0.1, 0, 0, 7); g.fill(); g.globalAlpha = 1; }
    // the head: eyes face the way it is going, the tongue flicks
    const [hx, hy] = P(pts[0].x, pts[0].y), d = S.dir, px = -d[1], py = d[0];
    g.fillStyle = tone[1]; g.strokeStyle = tone[0]; g.lineWidth = cell * 0.06; g.beginPath(); g.ellipse(hx + d[0] * cell * 0.06, hy + d[1] * cell * 0.06, cell * (d[0] ? 0.5 : 0.44), cell * (d[1] ? 0.5 : 0.44), 0, 0, 7); g.fill(); g.stroke();
    if (!dead && !reduce && Math.sin(t * 7) > 0.55) { const tx = hx + d[0] * cell * 0.5, ty = hy + d[1] * cell * 0.5; g.strokeStyle = '#c9566b'; g.lineWidth = cell * 0.07; g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx + d[0] * cell * 0.28, ty + d[1] * cell * 0.28); g.moveTo(tx + d[0] * cell * 0.28, ty + d[1] * cell * 0.28); g.lineTo(tx + d[0] * cell * 0.4 + px * cell * 0.1, ty + d[1] * cell * 0.4 + py * cell * 0.1); g.moveTo(tx + d[0] * cell * 0.28, ty + d[1] * cell * 0.28); g.lineTo(tx + d[0] * cell * 0.4 - px * cell * 0.1, ty + d[1] * cell * 0.4 - py * cell * 0.1); g.stroke(); }
    for (const s of [-1, 1]) { const ex = hx + d[0] * cell * 0.14 + px * s * cell * 0.2, ey = hy + d[1] * cell * 0.14 + py * s * cell * 0.2;
      g.fillStyle = '#f2c777'; g.beginPath(); g.arc(ex, ey, cell * 0.08, 0, 7); g.fill(); g.fillStyle = dead ? '#999' : '#111'; if (dead) { g.strokeStyle = '#222'; g.lineWidth = cell * 0.04; g.beginPath(); g.moveTo(ex - 3, ey - 3); g.lineTo(ex + 3, ey + 3); g.moveTo(ex + 3, ey - 3); g.lineTo(ex - 3, ey + 3); g.stroke(); } else { g.beginPath(); g.arc(ex + d[0] * cell * 0.04, ey + d[1] * cell * 0.04, cell * 0.035, 0, 7); g.fill(); } }
    // the fruit: a red apple with a leaf, or a golden one (worth three) that glows
    const [fx, fy0] = P(S.food[0], S.food[1]), fy = fy0 + (reduce ? 0 : Math.sin(t * 3) * cell * 0.03), R = cell * 0.36;
    g.save(); g.fillStyle = '#0004'; g.beginPath(); g.ellipse(fx, fy0 + R * 0.95, R * 0.8, R * 0.25, 0, 0, 7); g.fill(); g.restore();
    if (S.golden) { g.save(); g.shadowColor = '#f2c777'; g.shadowBlur = cell * (reduce ? 0.5 : 0.5 + 0.25 * Math.sin(t * 5)); }
    const ag = g.createRadialGradient(fx - R * 0.35, fy - R * 0.4, R * 0.1, fx, fy, R * 1.1); if (S.golden) { ag.addColorStop(0, '#fff1c9'); ag.addColorStop(0.5, '#f2c777'); ag.addColorStop(1, '#9a7326'); } else { ag.addColorStop(0, '#e08a9a'); ag.addColorStop(0.5, '#b8445c'); ag.addColorStop(1, '#5e1a30'); }
    g.fillStyle = ag; g.beginPath(); g.arc(fx - R * 0.22, fy, R * 0.82, 0, 7); g.arc(fx + R * 0.22, fy, R * 0.82, 0, 7); g.fill(); if (S.golden) g.restore();
    g.strokeStyle = '#4a3a28'; g.lineWidth = cell * 0.06; g.beginPath(); g.moveTo(fx, fy - R * 0.55); g.lineTo(fx + R * 0.12, fy - R * 1.05); g.stroke();
    g.fillStyle = '#3f8a50'; g.beginPath(); g.ellipse(fx + R * 0.42, fy - R * 0.85, R * 0.38, R * 0.17, -0.5, 0, 7); g.fill(); g.fillStyle = '#fff9'; g.beginPath(); g.ellipse(fx - R * 0.42, fy - R * 0.25, R * 0.16, R * 0.3, 0.5, 0, 7); g.fill();
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.life -= dt * 1.6; if (p.life <= 0) { parts.splice(i, 1); continue; } g.globalAlpha = p.life; g.fillStyle = p.col; g.beginPath(); g.arc(p.x, p.y, cell * 0.07 * p.life + 1, 0, 7); g.fill(); g.globalAlpha = 1; }
    g.restore(); g.restore();
    if (S.paused) { g.fillStyle = '#000a'; g.fillRect(0, 0, W, H); g.fillStyle = '#e8eaf2'; g.font = '600 26px "Space Grotesk",system-ui,sans-serif'; g.textAlign = 'center'; g.fillText('Paused', W / 2, H / 2); g.textAlign = 'left'; }
  }
  return { resize, draw, eat, get size() { return { GW, GH, cell }; } };
}

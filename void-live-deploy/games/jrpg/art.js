// Verse JRPG's picture: a colourful outdoor world. Towns have grass, cobble paths, red-roofed houses, trees, a pond and townsfolk;
// the road is an overworld of grass, flowers, forests, lakes, mountains and sandy shores; the dungeon is torch-lit stone.
// Battles play out on bright backdrops that match the place: a sunny meadow, a lakeside, or a torch-lit cave with lava.
// Drawn at the screen's real size; the camera follows the hero. prefers-reduced-motion: no bobbing, ripples, flicker or sway.
export function makeArt(c, g, reduce) {
  let W = 300, H = 300, dpr = 1, cell = 40, atlas = {}, topR = 60, botR = 72, lastCell = 0;
  const rnd = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  const solid = (ch) => '#~T^'.includes(ch);
  function ground(kind, v) {
    const k = document.createElement('canvas'); k.width = k.height = Math.ceil(cell); const b = k.getContext('2d'), s = cell;
    if (kind === 'path') { b.fillStyle = '#d9bf8a'; b.fillRect(0, 0, s, s); for (let i = 0; i < 7; i++) { b.fillStyle = ['#cdb07a', '#e6d0a0', '#c3a56e'][i % 3]; b.beginPath(); b.ellipse(rnd(i * 3 + v * 9) * s, rnd(i * 7 + v * 5 + 1) * s, s * 0.13, s * 0.09, rnd(i) * 3, 0, 7); b.fill(); } return k; }
    if (kind === 'dgrass') { b.fillStyle = v ? '#3d3a5c' : '#443f66'; b.fillRect(0, 0, s, s); for (let i = 0; i < 6; i++) { b.fillStyle = '#00000033'; b.fillRect(rnd(i + v * 3) * s, rnd(i * 2 + 5 + v) * s, s * 0.2, 2); } return k; }
    const gr = b.createLinearGradient(0, 0, s, s); gr.addColorStop(0, v ? '#6cc24a' : '#74ca50'); gr.addColorStop(1, v ? '#5cb33e' : '#63ba44'); b.fillStyle = gr; b.fillRect(0, 0, s, s);
    b.strokeStyle = '#3f8f2c99'; b.lineWidth = Math.max(1, s * 0.035);
    for (let i = 0; i < 6; i++) { const x = rnd(i * 3 + v * 11) * s, y = rnd(i * 5 + v * 7 + 2) * s; b.beginPath(); b.moveTo(x, y); b.lineTo(x + s * 0.04, y - s * 0.1); b.moveTo(x + s * 0.05, y); b.lineTo(x + s * 0.08, y - s * 0.08); b.stroke(); }
    if (kind === 'flower') { const cols = ['#ff5f8a', '#ffe14d', '#ffffff', '#b07cff']; for (let i = 0; i < 3; i++) { const x = (0.2 + rnd(i + v * 4) * 0.6) * s, y = (0.2 + rnd(i * 3 + v + 2) * 0.6) * s; b.fillStyle = cols[(i + v) % 4]; for (let q = 0; q < 5; q++) { b.beginPath(); b.arc(x + Math.cos(q * 1.257) * s * 0.045, y + Math.sin(q * 1.257) * s * 0.045, s * 0.04, 0, 7); b.fill(); } b.fillStyle = '#ffb020'; b.beginPath(); b.arc(x, y, s * 0.025, 0, 7); b.fill(); } }
    return k;
  }
  function resize() {
    dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; const phone = W < 720 || matchMedia('(pointer:coarse)').matches;
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c.style.width = W + 'px'; c.style.height = H + 'px'; c.style.left = c.style.top = '0px';
    topR = phone ? 96 : 60; botR = phone ? 300 : 84; cell = phone ? 40 : 52; lastCell = 0;
  }
  function sprite(kind, x, y, s, t, face) {
    const bob = reduce ? 0 : Math.sin(t * 5 + x) * s * 0.03, big = kind === 'boss' ? 1.25 : 1; x += s * (1 - big) / 2; y += s * (1 - big); s *= big;
    g.fillStyle = '#0005'; g.beginPath(); g.ellipse(x + s / 2, y + s * 0.9, s * 0.3, s * 0.09, 0, 0, 7); g.fill();
    const robe = { hero: ['#ffd166', '#d98a1c'], npc: ['#b58cff', '#6a45d6'], boss: ['#ff5a72', '#9c1834'], ally: ['#5fe0c8', '#1c9a84'], folk: ['#ff8f6b', '#c94a33'], folk2: ['#6fc3ff', '#2a6fc4'] }[kind] || ['#7aa7ff', '#2b4fa8'];
    const body = g.createLinearGradient(x, y + s * 0.4, x, y + s * 0.9); body.addColorStop(0, robe[0]); body.addColorStop(1, robe[1]);
    g.fillStyle = body; g.beginPath(); g.moveTo(x + s * 0.3, y + s * 0.88 + bob); g.lineTo(x + s * 0.36, y + s * 0.42 + bob); g.quadraticCurveTo(x + s / 2, y + s * 0.34 + bob, x + s * 0.64, y + s * 0.42 + bob); g.lineTo(x + s * 0.7, y + s * 0.88 + bob); g.closePath(); g.fill();
    if (kind === 'hero') { g.fillStyle = '#3d7bff'; g.fillRect(x + s * 0.36, y + s * 0.43 + bob, s * 0.28, s * 0.07); g.fillStyle = '#7a3b12'; g.fillRect(x + s * 0.42, y + s * 0.62 + bob, s * 0.16, s * 0.05); }
    g.fillStyle = '#f6d3ab'; g.beginPath(); g.arc(x + s / 2, y + s * 0.3 + bob, s * 0.17, 0, 7); g.fill();
    g.fillStyle = kind === 'hero' ? '#6b3b1c' : kind === 'boss' ? '#2a0a14' : kind === 'folk2' ? '#d9a13b' : '#3a2a6a'; g.beginPath(); g.arc(x + s / 2, y + s * 0.26 + bob, s * 0.18, Math.PI, 0); g.fill();
    if (kind === 'boss') { g.fillStyle = '#f4e9c8'; for (const q of [-1, 1]) { g.beginPath(); g.moveTo(x + s / 2 + q * s * 0.1, y + s * 0.14 + bob); g.lineTo(x + s / 2 + q * s * 0.22, y + s * 0.0 + bob); g.lineTo(x + s / 2 + q * s * 0.2, y + s * 0.16 + bob); g.fill(); } }
    g.fillStyle = '#111'; for (const q of [-1, 1]) { g.beginPath(); g.arc(x + s / 2 + q * s * 0.065 + (face || 0) * s * 0.03, y + s * 0.31 + bob, s * 0.025, 0, 7); g.fill(); }
  }
  function monster(e, x, y, s, t) {
    const hound = /hound|wolf|dog/i.test(e.name), bob = reduce ? 0 : Math.sin(t * 3) * s * 0.03;
    g.fillStyle = '#0006'; g.beginPath(); g.ellipse(x, y + s * 0.5, s * 0.5, s * 0.1, 0, 0, 7); g.fill();
    g.save(); g.shadowColor = e.boss ? '#ff4a6a' : '#bff0ff'; g.shadowBlur = s * (reduce ? 0.18 : 0.18 + 0.08 * Math.sin(t * 4));
    const gr = g.createRadialGradient(x - s * 0.15, y - s * 0.2, s * 0.05, x, y, s * 0.6); const [a, b2] = e.boss ? ['#ffb0b8', '#b0183c'] : hound ? ['#e2e8ff', '#4a5cc0'] : ['#f0fdff', '#2f9ad8']; gr.addColorStop(0, a); gr.addColorStop(1, b2); g.fillStyle = gr;
    g.beginPath(); if (hound) { g.ellipse(x, y + bob, s * 0.5, s * 0.28, 0, 0, 7); g.moveTo(x + s * 0.35, y - s * 0.2); g.lineTo(x + s * 0.55, y - s * 0.5); g.lineTo(x + s * 0.5, y - s * 0.1); } else { g.moveTo(x - s * 0.4, y + s * 0.4); g.quadraticCurveTo(x - s * 0.5, y - s * 0.5 + bob, x, y - s * 0.55 + bob); g.quadraticCurveTo(x + s * 0.5, y - s * 0.5 + bob, x + s * 0.4, y + s * 0.4); for (let i = 3; i >= 0; i--) g.lineTo(x - s * 0.4 + (3 - i) * s * 0.2 + s * 0.2, y + s * (i % 2 ? 0.28 : 0.46)); }
    g.fill(); g.restore();
    g.fillStyle = '#fff'; for (const q of [-1, 1]) { g.beginPath(); g.arc(x + q * s * 0.16, y - s * 0.1 + bob, s * 0.07, 0, 7); g.fill(); } g.fillStyle = '#10142a'; for (const q of [-1, 1]) { g.beginPath(); g.arc(x + q * s * 0.16 - s * 0.02, y - s * 0.09 + bob, s * 0.035, 0, 7); g.fill(); }
  }
  function tree(px, py, s, v, t) {
    const sway = reduce ? 0 : Math.sin(t * 1.5 + v) * s * 0.03;
    g.fillStyle = '#0004'; g.beginPath(); g.ellipse(px + s * 0.5, py + s * 0.86, s * 0.36, s * 0.1, 0, 0, 7); g.fill();
    g.fillStyle = '#7a4a22'; g.fillRect(px + s * 0.42, py + s * 0.5, s * 0.16, s * 0.38);
    const cx = px + s * 0.5 + sway, cy = py + s * 0.4;
    for (const [dx, dy, r, col] of [[-0.2, 0.08, 0.27, '#2f8f33'], [0.2, 0.08, 0.27, '#2f8f33'], [0, -0.12, 0.31, '#3aa83c'], [-0.08, 0.02, 0.22, '#4fc24a']]) { g.fillStyle = col; g.beginPath(); g.arc(cx + dx * s, cy + dy * s, r * s, 0, 7); g.fill(); }
    g.fillStyle = '#8fe07a88'; g.beginPath(); g.arc(cx - s * 0.1, cy - s * 0.2, s * 0.09, 0, 7); g.fill();
  }
  function mountain(px, py, s, v) {
    g.fillStyle = '#6b8a3c'; g.fillRect(px, py, s + 1, s + 1);
    const gr = g.createLinearGradient(px, py, px + s, py + s); gr.addColorStop(0, '#9a8f86'); gr.addColorStop(1, '#5d554f'); g.fillStyle = gr;
    g.beginPath(); g.moveTo(px - s * 0.05, py + s); g.lineTo(px + s * (0.42 + v * 0.12), py + s * 0.02); g.lineTo(px + s * 1.05, py + s); g.closePath(); g.fill();
    g.fillStyle = '#f4f7fb'; g.beginPath(); g.moveTo(px + s * (0.42 + v * 0.12), py + s * 0.02); g.lineTo(px + s * (0.24 + v * 0.12), py + s * 0.34); g.lineTo(px + s * (0.36 + v * 0.12), py + s * 0.28); g.lineTo(px + s * (0.46 + v * 0.12), py + s * 0.38); g.lineTo(px + s * (0.6 + v * 0.12), py + s * 0.3); g.closePath(); g.fill();
    g.fillStyle = '#00000022'; g.beginPath(); g.moveTo(px + s * (0.42 + v * 0.12), py + s * 0.02); g.lineTo(px + s * 1.05, py + s); g.lineTo(px + s * 0.62, py + s); g.closePath(); g.fill();
  }
  function house(px, py, s, rows, x, y) {
    const below = (rows[y + 1] || '')[x] || 'T', front = !'#NC'.includes(below);
    if (!front) { const topmost = (rows[y - 1] || '')[x] !== '#'; g.fillStyle = topmost ? '#d8453a' : '#b8332a'; g.fillRect(px, py, s + 1, s + 1); if (topmost) { g.fillStyle = '#f0685a'; g.fillRect(px, py, s + 1, s * 0.16); } g.strokeStyle = '#8a221c'; g.lineWidth = 1; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(px, py + i * s / 4); g.lineTo(px + s, py + i * s / 4); g.stroke(); } g.fillStyle = '#e0564a55'; g.fillRect(px, py, s, s * 0.12); return; }
    g.fillStyle = '#f4e3c2'; g.fillRect(px, py + s * 0.3, s + 1, s * 0.7 + 1); g.fillStyle = '#0002'; g.fillRect(px, py + s * 0.9, s + 1, s * 0.1);
    g.fillStyle = '#c8372d'; g.beginPath(); g.moveTo(px - s * 0.05, py + s * 0.36); g.lineTo(px + s * 0.5, py - s * 0.06); g.lineTo(px + s * 1.05, py + s * 0.36); g.closePath(); g.fill();
    g.fillStyle = '#e8564a'; g.beginPath(); g.moveTo(px - s * 0.05, py + s * 0.36); g.lineTo(px + s * 0.5, py - s * 0.06); g.lineTo(px + s * 0.5, py + s * 0.36); g.closePath(); g.fill();
    g.fillStyle = '#9ad8ff'; g.strokeStyle = '#6b4520'; g.lineWidth = 1.5; g.fillRect(px + s * 0.1, py + s * 0.48, s * 0.2, s * 0.2); g.strokeRect(px + s * 0.1, py + s * 0.48, s * 0.2, s * 0.2); g.fillRect(px + s * 0.7, py + s * 0.48, s * 0.2, s * 0.2); g.strokeRect(px + s * 0.7, py + s * 0.48, s * 0.2, s * 0.2);
    g.fillStyle = '#7a4520'; rr(px + s * 0.4, py + s * 0.56, s * 0.2, s * 0.44, 3); g.fill(); g.fillStyle = '#ffd166'; g.beginPath(); g.arc(px + s * 0.56, py + s * 0.78, s * 0.025, 0, 7); g.fill();
  }
  function world(S, rows, t) {
    const map = S.map, town = /^town/.test(map), dungeon = map === 'dungeon', over = !town && !dungeon;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, dungeon ? '#15122a' : '#8fd0f5'); bg.addColorStop(1, dungeon ? '#07060f' : '#bfe6a0'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const cols = rows[0].length, avail = H - topR - botR, phone = W < 720 || matchMedia('(pointer:coarse)').matches;
    cell = phone ? 40 : Math.max(36, Math.min(56, Math.floor(avail / 11)));
    if (lastCell !== cell) { atlas = { grass: [ground('grass', 0), ground('grass', 1)], flower: [ground('flower', 0), ground('flower', 1)], path: [ground('path', 0), ground('path', 1)], dg: [ground('dgrass', 0), ground('dgrass', 1)] }; lastCell = cell; }
    const vw = Math.min(cols * cell, W - 16), vh = Math.min(rows.length * cell, avail), vx = (W - vw) / 2, vy = topR + Math.max(0, (avail - vh) / 2);
    const cam = Math.max(0, Math.min(cols * cell - vw, (S.x + 0.5) * cell - vw / 2)), camY = Math.max(0, Math.min(rows.length * cell - vh, (S.y + 0.5) * cell - vh / 2));
    g.save(); g.shadowColor = '#0008'; g.shadowBlur = 22; g.fillStyle = '#1d3a1a'; rr(vx - 6, vy - 6, vw + 12, vh + 12, 12); g.fill(); g.restore();
    g.save(); rr(vx, vy, vw, vh, 8); g.clip(); g.translate(vx - cam, vy - camY);
    const at = (x, y) => (rows[y] || '')[x] || '';
    for (let y = 0; y < rows.length; y++) for (let x = 0; x < cols; x++) {
      const ch = at(x, y), px = x * cell, py = y * cell, v = (x * 7 + y * 3) % 2, s = cell;
      const base = dungeon ? 'dg' : ch === ',' && over ? 'flower' : 'grass';
      if (ch === '~') {
        const near = [[0, -1], [1, 0], [0, 1], [-1, 0]].some(([a, b]) => at(x + a, y + b) && at(x + a, y + b) !== '~');
        g.fillStyle = near && !dungeon ? '#e8d59a' : dungeon ? '#2a2a48' : '#3a8fd0'; g.fillRect(px, py, s + 1, s + 1);
        const w = g.createLinearGradient(px, py, px, py + s); w.addColorStop(0, dungeon ? '#3d4f8a' : '#3fa4e6'); w.addColorStop(1, dungeon ? '#26325e' : '#1f6fbe'); g.fillStyle = w; const m = near ? s * 0.12 : 0; g.fillRect(px + m * (at(x - 1, y) !== '~' ? 1 : 0), py + m * (at(x, y - 1) !== '~' ? 1 : 0), s + 1, s + 1);
        g.strokeStyle = '#e6f7ffaa'; g.lineWidth = 1.5; for (let i = 0; i < 2; i++) { const o = reduce ? 0 : Math.sin(t * 2 + x + i * 2) * s * 0.08; g.beginPath(); g.moveTo(px + s * 0.2, py + s * (0.38 + i * 0.3) + o); g.quadraticCurveTo(px + s * 0.5, py + s * (0.28 + i * 0.3) + o, px + s * 0.8, py + s * (0.38 + i * 0.3) + o); g.stroke(); }
        continue;
      }
      if (ch === '^') { mountain(px, py, s, v); continue; }
      if (ch === 'T') { g.drawImage(atlas[dungeon ? 'dg' : 'grass'][v], px, py, s, s); tree(px, py, s, x * 3 + y, t); continue; }
      if (ch === '#') { if (dungeon) { g.fillStyle = v ? '#4a4568' : '#524d72'; g.fillRect(px, py, s + 1, s + 1); g.strokeStyle = '#2a2740'; g.lineWidth = 1.5; g.strokeRect(px, py, s, s); g.fillStyle = '#ffffff14'; g.fillRect(px, py, s, 3); } else if (town) { g.drawImage(atlas.grass[v], px, py, s, s); house(px, py, s, rows, x, y); } else { mountain(px, py, s, v); } continue; }
      g.drawImage(atlas[base][v], px, py, s, s);
      if (ch === 'C') { g.fillStyle = '#0005'; g.beginPath(); g.ellipse(px + s / 2, py + s * 0.82, s * 0.32, s * 0.08, 0, 0, 7); g.fill(); const cg = g.createLinearGradient(px, py + s * 0.3, px, py + s * 0.8); cg.addColorStop(0, '#f0b454'); cg.addColorStop(1, '#8a5516'); g.fillStyle = cg; rr(px + s * 0.2, py + s * 0.38, s * 0.6, s * 0.42, 4); g.fill(); g.fillStyle = '#b8721f'; rr(px + s * 0.2, py + s * 0.3, s * 0.6, s * 0.18, 6); g.fill(); g.fillStyle = '#fff1b8'; g.fillRect(px + s * 0.46, py + s * 0.44, s * 0.08, s * 0.12); g.strokeStyle = '#5a3510'; g.lineWidth = 1.5; rr(px + s * 0.2, py + s * 0.3, s * 0.6, s * 0.5, 5); g.stroke(); }
      if (ch === '>') { const p = reduce ? 0.6 : 0.6 + 0.25 * Math.sin(t * 3); g.save(); g.shadowColor = '#fff4a8'; g.shadowBlur = s * p; g.strokeStyle = '#fff6c0'; g.lineWidth = s * 0.08; g.beginPath(); g.ellipse(px + s / 2, py + s / 2, s * 0.3, s * 0.38, 0, 0, 7); g.stroke(); g.restore(); g.fillStyle = '#ffe68066'; g.beginPath(); g.ellipse(px + s / 2, py + s / 2, s * 0.22, s * 0.3, 0, 0, 7); g.fill(); }
      if (ch === 'R') { g.save(); g.shadowColor = '#5fd3c0'; g.shadowBlur = s * 0.4; sprite('ally', px, py, s, t, 0); g.restore(); }
      if (dungeon && ch !== '#' && (x * 5 + y * 3) % 11 === 0 && at(x, y - 1) === '#') { const f = reduce ? 1 : 0.85 + 0.15 * Math.sin(t * 12 + x); g.save(); g.shadowColor = '#ffb347'; g.shadowBlur = s * 0.6 * f; g.fillStyle = '#ffcf6b'; g.beginPath(); g.ellipse(px + s * 0.5, py + s * 0.12, s * 0.07, s * 0.13 * f, 0, 0, 7); g.fill(); g.restore(); g.fillStyle = '#5a3a1c'; g.fillRect(px + s * 0.46, py + s * 0.2, s * 0.08, s * 0.16); }
    }
    for (let y = 0; y < rows.length; y++) for (let x = 0; x < cols; x++) { const ch = at(x, y); if (ch === 'N') sprite('npc', x * cell, y * cell, cell, t, 0); if (ch === 'P') sprite((x + y) % 2 ? 'folk' : 'folk2', x * cell, y * cell, cell, t, 0); if (ch === 'B') { g.save(); g.shadowColor = '#ff4a6a'; g.shadowBlur = cell * 0.4; sprite('boss', x * cell, y * cell, cell, t, 0); g.restore(); } }
    sprite('hero', S.x * cell, S.y * cell, cell, t, S.face || 0);
    g.restore();
    g.fillStyle = '#ffffff'; void over;
    const label = 'Chapter ' + S.chapter.id + ' · ' + S.chapter.title + '  —  ' + ({ town: 'Town', town2: 'Town', road: 'Overworld', dungeon: 'Dungeon' }[map] || map); const ly = W < 720 ? vy + vh - 30 : vy + vh + 8;
    g.font = '700 14px ui-monospace,monospace'; const tw = g.measureText(label).width; g.fillStyle = '#10203acc'; rr(W / 2 - tw / 2 - 12, ly, tw + 24, 24, 12); g.fill(); g.fillStyle = '#fff6d8'; g.textAlign = 'center'; g.fillText(label, W / 2, ly + 17); g.textAlign = 'left';
  }
  function battle(S, p, cmds, t) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); const avail = H - topR - botR, sc = Math.max(0.8, Math.min((W - 16) / 320, avail / 180)), bw = 320 * sc, bh = 180 * sc, ox = (W - bw) / 2, oy = topR + Math.max(0, (avail - bh) / 2);
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#7cc4ee'); bg.addColorStop(1, '#bfe6a0'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.save(); g.translate(ox, oy); g.scale(sc, sc); rr(0, 0, 320, 180, 8); g.clip();
    const e = S.enemy, cave = S.map === 'dungeon' || e.boss && S.chapter.id === 2, lake = S.map === 'road' && !e.boss;
    const sky = g.createLinearGradient(0, 0, 0, 100);
    if (cave) { sky.addColorStop(0, '#2a1a3e'); sky.addColorStop(1, '#5a2a4a'); } else if (e.boss) { sky.addColorStop(0, '#ff9a5a'); sky.addColorStop(0.55, '#ffc98a'); sky.addColorStop(1, '#ffe6b0'); } else { sky.addColorStop(0, '#3f9bea'); sky.addColorStop(1, '#bfe8ff'); }
    g.fillStyle = sky; g.fillRect(0, 0, 320, 180);
    if (!cave) { g.fillStyle = e.boss ? '#fff1a8' : '#fff7c8'; g.beginPath(); g.arc(e.boss ? 250 : 52, 30, e.boss ? 18 : 14, 0, 7); g.fill(); for (let i = 0; i < 3; i++) { const cx = 60 + i * 100 + (reduce ? 0 : Math.sin(t * 0.3 + i) * 8), cy = 24 + (i % 2) * 12; g.fillStyle = '#ffffffcc'; for (const [dx, dy, r] of [[0, 0, 9], [10, 2, 7], [-10, 3, 6]]) { g.beginPath(); g.arc(cx + dx, cy + dy, r, 0, 7); g.fill(); } } }
    else { for (let i = 0; i < 7; i++) { g.fillStyle = '#1a1028'; g.beginPath(); g.moveTo(i * 50, 0); g.lineTo(i * 50 + 25, 30 + rnd(i) * 25); g.lineTo(i * 50 + 50, 0); g.fill(); } }
    if (cave) { g.fillStyle = '#3a2f4a'; g.beginPath(); g.moveTo(0, 80); g.lineTo(60, 62); g.lineTo(120, 82); g.lineTo(200, 60); g.lineTo(260, 80); g.lineTo(320, 66); g.lineTo(320, 150); g.lineTo(0, 150); g.fill(); g.fillStyle = '#ff6a2a'; g.fillRect(0, 132, 320, 18); g.fillStyle = '#ffb347'; for (let i = 0; i < 8; i++) { const o = reduce ? 0 : Math.sin(t * 3 + i) * 2; g.fillRect(i * 42 + 6, 136 + o, 22, 3); } }
    else {
      g.fillStyle = lake ? '#6fae5a' : '#7cc25a'; g.beginPath(); g.moveTo(0, 78); g.quadraticCurveTo(70, 48, 150, 74); g.quadraticCurveTo(230, 52, 320, 76); g.lineTo(320, 150); g.lineTo(0, 150); g.fill();
      g.fillStyle = '#5aa2d8'; if (lake) { g.beginPath(); g.ellipse(250, 96, 80, 14, 0, 0, 7); g.fill(); }
      const gr = g.createLinearGradient(0, 84, 0, 150); gr.addColorStop(0, '#86cf5a'); gr.addColorStop(1, '#4f9a3a'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, 90); g.quadraticCurveTo(160, 78, 320, 90); g.lineTo(320, 150); g.lineTo(0, 150); g.fill();
      for (const [tx, ty, ts] of [[14, 62, 34], [300, 66, 30]]) { g.fillStyle = '#7a4a22'; g.fillRect(tx - 2, ty + 8, 5, 16); g.fillStyle = '#2f8f33'; g.beginPath(); g.arc(tx, ty, ts * 0.36, 0, 7); g.fill(); g.fillStyle = '#4fc24a'; g.beginPath(); g.arc(tx - 3, ty - 4, ts * 0.2, 0, 7); g.fill(); }
      for (let i = 0; i < 14; i++) { g.fillStyle = ['#ff5f8a', '#ffe14d', '#ffffff'][i % 3]; g.beginPath(); g.arc(rnd(i * 3) * 320, 104 + rnd(i * 7) * 30, 1.8, 0, 7); g.fill(); }
    }
    monster(e, 254, 80, 68, t); g.fillStyle = '#0009'; rr(140, 8, 172, 26, 6); g.fill(); g.fillStyle = '#fff'; g.font = '700 12px ui-monospace,monospace'; g.fillText(e.name, 148, 21); g.fillStyle = '#333'; rr(148, 25, 156, 5, 2); g.fill(); g.fillStyle = e.boss ? '#ff6b7e' : '#ffb347'; rr(148, 25, Math.max(0, 156 * Math.max(0, e.hp) / (e.max || e.hp || 1)), 5, 2); g.fill();
    g.save(); g.translate(56, 70); sprite('hero', -26, -12, 64, t, 1); g.restore();
    S.party.slice(0, 3).forEach((m, i) => { const y = 92 + i * 17; g.fillStyle = m === p ? '#2b3a6bf0' : '#141a3acc'; rr(98, y - 11, 92, 16, 4); g.fill(); if (m === p) { g.strokeStyle = '#ffd166'; g.lineWidth = 1; rr(98, y - 11, 92, 16, 4); g.stroke(); } g.fillStyle = m.hp > 0 ? '#ffffff' : '#999'; g.font = '700 8px ui-monospace,monospace'; g.fillText(m.name + ' L' + m.lvl, 102, y); g.fillStyle = '#333'; g.fillRect(136, y - 8, 50, 4); g.fillStyle = '#5fd39a'; g.fillRect(136, y - 8, 50 * Math.max(0, m.hp / m.mhp), 4); g.fillStyle = '#333'; g.fillRect(136, y - 3, 50, 3); g.fillStyle = '#7aa7ff'; g.fillRect(136, y - 3, 50 * Math.max(0, m.mp / m.mmp), 3); });
    cmds.forEach((s, i) => { const x = 8 + i * 77, on = i === S.menu; g.fillStyle = on ? '#f2b33d' : '#2b3a6b'; rr(x, 146, 73, 26, 7); g.fill(); g.strokeStyle = on ? '#fff3c4' : '#6a7ac0'; g.lineWidth = 1; rr(x, 146, 73, 26, 7); g.stroke(); g.fillStyle = on ? '#2a1a00' : '#fff'; g.font = '700 10px ui-monospace,monospace'; g.textAlign = 'center'; g.fillText(s, x + 36.5, 163); g.textAlign = 'left'; });
    for (const q of S.pops) { g.fillStyle = '#fff3a0'; g.strokeStyle = '#000a'; g.lineWidth = 3; g.font = '800 17px ui-monospace,monospace'; g.strokeText(q.t, q.x, q.y); g.fillText(q.t, q.x, q.y); }
    g.restore(); g.strokeStyle = '#ffffff88'; g.lineWidth = 2; rr(ox, oy, bw, bh, 8); g.stroke();
  }
  return { resize, world, battle };
}

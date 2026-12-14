// Verse JRPG's picture: a lamp-lit stone town with mossy flagstones, brick walls, rippling water, a glowing portal and treasure chest, shaded
// characters with soft shadows, and a battle stage with a big creature, party panels and command buttons. Drawn at the screen's real size
// (no blown-up pixels); the camera follows the hero on a phone. prefers-reduced-motion: no bobbing, ripples or glow pulse.
export function makeArt(c, g, reduce) {
  let W = 300, H = 300, dpr = 1, cell = 40, atlas = {}, topR = 60, botR = 72;
  const rnd = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  function tileArt(kind, v) {
    const k = document.createElement('canvas'); k.width = k.height = Math.ceil(cell); const b = k.getContext('2d'), s = cell;
    if (kind === '#') { b.fillStyle = '#2a2f55'; b.fillRect(0, 0, s, s); const rows = 3; for (let r = 0; r < rows; r++) { const off = (r + v) % 2 ? s / 4 : 0; for (let i = -1; i < 3; i++) { const x = off + i * s / 2, y = r * s / rows; b.fillStyle = ['#3b4378', '#343b6c', '#41497f'][Math.floor(rnd(r * 9 + i + v * 5) * 3)]; b.fillRect(x + 1, y + 1, s / 2 - 2, s / rows - 2); b.fillStyle = '#ffffff14'; b.fillRect(x + 1, y + 1, s / 2 - 2, 2); } } b.fillStyle = '#0006'; b.fillRect(0, s * 0.86, s, s * 0.14); return k; }
    const grad = b.createLinearGradient(0, 0, s, s); grad.addColorStop(0, v ? '#4e5d92' : '#566799'); grad.addColorStop(1, v ? '#44527f' : '#4a5a8a'); b.fillStyle = grad; b.fillRect(0, 0, s, s);
    b.strokeStyle = '#2e3a6a'; b.lineWidth = 1; b.strokeRect(0.5, 0.5, s - 1, s - 1); b.fillStyle = '#ffffff10'; b.fillRect(1, 1, s - 2, 2);
    for (let i = 0; i < 5; i++) { b.fillStyle = rnd(i + v * 7 + 3) > 0.5 ? '#6f8a5a66' : '#00000022'; b.beginPath(); b.arc(rnd(i * 3 + v) * s, rnd(i * 5 + 2 + v) * s, s * (0.04 + rnd(i) * 0.06), 0, 7); b.fill(); }
    return k;
  }
  function resize() {
    dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; const phone = W < 720 || matchMedia('(pointer:coarse)').matches;
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c.style.width = W + 'px'; c.style.height = H + 'px'; c.style.left = c.style.top = '0px';
    topR = phone ? 96 : 60; botR = phone ? 300 : 84; cell = phone ? 34 : 48; atlas = { '#': [tileArt('#', 0), tileArt('#', 1)], '.': [tileArt('.', 0), tileArt('.', 1)] };
  }
  function sprite(kind, x, y, s, t, face) {
    const bob = reduce ? 0 : Math.sin(t * 5 + x) * s * 0.03, big = kind === 'boss' ? 1.25 : 1; x += s * (1 - big) / 2; y += s * (1 - big); s *= big;
    g.fillStyle = '#0006'; g.beginPath(); g.ellipse(x + s / 2, y + s * 0.9, s * 0.3, s * 0.09, 0, 0, 7); g.fill();
    const robe = { hero: ['#e0b25a', '#a8741f'], npc: ['#a58bff', '#5b43b8'], boss: ['#e64a62', '#8e1830'], ally: ['#5fd3c0', '#1e8a78'] }[kind] || ['#7aa7ff', '#2b4fa8'];
    const body = g.createLinearGradient(x, y + s * 0.4, x, y + s * 0.9); body.addColorStop(0, robe[0]); body.addColorStop(1, robe[1]);
    g.fillStyle = body; g.beginPath(); g.moveTo(x + s * 0.3, y + s * 0.88 + bob); g.lineTo(x + s * 0.36, y + s * 0.42 + bob); g.quadraticCurveTo(x + s / 2, y + s * 0.34 + bob, x + s * 0.64, y + s * 0.42 + bob); g.lineTo(x + s * 0.7, y + s * 0.88 + bob); g.closePath(); g.fill();
    if (kind === 'hero') { g.fillStyle = '#4fa3ff'; g.fillRect(x + s * 0.36, y + s * 0.43 + bob, s * 0.28, s * 0.07); g.fillStyle = '#1a2a55'; g.fillRect(x + s * 0.42, y + s * 0.62 + bob, s * 0.16, s * 0.05); }
    g.fillStyle = '#f0cfa6'; g.beginPath(); g.arc(x + s / 2, y + s * 0.3 + bob, s * 0.17, 0, 7); g.fill();
    g.fillStyle = kind === 'hero' ? '#6b3b1c' : kind === 'boss' ? '#2a0a14' : '#3a2a6a'; g.beginPath(); g.arc(x + s / 2, y + s * 0.26 + bob, s * 0.18, Math.PI, 0); g.fill();
    if (kind === 'boss') { g.fillStyle = '#f4e9c8'; for (const q of [-1, 1]) { g.beginPath(); g.moveTo(x + s / 2 + q * s * 0.1, y + s * 0.14 + bob); g.lineTo(x + s / 2 + q * s * 0.22, y + s * 0.0 + bob); g.lineTo(x + s / 2 + q * s * 0.2, y + s * 0.16 + bob); g.fill(); } }
    g.fillStyle = '#111'; for (const q of [-1, 1]) { g.beginPath(); g.arc(x + s / 2 + q * s * 0.065 + (face || 0) * s * 0.03, y + s * 0.31 + bob, s * 0.025, 0, 7); g.fill(); }
  }
  function monster(e, x, y, s, t) {
    const hound = /hound|wolf|dog/i.test(e.name), bob = reduce ? 0 : Math.sin(t * 3) * s * 0.03;
    g.fillStyle = '#0007'; g.beginPath(); g.ellipse(x, y + s * 0.5, s * 0.5, s * 0.1, 0, 0, 7); g.fill();
    g.save(); g.shadowColor = e.boss ? '#ff4a6a' : '#7ad6ff'; g.shadowBlur = s * (reduce ? 0.18 : 0.18 + 0.08 * Math.sin(t * 4));
    const gr = g.createRadialGradient(x - s * 0.15, y - s * 0.2, s * 0.05, x, y, s * 0.6); const [a, b2] = e.boss ? ['#ff9aa8', '#a0183a'] : hound ? ['#cfd8ff', '#3b4ba0'] : ['#e8fbff', '#2f86c8']; gr.addColorStop(0, a); gr.addColorStop(1, b2); g.fillStyle = gr;
    g.beginPath(); if (hound) { g.ellipse(x, y + bob, s * 0.5, s * 0.28, 0, 0, 7); g.moveTo(x + s * 0.35, y - s * 0.2); g.lineTo(x + s * 0.55, y - s * 0.5); g.lineTo(x + s * 0.5, y - s * 0.1); } else { g.moveTo(x - s * 0.4, y + s * 0.4); g.quadraticCurveTo(x - s * 0.5, y - s * 0.5 + bob, x, y - s * 0.55 + bob); g.quadraticCurveTo(x + s * 0.5, y - s * 0.5 + bob, x + s * 0.4, y + s * 0.4); for (let i = 3; i >= 0; i--) g.lineTo(x - s * 0.4 + (3 - i) * s * 0.2 + s * 0.2, y + s * (i % 2 ? 0.28 : 0.46)); }
    g.fill(); g.restore();
    g.fillStyle = '#fff'; for (const q of [-1, 1]) { g.beginPath(); g.arc(x + q * s * 0.16, y - s * 0.1 + bob, s * 0.07, 0, 7); g.fill(); } g.fillStyle = '#10142a'; for (const q of [-1, 1]) { g.beginPath(); g.arc(x + q * s * 0.16 - s * 0.02, y - s * 0.09 + bob, s * 0.035, 0, 7); g.fill(); }
  }
  function world(S, rows, t) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0e1430'); bg.addColorStop(1, '#070a18'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const cols = rows[0].length, avail = H - topR - botR; if (W >= 720 && !matchMedia('(pointer:coarse)').matches) cell = Math.max(32, Math.min(64, Math.floor((W - 32) / cols), Math.floor(avail / rows.length)));
    const vw = Math.min(cols * cell, W - 16), vh = rows.length * cell, vx = (W - vw) / 2, vy = topR + Math.max(0, (avail - vh) / 2);
    const cam = Math.max(0, Math.min(cols * cell - vw, (S.x + 0.5) * cell - vw / 2));
    if (!atlas['#'] || atlas['#'][0].width !== Math.ceil(cell)) atlas = { '#': [tileArt('#', 0), tileArt('#', 1)], '.': [tileArt('.', 0), tileArt('.', 1)] };
    g.save(); g.shadowColor = '#000a'; g.shadowBlur = 22; g.fillStyle = '#10152e'; rr(vx - 6, vy - 6, vw + 12, vh + 12, 12); g.fill(); g.restore();
    g.save(); rr(vx, vy, vw, vh, 8); g.clip(); g.translate(vx - cam, vy);
    const tx = (x, y) => [x * cell, y * cell];
    for (let y = 0; y < rows.length; y++) for (let x = 0; x < cols; x++) {
      const ch = rows[y][x], [px, py] = tx(x, y), v = (x * 7 + y * 3) % 2;
      if (ch === '#') g.drawImage(atlas['#'][v], px, py, cell, cell);
      else if (ch === '~') { const w = g.createLinearGradient(px, py, px, py + cell); w.addColorStop(0, '#2d7fc0'); w.addColorStop(1, '#1d5a96'); g.fillStyle = w; g.fillRect(px, py, cell + 1, cell + 1); g.strokeStyle = '#bfe6ff66'; g.lineWidth = 1.5; for (let i = 0; i < 2; i++) { const o = reduce ? 0 : Math.sin(t * 2 + x + i * 2) * cell * 0.08; g.beginPath(); g.moveTo(px + cell * 0.15, py + cell * (0.35 + i * 0.32) + o); g.quadraticCurveTo(px + cell * 0.35, py + cell * (0.25 + i * 0.32) + o, px + cell * 0.5, py + cell * (0.35 + i * 0.32) + o); g.quadraticCurveTo(px + cell * 0.7, py + cell * (0.45 + i * 0.32) + o, px + cell * 0.85, py + cell * (0.35 + i * 0.32) + o); g.stroke(); } }
      else g.drawImage(atlas['.'][v], px, py, cell, cell);
      if (ch === 'C') { const s = cell; g.fillStyle = '#0005'; g.beginPath(); g.ellipse(px + s / 2, py + s * 0.82, s * 0.32, s * 0.08, 0, 0, 7); g.fill(); const cg = g.createLinearGradient(px, py + s * 0.3, px, py + s * 0.8); cg.addColorStop(0, '#e2a44a'); cg.addColorStop(1, '#8a5516'); g.fillStyle = cg; rr(px + s * 0.2, py + s * 0.38, s * 0.6, s * 0.42, 4); g.fill(); g.fillStyle = '#a8681f'; rr(px + s * 0.2, py + s * 0.3, s * 0.6, s * 0.18, 6); g.fill(); g.fillStyle = '#ffe9a8'; g.fillRect(px + s * 0.46, py + s * 0.44, s * 0.08, s * 0.12); g.strokeStyle = '#5a3510'; g.lineWidth = 1.5; rr(px + s * 0.2, py + s * 0.3, s * 0.6, s * 0.5, 5); g.stroke(); }
      if (ch === '>') { const p = reduce ? 0.6 : 0.6 + 0.25 * Math.sin(t * 3); g.save(); g.shadowColor = '#7aa7ff'; g.shadowBlur = cell * p; g.strokeStyle = '#b8d0ff'; g.lineWidth = cell * 0.08; g.beginPath(); g.ellipse(px + cell / 2, py + cell / 2, cell * 0.3, cell * 0.38, 0, 0, 7); g.stroke(); g.restore(); g.fillStyle = '#7aa7ff55'; g.beginPath(); g.ellipse(px + cell / 2, py + cell / 2, cell * 0.22, cell * 0.3, 0, 0, 7); g.fill(); }
      if (ch === 'R') { g.save(); g.shadowColor = '#5fd3c0'; g.shadowBlur = cell * 0.4; sprite('ally', px, py, cell, t, 0); g.restore(); }
    }
    for (let y = 0; y < rows.length; y++) for (let x = 0; x < cols; x++) { if (rows[y][x] === 'N') sprite('npc', x * cell, y * cell, cell, t, 0); if (rows[y][x] === 'B') { g.save(); g.shadowColor = '#ff4a6a'; g.shadowBlur = cell * 0.4; sprite('boss', x * cell, y * cell, cell, t, 0); g.restore(); } }
    sprite('hero', S.x * cell, S.y * cell, cell, t, S.face || 0);
    g.restore();
    const lg = g.createRadialGradient(W / 2, vy + vh / 2, vh * 0.3, W / 2, vy + vh / 2, Math.max(vw, vh) * 0.75); lg.addColorStop(0, '#0000'); lg.addColorStop(1, '#00000066'); g.fillStyle = lg; g.fillRect(vx, vy, vw, vh);
    g.fillStyle = '#c9c6e8'; g.font = '600 13px ui-monospace,monospace'; g.textAlign = 'center'; g.fillText('Chapter ' + S.chapter.id + ' · ' + S.chapter.title, W / 2, vy - 14); g.textAlign = 'left';
  }
  function battle(S, p, cmds, t) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); const avail = H - topR - botR, sc = Math.max(0.8, Math.min((W - 16) / 320, avail / 180)), bw = 320 * sc, bh = 180 * sc, ox = (W - bw) / 2, oy = topR + Math.max(0, (avail - bh) / 2);
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0e1430'); bg.addColorStop(1, '#070a18'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.save(); g.translate(ox, oy); g.scale(sc, sc); rr(0, 0, 320, 180, 8); g.clip();
    const sky = g.createLinearGradient(0, 0, 0, 180); if (S.enemy.boss) { sky.addColorStop(0, '#2a0f2e'); sky.addColorStop(0.5, '#6a1d3a'); } else { sky.addColorStop(0, '#16224a'); sky.addColorStop(0.5, '#2f4f8a'); } sky.addColorStop(0.5, S.enemy.boss ? '#6a1d3a' : '#2f4f8a'); sky.addColorStop(1, '#141a3a'); g.fillStyle = sky; g.fillRect(0, 0, 320, 180);
    for (let i = 0; i < 28; i++) { g.fillStyle = '#fff' + (reduce ? '66' : Math.floor(60 + 60 * Math.sin(t * 2 + i)).toString(16).padStart(2, '0')); g.fillRect(rnd(i) * 320, rnd(i + 40) * 60, 1.2, 1.2); }
    const gr = g.createLinearGradient(0, 78, 0, 140); gr.addColorStop(0, '#2c3a6e'); gr.addColorStop(1, '#161c40'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, 84); g.quadraticCurveTo(160, 70, 320, 84); g.lineTo(320, 150); g.lineTo(0, 150); g.fill();
    monster(S.enemy, 254, 80, 68, t); const e = S.enemy; g.fillStyle = '#0009'; rr(140, 8, 172, 26, 6); g.fill(); g.fillStyle = '#fff'; g.font = '700 12px ui-monospace,monospace'; g.fillText(e.name, 148, 21); g.fillStyle = '#333'; rr(148, 25, 156, 5, 2); g.fill(); g.fillStyle = e.boss ? '#ff6b7e' : '#ff9a5a'; rr(148, 25, Math.max(0, 156 * Math.max(0, e.hp) / (e.max || e.hp || 1)), 5, 2); g.fill();
    g.save(); g.translate(56, 70); sprite('hero', -26, -12, 64, t, 1); g.restore();
    S.party.slice(0, 3).forEach((m, i) => { const y = 92 + i * 17; g.fillStyle = m === p ? '#2b3a6bf0' : '#141a3acc'; rr(98, y - 11, 92, 16, 4); g.fill(); if (m === p) { g.strokeStyle = '#a58bff'; g.lineWidth = 1; rr(98, y - 11, 92, 16, 4); g.stroke(); } g.fillStyle = m.hp > 0 ? '#e8e6f5' : '#777'; g.font = '700 8px ui-monospace,monospace'; g.fillText(m.name + ' L' + m.lvl, 102, y); g.fillStyle = '#333'; g.fillRect(136, y - 8, 50, 4); g.fillStyle = '#5fd39a'; g.fillRect(136, y - 8, 50 * Math.max(0, m.hp / m.mhp), 4); g.fillStyle = '#333'; g.fillRect(136, y - 3, 50, 3); g.fillStyle = '#7aa7ff'; g.fillRect(136, y - 3, 50 * Math.max(0, m.mp / m.mmp), 3); });
    cmds.forEach((s, i) => { const x = 8 + i * 77, on = i === S.menu; g.fillStyle = on ? '#a58bff' : '#232c5a'; rr(x, 146, 73, 26, 7); g.fill(); g.strokeStyle = on ? '#e5dcff' : '#4a5aa0'; g.lineWidth = 1; rr(x, 146, 73, 26, 7); g.stroke(); g.fillStyle = '#fff'; g.font = '700 10px ui-monospace,monospace'; g.textAlign = 'center'; g.fillText(s, x + 36.5, 163); g.textAlign = 'left'; });
    for (const q of S.pops) { g.fillStyle = '#ffd27a'; g.strokeStyle = '#000a'; g.lineWidth = 3; g.font = '800 17px ui-monospace,monospace'; g.strokeText(q.t, q.x, q.y); g.fillText(q.t, q.x, q.y); }
    g.restore(); g.strokeStyle = '#7aa7ff55'; g.lineWidth = 2; rr(ox, oy, bw, bh, 8); g.stroke();
  }
  return { resize, world, battle };
}

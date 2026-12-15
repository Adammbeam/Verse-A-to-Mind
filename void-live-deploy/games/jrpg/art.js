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
    if (kind === 'path') { b.fillStyle = '#b9b2a4'; b.fillRect(0, 0, s, s); for (let r = 0; r < 3; r++) { const off = (r + v) % 2 ? s / 6 : 0; for (let i = -1; i < 4; i++) { const x = off + i * s / 3, y = r * s / 3; b.fillStyle = ['#cfc8ba', '#c4bcad', '#d8d2c5', '#bdb5a6'][Math.floor(rnd(r * 7 + i * 3 + v * 5) * 4)]; b.beginPath(); b.roundRect(x + 1.5, y + 1.5, s / 3 - 3, s / 3 - 3, s * 0.06); b.fill(); } } return k; }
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
  // detailed people: 16x16 pixel figures with outline, hair, face, clothes, arms, belt, legs and boots; each kind has its own look
  const LOOKS = {
    hero:  { hair: '#6b3b1c', skin: '#f6cfa6', top: '#f2b632', top2: '#c9851a', pants: '#3a5bbf', cape: '#c8323c', hat: 'band', weapon: 'sword' },
    ally:  { hair: '#e8e0ff', skin: '#f3d2b0', top: '#3fc8b0', top2: '#1f8a78', pants: '#2c5a70', hat: 'hood', weapon: 'staff' },
    npc:   { hair: '#d8d0c0', skin: '#eec9a4', top: '#8a5cd6', top2: '#5a35a0', pants: '#4a2e80', hat: 'wizard', beard: true, weapon: 'staff' },
    folk:  { hair: '#8a3a1c', skin: '#f6cfa6', top: '#ff8f6b', top2: '#c94a33', pants: '#6b4a2a', hat: 'none' },
    folk2: { hair: '#e0b040', skin: '#f1c9a0', top: '#5fb4ff', top2: '#2a6fc4', pants: '#3d4a70', hat: 'none', dress: true },
    folk3: { hair: '#3a2a20', skin: '#c8906a', top: '#7cc24a', top2: '#4a8a2a', pants: '#5a3a22', hat: 'cap' },
    guard: { hair: '#555', skin: '#f0c8a0', top: '#b8c0d0', top2: '#7a8498', pants: '#5a6278', hat: 'helm', weapon: 'spear' },
    king:  { hair: '#e8e0d0', skin: '#f2cba6', top: '#b0243c', top2: '#7a1428', pants: '#7a1428', hat: 'crown', beard: true, dress: true },
    queen: { hair: '#e0b040', skin: '#f6cfa6', top: '#7a4cc8', top2: '#4e2c8a', pants: '#4e2c8a', hat: 'crown', dress: true },
    boss:  { hair: '#2a0a14', skin: '#e8b8b0', top: '#ff5a72', top2: '#9c1834', pants: '#6a1028', hat: 'horns' },
  };
  function sprite(kind, x, y, s, t, face) {
    const L = LOOKS[kind] || LOOKS.folk, bob = reduce ? 0 : Math.sin(t * 5 + x) * s * 0.02, big = kind === 'boss' ? 1.25 : 1;
    x += s * (1 - big) / 2; y += s * (1 - big) - s * 0.08; s *= big * 1.08;
    const u = s / 16, fl = face === -1 ? -1 : 1;
    g.fillStyle = '#0005'; g.beginPath(); g.ellipse(x + s * 0.47, y + s * 0.93, s * 0.3, s * 0.07, 0, 0, 7); g.fill();
    const R = (a, b, w, h, col) => { g.fillStyle = col; g.fillRect(x + a * u, y + b * u + bob, w * u + 0.5, h * u + 0.5); };
    // outline block behind the figure
    R(4, 1, 8, 5, '#1b1424'); R(3, 6, 10, 6, '#1b1424'); R(4, 12, 3, 3, '#1b1424'); R(9, 12, 3, 3, '#1b1424');
    if (L.cape) { R(3, 6, 10, 7, L.cape); R(3, 12, 10, 1, '#8a1e28'); }
    // legs and boots
    if (L.dress) { R(4, 8, 8, 6, L.top2); R(4, 13, 8, 1, '#ffd76a'); } else { R(5, 11, 2, 3, L.pants); R(9, 11, 2, 3, L.pants); R(5, 14, 2, 1, '#3a2414'); R(9, 14, 2, 1, '#3a2414'); }
    // torso, arms, belt
    R(4, 6, 8, 5, L.top); R(4, 9, 8, 2, L.top2); R(3, 7, 1, 3, L.top2); R(12, 7, 1, 3, L.top2); R(3, 10, 1, 1, L.skin); R(12, 10, 1, 1, L.skin);
    R(4, 10, 8, 1, '#4a2c14'); R(7, 10, 2, 1, '#ffd76a');
    if (kind === 'hero') { R(7, 6, 2, 4, '#fff1c0'); }
    if (kind === 'guard') { R(5, 6, 6, 3, '#d8deea'); R(7, 7, 2, 2, '#c8323c'); }
    if (kind === 'king') { R(6, 6, 4, 6, '#f4f0e0'); R(4, 6, 8, 1, '#f4f0e0'); }
    // head, hair, face
    R(5, 2, 6, 4, L.skin); R(5, 2, 6, 1, L.hair); R(5, 3, 1, 2, L.hair); R(10, 3, 1, 2, L.hair);
    if (L.dress && kind !== 'king') { R(4, 3, 1, 4, L.hair); R(11, 3, 1, 4, L.hair); }
    const ex = fl > 0 ? 0.4 : -0.4; R(6.5 + ex, 4, 1, 1, '#1a1020'); R(8.5 + ex, 4, 1, 1, '#1a1020');
    if (L.beard) { R(5, 5, 6, 2, '#ece6da'); R(6, 7, 4, 1, '#ece6da'); }
    // headwear
    if (L.hat === 'band') { R(5, 3, 6, 1, '#3d7bff'); R(fl > 0 ? 3 : 11, 3, 2, 1, '#3d7bff'); }
    if (L.hat === 'hood') { R(4, 1, 8, 2, L.top2); R(4, 2, 1, 4, L.top2); R(11, 2, 1, 4, L.top2); }
    if (L.hat === 'wizard') { R(4, 1, 8, 1, L.top); R(5, 0, 6, 1, L.top); R(6, -1, 4, 1, L.top); R(7, -2, 2, 1, L.top2); R(4, 1, 8, 1, '#ffd76a'); }
    if (L.hat === 'cap') { R(4, 1, 8, 2, '#c8782a'); R(fl > 0 ? 11 : 2, 2, 3, 1, '#c8782a'); }
    if (L.hat === 'helm') { R(4, 1, 8, 2, '#c8d0de'); R(4, 3, 1, 3, '#9aa4b8'); R(11, 3, 1, 3, '#9aa4b8'); R(7, -1, 2, 2, '#c8323c'); }
    if (L.hat === 'crown') { R(5, 0, 6, 2, '#ffd23c'); R(5, -1, 1, 1, '#ffd23c'); R(7.5, -1, 1, 1, '#ffd23c'); R(10, -1, 1, 1, '#ffd23c'); R(7.5, 0.5, 1, 1, '#d62839'); }
    if (L.hat === 'horns') { R(3, 0, 2, 2, '#f4e9c8'); R(11, 0, 2, 2, '#f4e9c8'); }
    // held item
    if (L.weapon === 'sword') { const sx = fl > 0 ? 13 : 2; R(sx, 3, 1, 7, '#e6ecf5'); R(sx, 3, 1, 1, '#fff'); R(sx - 1, 10, 3, 1, '#c8a040'); R(sx, 11, 1, 1, '#6b3b1c'); }
    if (L.weapon === 'staff') { const sx = fl > 0 ? 13 : 2; R(sx, 2, 1, 11, '#8a5a2a'); g.save(); g.shadowColor = '#9ff0ff'; g.shadowBlur = s * 0.25; R(sx - 0.5, 0.5, 2, 2, '#8fe8ff'); g.restore(); }
    if (L.weapon === 'spear') { const sx = fl > 0 ? 13 : 2; R(sx, 0, 1, 14, '#8a6a3a'); R(sx - 0.5, -1, 2, 2, '#d8deea'); }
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
  const ROOFS = [['#c8372d', '#e8564a', '#8a221c'], ['#2f5fb8', '#4a82e0', '#1d3d80'], ['#2f8a4a', '#4cb86a', '#1d5a30'], ['#7a4a9a', '#a070c8', '#4e2c66'], ['#c8782a', '#e8a04a', '#8a4e14']];
  function house(px, py, s, rows, x, y, inner) {
    const bld = (ch) => '#CIOK'.includes(ch);
    const below = (rows[y + 1] || '')[x] || 'T', front = !inner && !bld(below) && below !== 'D';
    let x0 = x; while (bld((rows[y] || '')[x0 - 1] || '')) x0--;
    const roof = ROOFS[(x0 * 3 + y) % ROOFS.length], sign = [...'#NCIOK'].map(() => 0);
    let top = y; while (bld((rows[top - 1] || '')[x] || '')) top--;
    let kind = ''; for (let yy = top; yy <= y + 1; yy++) for (let xx = x0; xx < x0 + 6; xx++) { const ch = (rows[yy] || '')[xx] || ''; if ('IOK'.includes(ch) && !kind) kind = ch; }
    if (!front) {
      const stone = (x0 % 2) === 0;
      if (stone) { g.fillStyle = '#8d8a84'; g.fillRect(px, py, s + 1, s + 1); g.strokeStyle = '#5e5b56'; g.lineWidth = 1.5; for (let r = 0; r < 3; r++) { const off = r % 2 ? s / 4 : 0; g.beginPath(); g.moveTo(px, py + r * s / 3); g.lineTo(px + s, py + r * s / 3); g.stroke(); for (let i = -1; i < 3; i++) { g.beginPath(); g.moveTo(px + off + i * s / 2, py + r * s / 3); g.lineTo(px + off + i * s / 2, py + (r + 1) * s / 3); g.stroke(); } } }
      else { g.fillStyle = '#a8503a'; g.fillRect(px, py, s + 1, s + 1); g.strokeStyle = '#6e3020'; g.lineWidth = 1.5; for (let r = 0; r < 4; r++) { const off = r % 2 ? s / 4 : 0; g.beginPath(); g.moveTo(px, py + r * s / 4); g.lineTo(px + s, py + r * s / 4); g.stroke(); for (let i = -1; i < 3; i++) { g.beginPath(); g.moveTo(px + off + i * s / 2, py + r * s / 4); g.lineTo(px + off + i * s / 2, py + (r + 1) * s / 4); g.stroke(); } } }
      const topmost = !bld((rows[y - 1] || '')[x] || '') && !'IOK'.includes((rows[y - 1] || '')[x] || '');
      if (topmost) { g.fillStyle = roof[0]; g.fillRect(px, py, s + 1, s * 0.55); g.fillStyle = roof[1]; g.fillRect(px, py, s + 1, s * 0.14); g.fillStyle = roof[2]; g.fillRect(px, py + s * 0.5, s + 1, s * 0.07); }
      return;
    }
    // front wall with a door, windows and a shop sign
    g.fillStyle = (x0 % 2) === 0 ? '#d9d3c6' : '#f1e2c4'; g.fillRect(px, py + s * 0.32, s + 1, s * 0.68 + 1); g.fillStyle = '#0002'; g.fillRect(px, py + s * 0.9, s + 1, s * 0.1);
    g.fillStyle = roof[0]; g.beginPath(); g.moveTo(px - s * 0.05, py + s * 0.38); g.lineTo(px + s * 0.5, py - s * 0.08); g.lineTo(px + s * 1.05, py + s * 0.38); g.closePath(); g.fill();
    g.fillStyle = roof[1]; g.beginPath(); g.moveTo(px - s * 0.05, py + s * 0.38); g.lineTo(px + s * 0.5, py - s * 0.08); g.lineTo(px + s * 0.5, py + s * 0.38); g.closePath(); g.fill();
    g.fillStyle = '#9ad8ff'; g.strokeStyle = '#6b4520'; g.lineWidth = 1.5; g.fillRect(px + s * 0.08, py + s * 0.5, s * 0.2, s * 0.2); g.strokeRect(px + s * 0.08, py + s * 0.5, s * 0.2, s * 0.2); g.fillRect(px + s * 0.72, py + s * 0.5, s * 0.2, s * 0.2); g.strokeRect(px + s * 0.72, py + s * 0.5, s * 0.2, s * 0.2);
    g.fillStyle = '#6b3a1a'; rr(px + s * 0.38, py + s * 0.56, s * 0.24, s * 0.44, 3); g.fill(); g.fillStyle = '#ffd166'; g.beginPath(); g.arc(px + s * 0.57, py + s * 0.78, s * 0.025, 0, 7); g.fill();
    const doorHere = (rows[y] || '')[x + 1] === 'D' || (rows[y] || '')[x - 1] === 'D'; if (kind && doorHere && (rows[y] || '')[x - 1] !== 'D') { const col = { I: '#3f7fd6', O: '#d68a2a', K: '#b03a3a' }[kind]; g.fillStyle = '#5a3a1c'; g.fillRect(px + s * 0.47, py + s * 0.2, s * 0.06, s * 0.22); g.fillStyle = col; rr(px + s * 0.2, py + s * 0.02, s * 0.6, s * 0.26, 3); g.fill(); g.strokeStyle = '#fff4d0'; g.lineWidth = 1.5; rr(px + s * 0.2, py + s * 0.02, s * 0.6, s * 0.26, 3); g.stroke(); g.fillStyle = '#fff'; g.font = '700 ' + Math.round(s * 0.2) + 'px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText({ I: 'INN', O: 'ITEM', K: 'ARMS' }[kind], px + s * 0.5, py + s * 0.21); g.textAlign = 'left'; }
  }
  function wall(px, py, s, rows, x, y, gate) {
    g.drawImage(atlas.grass[0], px, py, s, s);
    const st = g.createLinearGradient(px, py, px, py + s); st.addColorStop(0, '#b8b3a8'); st.addColorStop(1, '#77736b'); g.fillStyle = st; g.fillRect(px, py + s * 0.18, s + 1, s * 0.7);
    g.strokeStyle = '#55524c'; g.lineWidth = 1.2; for (let r = 0; r < 3; r++) { g.beginPath(); g.moveTo(px, py + s * (0.18 + r * 0.23)); g.lineTo(px + s, py + s * (0.18 + r * 0.23)); g.stroke(); }
    g.fillStyle = '#cfcac0'; for (let i = 0; i < 3; i++) g.fillRect(px + i * s / 3 + s * 0.04, py + s * 0.04, s * 0.24, s * 0.16);
    if (gate) { g.fillStyle = '#3a2412'; rr(px + s * 0.12, py + s * 0.2, s * 0.76, s * 0.72, [s * 0.3, s * 0.3, 0, 0]); g.fill(); g.fillStyle = '#7a4e26'; rr(px + s * 0.2, py + s * 0.28, s * 0.6, s * 0.64, [s * 0.26, s * 0.26, 0, 0]); g.fill(); g.fillStyle = '#2a1a0c'; g.fillRect(px + s * 0.48, py + s * 0.3, s * 0.04, s * 0.62); }
  }
  function world(S, rows, t) {
    const map = S.map, town = /^town/.test(map), dungeon = map === 'dungeon', castle = map === 'castle', throne = map === 'throne', over = !town && !dungeon && !castle && !throne;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, dungeon || throne ? '#15122a' : '#8fd0f5'); bg.addColorStop(1, dungeon ? '#07060f' : '#bfe6a0'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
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
      const base = dungeon ? 'dg' : ch === ':' ? 'path' : ch === ',' ? 'flower' : 'grass';
      if (castle || throne || ch === '_') {
        if (ch === '_' || ch === 'o' || ch === '>' || ch === 'f' || ch === 'w' || ch === 'h' || ch === 'b' || ch === ':' || ch === 'P') { g.fillStyle = v ? '#b9b2a6' : '#c2bbb0'; g.fillRect(px, py, s + 1, s + 1); g.strokeStyle = '#8e877c'; g.lineWidth = 1; g.strokeRect(px + 0.5, py + 0.5, s, s); g.beginPath(); g.moveTo(px + s * 0.5, py); g.lineTo(px + s * 0.5, py + s * 0.5); g.moveTo(px, py + s * 0.5); g.lineTo(px + s, py + s * 0.5); g.stroke(); if (ch === '_' || ((castle) && ch === 'P')) continue; }
      }
      if (throne && ch !== '#') {
        if ('+_LPrkK<>'.includes(ch) || ch === 'o') { const ck = (x + y) % 2; g.fillStyle = ck ? '#e8e2d4' : '#3a3358'; g.fillRect(px, py, s + 1, s + 1); g.strokeStyle = '#0003'; g.strokeRect(px + 0.5, py + 0.5, s, s); g.strokeStyle = ck ? '#c9c1ae' : '#4c4470'; g.lineWidth = 1; g.strokeRect(px + s * 0.12, py + s * 0.12, s * 0.76, s * 0.76); g.fillStyle = ck ? '#d8d0be' : '#564c80'; for (const [a, b] of [[0.06, 0.06], [0.94, 0.06], [0.06, 0.94], [0.94, 0.94]]) g.fillRect(px + s * a - 1, py + s * b - 1, 2, 2); }
        if (ch === 'r') { g.fillStyle = '#a81f3a'; g.fillRect(px, py, s + 1, s + 1); g.fillStyle = '#d8a83a'; if (at(x - 1, y) !== 'r') g.fillRect(px, py, s * 0.1, s + 1); if (at(x + 1, y) !== 'r') g.fillRect(px + s * 0.9, py, s * 0.1, s + 1); g.fillStyle = '#c8344f'; g.fillRect(px + s * 0.2, py + s * 0.45, s * 0.6, s * 0.08); g.strokeStyle = '#e8bc55'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(px + s * 0.5, py + s * 0.22); g.lineTo(px + s * 0.72, py + s * 0.5); g.lineTo(px + s * 0.5, py + s * 0.78); g.lineTo(px + s * 0.28, py + s * 0.5); g.closePath(); g.stroke(); g.fillStyle = '#f0c64a'; g.fillRect(px + s * 0.46, py + s * 0.46, s * 0.08, s * 0.08); if (at(x - 1, y) !== 'r') { g.fillStyle = '#e8bc55'; g.fillRect(px + s * 0.16, py, s * 0.04, s + 1); } if (at(x + 1, y) !== 'r') { g.fillStyle = '#e8bc55'; g.fillRect(px + s * 0.8, py, s * 0.04, s + 1); } if (at(x, y - 1) !== 'r') { g.fillStyle = '#d8a83a'; g.fillRect(px, py, s + 1, s * 0.1); } if (at(x, y + 1) !== 'r') { g.fillStyle = '#d8a83a'; g.fillRect(px, py + s * 0.9, s + 1, s * 0.1); } }
        if (ch === '+') { if (y === 1 || (x <= 1) || x >= cols - 2) { g.fillStyle = '#5a4a86'; g.fillRect(px, py, s + 1, s + 1); g.fillStyle = '#7a66b0'; g.fillRect(px + s * 0.1, py + s * 0.1, s * 0.8, s * 0.8); } if ((x === 0 || x === cols - 1) && y % 4 === 1) { g.fillStyle = '#0005'; g.fillRect(px + s * 0.2, py + s * 0.1, s * 0.7, s * 0.85); g.fillStyle = '#cfc8dc'; g.fillRect(px + s * 0.28, py + s * 0.22, s * 0.44, s * 0.62); g.fillStyle = '#efeaf6'; g.fillRect(px + s * 0.34, py + s * 0.22, s * 0.1, s * 0.62); g.fillStyle = '#f0c64a'; g.fillRect(px + s * 0.18, py + s * 0.12, s * 0.64, s * 0.12); g.fillRect(px + s * 0.18, py + s * 0.8, s * 0.64, s * 0.12); } }
      }
      if (ch === 'L') { g.fillStyle = '#8e2438'; g.fillRect(px + s * 0.12, py, s * 0.76, s); g.fillStyle = '#c8384f'; g.fillRect(px + s * 0.2, py, s * 0.6, s); g.fillStyle = '#f0c64a'; g.fillRect(px + s * 0.12, py + s * 0.12, s * 0.76, s * 0.08); g.fillRect(px + s * 0.42, py + s * 0.36, s * 0.16, s * 0.3); continue; }
      if (ch === 'K') { if (at(x, y + 1) !== 'K') { const cx = px + (at(x + 1, y) === 'K' ? s : at(x - 1, y) === 'K' ? 0 : s * 0.5); g.fillStyle = '#d8a83a'; for (const q of [-1.0, 1.0]) g.fillRect(cx + q * s - s * 0.07, py - s * 2.5, s * 0.14, s * 3.4); g.fillStyle = '#f0c64a'; for (const q of [-1.0, 1.0]) { g.beginPath(); g.arc(cx + q * s, py - s * 2.55, s * 0.15, 0, 7); g.fill(); } g.fillStyle = '#8e1c32'; rr(cx - s * 0.95, py - s * 2.45, s * 1.9, s * 3.3, [s * 0.5, s * 0.5, s * 0.15, s * 0.15]); g.fill(); g.strokeStyle = '#f0c64a'; g.lineWidth = 3; rr(cx - s * 0.95, py - s * 2.45, s * 1.9, s * 3.3, [s * 0.5, s * 0.5, s * 0.15, s * 0.15]); g.stroke(); g.fillStyle = '#b0243c'; rr(cx - s * 0.72, py - s * 2.15, s * 1.44, s * 2.4, s * 0.35); g.fill(); g.fillStyle = '#d8405a'; rr(cx - s * 0.85, py - s * 0.05, s * 1.7, s * 0.75, s * 0.18); g.fill(); g.strokeStyle = '#f0c64a'; g.lineWidth = 2; rr(cx - s * 0.85, py - s * 0.05, s * 1.7, s * 0.75, s * 0.18); g.stroke(); g.fillStyle = '#f0c64a'; g.beginPath(); g.moveTo(cx - s * 0.4, py - s * 1.55); g.lineTo(cx - s * 0.4, py - s * 1.9); g.lineTo(cx - s * 0.2, py - s * 1.7); g.lineTo(cx, py - s * 1.98); g.lineTo(cx + s * 0.2, py - s * 1.7); g.lineTo(cx + s * 0.4, py - s * 1.9); g.lineTo(cx + s * 0.4, py - s * 1.55); g.closePath(); g.fill(); g.fillStyle = '#d8a83a'; g.fillRect(cx - s * 0.95, py + s * 0.72, s * 1.9, s * 0.18); } continue; }
      if (throne && ch !== '#') { if (ch === '>' ) { const p = 0.7; g.strokeStyle = '#fff6c0'; g.lineWidth = s * 0.08; g.beginPath(); g.ellipse(px + s / 2, py + s / 2, s * 0.3, s * 0.38, 0, 0, 7); g.stroke(); } continue; }
      if (throne && ch === '#') { g.fillStyle = '#6e668f'; g.fillRect(px, py, s + 1, s + 1); g.strokeStyle = '#3a3458'; g.lineWidth = 1.5; for (let r = 1; r < 3; r++) { g.beginPath(); g.moveTo(px, py + r * s / 3); g.lineTo(px + s, py + r * s / 3); g.stroke(); } for (let r = 0; r < 3; r++) { g.beginPath(); g.moveTo(px + ((r % 2) ? s * 0.25 : s * 0.5), py + r * s / 3); g.lineTo(px + ((r % 2) ? s * 0.25 : s * 0.5), py + (r + 1) * s / 3); g.stroke(); } if (y === 1 || at(x, y + 1) === '+') { } continue; }
      if (ch === 'o') { g.fillStyle = '#2a1a2e'; rr(px + s * 0.1, py + s * 0.05, s * 0.8, s * 0.95, [s * 0.4, s * 0.4, 0, 0]); g.fill(); g.fillStyle = '#7a4e26'; rr(px + s * 0.2, py + s * 0.18, s * 0.6, s * 0.82, [s * 0.3, s * 0.3, 0, 0]); g.fill(); g.fillStyle = '#f0c64a'; g.fillRect(px + s * 0.46, py + s * 0.5, s * 0.08, s * 0.1); continue; }
      if (ch === ',' && castle) { g.fillStyle = v ? '#b9b2a6' : '#c2bbb0'; g.fillRect(px, py, s + 1, s + 1); g.fillStyle = '#5a3e28'; rr(px + s * 0.06, py + s * 0.1, s * 0.88, s * 0.8, s * 0.1); g.fill(); g.fillStyle = '#3f8f3a'; rr(px + s * 0.1, py + s * 0.14, s * 0.8, s * 0.72, s * 0.08); g.fill(); for (let i = 0; i < 5; i++) { g.fillStyle = ['#ff5f8a', '#ffe14d', '#ffffff', '#b07cff', '#ff8a3a'][i]; g.beginPath(); g.arc(px + s * (0.22 + (i % 3) * 0.27), py + s * (0.32 + Math.floor(i / 3) * 0.34), s * 0.08, 0, 7); g.fill(); } continue; }
      if (ch === 'f') { g.drawImage(atlas[town ? 'grass' : 'grass'][v], px, py, s, s); if (castle) { g.fillStyle = v ? '#b9b2a6' : '#c2bbb0'; g.fillRect(px, py, s + 1, s + 1); } g.fillStyle = '#8a5a2e'; g.fillRect(px, py + s * 0.38, s + 1, s * 0.1); g.fillRect(px, py + s * 0.64, s + 1, s * 0.1); for (let i = 0; i < 3; i++) { g.fillStyle = '#a8703a'; g.fillRect(px + s * (0.08 + i * 0.36), py + s * 0.22, s * 0.12, s * 0.66); g.fillStyle = '#d8a060'; g.fillRect(px + s * (0.08 + i * 0.36), py + s * 0.22, s * 0.04, s * 0.66); } continue; }
      if (ch === 'h') { g.drawImage(atlas.grass[v], px, py, s, s); g.fillStyle = '#0003'; g.fillRect(px, py + s * 0.78, s, s * 0.14); const hg = g.createLinearGradient(px, py, px, py + s); hg.addColorStop(0, '#4fae3e'); hg.addColorStop(1, '#256b25'); g.fillStyle = hg; rr(px + s * 0.04, py + s * 0.2, s * 0.92, s * 0.62, s * 0.2); g.fill(); g.fillStyle = '#8fdc6a88'; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(px + s * (0.25 + (i % 2) * 0.45), py + s * (0.36 + Math.floor(i / 2) * 0.26), s * 0.07, 0, 7); g.fill(); } continue; }
      if (ch === 'b') { if (castle) { g.fillStyle = v ? '#b9b2a6' : '#c2bbb0'; g.fillRect(px, py, s + 1, s + 1); } else g.drawImage(atlas.grass[v], px, py, s, s); g.fillStyle = '#0003'; g.beginPath(); g.ellipse(px + s * 0.5, py + s * 0.82, s * 0.34, s * 0.08, 0, 0, 7); g.fill(); for (const [dx, dy, r, col] of [[-0.18, 0.1, 0.24, '#2f7f33'], [0.18, 0.1, 0.24, '#2f7f33'], [0, -0.06, 0.28, '#3f9f3c']]) { g.fillStyle = col; g.beginPath(); g.arc(px + s * (0.5 + dx), py + s * (0.55 + dy), s * r, 0, 7); g.fill(); } g.fillStyle = '#e0405a'; for (const [dx, dy] of [[-0.15, 0.02], [0.12, 0.12], [0.02, -0.12]]) { g.beginPath(); g.arc(px + s * (0.5 + dx), py + s * (0.55 + dy), s * 0.05, 0, 7); g.fill(); } continue; }
      if (ch === 'w') { g.drawImage(atlas.grass[v], px, py, s, s); g.fillStyle = '#8d8a84'; g.beginPath(); g.ellipse(px + s * 0.5, py + s * 0.62, s * 0.4, s * 0.26, 0, 0, 7); g.fill(); g.fillStyle = '#2f6fb8'; g.beginPath(); g.ellipse(px + s * 0.5, py + s * 0.6, s * 0.28, s * 0.16, 0, 0, 7); g.fill(); g.fillStyle = '#7a5230'; g.fillRect(px + s * 0.14, py + s * 0.18, s * 0.07, s * 0.42); g.fillRect(px + s * 0.79, py + s * 0.18, s * 0.07, s * 0.42); g.fillStyle = '#a8342c'; g.beginPath(); g.moveTo(px + s * 0.05, py + s * 0.24); g.lineTo(px + s * 0.5, py + s * 0.02); g.lineTo(px + s * 0.95, py + s * 0.24); g.closePath(); g.fill(); continue; }
      if (ch === 'm') { g.drawImage(atlas[ch === ':' ? 'path' : 'grass'][v], px, py, s, s); g.fillStyle = '#8a5a2e'; g.fillRect(px + s * 0.08, py + s * 0.5, s * 0.84, s * 0.4); g.fillStyle = '#c89050'; g.fillRect(px + s * 0.08, py + s * 0.5, s * 0.84, s * 0.08); const mc = (x % 2) ? ['#e04a4a', '#fff4e0'] : ['#3f7fd6', '#fff4e0']; for (let i = 0; i < 4; i++) { g.fillStyle = mc[i % 2]; g.fillRect(px + i * s * 0.25, py + s * 0.12, s * 0.25 + 0.5, s * 0.3); } g.fillStyle = '#0003'; g.fillRect(px, py + s * 0.4, s, s * 0.04); g.fillStyle = '#6b8f2a'; g.beginPath(); g.arc(px + s * 0.3, py + s * 0.7, s * 0.09, 0, 7); g.fill(); g.fillStyle = '#f0a020'; g.beginPath(); g.arc(px + s * 0.62, py + s * 0.7, s * 0.09, 0, 7); g.fill(); continue; }
      if (ch === '~') {
        const near = [[0, -1], [1, 0], [0, 1], [-1, 0]].some(([a, b]) => at(x + a, y + b) && at(x + a, y + b) !== '~');
        g.fillStyle = near && !dungeon ? '#e8d59a' : dungeon ? '#2a2a48' : '#3a8fd0'; g.fillRect(px, py, s + 1, s + 1);
        const w = g.createLinearGradient(px, py, px, py + s); w.addColorStop(0, dungeon ? '#3d4f8a' : '#3fa4e6'); w.addColorStop(1, dungeon ? '#26325e' : '#1f6fbe'); g.fillStyle = w; const m = near ? s * 0.12 : 0; g.fillRect(px + m * (at(x - 1, y) !== '~' ? 1 : 0), py + m * (at(x, y - 1) !== '~' ? 1 : 0), s + 1, s + 1);
        g.strokeStyle = '#e6f7ffaa'; g.lineWidth = 1.5; for (let i = 0; i < 2; i++) { const o = reduce ? 0 : Math.sin(t * 2 + x + i * 2) * s * 0.08; g.beginPath(); g.moveTo(px + s * 0.2, py + s * (0.38 + i * 0.3) + o); g.quadraticCurveTo(px + s * 0.5, py + s * (0.28 + i * 0.3) + o, px + s * 0.8, py + s * (0.38 + i * 0.3) + o); g.stroke(); }
        continue;
      }
      if (ch === 'B') { g.fillStyle = '#b9b2a6'; g.fillRect(px, py, s + 1, s + 1); g.fillStyle = '#8d887f'; g.fillRect(px + s * 0.08, py - s * 0.55, s * 0.84, s * 1.5); g.strokeStyle = '#5e5a53'; g.lineWidth = 1.3; g.strokeRect(px + s * 0.08, py - s * 0.55, s * 0.84, s * 1.5);
        for (let r = 0; r < 4; r++) { g.beginPath(); g.moveTo(px + s * 0.08, py - s * 0.55 + r * s * 0.37); g.lineTo(px + s * 0.92, py - s * 0.55 + r * s * 0.37); g.stroke(); }
        g.fillStyle = '#2c2a3a'; g.fillRect(px + s * 0.42, py + s * 0.1, s * 0.16, s * 0.4); g.fillStyle = '#b0303a'; g.beginPath(); g.moveTo(px + s * 0.02, py - s * 0.55); g.lineTo(px + s * 0.5, py - s * 1.05); g.lineTo(px + s * 0.98, py - s * 0.55); g.closePath(); g.fill();
        g.strokeStyle = '#5a3a1c'; g.lineWidth = 2; g.beginPath(); g.moveTo(px + s * 0.5, py - s * 1.05); g.lineTo(px + s * 0.5, py - s * 1.45); g.stroke(); g.fillStyle = '#f0c64a'; g.beginPath(); g.moveTo(px + s * 0.5, py - s * 1.45); g.lineTo(px + s * 0.9, py - s * 1.32); g.lineTo(px + s * 0.5, py - s * 1.2); g.fill(); continue; }
      if (ch === '=' && castle) { const top = at(x, y - 1) !== '=', bot = at(x, y + 1) !== '=';
        g.fillStyle = '#9a958c'; g.fillRect(px, py, s + 1, s + 1); g.strokeStyle = '#6a655d'; g.lineWidth = 1.3;
        for (let r = 0; r < 4; r++) { g.beginPath(); g.moveTo(px, py + r * s / 4); g.lineTo(px + s, py + r * s / 4); g.stroke(); const off = r % 2 ? s / 4 : 0; for (let i = -1; i < 3; i++) { g.beginPath(); g.moveTo(px + off + i * s / 2, py + r * s / 4); g.lineTo(px + off + i * s / 2, py + (r + 1) * s / 4); g.stroke(); } }
        if ((x + y) % 3 === 0 && !top) { g.fillStyle = '#2c2a3a'; g.fillRect(px + s * 0.4, py + s * 0.3, s * 0.2, s * 0.42); g.fillStyle = '#ffd27a'; g.fillRect(px + s * 0.46, py + s * 0.36, s * 0.08, s * 0.3); }
        if (top) { g.fillStyle = '#c9c3b8'; for (let i = 0; i < 3; i++) g.fillRect(px + i * s / 3 + s * 0.03, py, s * 0.22, s * 0.24); g.fillStyle = '#7a756d'; g.fillRect(px, py + s * 0.24, s + 1, s * 0.06); }
        if (bot) { g.fillStyle = '#0004'; g.fillRect(px, py + s * 0.86, s + 1, s * 0.14); }
        continue; }
      if (ch === '=') { wall(px, py, s, rows, x, y, false); continue; }
      if (ch === 'G') { wall(px, py, s, rows, x, y, true); continue; }
      if (ch === '^') { mountain(px, py, s, v); continue; }
      if (ch === 'T') { g.drawImage(atlas[dungeon ? 'dg' : 'grass'][v], px, py, s, s); tree(px, py, s, x * 3 + y, t); continue; }
      if ('IOK'.includes(ch)) { g.drawImage(atlas.grass[v], px, py, s, s); house(px, py, s, rows, x, y, true); continue; }
      if (ch === '#') { if (dungeon) { const face = at(x, y + 1) !== '#'; if (face) { g.fillStyle = '#5b5680'; g.fillRect(px, py, s + 1, s + 1); g.strokeStyle = '#2e2a4a'; g.lineWidth = 1.5; for (let r = 1; r < 4; r++) { g.beginPath(); g.moveTo(px, py + r * s / 4); g.lineTo(px + s, py + r * s / 4); g.stroke(); } for (let r = 0; r < 4; r++) { const off = r % 2 ? s / 4 : 0; for (let q = 0; q < 2; q++) { const xx = px + off + q * s / 2; g.beginPath(); g.moveTo(xx, py + r * s / 4); g.lineTo(xx, py + (r + 1) * s / 4); g.stroke(); } } g.fillStyle = '#7d78a8'; g.fillRect(px, py, s + 1, s * 0.1); g.fillStyle = '#0004'; g.fillRect(px, py + s * 0.88, s + 1, s * 0.12); if ((x * 3 + y) % 5 === 0) { g.fillStyle = '#3d7a4a'; g.beginPath(); g.arc(px + s * 0.3, py + s * 0.6, s * 0.09, 0, 7); g.fill(); g.beginPath(); g.arc(px + s * 0.42, py + s * 0.7, s * 0.07, 0, 7); g.fill(); } } else { g.fillStyle = v ? '#35315a' : '#3a3562'; g.fillRect(px, py, s + 1, s + 1); g.strokeStyle = '#26224a'; g.lineWidth = 1.2; g.strokeRect(px + s * 0.5, py, s * 0.5, s * 0.5); g.strokeRect(px, py + s * 0.5, s * 0.5, s * 0.5); g.fillStyle = '#ffffff0c'; g.fillRect(px + 2, py + 2, s * 0.4, s * 0.4); } } else if (town) { g.drawImage(atlas.grass[v], px, py, s, s); house(px, py, s, rows, x, y); } else { mountain(px, py, s, v); } continue; }
      g.drawImage(atlas[base][v], px, py, s, s);
      if (ch === 'D') { g.fillStyle = '#c9b28a'; g.fillRect(px + s * 0.3, py, s * 0.4, s); }
      if (ch === 'C') { g.fillStyle = '#0005'; g.beginPath(); g.ellipse(px + s / 2, py + s * 0.82, s * 0.32, s * 0.08, 0, 0, 7); g.fill(); const cg = g.createLinearGradient(px, py + s * 0.3, px, py + s * 0.8); cg.addColorStop(0, '#f0b454'); cg.addColorStop(1, '#8a5516'); g.fillStyle = cg; rr(px + s * 0.2, py + s * 0.38, s * 0.6, s * 0.42, 4); g.fill(); g.fillStyle = '#b8721f'; rr(px + s * 0.2, py + s * 0.3, s * 0.6, s * 0.18, 6); g.fill(); g.fillStyle = '#fff1b8'; g.fillRect(px + s * 0.46, py + s * 0.44, s * 0.08, s * 0.12); g.strokeStyle = '#5a3510'; g.lineWidth = 1.5; rr(px + s * 0.2, py + s * 0.3, s * 0.6, s * 0.5, 5); g.stroke(); }
      if (ch === '>') { const p = reduce ? 0.6 : 0.6 + 0.25 * Math.sin(t * 3); g.save(); g.shadowColor = '#fff4a8'; g.shadowBlur = s * p; g.strokeStyle = '#fff6c0'; g.lineWidth = s * 0.08; g.beginPath(); g.ellipse(px + s / 2, py + s / 2, s * 0.3, s * 0.38, 0, 0, 7); g.stroke(); g.restore(); g.fillStyle = '#ffe68066'; g.beginPath(); g.ellipse(px + s / 2, py + s / 2, s * 0.22, s * 0.3, 0, 0, 7); g.fill(); }
      if (ch === 'R') { g.save(); g.shadowColor = '#5fd3c0'; g.shadowBlur = s * 0.4; sprite('ally', px, py, s, t, 0); g.restore(); }
      if (town && ch === '.') { const h = (x * 13 + y * 29 + x * y * 3) % 11; g.strokeStyle = h % 2 ? '#3f9a36' : '#69c45a'; g.lineWidth = Math.max(1, s * 0.05); if (h < 5) { for (let i = 0; i < 3; i++) { const bx = px + s * (0.3 + i * 0.18 + (h % 3) * 0.05), by = py + s * (0.62 + (h % 2) * 0.12); g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + (i - 1) * s * 0.08, by - s * 0.2); g.stroke(); } } else if (h === 6) { g.fillStyle = '#2f7f2c'; for (const [a, b] of [[0.42, 0.5], [0.58, 0.5], [0.5, 0.38]]) { g.beginPath(); g.arc(px + s * a, py + s * b, s * 0.08, 0, 7); g.fill(); } } else if (h === 8) { g.fillStyle = '#b9b2a6'; g.beginPath(); g.ellipse(px + s * 0.55, py + s * 0.55, s * 0.12, s * 0.08, 0, 0, 7); g.fill(); g.fillStyle = '#8e877c'; g.beginPath(); g.ellipse(px + s * 0.38, py + s * 0.66, s * 0.07, s * 0.05, 0, 0, 7); g.fill(); } }
      if (dungeon && ch !== '#' && ch !== '~') { g.strokeStyle = '#0000002e'; g.lineWidth = 1; g.strokeRect(px + 0.5, py + 0.5, s, s); if ((x * 11 + y * 7) % 6 === 0) { g.strokeStyle = '#00000055'; g.beginPath(); g.moveTo(px + s * 0.3, py + s * 0.2); g.lineTo(px + s * 0.45, py + s * 0.5); g.lineTo(px + s * 0.35, py + s * 0.8); g.stroke(); } if ((x * 5 + y * 2) % 7 === 0) { g.fillStyle = '#6f6aa0'; g.fillRect(px + s * 0.6, py + s * 0.65, s * 0.12, s * 0.08); } }
      if (dungeon && ch !== '#' && (x * 5 + y * 3) % 7 === 0 && at(x, y - 1) === '#') { const f = reduce ? 1 : 0.85 + 0.15 * Math.sin(t * 12 + x); g.save(); g.shadowColor = '#ffb347'; g.shadowBlur = s * 0.6 * f; g.fillStyle = '#ffcf6b'; g.beginPath(); g.ellipse(px + s * 0.5, py + s * 0.12, s * 0.07, s * 0.13 * f, 0, 0, 7); g.fill(); g.restore(); g.fillStyle = '#5a3a1c'; g.fillRect(px + s * 0.46, py + s * 0.2, s * 0.08, s * 0.16); }
    }
    for (let y = 0; y < rows.length; y++) for (let x = 0; x < cols; x++) { const ch = at(x, y); if (ch === 'N') sprite('npc', x * cell, y * cell, cell, t, 0); if (ch === 'P') sprite(throne || castle ? 'guard' : ['folk', 'folk2', 'folk3'][(x * 3 + y) % 3], x * cell, y * cell, cell, t, 0); if (ch === 'k' || ch === 'q') sprite(ch === 'q' ? 'queen' : 'king', x * cell, y * cell, cell, t, 0); if (ch === 'B') { g.save(); g.shadowColor = '#ff4a6a'; g.shadowBlur = cell * 0.4; sprite('boss', x * cell, y * cell, cell, t, 0); g.restore(); } }
    sprite('hero', S.x * cell, S.y * cell, cell, t, S.face || 0);
    g.restore();
    g.fillStyle = '#ffffff'; void over;
    const label = 'Chapter ' + S.chapter.id + ' · ' + S.chapter.title + '  —  ' + ({ town: 'Town', town2: 'Town', road: 'Overworld', dungeon: 'Dungeon', castle: 'Castle', throne: 'Throne Room' }[map] || map); const ly = W < 720 ? vy + vh - 30 : vy + vh + 8;
    g.font = '700 14px ui-monospace,monospace'; const tw = g.measureText(label).width; g.fillStyle = '#10203acc'; rr(W / 2 - tw / 2 - 12, ly, tw + 24, 24, 12); g.fill(); g.fillStyle = '#fff6d8'; g.textAlign = 'center'; g.fillText(label, W / 2, ly + 17); g.textAlign = 'left';
    const party = S.party.slice(0, 3), bw2 = phone ? 150 : 190, rh = phone ? 30 : 34, bh2 = 16 + party.length * rh + 18, bx = vx + 8, by = vy + 8;
    g.save(); g.shadowColor = '#0009'; g.shadowBlur = 12; const pg = g.createLinearGradient(bx, by, bx, by + bh2); pg.addColorStop(0, '#1d2a5af2'); pg.addColorStop(1, '#0c1330f2'); g.fillStyle = pg; rr(bx, by, bw2, bh2, 10); g.fill(); g.restore();
    g.strokeStyle = '#f2d27a'; g.lineWidth = 2; rr(bx, by, bw2, bh2, 10); g.stroke(); g.strokeStyle = '#f2d27a55'; g.lineWidth = 1; rr(bx + 4, by + 4, bw2 - 8, bh2 - 8, 7); g.stroke();
    party.forEach((m, i) => { const y = by + 20 + i * rh; g.fillStyle = m.hp > 0 ? '#fff6dc' : '#888'; g.font = '700 ' + (phone ? 12 : 14) + 'px ui-monospace,monospace'; g.fillText(m.name, bx + 10, y); g.fillStyle = '#f2d27a'; g.font = '600 ' + (phone ? 10 : 12) + 'px ui-monospace,monospace'; g.fillText('LV ' + m.lvl, bx + bw2 - 44, y); g.fillStyle = '#cfe3ff'; g.fillText('HP ' + m.hp + '/' + m.mhp, bx + 10, y + 13); g.fillStyle = '#d9ccff'; g.fillText('MP ' + m.mp + '/' + m.mmp, bx + bw2 / 2 + 4, y + 13); });
    g.fillStyle = '#ffd166'; g.font = '700 ' + (phone ? 11 : 12) + 'px ui-monospace,monospace'; g.fillText('Gold ' + (S.gold ?? 0), bx + 10, by + bh2 - 7);
    if (S.shop && S.shopMenu) { const items = S.shopMenu.items, mw = Math.min(W - 24, 340), mh = 44 + items.length * 30, mx = (W - mw) / 2, my = Math.max(topR, (H - mh) / 2 - 20);
      g.save(); g.shadowColor = '#000a'; g.shadowBlur = 18; g.fillStyle = '#141d44f6'; rr(mx, my, mw, mh, 12); g.fill(); g.restore(); g.strokeStyle = '#f2d27a'; g.lineWidth = 2; rr(mx, my, mw, mh, 12); g.stroke();
      g.fillStyle = '#ffe9a8'; g.font = '700 15px ui-monospace,monospace'; g.fillText(S.shopMenu.name + '    Gold ' + S.gold, mx + 14, my + 24);
      items.forEach((it, i) => { const y = my + 52 + i * 30, on = i === S.shopSel; if (on) { g.fillStyle = '#f2b33d33'; rr(mx + 8, y - 18, mw - 16, 26, 6); g.fill(); } g.fillStyle = on ? '#ffe08a' : '#e8e6f5'; g.font = '600 13px ui-monospace,monospace'; g.fillText((on ? '> ' : '   ') + it[0], mx + 12, y); if (it[1]) { g.textAlign = 'right'; g.fillText(it[1] + 'g', mx + mw - 14, y); g.textAlign = 'left'; } });
    }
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

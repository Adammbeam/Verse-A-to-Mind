// Comet Chase's look: paints the engine's state on the canvas. Original art made only of canvas paths and gradients, no images.
// Nothing here changes the game: app.js calls draw() every frame and event() for each game event.
// Reduced motion: no shake, parallax, flashes, wobble or tail sparks, and far fewer particles.
import { WISPS, POINTS, speeds } from '/lib/comet-chase/engine.js';

const TAU = Math.PI * 2, M = 1.5; let W = 19, H = 21; // the maze size: 19x21 on phones and tall screens, 31x17 on wide screens
const DIRV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const poly = (x, pts) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); };
// Space is the base world; the others come in as the levels go on. Each world: wall colour, sky, dust colour, scenery drawn once into the sky, and what drifts through it.
const THEMES = [
  { name: 'Open Space', wall: '#7aa7ff', sky: ['#0b0720', '#05040c'], neb: ['#3a1a6e', '#123a5e', '#4a1748', '#0f4a4a', '#2a2070'], dust: '#9fc4ff', stars: 160, ambient: 'comets', decor: () => {} },
  { name: 'Crystal Caves', wall: '#7ff0ff', sky: ['#0c1030', '#050818'], neb: ['#1a5a7a', '#5a1a6e', '#0f4a6a', '#6a1a5a', '#1a3a7a'], dust: '#c9f6ff', stars: 40, ambient: 'glints',
    decor: (x, w, h, r) => { for (let i = 0; i < 22; i++) { const bx = r() * w, base = r() < 0.5 ? 0 : h, dir = base ? -1 : 1, hh = (0.08 + r() * 0.2) * h, ww = (0.02 + r() * 0.05) * w, c = ['#7ff0ff', '#d58cff', '#8cb0ff'][i % 3]; const g = x.createLinearGradient(0, base, 0, base + dir * hh); g.addColorStop(0, c + '55'); g.addColorStop(1, c + '08'); x.fillStyle = g; poly(x, [[bx - ww, base], [bx - ww * 0.3, base + dir * hh], [bx + ww * 0.4, base + dir * hh * 0.7], [bx + ww, base]]); x.fill(); x.strokeStyle = c + '66'; x.lineWidth = 1; x.stroke(); } } },
  { name: 'Neon City', wall: '#ff5ad1', sky: ['#1a0838', '#07041a'], neb: ['#5a1a6e', '#0f3a7a', '#7a1a4a', '#1a2a6a', '#4a1a7a'], dust: '#ffe3f7', stars: 30, ambient: 'rain',
    decor: (x, w, h, r) => { const g = x.createLinearGradient(0, h * 0.5, 0, h); g.addColorStop(0, '#ff5ad100'); g.addColorStop(1, '#ff5ad144'); x.fillStyle = g; x.fillRect(0, h * 0.5, w, h * 0.5); for (let i = 0, cx = 0; cx < w; i++) { const bw2 = (0.05 + r() * 0.07) * w, bh2 = (0.15 + r() * 0.4) * h; x.fillStyle = i % 2 ? '#150a30' : '#1d0e3e'; x.fillRect(cx, h - bh2, bw2, bh2); for (let wy = h - bh2 + 6; wy < h - 4; wy += 9) for (let wx = cx + 4; wx < cx + bw2 - 4; wx += 8) if (r() < 0.35) { x.fillStyle = r() < 0.5 ? '#ffd86bcc' : '#7ff0ffcc'; x.fillRect(wx, wy, 3, 4); } x.strokeStyle = ['#ff5ad1', '#7ff0ff', '#ffd86b'][i % 3] + '88'; x.lineWidth = 1.5; x.strokeRect(cx + 2, h - bh2, bw2 - 4, 1); cx += bw2 + 2; } } },
  { name: 'Ocean Reef', wall: '#ff9b6b', sky: ['#04386a', '#021a3a'], neb: ['#0a6a8a', '#0a4a9a', '#0a8a7a', '#2a5aaa', '#0a5a6a'], dust: '#fff0d6', stars: 0, ambient: 'bubbles',
    decor: (x, w, h, r) => { for (let i = 0; i < 6; i++) { const rx = r() * w, g = x.createLinearGradient(rx, 0, rx + w * 0.2, h * 0.8); g.addColorStop(0, '#9fe8ff30'); g.addColorStop(1, '#9fe8ff00'); x.fillStyle = g; poly(x, [[rx, 0], [rx + w * 0.07, 0], [rx + w * 0.3, h * 0.9], [rx + w * 0.12, h * 0.9]]); x.fill(); }
      for (let i = 0; i < 26; i++) { const bx = r() * w, hh = (0.08 + r() * 0.16) * h; x.strokeStyle = i % 3 ? '#1fa86a99' : '#ff7a9a88'; x.lineWidth = 3 + r() * 3; x.lineCap = 'round'; x.beginPath(); x.moveTo(bx, h); x.bezierCurveTo(bx - 14, h - hh * 0.4, bx + 14, h - hh * 0.7, bx, h - hh); x.stroke(); } } },
  { name: 'Jungle Temple', wall: '#ffd86b', sky: ['#0a2a14', '#03120a'], neb: ['#1a6a2a', '#0a4a3a', '#4a6a1a', '#0a5a4a', '#2a4a1a'], dust: '#fff3b0', stars: 0, ambient: 'fireflies',
    decor: (x, w, h, r) => { x.strokeStyle = '#3aa85a22'; x.lineWidth = 2; for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(w / 2, h / 2, (0.18 + i * 0.08) * w, 0, TAU); x.stroke(); } for (let i = 0; i < 16; i++) { const lx = r() * w, ly = r() < 0.5 ? r() * h * 0.2 : h - r() * h * 0.2; x.fillStyle = i % 2 ? '#14602a77' : '#1f8a3a55'; x.save(); x.translate(lx, ly); x.rotate(r() * TAU); x.beginPath(); x.ellipse(0, 0, w * 0.1, w * 0.035, 0, 0, TAU); x.fill(); x.restore(); }
      x.strokeStyle = '#2a9a4a66'; x.lineWidth = 2; for (let i = 0; i < 9; i++) { const vx = r() * w, len = (0.1 + r() * 0.25) * h; x.beginPath(); x.moveTo(vx, 0); x.bezierCurveTo(vx + 10, len * 0.4, vx - 10, len * 0.7, vx, len); x.stroke(); } } },
  { name: 'Aurora Tundra', wall: '#bfe6ff', sky: ['#06142e', '#030814'], neb: ['#0a6a5a', '#2a3a8a', '#5a2a7a', '#0a7a6a', '#1a4a8a'], dust: '#ffffff', stars: 130, ambient: 'snow',
    decor: (x, w, h, r) => { for (let i = 0; i < 3; i++) { const y0 = h * (0.12 + i * 0.1), c = ['#3dffb0', '#7a8cff', '#ff7ad9'][i]; const g = x.createLinearGradient(0, y0 - h * 0.1, 0, y0 + h * 0.14); g.addColorStop(0, c + '00'); g.addColorStop(0.5, c + '44'); g.addColorStop(1, c + '00'); x.fillStyle = g; x.beginPath(); x.moveTo(0, y0 + h * 0.2); for (let px = 0; px <= w; px += 8) x.lineTo(px, y0 + Math.sin(px / w * 7 + i * 2) * h * 0.05); x.lineTo(w, y0 + h * 0.25); x.fill(); }
      x.fillStyle = '#0b1a3a'; x.beginPath(); x.moveTo(0, h); for (let px = 0; px <= w; px += w / 9) x.lineTo(px, h - (0.06 + r() * 0.12) * h); x.lineTo(w, h); x.fill(); } },
];
const MOUSE_THEME = { name: 'Cheese Moon', wall: '#ffd36b', sky: ['#2a1238', '#120716'], neb: ['#6e3a1a', '#5e2a3a', '#4a2a48', '#6a4a1a', '#3a2070'], dust: '#ffe27a', stars: 60, ambient: 'fireflies', decor: () => {} };
const worldOf = (s) => s.play === 'mouse' ? 99 : ((s.level - 1) + (s.play === 'dash' ? Math.floor(s.beacons / 5) : 0) + (s.play === 'rush' || s.play === 'drift' ? s.seed % THEMES.length : 0)) % THEMES.length;
const TAIL = ['#ffffff', '#bfeaff', '#7ad7ff', '#b48cff', '#ff9be0'];
const rng = (a) => () => ((a = (a * 16807) % 2147483647) / 2147483647);
const ease = (t) => 1 - (1 - t) ** 3;
function shade(hex, f) { const n = parseInt(hex.slice(1), 16), t = f < 0 ? 0 : 255, p = Math.abs(f); return '#' + [16, 8, 0].map((b) => Math.round(((n >> b) & 255) + (t - ((n >> b) & 255)) * p).toString(16).padStart(2, '0')).join(''); }
// a bright rainbow, one colour per wisp in a train; hex so glow() can add its own alpha
function rainbow(k) { const h = ((k * 47) % 360) / 60, f = h - Math.floor(h), q = 1 - f, hex = (v) => Math.round(v * 255).toString(16).padStart(2, '0'); const [r, g, b] = [[1, f, 0.25], [q, 1, 0.25], [0.25, 1, f], [0.25, q, 1], [f, 0.25, 1], [1, 0.25, q]][Math.floor(h) % 6]; return '#' + hex(r) + hex(g) + hex(b); }
function starPath(x, cx, cy, r, points, inner) { x.beginPath(); for (let i = 0; i < points * 2; i++) { const a = -Math.PI / 2 + (i * Math.PI) / points, rr = i % 2 ? r * inner : r; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } x.closePath(); }

export function createArt(ctx, still) {
  let SX = 0, T = 0, dpr = 1, ldpr = 1, zm = false, cam = { x: 0, y: 0 }, camInit = false, key = '', sky, near, walls, dustImg, starImg, glows = {}, parts = [], pops = [], rings = [], banners = [], twinkles = [];
  let amb = [], theme = THEMES[0], world = -1, punch = 0, trainEaten = 0, trainBest = 0, shake = 0, flash = 0, trail = [], prev = null, lastDust = -1, chomp = 0, face = [1, 0], aura = 0, last = 0, blink = 3, burstDone = false;
  const layer = (w, h, fn) => { const c = document.createElement('canvas'); c.width = Math.ceil(w * ldpr); c.height = Math.ceil(h * ldpr); const x = c.getContext('2d'); x.setTransform(ldpr, 0, 0, ldpr, 0, 0); fn(x); return c; };
  // one soft light per colour, drawn once and stamped wherever something glows (far cheaper on phones than shadowBlur every frame)
  const glow = (col) => (glows[col] ||= layer(32, 32, (x) => { const g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, col); g.addColorStop(0.3, col + '99'); g.addColorStop(1, col + '00'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); }));
  function stamp(col, x, y, r, a = 1) { ctx.globalAlpha = Math.max(0, Math.min(1, a)); ctx.drawImage(glow(col), x - r, y - r, r * 2, r * 2); }
  function spark(x, y, n, cols, speed = 1, size = 1, life = 0.7) {
    n = still ? Math.ceil(n / 4) : n;
    for (let i = 0; i < n && parts.length < 260; i++) { const a = Math.random() * TAU, v = (0.4 + Math.random()) * speed * T * 4; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: life * (0.6 + Math.random() * 0.6), max: life, r: T * 0.18 * size * (0.6 + Math.random() * 0.8), c: cols[i % cols.length], drag: 3 }); }
  }
  const ring = (x, y, r1, col, max = 0.5, w = 3) => rings.push({ x, y, r1, col, t: max, max, w });
  const pop = (x, y, text, col = '#ffffff', size = 0.6) => pops.push({ x, y, text, col, size, t: 1 });

  // ---- built once per maze and size: nebula sky, a drifting near-star layer, neon walls, pickup sprites
  function build(m, level, th) {
    const w = W * T, h = H * T, r = rng(level * 7 + 3), hue = th.wall, bw = w + 2 * SX, bh = h + 2 * M * T;
    sky = layer(bw, bh, (x) => { const bg = x.createLinearGradient(0, 0, 0, bh); bg.addColorStop(0, th.sky[0]); bg.addColorStop(1, th.sky[1]); x.fillStyle = bg; x.fillRect(0, 0, bw, bh);
      for (let i = 0; i < 5; i++) { const cx = r() * bw, cy = r() * bh, rr = (0.3 + r() * 0.4) * bw, g = x.createRadialGradient(cx, cy, 0, cx, cy, rr), c = th.neb[(i + level) % 5]; g.addColorStop(0, c + 'a0'); g.addColorStop(1, c + '00'); x.fillStyle = g; x.fillRect(0, 0, bw, bh); }
      for (let i = 0; i < th.stars; i++) { x.globalAlpha = 0.15 + r() * 0.45; x.fillStyle = r() < 0.2 ? '#ffd9f2' : '#cdd8ff'; x.fillRect(r() * bw, r() * bh, 1, 1); } x.globalAlpha = 1; th.decor(x, bw, bh, r); });
    amb = Array.from({ length: still ? 14 : 30 }, () => ({ x: r(), y: r(), v: 0.3 + r() * 0.7, p: r() * TAU }));
    near = layer(w + 2 * SX + 2 * M * T, h + 4 * M * T, (x) => { x.fillStyle = '#ffffff'; for (let i = 0; i < 40 + SX / T * 4; i++) { const px = r() * (w + 2 * SX + 2 * M * T), py = r() * (h + 4 * M * T), rr = 0.5 + r() * 1.1; x.globalAlpha = 0.12; x.beginPath(); x.arc(px, py, rr * 3, 0, TAU); x.fill(); x.globalAlpha = 0.5 + r() * 0.5; x.beginPath(); x.arc(px, py, rr, 0, TAU); x.fill(); } });
    twinkles = Array.from({ length: 14 + Math.round(SX / T) * 2 }, () => [r() * (w + 2 * SX) - SX, r() * h, r() * TAU]);
    // walls: one neon tube traced just inside every wall edge, turning neatly at inner and outer corners
    const wall = (i, y) => y < 0 || y >= m.length || i < 0 || i >= m[0].length || m[y][i] === '#', ins = T * 0.22, path = new Path2D();
    for (let y = 0; y < m.length; y++) for (let i = 0; i < m[0].length; i++) {
      if (!wall(i, y)) continue; const cx = (i + 0.5) * T, cy = (y + 0.5) * T;
      for (const [nx, ny] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        if (wall(i + nx, y + ny)) continue; const tx = -ny, ty = nx;
        const ends = [-1, 1].map((sg) => { const ex = i + sg * tx, ey = y + sg * ty, along = !wall(ex, ey) ? T / 2 - ins : wall(ex + nx, ey + ny) ? T / 2 + ins : T / 2; return [cx + nx * (T / 2 - ins) + sg * tx * along, cy + ny * (T / 2 - ins) + sg * ty * along]; });
        path.moveTo(ends[0][0], ends[0][1]); path.lineTo(ends[1][0], ends[1][1]);
      }
    }
    walls = layer(w, h, (x) => {
      for (let y = 0; y < m.length; y++) for (let i = 0; i < m[0].length; i++) { const c = m[y][i];
        if (c === '#') { x.fillStyle = th.sky[1] + '99'; x.fillRect(i * T, y * T, T, T); x.fillStyle = hue + '14'; x.fillRect(i * T, y * T, T, T); }
        if (c === 't') { x.fillStyle = hue + '18'; x.fillRect(i * T, y * T + T * 0.15, T, T * 0.7); } }
      x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = hue; x.shadowColor = hue;
      x.globalAlpha = 0.35; x.shadowBlur = T * 0.9 * dpr; x.lineWidth = T * 0.32; x.stroke(path);
      x.globalAlpha = 1; x.shadowBlur = T * 0.35 * dpr; x.lineWidth = T * 0.12; x.stroke(path);
      x.shadowBlur = 0; x.strokeStyle = shade(hue, 0.75); x.lineWidth = Math.max(1, T * 0.045); x.stroke(path);
    });
    dustImg = layer(T, T, (x) => { const c = T / 2, g = x.createRadialGradient(c, c, 0, c, c, T * 0.34); g.addColorStop(0, '#ffffffcc'); g.addColorStop(0.35, th.dust + '55'); g.addColorStop(1, th.dust + '00'); x.fillStyle = g; x.fillRect(0, 0, T, T); x.fillStyle = '#f4f8ff'; starPath(x, c, c, T * 0.17, 4, 0.3); x.fill(); });
    starImg = layer(T * 2, T * 2, (x) => { const c = T, g = x.createRadialGradient(c, c, 0, c, c, T); g.addColorStop(0, '#fff3c4'); g.addColorStop(0.3, '#ffd86b88'); g.addColorStop(1, '#ffd86b00'); x.fillStyle = g; x.fillRect(0, 0, 2 * T, 2 * T);
      const s = x.createLinearGradient(0, c - T * 0.42, 0, c + T * 0.42); s.addColorStop(0, '#fff7d6'); s.addColorStop(1, '#ffb52e'); x.fillStyle = s; starPath(x, c, c, T * 0.44, 5, 0.47); x.fill(); x.strokeStyle = '#fffbe8'; x.lineWidth = T * 0.04; x.stroke();
      x.fillStyle = '#5a3a00'; for (const k of [-1, 1]) { x.beginPath(); x.arc(c + k * T * 0.09, c, T * 0.04, 0, TAU); x.fill(); } x.strokeStyle = '#5a3a00'; x.lineWidth = T * 0.03; x.beginPath(); x.arc(c, c + T * 0.04, T * 0.07, 0.2 * Math.PI, 0.8 * Math.PI); x.stroke(); });
  }

  // ---- wisps: four void creatures, each its own silhouette (point, kite, box, hex) so colour is never the only clue
  function body(kind, r, wave) {
    ctx.beginPath();
    if (kind === 'triangle') { ctx.moveTo(-0.86 * r, 0.62 * r); ctx.lineTo(-0.8 * r, 0.05 * r); ctx.quadraticCurveTo(-0.55 * r, -0.6 * r, 0, -1.1 * r); ctx.quadraticCurveTo(0.55 * r, -0.6 * r, 0.8 * r, 0.05 * r); }
    else if (kind === 'diamond') { ctx.moveTo(-0.86 * r, 0.62 * r); ctx.lineTo(-0.98 * r, -0.05 * r); ctx.lineTo(-0.12 * r, -0.95 * r); ctx.quadraticCurveTo(0, -1.04 * r, 0.12 * r, -0.95 * r); ctx.lineTo(0.98 * r, -0.05 * r); }
    else if (kind === 'square') { ctx.moveTo(-0.84 * r, 0.62 * r); ctx.lineTo(-0.84 * r, -0.6 * r); ctx.quadraticCurveTo(-0.84 * r, -0.88 * r, -0.56 * r, -0.88 * r); ctx.lineTo(0.56 * r, -0.88 * r); ctx.quadraticCurveTo(0.84 * r, -0.88 * r, 0.84 * r, -0.6 * r); }
    else { ctx.moveTo(-0.88 * r, 0.62 * r); ctx.lineTo(-0.88 * r, -0.25 * r); ctx.lineTo(-0.46 * r, -0.9 * r); ctx.lineTo(0.46 * r, -0.9 * r); ctx.lineTo(0.88 * r, -0.25 * r); }
    ctx.lineTo(0.86 * r, 0.62 * r);
    for (let k = 0; k < 3; k++) { const x0 = 0.86 * r - (k + 0.5) * (1.72 * r / 3), x1 = 0.86 * r - (k + 1) * (1.72 * r / 3); ctx.quadraticCurveTo(x0 + wave * r * 0.14, r * (1.08 + 0.08 * Math.sin(k * 2 + wave * 3)), x1, 0.62 * r); }
    ctx.closePath();
  }
  function eyes(r, lx, ly, closed) {
    for (const k of [-1, 1]) { const ex = k * 0.32 * r, ey = -0.18 * r;
      if (closed) { ctx.strokeStyle = '#1a1640'; ctx.lineWidth = r * 0.09; ctx.beginPath(); ctx.arc(ex, ey, r * 0.16, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); continue; }
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(ex + lx * r * 0.05, ey + ly * r * 0.05, r * 0.24, r * 0.3, 0, 0, TAU); ctx.fill();
      const px = ex + lx * r * 0.13, py = ey + ly * r * 0.16; ctx.fillStyle = '#1b1a4a'; ctx.beginPath(); ctx.arc(px, py, r * 0.13, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(px - r * 0.05, py - r * 0.05, r * 0.045, 0, TAU); ctx.fill(); }
  }
  function wisp(d, i, look, wx, wy, dir, r, now, s, tint) {
    let lx = (s.comet.x + 0.5) * T - wx, ly = (s.comet.y + 0.5) * T - wy; const ll = Math.hypot(lx, ly) || 1; lx /= ll; ly /= ll;
    if (look === 'eyes') { const [ex, ey] = DIRV[dir] || [0, 0]; for (let k = 3; k >= 0; k--) { ctx.save(); ctx.globalAlpha = 1 - k * 0.28; ctx.translate(wx - ex * k * T * 0.22, wy - ey * k * T * 0.22); eyes(r, ex, ey, false); ctx.restore(); } ctx.globalAlpha = 1; return; }
    const flash = look === 'pale' && s.paleT < 2 && Math.floor(now / 180) % 2, col = look === 'pale' ? (flash ? '#e8eeff' : '#3d5cff') : look === 'doze' ? '#6d6890' : tint || d.color;
    const bob = still ? 0 : Math.sin(now / 220 + i) * T * 0.05, wave = still ? 0 : Math.sin(now / 140 + i * 1.3);
    ctx.globalCompositeOperation = 'lighter'; stamp(col, wx, wy, r * 2.3, look === 'doze' ? 0.15 : 0.45); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = look === 'doze' ? 0.8 : 1;
    ctx.save(); ctx.translate(wx + (look === 'pale' && !still ? Math.sin(now / 30) * T * 0.03 : 0), wy + bob);
    const g = ctx.createLinearGradient(0, -r, 0, r); g.addColorStop(0, shade(col, 0.45)); g.addColorStop(0.55, col); g.addColorStop(1, shade(col, -0.35)); ctx.fillStyle = g; body(d.shape, r, wave); ctx.fill();
    ctx.strokeStyle = shade(col, 0.6); ctx.lineWidth = Math.max(1, r * 0.07); ctx.stroke();
    if (look === 'pale') { // scared: small eyes and a wobbly mouth
      ctx.fillStyle = flash ? '#3d5cff' : '#ffe9f0'; for (const k of [-1, 1]) { ctx.beginPath(); ctx.arc(k * 0.3 * r, -0.2 * r, r * 0.1, 0, TAU); ctx.fill(); }
      ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = r * 0.08; ctx.beginPath(); for (let k = 0; k <= 6; k++) ctx.lineTo(-0.45 * r + k * 0.15 * r, 0.22 * r + (k % 2 ? -1 : 1) * 0.07 * r); ctx.stroke();
    } else if (look === 'doze') { eyes(r, 0, 0, true); ctx.fillStyle = '#d9d3f7'; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(now / 400 + i); ctx.font = '700 ' + Math.round(r * 0.7) + 'px system-ui,sans-serif'; ctx.fillText('z', r * 0.6, -r * (0.9 + (still ? 0 : ((now / 900 + i) % 1) * 0.5))); }
    else {
      eyes(r, lx, ly, false); const n = i % 4;
      if (n === 0) { ctx.strokeStyle = '#2a0a14'; ctx.lineWidth = r * 0.1; for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(k * 0.55 * r, -0.58 * r); ctx.lineTo(k * 0.15 * r, -0.44 * r); ctx.stroke(); } ctx.globalCompositeOperation = 'lighter'; stamp('#ffd86b', 0, -1.05 * r, r * (0.35 + (still ? 0 : 0.1 * Math.sin(now / 60))), 0.9); }
      else if (n === 1) { const sw = still ? 0 : Math.sin(now / 300) * 0.25 * r; ctx.strokeStyle = shade(col, 0.3); ctx.lineWidth = r * 0.07; ctx.beginPath(); ctx.moveTo(0, -0.97 * r); ctx.quadraticCurveTo(0.1 * r, -1.5 * r, 0.4 * r + sw, -1.45 * r); ctx.stroke(); ctx.globalCompositeOperation = 'lighter'; stamp('#fff2b0', 0.4 * r + sw, -1.45 * r, r * 0.45, 0.9); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.fillStyle = '#fff2b0'; ctx.beginPath(); ctx.arc(0.4 * r + sw, -1.45 * r, r * 0.13, 0, TAU); ctx.fill(); }
      else if (n === 2) { ctx.strokeStyle = shade(col, 0.5); ctx.lineWidth = r * 0.07; for (let q = 0; q < 2; q++) { ctx.globalAlpha = still ? 0.6 : 0.3 + 0.5 * ((now / 600 + q * 0.5) % 1); for (const k of [-1, 1]) { ctx.beginPath(); ctx.arc(k * r * 0.9, -0.1 * r, r * (0.2 + q * 0.16), k > 0 ? -0.9 : Math.PI - 0.9, k > 0 ? 0.9 : Math.PI + 0.9); ctx.stroke(); } } }
      else { const a = still ? 0.8 : now / 380; ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.arc(Math.cos(a) * 1.15 * r, -0.35 * r + Math.sin(a) * 0.35 * r, r * 0.11, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#1b1a4a'; ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.beginPath(); ctx.ellipse(0, 0.22 * r, r * 0.1, r * 0.07, 0, 0, TAU); ctx.fill();
    }
    ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  // ---- bonus space objects in place of fruit: ringed planet, cratered moon, saucer, rocket, crystal
  function ball(r, hi, lo) { const g = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r); g.addColorStop(0, hi); g.addColorStop(1, lo); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); }
  function bonusArt(b, now) {
    const x = (b.x + 0.5) * T, y = (b.y + 0.5) * T + (still ? 0 : Math.sin(now / 300) * T * 0.08), r = T * 0.36, kind = b.refill ? 4 : Math.max(0, POINTS.bonus.indexOf(b.value)) % 5;
    ctx.globalCompositeOperation = 'lighter'; stamp(['#ff9b5c', '#d8e0ff', '#7dffb0', '#ff7a7a', '#9be8ff'][kind], x, y, T * 0.95, 0.6); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.save(); ctx.translate(x, y); ctx.lineWidth = T * 0.06;
    if (kind === 0) { ctx.strokeStyle = '#fff0c2'; ctx.beginPath(); ctx.ellipse(0, 0, r * 1.25, r * 0.36, -0.4, Math.PI, TAU); ctx.stroke(); ball(r * 0.78, '#ffe0b8', '#e8622a'); ctx.beginPath(); ctx.ellipse(0, 0, r * 1.25, r * 0.36, -0.4, 0, Math.PI); ctx.stroke(); }
    else if (kind === 1) { ball(r, '#ffffff', '#8e97bd'); ctx.fillStyle = '#7d86ad'; for (const [a, c, k] of [[-0.3, -0.2, 0.22], [0.32, 0.25, 0.16], [0.08, -0.5, 0.1], [-0.2, 0.45, 0.12]]) { ctx.beginPath(); ctx.arc(a * r, c * r, k * r, 0, TAU); ctx.fill(); } }
    else if (kind === 2) { ctx.fillStyle = '#bff7ffcc'; ctx.beginPath(); ctx.ellipse(0, -r * 0.15, r * 0.45, r * 0.5, 0, Math.PI, TAU); ctx.fill(); const g = ctx.createLinearGradient(0, -r * 0.3, 0, r * 0.3); g.addColorStop(0, '#d9fff0'); g.addColorStop(1, '#2fae74'); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, r * 1.15, r * 0.36, 0, 0, TAU); ctx.fill();
      for (let k = -2; k <= 2; k++) { ctx.fillStyle = (k + Math.floor(now / 200)) % 2 ? '#ffd86b' : '#ff7ad9'; ctx.beginPath(); ctx.arc(k * r * 0.42, r * 0.08, r * 0.09, 0, TAU); ctx.fill(); } }
    else if (kind === 3) { ctx.rotate(0.7); ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.moveTo(-r * 0.25, r * 0.7); ctx.lineTo(0, r * (1.1 + (still ? 0 : 0.25 * Math.sin(now / 40))) ); ctx.lineTo(r * 0.25, r * 0.7); ctx.fill();
      ctx.fillStyle = '#ff5d73'; ctx.beginPath(); ctx.moveTo(-r * 0.6, r * 0.75); ctx.lineTo(-r * 0.3, r * 0.1); ctx.lineTo(r * 0.3, r * 0.1); ctx.lineTo(r * 0.6, r * 0.75); ctx.fill();
      ctx.fillStyle = '#f4f6ff'; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.38, r * 0.82, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#ff5d73'; ctx.beginPath(); ctx.ellipse(0, -r * 0.62, r * 0.22, r * 0.22, 0, Math.PI, TAU); ctx.fill(); ctx.fillStyle = '#39a0e0'; ctx.beginPath(); ctx.arc(0, -r * 0.1, r * 0.16, 0, TAU); ctx.fill(); }
    else { const g = ctx.createLinearGradient(-r, -r, r, r); g.addColorStop(0, '#e8fbff'); g.addColorStop(1, '#3fa8e0'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.65, -r * 0.2); ctx.lineTo(0, r); ctx.lineTo(-r * 0.65, -r * 0.2); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#ffffffaa'; ctx.lineWidth = T * 0.03; ctx.beginPath(); ctx.moveTo(-r * 0.65, -r * 0.2); ctx.lineTo(r * 0.65, -r * 0.2); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke(); }
    ctx.restore();
  }

  // ---- the comet: a round bright face that looks and chomps the way it travels, a ribbon tail and sparks behind it
  function hero(s, now, dt) {
    const c = s.comet, hx = (c.x + 0.5) * T, hy = (c.y + 0.5) * T, v = DIRV[c.dir], dying = s.phase === 'dying', since = dying ? 1.6 - s.phaseT : 0;
    const moved = prev ? Math.hypot(hx - prev[0], hy - prev[1]) : 0; if (moved > T * 2) trail = []; prev = [hx, hy];
    if (v) { const k = Math.min(1, dt * 14); face[0] += (v[0] - face[0]) * k; face[1] += (v[1] - face[1]) * k; }
    if (!dying && moved > 0.01) { trail.push([hx, hy]); if (trail.length > (wideArt ? 22 : 14)) trail.shift(); } else if (trail.length) trail.shift();
    ctx.globalCompositeOperation = 'lighter';
    if (!dying && moved > 0.01 && !still) for (let k = 0; k < 2 && parts.length < 260; k++) { const j = (Math.random() - 0.5) * T * 0.4; parts.push({ x: hx - face[0] * T * 0.3 - face[1] * j, y: hy - face[1] * T * 0.3 + face[0] * j, vx: -face[0] * T * (1.5 + Math.random() * 2) + (Math.random() - 0.5) * T, vy: -face[1] * T * (1.5 + Math.random() * 2) + (Math.random() - 0.5) * T, t: 0.5, max: 0.5, r: T * 0.2, c: TAIL[(Math.random() * 5) | 0], drag: 2 }); }
    for (let i = 1; i < trail.length; i++) { const f = i / trail.length; ctx.globalAlpha = f * (wideArt ? 0.85 : 0.6); ctx.strokeStyle = f < 0.4 ? '#b48cff' : f < 0.75 ? '#7ad7ff' : '#dff6ff'; ctx.lineWidth = T * 0.66 * f; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(trail[i - 1][0], trail[i - 1][1]); ctx.lineTo(trail[i][0], trail[i][1]); ctx.stroke(); }
    if (dying && since >= 0.45) { if (!burstDone) { burstDone = true; spark(hx, hy, 46, [...TAIL, '#ffd86b'], 1.6, 1.3, 1); ring(hx, hy, T * 3, '#bfeaff', 0.7, 4); ring(hx, hy, T * 1.8, '#ff9be0', 0.5, 3); if (!still) flash = 0.22; } ctx.globalCompositeOperation = 'source-over'; return; }
    if (!dying) burstDone = false;
    const pale = s.paleT > 0; stamp(pale ? '#ffd86b' : '#3fe0ff', hx, hy, T * (2 + aura * 0.7), 0.9);
    ctx.globalAlpha = still ? 0.5 : 0.35 + 0.25 * Math.sin(now / 220); ctx.strokeStyle = pale ? '#fff3c4' : '#ffffff'; ctx.lineWidth = Math.max(1.5, T * 0.07); ctx.beginPath(); ctx.arc(hx, hy, T * (0.95 + (still ? 0 : 0.08 * Math.sin(now / 220))), 0, TAU); ctx.stroke(); // a bright ring so the comet is the first thing the eye finds
    if (pale) { ctx.save(); ctx.translate(hx, hy); ctx.rotate(still ? 0 : now / 400); ctx.fillStyle = '#ffd86b'; ctx.globalAlpha = 0.75; for (let k = 0; k < 8; k++) { ctx.rotate(TAU / 8); ctx.beginPath(); ctx.moveTo(T * 0.5, -T * 0.06); ctx.lineTo(T * 0.74, 0); ctx.lineTo(T * 0.5, T * 0.06); ctx.fill(); } ctx.restore(); }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    const r = T * 0.56 * CS * (dying ? 1 + since * 0.6 : 1 + chomp * 0.06), ang = Math.atan2(face[1], face[0]);
    if (!dying) { // a flickering mane of flame streams back from the head, so the comet reads as a comet even standing still
      ctx.save(); ctx.translate(hx, hy); ctx.rotate(ang + Math.PI);
      for (let k = -2; k <= 2; k++) { const len = r * (2.3 - Math.abs(k) * 0.4) * (still ? 1 : 1 + 0.15 * Math.sin(now / 70 + k * 1.7)), g2 = ctx.createLinearGradient(0, 0, len, 0);
        g2.addColorStop(0, pale ? '#fff1b8' : '#d8f6ff'); g2.addColorStop(0.45, pale ? '#ffd86b' : k % 2 ? '#7ad7ff' : '#9a7bff'); g2.addColorStop(1, (pale ? '#ffb52e' : k % 2 ? '#ff9be0' : '#b48cff') + '00'); ctx.fillStyle = g2;
        ctx.save(); ctx.rotate(k * 0.36); ctx.beginPath(); ctx.moveTo(0, -r * 0.62); ctx.quadraticCurveTo(len * 0.55, -r * 0.45, len, 0); ctx.quadraticCurveTo(len * 0.55, r * 0.45, 0, r * 0.62); ctx.fill(); ctx.restore(); }
      ctx.restore(); }
    ctx.save(); ctx.translate(hx + (dying && !still ? Math.sin(now / 25) * T * 0.05 : 0), hy);
    if (v && !dying && !still) { ctx.rotate(ang); ctx.scale(1.08, 0.94); ctx.rotate(-ang); }
    ctx.fillStyle = '#0a0820d0'; ctx.beginPath(); ctx.arc(0, 0, r * 1.13, 0, TAU); ctx.fill(); // dark edge: strong contrast against the bright maze
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.05, 0, 0, r); g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, pale ? '#ffe27a' : '#5ff2ff'); g.addColorStop(1, pale ? '#ff9d00' : '#1a7dff');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = r * 0.1; ctx.stroke();
    const fx = face[0] * r * 0.24, fy = face[1] * r * 0.2; blink -= dt; if (blink < -0.12) blink = 2 + Math.random() * 3;
    ctx.fillStyle = '#1b1a4a'; ctx.strokeStyle = '#1b1a4a'; ctx.lineWidth = r * 0.1; ctx.lineCap = 'round';
    for (const k of [-1, 1]) { const ex = fx + k * r * 0.3, ey = fy - r * 0.15;
      if (dying) { ctx.beginPath(); ctx.moveTo(ex - r * 0.1, ey - r * 0.1); ctx.lineTo(ex + r * 0.1, ey + r * 0.1); ctx.moveTo(ex + r * 0.1, ey - r * 0.1); ctx.lineTo(ex - r * 0.1, ey + r * 0.1); ctx.stroke(); }
      else if (blink < 0 && !still) { ctx.beginPath(); ctx.moveTo(ex - r * 0.11, ey); ctx.lineTo(ex + r * 0.11, ey); ctx.stroke(); }
      else { ctx.beginPath(); ctx.ellipse(ex, ey, r * 0.12, r * 0.17, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(ex - r * 0.04, ey - r * 0.07, r * 0.05, 0, TAU); ctx.fill(); ctx.fillStyle = '#1b1a4a'; }
      if (pale && !dying) { ctx.beginPath(); ctx.moveTo(ex - k * r * 0.14, ey - r * 0.32); ctx.lineTo(ex + k * r * 0.12, ey - r * 0.22); ctx.stroke(); }
      ctx.fillStyle = '#ff9be088'; ctx.beginPath(); ctx.arc(fx + k * r * 0.52, fy + r * 0.12, r * 0.12, 0, TAU); ctx.fill(); ctx.fillStyle = '#1b1a4a'; }
    const mx = fx * 1.3, my = fy + r * 0.32;
    if (dying || chomp > 0.05) { ctx.fillStyle = '#3a1438'; ctx.beginPath(); ctx.ellipse(mx, my, r * (dying ? 0.1 : 0.2), r * (dying ? 0.1 : 0.05 + 0.18 * chomp), 0, 0, TAU); ctx.fill(); if (!dying) { ctx.fillStyle = '#ff7aa8'; ctx.beginPath(); ctx.ellipse(mx, my + r * 0.08 * chomp, r * 0.11, r * 0.06 * chomp, 0, 0, TAU); ctx.fill(); } }
    else { ctx.beginPath(); ctx.arc(mx, my - r * 0.1, r * 0.17, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
    ctx.restore(); chomp = Math.max(0, chomp - dt * 6);
  }

  // life in the background: each world has its own things drifting past (drawn before the walls, so they sit behind the maze)
  function ambient(now, ox, oy, w, h) {
    const t = still ? 0 : now / 1000, kind = theme.ambient; ctx.globalAlpha = 1;
    for (const a of amb) { let x = a.x * (w + 2 * SX) - SX, y = a.y * h, sz = T * 0.12 * a.v;
      if (kind === 'bubbles') { y = (a.y - t * 0.05 * a.v + 10) % 1 * h; x += Math.sin(t * 1.3 + a.p) * T * 0.4; ctx.strokeStyle = '#d8f6ffaa'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, sz * 1.6, 0, TAU); ctx.stroke(); }
      else if (kind === 'snow') { y = (a.y + t * 0.04 * a.v) % 1 * h; x += Math.sin(t + a.p) * T * 0.5; ctx.fillStyle = '#ffffffcc'; ctx.beginPath(); ctx.arc(x, y, sz, 0, TAU); ctx.fill(); }
      else if (kind === 'rain') { y = (a.y + t * 0.5 * a.v) % 1 * h; ctx.strokeStyle = '#9fe8ff66'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - T * 0.15, y + T * 0.7); ctx.stroke(); }
      else if (kind === 'fireflies') { x += Math.sin(t * 0.7 * a.v + a.p) * T * 1.5; y += Math.cos(t * 0.5 + a.p) * T; ctx.globalCompositeOperation = 'lighter'; stamp('#d8ff7a', x, y, T * 0.55, still ? 0.6 : 0.3 + 0.6 * Math.max(0, Math.sin(t * 2 * a.v + a.p))); ctx.globalCompositeOperation = 'source-over'; }
      else if (kind === 'glints') { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = still ? 0.6 : Math.max(0, Math.sin(t * 1.5 * a.v + a.p)); ctx.fillStyle = '#e8fcff'; starPath(ctx, x, y, sz * 2.2, 4, 0.2); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
      else if (a.v > 0.93 && !still) { const f = (t * 0.3 * a.v + a.p) % 3; if (f < 0.5) { ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = 1 - f * 2; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(a.x * w + f * T * 20, a.y * h * 0.5 + f * T * 8); ctx.lineTo(a.x * w + f * T * 20 - T * 2, a.y * h * 0.5 + f * T * 8 - T * 0.8); ctx.stroke(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; } } }
  }
  function text(t, x, y, size, col, sc = 1) { ctx.font = '800 ' + Math.round(size * sc) + 'px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(2, size * 0.16); ctx.strokeStyle = '#0a0820'; ctx.strokeText(t, x, y); ctx.fillStyle = col; ctx.fillText(t, x, y); }

  // ---- Mouse Maze level: cheese wedges for stardust, rings on the walls you drew, and the little mouse that runs the maze
  function cheese(x, y, r, tilt) { ctx.save(); ctx.translate(x, y); ctx.rotate(tilt); ctx.shadowColor = '#ffd84a'; ctx.shadowBlur = r * 1.2; const gr = ctx.createLinearGradient(0, -r, 0, r); gr.addColorStop(0, '#f6e6a0'); gr.addColorStop(1, '#d9a21c'); ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(-r, r * 0.65); ctx.lineTo(r, r * 0.65); ctx.lineTo(r, -r * 0.1); ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0; ctx.strokeStyle = '#a56a08'; ctx.lineWidth = Math.max(1, r * 0.12); ctx.stroke(); ctx.fillStyle = '#c98a10'; for (const [hx, hy, hr] of [[0.2, 0.35, 0.16], [-0.25, 0.45, 0.1], [0.55, 0.2, 0.09]]) { ctx.beginPath(); ctx.arc(hx * r, hy * r, hr * r, 0, TAU); ctx.fill(); } ctx.restore(); }
  function mouseArt(m, now) {
    const x = (m.fx + 0.5) * T, y = (m.fy + 0.5) * T, r = T * 0.5, dir = m.dx >= 0 ? 1 : -1, run = m.to ? Math.sin(now / 55) : 0; ctx.save(); ctx.shadowColor = '#000c'; ctx.shadowBlur = r * 0.5; ctx.shadowOffsetY = r * 0.12; ctx.translate(x, y + run * r * 0.05); ctx.scale(dir, 1); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = '#c9a3ab'; ctx.lineWidth = r * 0.1; ctx.beginPath(); ctx.moveTo(-r * 0.8, r * 0.1); ctx.bezierCurveTo(-r * 1.4, r * 0.5 + run * r * 0.1, -r * 1.5, -r * 0.4, -r * 1.9, -r * 0.1 + run * r * 0.15); ctx.stroke();
    const b = ctx.createRadialGradient(-r * 0.2, -r * 0.3, r * 0.1, 0, 0, r * 1.1); b.addColorStop(0, '#d9d2c7'); b.addColorStop(1, '#5f574e'); ctx.fillStyle = b; ctx.strokeStyle = '#3b332c'; ctx.lineWidth = r * 0.1; ctx.beginPath(); ctx.ellipse(0, r * 0.1, r * 0.95, r * 0.62, 0, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(r * 0.55, -r * 0.3); ctx.quadraticCurveTo(r * 1.45, r * 0.05, r * 0.6, r * 0.5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#c99aa6'; for (const [ex, ey, er] of [[0.15, -0.5, 0.26], [0.5, -0.52, 0.2]]) { ctx.beginPath(); ctx.arc(r * ex, r * ey, r * er, 0, TAU); ctx.fill(); ctx.stroke(); }
    ctx.fillStyle = '#1a1410'; ctx.beginPath(); ctx.arc(r * 0.78, -r * 0.05, r * 0.06, 0, TAU); ctx.fill(); ctx.fillStyle = '#b8707f'; ctx.beginPath(); ctx.arc(r * 1.28, r * 0.05, r * 0.07, 0, TAU); ctx.fill(); ctx.restore();
    if (m.freeze > 0) text('!', x, y - r * 1.4, T * 0.55, '#ffe27a');
  }
  function mouseLayer(s, now) {
    if (s.play !== 'mouse') return; const m = s.maze;
    for (let y = 0; y < m.length; y++) for (let x = 0; x < m[y].length; x++) if (m[y][x] === '.') cheese((x + 0.5) * T, (y + 0.5) * T + Math.sin(now / 500 + x + y) * T * 0.02, T * 0.2, (((x * 5 + y * 3) % 5) - 2) * 0.12);
    ctx.save(); ctx.lineWidth = Math.max(2, T * 0.1); ctx.strokeStyle = '#e8fbff'; ctx.fillStyle = '#4fd4ff66'; ctx.shadowColor = '#4fd4ff'; ctx.shadowBlur = T * 0.5; for (const k of Object.keys(s.penned || {})) { const [x, y] = k.split(',').map(Number); ctx.globalAlpha = 0.75 + 0.25 * Math.sin(now / 250); ctx.beginPath(); ctx.roundRect(x * T + T * 0.08, y * T + T * 0.08, T * 0.84, T * 0.84, T * 0.14); ctx.fill(); ctx.stroke(); } ctx.restore();
    if (s.mouse) mouseArt(s.mouse, now);
  }
  function draw(now, s, tile, ratio, vw = W * tile, vh = H * tile) {
    if (s.maze[0].length !== W || s.maze.length !== H) { W = s.maze[0].length; H = s.maze.length; key = ''; }
    wideArt = W > 19; CS = wideArt ? 1.22 : 1;
    const zoomed = vw < W * tile - 1 || vh < H * tile - 1; // phones: the camera is close in and follows the comet
    if (tile !== T || ratio !== dpr || zoomed !== zm) { T = tile; dpr = ratio; zm = zoomed; ldpr = zm ? Math.min(dpr, 1.5) : dpr; key = ''; glows = {}; }
    const wi = worldOf(s), k = s.level + s.mazeName + wi + '/' + vw + (s.penned ? Object.keys(s.penned).join(';') : ''); if (k !== key) { key = k; SX = Math.max(M * T, (vw - W * T) / 2 + T); /* wide screens: the world's scenery fills the sides */ theme = wi === 99 ? MOUSE_THEME : THEMES[wi]; build(s.maze, s.level, theme); if (world !== wi && s.phase !== 'over') banners.push({ text: theme.name, t: 1.8 }); world = wi; }
    let dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; if (s.slowT > 0 && !still) dt *= 0.45;
    const m = s.maze, c = s.comet, w = W * T, h = H * T, hx = (c.x + 0.5) * T, hy = (c.y + 0.5) * T;
    // camera: follows the comet a little ahead of where it is heading, eased; a maze that fits the screen just stays centred
    const look = zm ? 1.6 * T : 0, goalX = vw >= w ? (w - vw) / 2 : Math.max(-M * T * 0.8, Math.min(w - vw + M * T * 0.8, hx + face[0] * look - vw / 2)), goalY = vh >= h ? (h - vh) / 2 : Math.max(-M * T * 0.8, Math.min(h - vh + M * T * 0.8, hy + face[1] * look - vh / 2));
    if (!camInit || still || Math.abs(goalX - cam.x) > vw * 0.6 || Math.abs(goalY - cam.y) > vh * 0.6) { cam.x = goalX; cam.y = goalY; camInit = true; } else { const k = Math.min(1, dt * 7); cam.x += (goalX - cam.x) * k; cam.y += (goalY - cam.y) * k; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    if (shake > 0) { shake = Math.max(0, shake - dt); if (!still) ctx.translate((Math.random() - 0.5) * T * shake * 1.2, (Math.random() - 0.5) * T * shake * 1.2); }
    ctx.fillStyle = theme.sky[1]; ctx.fillRect(0, 0, vw, vh); // clear: a view taller than the maze can reach past the painted sky
    ctx.translate(-cam.x, -cam.y);
    punch += ((s.slowT > 0 && !still ? 1 : 0) - punch) * Math.min(1, dt * 14); if (punch > 0.01) { ctx.translate(hx, hy); ctx.scale(1 + punch * 0.07, 1 + punch * 0.07); ctx.translate(-hx, -hy); }
    if (lastDust >= 0 && s.dustLeft < lastDust) { chomp = 1; spark(hx + face[0] * T * 0.35, hy + face[1] * T * 0.35, 3, ['#cfe3ff', '#ffffff'], 0.4, 0.6, 0.35); } lastDust = s.dustLeft;
    // sky: nebula far back, a brighter star layer nearer, both drifting a little against the comet
    const ox = still ? 0 : Math.max(-1, Math.min(1, 1 - 2 * c.x / (W - 1))) * M * T * 0.5, oy = still ? 0 : Math.max(-1, Math.min(1, 1 - 2 * c.y / (H - 1))) * M * T * 0.5;
    ctx.drawImage(sky, -SX + ox * 0.5, -M * T + oy * 0.5, w + 2 * SX, h + 2 * M * T);
    ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(near, -SX - M * T + ox, -2 * M * T + oy, w + 2 * SX + 2 * M * T, h + 4 * M * T);
    for (const [x, y, p] of twinkles) stamp('#dfe8ff', x + ox * 0.5, y + oy * 0.5, T * 0.3, still ? 0.5 : 0.25 + 0.45 * Math.sin(now / 600 + p));
    ambient(now, ox, oy, w, h);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.drawImage(walls, 0, 0, w, h);
    const pale = s.paleT > 0, clear = s.phase === 'cleared', wa = clear ? (still ? 0.5 : Math.floor(now / 130) % 2 ? 0.9 : 0) : still ? 0 : pale ? 0.2 + 0.12 * Math.sin(now / 120) : (0.08 + 0.03 * (s.heat || 0)) + (0.07 + 0.02 * (s.heat || 0)) * Math.sin(now / (700 - 55 * (s.heat || 0))); // the maze pulses faster as the heat climbs
    if (wa > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = wa; ctx.drawImage(walls, 0, 0, w, h); ctx.globalCompositeOperation = 'source-over'; }
    for (let y = 0; y < m.length; y++) for (let x = 0; x < m[y].length; x++) {
      const ch = m[y][x], cx = (x + 0.5) * T, cy = (y + 0.5) * T;
      if (ch === '.') { ctx.globalAlpha = still ? 0.95 : 0.8 + 0.2 * Math.sin(now / 260 + x * 1.7 + y * 2.3);
        if (wideArt) { const rr = T * 0.21;
          for (const [dx, dy] of [[1, 0], [0, 1]]) { const nx = x + dx, ny = y + dy; if (ny < m.length && nx < m[y].length && m[ny][nx] === '.') for (const f of [1 / 3, 2 / 3]) { // beads between pickups, so each lane reads as a bright dotted line
            const bx = cx + dx * T * f, by = cy + dy * T * f, br = T * 0.085;
            ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; stamp('#ffd27a', bx, by, br * 3.2, 0.5); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
            ctx.fillStyle = '#fff1c4'; ctx.beginPath(); ctx.arc(bx, by, br, 0, TAU); ctx.fill(); } }
          ctx.globalCompositeOperation = 'lighter'; stamp('#ffcf5a', cx, cy, rr * 3, 0.75); ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = theme.dust; ctx.globalAlpha = 0.3; ctx.beginPath(); ctx.arc(cx, cy, rr * 1.7, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
          const g = ctx.createRadialGradient(cx - rr * 0.35, cy - rr * 0.35, rr * 0.1, cx, cy, rr); g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#fff4d0'); g.addColorStop(1, '#ffb627'); ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(cx, cy, rr, 0, TAU); ctx.fill(); ctx.strokeStyle = '#7a4a00'; ctx.lineWidth = Math.max(1, T * 0.035); ctx.stroke();
        } else ctx.drawImage(dustImg, cx - T / 2, cy - T / 2, T, T); }
      else if (ch === 'o') { ctx.globalAlpha = 1; const p = still ? 1 : 0.85 + 0.2 * Math.sin(now / 200 + x); ctx.save(); ctx.translate(cx, cy); if (!still) ctx.rotate(Math.sin(now / 500 + y) * 0.35); ctx.scale(p, p); ctx.drawImage(starImg, -T, -T, 2 * T, 2 * T); ctx.restore(); }
      else if (ch === '-') { ctx.globalAlpha = still ? 0.8 : 0.6 + 0.3 * Math.sin(now / 90 + x); ctx.fillStyle = '#ff9be0'; ctx.fillRect(x * T + 2, cy - T * 0.08, T - 4, T * 0.16); }
    }
    ctx.globalAlpha = 1;
    if (s.goal) { const gx = (s.goal.x + 0.5) * T, gy = (s.goal.y + 0.5) * T; ctx.globalCompositeOperation = 'lighter'; stamp('#ffd86b', gx, gy, T * 1.7, 0.5); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.save(); ctx.translate(gx, gy); ctx.rotate(still ? 0 : now / 900); ctx.scale(1.3 + (still ? 0 : 0.15 * Math.sin(now / 160)), 1.3 + (still ? 0 : 0.15 * Math.sin(now / 160))); ctx.drawImage(starImg, -T, -T, 2 * T, 2 * T); ctx.restore(); }
    if (s.bonus) bonusArt(s.bonus, now);
    // the train: a rainbow ribbon runs from the comet through every waking wisp, and each one glows its own colour
    const tr = (s.sleepers || []).filter((z) => z.state === 'trail').sort((a, b) => a.k - b.k);
    if (tr.length) { ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; let px = hx, py = hy;
      tr.forEach((z, n) => { const zx = (z.x + 0.5) * T, zy = (z.y + 0.5) * T + (still ? 0 : Math.sin(now / 160 + n) * T * 0.04); if (Math.hypot(zx - px, zy - py) < T * 2.5) { ctx.strokeStyle = rainbow(z.k); ctx.globalAlpha = 0.55; ctx.lineWidth = T * (0.55 - n * 0.03); ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(zx, zy); ctx.stroke(); }
        px = zx; py = zy; if (!still && parts.length < 240 && Math.random() < 0.25) parts.push({ x: zx, y: zy, vx: (Math.random() - 0.5) * T, vy: (Math.random() - 0.5) * T, t: 0.5, max: 0.5, r: T * 0.2, c: rainbow(z.k + n), drag: 2 }); });
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
    (s.sleepers || []).forEach((z, i) => { if (z.state === 'gone') return; const trail = z.state === 'trail', pale = z.state === 'pale';
      if (pale && !still) { ctx.globalCompositeOperation = 'lighter'; stamp('#9fb8ff', (z.x + 0.5) * T, (z.y + 0.5) * T, T * (1 + 0.25 * Math.sin(now / 140 + i)), 0.5); ctx.globalCompositeOperation = 'source-over'; }
      wisp(WISPS[i % 4], i, z.state === 'doze' ? 'doze' : pale ? 'pale' : 'normal', (z.x + 0.5) * T, (z.y + 0.5) * T, null, T * (trail ? 0.43 : 0.38) * CS, now, s, trail ? rainbow(z.k) : undefined); });
    s.wisps.forEach((q, i) => wisp(WISPS[i], i, q.mode === 'eyes' || q.mode === 'home' ? 'eyes' : q.mode === 'pale' ? 'pale' : 'normal', (q.x + 0.5) * T, (q.y + 0.5) * T, q.dir, T * 0.47 * CS, now, s));
    mouseLayer(s, now);
    hero(s, now, dt);
    // effects: sparks and rings add light; score pops rise and settle
    ctx.globalCompositeOperation = 'lighter';
    parts = parts.filter((p) => (p.t -= dt) > 0); for (const p of parts) { const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d; p.x += p.vx * dt; p.y += p.vy * dt; stamp(p.c, p.x, p.y, p.r * (0.5 + p.t / p.max), Math.min(1, (p.t / p.max) * 1.5)); }
    rings = rings.filter((q) => (q.t -= dt) > 0); for (const q of rings) { const f = 1 - q.t / q.max; ctx.globalAlpha = 1 - f; ctx.strokeStyle = q.col; ctx.lineWidth = q.w * (1 - f) + 1; ctx.beginPath(); ctx.arc(q.x, q.y, q.r1 * ease(f), 0, TAU); ctx.stroke(); }
    ctx.globalCompositeOperation = 'source-over';
    pops = pops.filter((p) => (p.t -= dt) > 0); for (const p of pops) { const age = 1 - p.t; ctx.globalAlpha = Math.min(1, p.t * 2.5); text(p.text, p.x, p.y - (still ? 0 : ease(age) * T * 0.9), T * p.size, p.col, 1 + 0.6 * Math.max(0, 1 - age / 0.15)); }
    banners = banners.filter((b) => (b.t -= dt) > 0); for (const b of banners) { if (b.combo && b.hold) { ctx.globalAlpha = Math.min(1, b.t * 2); ctx.globalCompositeOperation = 'lighter'; stamp('#ffd86b', cam.x + vw / 2, cam.y + 1.7 * T, T * 3.2, 0.35); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; text(b.text, cam.x + vw / 2, cam.y + 1.7 * T, T * 1.05, '#ffe9a0', 1); continue; } ctx.globalAlpha = Math.min(1, b.t * 2); text(b.text, cam.x + vw / 2, cam.y + 1.6 * T, T * 0.8, '#ffd86b', still ? 1 : 1 + 0.3 * Math.max(0, (b.t - 0.85) / 0.15)); }
    ctx.globalAlpha = 1;
    if (s.phase === 'ready' || clear || s.phase === 'over') {
      const t = s.phase === 'ready' ? 'Ready' : clear ? 'Lanes clear!' : 'Game over', ty = (s.start[1] - 2.2) * T + T * 0.8;
      ctx.globalCompositeOperation = 'lighter'; stamp('#ffd86b', W / 2 * T, ty - T * 0.3, T * 2.6, 0.3); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      text(t, W / 2 * T, ty, T * 0.9, '#ffd86b', still || s.phase !== 'ready' ? 1 : 1 + 0.35 * Math.max(0, (s.phaseT - 1.3) / 0.3));
    }
    if (s.slowT > 0) { // a close call: the edges go red and speed lines rush past while the comet stays sharp
      const vg = ctx.createRadialGradient(hx, hy, T * 3, hx, hy, Math.max(w, h) * 0.75); vg.addColorStop(0, '#ff3b5c00'); vg.addColorStop(1, '#ff3b5c' + (still ? '33' : '66')); ctx.fillStyle = vg; ctx.fillRect(cam.x - 2 * T, cam.y - 2 * T, vw + 4 * T, vh + 4 * T);
      if (!still) { ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2; ctx.globalAlpha = 0.35; for (let q = 0; q < 14; q++) { const a = q * 0.449 + now / 900, r0 = T * (2.5 + ((now / 120 + q * 7) % 5)); ctx.beginPath(); ctx.moveTo(hx + Math.cos(a) * r0, hy + Math.sin(a) * r0); ctx.lineTo(hx + Math.cos(a) * (r0 + T * 1.2), hy + Math.sin(a) * (r0 + T * 1.2)); ctx.stroke(); } ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
    }
    if (pale && s.chain >= 2) { const pulse = still ? 1 : 1 + 0.12 * Math.sin(now / 90); text('CHAIN ×' + s.chain, cam.x + vw / 2, cam.y + 2.9 * T, T * 0.8, rainbow(s.chain * 3 + Math.floor(now / 90)), pulse); }
    if (zm) { // chasers, the goal and the bonus that are off screen get a pointer at the edge of the view
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); const pt = (x, y, col) => { const sx = x - cam.x, sy = y - cam.y; if (sx > 6 && sx < vw - 6 && sy > 6 && sy < vh - 6) return; const px = Math.max(14, Math.min(vw - 14, sx)), py = Math.max(14, Math.min(vh - 14, sy)), a = Math.atan2(sy - vh / 2, sx - vw / 2);
        ctx.save(); ctx.translate(px, py); ctx.rotate(a); ctx.globalAlpha = 0.9; ctx.fillStyle = col; ctx.strokeStyle = '#0a0820'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-6, -7); ctx.lineTo(-3, 0); ctx.lineTo(-6, 7); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore(); };
      s.wisps.forEach((q, i) => { if (q.mode === 'out' || q.mode === 'pale') pt((q.x + 0.5) * T, (q.y + 0.5) * T, q.mode === 'pale' ? '#8fb3ff' : WISPS[i].color); });
      if (s.goal) pt((s.goal.x + 0.5) * T, (s.goal.y + 0.5) * T, '#ffd86b'); if (s.bonus) pt((s.bonus.x + 0.5) * T, (s.bonus.y + 0.5) * T, '#ff9b5c'); ctx.globalAlpha = 1; }
    if (wideArt && !zm) { edgeShelf(now, vw, vh, h); centreReadout(s, now); }
    if (flash > 0) { ctx.globalAlpha = flash; ctx.fillStyle = '#ffffff'; ctx.fillRect(cam.x - 2 * T, cam.y - 2 * T, vw + 4 * T, vh + 4 * T); ctx.globalAlpha = 1; flash = Math.max(0, flash - dt * 2.5); }
    aura = Math.max(0, aura - dt * 0.5);
  }

  function shelfIcon(v, x, y, r, now) { ctx.save(); ctx.globalAlpha = 0.7; ctx.fillStyle = '#05040e'; ctx.beginPath(); ctx.arc(x, y, r * 1.25, 0, TAU); ctx.fill(); ctx.restore(); // small copies of the bonus objects, drawn straight on the screen
    const kind = Math.max(0, POINTS.bonus.indexOf(v)) % 5;
    ctx.save(); ctx.translate(x, y); ctx.globalCompositeOperation = 'lighter'; stamp(['#ff9b5c', '#d8e0ff', '#7dffb0', '#ff7a7a', '#9be8ff'][kind], 0, 0, r * 2.1, 0.6); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    if (kind === 0) { ctx.strokeStyle = '#fff0c2'; ctx.lineWidth = r * 0.18; ctx.beginPath(); ctx.ellipse(0, 0, r * 1.3, r * 0.38, -0.4, 0, TAU); ctx.stroke(); ball(r * 0.8, '#ffe0b8', '#e8622a'); }
    else if (kind === 1) { ball(r, '#ffffff', '#8e97bd'); ctx.fillStyle = '#7d86ad'; for (const [a, c, k] of [[-0.3, -0.2, 0.22], [0.32, 0.25, 0.16]]) { ctx.beginPath(); ctx.arc(a * r, c * r, k * r, 0, TAU); ctx.fill(); } }
    else if (kind === 2) { const g = ctx.createLinearGradient(0, -r * 0.3, 0, r * 0.3); g.addColorStop(0, '#d9fff0'); g.addColorStop(1, '#2fae74'); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, r * 1.2, r * 0.42, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#bff7ffcc'; ctx.beginPath(); ctx.ellipse(0, -r * 0.15, r * 0.45, r * 0.5, 0, Math.PI, TAU); ctx.fill(); }
    else if (kind === 3) { ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.moveTo(-r * 0.25, r * 0.7); ctx.lineTo(0, r * 1.25); ctx.lineTo(r * 0.25, r * 0.7); ctx.fill(); ctx.fillStyle = '#f4f6ff'; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.42, r * 0.9, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#ff5d73'; ctx.beginPath(); ctx.moveTo(-r * 0.6, r * 0.8); ctx.lineTo(0, r * 0.1); ctx.lineTo(r * 0.6, r * 0.8); ctx.fill(); }
    else { const g = ctx.createLinearGradient(-r, -r, r, r); g.addColorStop(0, '#e8fbff'); g.addColorStop(1, '#3fa8e0'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.65, -r * 0.2); ctx.lineTo(0, r); ctx.lineTo(-r * 0.65, -r * 0.2); ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }
  function edgeShelf(now, vw, vh, h) { // caught bonuses line the bottom edge, left side then right side, newest toward the middle
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const r = Math.max(15, T * 0.5), step = r * 2.5;
    gotBonus.forEach((v, i) => { const half = Math.ceil(gotBonus.length / 2), side = i < half ? 0 : 1, k = i < half ? i : i - half, x = side ? vw - r - T * 0.9 : r + T * 0.9, y = vh - r - 12 - k * step; if (y > r) shelfIcon(v, x, y, r, now); });
  }
  let lastPct = 0, pulseAt = -9;
  function centreReadout(s, now) { // v7: a huge glowing clock and speed filling the chaser pen, the maze's own empty middle
    const m = s.maze; let x0 = 99, x1 = -1, y0 = 99, y1 = -1;
    for (let y = 0; y < m.length; y++) for (let x = 0; x < m[y].length; x++) if (m[y][x] === 'G') { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (x1 < 0) return;
    const cx = (x0 + x1 + 1) / 2 * T, cy = (y0 + y1 + 1) / 2 * T, pw = (x1 - x0 + 4.4) * T, ph = (y1 - y0 + 4.6) * T;
    const sp = speeds(s.level, s.relaxed), pct = Math.round(100 * sp.comet / 7.6 * (1 + 0.04 * (s.heat || 0)) * (s.paleT > 0 ? 1.08 : 1));
    const t = now / 1000; if (pct > lastPct && lastPct) pulseAt = t; lastPct = pct;
    const pulse = still ? 0 : Math.max(0, 1 - (t - pulseAt) / 0.9);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter'; stamp(pulse > 0 ? '#ff7ad9' : '#7a5cff', cx, cy, pw * 0.62, 0.35 + pulse * 0.4); ctx.globalCompositeOperation = 'source-over';
    const bg = ctx.createLinearGradient(0, cy - ph / 2, 0, cy + ph / 2); bg.addColorStop(0, '#0c0824'); bg.addColorStop(1, '#03020a');
    ctx.globalAlpha = 0.96; ctx.fillStyle = bg; ctx.strokeStyle = theme.wall; ctx.lineWidth = Math.max(2, T * 0.09);
    ctx.beginPath(); ctx.roundRect(cx - pw / 2, cy - ph / 2, pw, ph, T * 0.45); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#ffffff55'; ctx.lineWidth = Math.max(1, T * 0.03); ctx.beginPath(); ctx.roundRect(cx - pw / 2 + T * 0.16, cy - ph / 2 + T * 0.16, pw - T * 0.32, ph - T * 0.32, T * 0.34); ctx.stroke(); ctx.globalAlpha = 1;
    const clock = s.play === 'rush' ? Math.floor(s.timeLeft / 60) + ':' + String(Math.floor(s.timeLeft % 60)).padStart(2, '0') : s.play === 'dash' ? Math.min(20, s.beacons + 1) + '/20' : s.play === 'drift' ? 'HEAT ' + (s.heat || 0) : 'LV ' + s.level;
    // digits: each one bobs on its own beat and glows; the glow flares when the speed goes up
    const size = Math.min(ph * 0.6, pw / (clock.length * 0.62), T * 3.2) * (1 + pulse * 0.08), low = s.play === 'rush' && s.timeLeft < 30;
    ctx.font = '900 ' + Math.round(size) + 'px ui-monospace,Menlo,Consolas,monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const widths = [...clock].map((ch) => ctx.measureText(ch).width), total = widths.reduce((a, b) => a + b, 0); let x = cx - total / 2;
    const top = low ? '#ffd0d8' : '#fffbe6', bot = low ? '#ff3b5c' : '#ffb52e';
    [...clock].forEach((ch, i) => { const w = widths[i], dx = x + w / 2, dy = cy - ph * 0.05 + (still ? 0 : Math.sin(t * 3.2 + i * 0.9) * T * 0.06);
      ctx.shadowColor = low ? '#ff3b5c' : '#ffb52e'; ctx.shadowBlur = still ? 0 : T * (0.5 + 0.25 * Math.sin(t * 4 + i) + pulse * 1.2);
      const g = ctx.createLinearGradient(0, dy - size / 2, 0, dy + size / 2); g.addColorStop(0, top); g.addColorStop(0.55, low ? '#ff8a9c' : '#ffe08a'); g.addColorStop(1, bot); ctx.fillStyle = g; ctx.fillText(ch, dx, dy);
      ctx.shadowBlur = 0; ctx.lineWidth = Math.max(1, T * 0.035); ctx.strokeStyle = '#5a3200aa'; ctx.strokeText(ch, dx, dy); x += w; });
    ctx.shadowBlur = 0;
    ctx.font = '800 ' + Math.round(T * 0.34) + 'px system-ui,sans-serif'; ctx.fillStyle = '#cfc8f0'; ctx.fillText(s.play === 'rush' ? 'TIME' : s.play === 'dash' ? 'BEACON' : 'LEVEL', cx, cy - ph * 0.4);
    // speed: a glowing number with a bar that fills as the run speeds up
    const sy = cy + ph * 0.35; ctx.font = '900 ' + Math.round(T * 0.8) + 'px ui-monospace,Menlo,Consolas,monospace';
    ctx.shadowColor = '#3fe0ff'; ctx.shadowBlur = still ? 0 : T * (0.3 + pulse * 0.9); ctx.fillStyle = pulse > 0 ? '#ffffff' : '#8ff6ff'; ctx.fillText('SPEED ' + pct, cx, sy - T * 0.12); ctx.shadowBlur = 0;
    const bw = pw * 0.7, bx = cx - bw / 2, by = sy + T * 0.34; ctx.fillStyle = '#1a1633'; ctx.fillRect(bx, by, bw, T * 0.12);
    const sg = ctx.createLinearGradient(bx, 0, bx + bw, 0); sg.addColorStop(0, '#3fe0ff'); sg.addColorStop(1, '#ff7ad9'); ctx.fillStyle = sg; ctx.fillRect(bx, by, bw * Math.min(1, Math.max(0, (pct - 60) / 80)), T * 0.12);
    ctx.restore(); ctx.textBaseline = 'alphabetic';
  }
  function event(e, s) {
    const c = s.comet, hx = (c.x + 0.5) * T, hy = (c.y + 0.5) * T;
    if (e.type === 'woke') { const col = rainbow(e.train || 1); spark(hx, hy, 12, [col, '#ffffff'], 0.9); ring(hx, hy, T * (1.4 + 0.15 * (e.train || 1)), col, 0.45, 3); pop(hx, hy - T * 0.8, 'train ×' + e.train, col, 0.5); }
    if (e.type === 'power') { trainEaten = 0; trainBest = s.sleepers.filter((z) => z.state === 'pale').length; }
    if (e.type === 'caught' && e.wisp === 'dozer') { trainEaten++; const x = (c.x + 0.5) * T, y = (c.y + 0.5) * T, col = rainbow(trainEaten * 2); spark(x, y, 16, [col, '#ffffff', rainbow(trainEaten * 2 + 3)], 1.2 + trainEaten * 0.1); ring(x, y, T * (1.6 + trainEaten * 0.3), col, 0.5, 4); pop(x, y - T * 0.3, '+' + e.value, col, (wideArt ? 1.0 : 0.6) + trainEaten * 0.1);
      if (wideArt && trainEaten >= 2) { banners = banners.filter((b) => !b.combo); banners.push({ text: 'COMBO ×' + trainEaten + '   +' + e.value, t: 1.1, combo: true }); }
      if (!s.sleepers.some((z) => z.state === 'pale' || z.state === 'trail') && trainEaten >= 2) { // the whole train: a rainbow shockwave from the comet
        for (let q = 0; q < 5; q++) setTimeout(() => ring(x, y, T * (5 + q * 3), rainbow(q * 2 + 1), 0.8, 7 - q), still ? 0 : q * 90); spark(x, y, 90, [rainbow(0), rainbow(2), rainbow(4), rainbow(6), '#ffffff', '#ffd86b'], 2.2, 1.4, 1.2); banners.push({ text: 'TRAIN EATEN ×' + trainEaten, t: 1.6 }); if (!still) { flash = 0.3; shake = 0.5; } } }
    if (e.type === 'caught') { const q = s.wisps.find((v) => v.name === e.wisp) || c, x = (q.x + 0.5) * T, y = (q.y + 0.5) * T, col = WISPS.find((v) => v.name === e.wisp)?.color || '#8fb3ff', ch = e.chain || 1;
      spark(x, y, 18 + ch * 6, [col, '#ffffff', '#8fb3ff'], 1 + ch * 0.2); ring(x, y, T * (1.5 + ch * 0.5), col, 0.5, 4); pop(x, y, '+' + e.value, ch >= 3 ? '#ffd86b' : '#ffffff', 0.55 + ch * 0.1); aura = Math.min(1, aura + 0.3); if (ch >= 2 && !still) shake = Math.min(0.45, 0.1 * ch); return; }
    if (e.type === 'power') { spark(hx, hy, 24, ['#ffd86b', '#fff3c4', '#ffffff'], 1.2); ring(hx, hy, T * 2.5, '#ffd86b', 0.6, 4); if (!still) flash = 0.15; }
    if (e.type === 'hit' && !still) shake = 0.35;
    if (e.type === 'bonus') { edgeBonus(e.value); spark(hx, hy, 22, ['#ff9b5c', '#ffd86b', '#ffffff'], 1.1); ring(hx, hy, T * 2, '#ff9b5c', 0.5, 3); }
    if (e.type === 'bonus-appears' && s.bonus) ring((s.bonus.x + 0.5) * T, (s.bonus.y + 0.5) * T, T * 1.5, '#ffffff', 0.5, 2);
    if (e.type === 'beacon') { spark(hx, hy, 20, ['#ffd86b', '#ffffff'], 1.2); ring(hx, hy, T * 2.2, '#ffd86b', 0.5, 4); }
    if (e.type === 'cleared') { for (let k = 0; k < 6; k++) spark((2 + k * 3) * T, (3 + (k % 3) * 6) * T, 10, THEMES.map((q) => q.wall), 0.9, 1, 1); if (!still) flash = 0.3; }
    if (e.type === 'burst' || e.type === 'surge') { ring(hx, hy, T * 12, e.type === 'burst' ? '#ffd86b' : '#7ad7ff', 0.9, 6); spark(hx, hy, 30, ['#ffd86b', '#7ad7ff', '#ffffff'], 1.5); if (!still) shake = 0.2; }
    if (e.type === 'near') ring(hx, hy, T * 1.2, '#ff5d73', 0.4, 2);
    if (e.type === 'extra-life') pop(hx, hy - T, '+1 life', '#7dffb0', 0.6);
    if (e.value && e.type !== 'bonus-appears') pop(hx, hy, '+' + e.value, '#ffffff', 0.55);
  }
  let CS = 1, wideArt = false, gotBonus = []; // wide mazes: characters grow to fill the lanes; bonuses caught line the edges
  const edgeBonus = (b) => { if (wideArt) { gotBonus.push(b); if (gotBonus.length > 12) gotBonus.shift(); } };
  function reset() { gotBonus = []; camInit = false; parts = []; pops = []; rings = []; banners = []; shake = 0; flash = 0; trail = []; prev = null; lastDust = -1; aura = 0; }
  const comboBanner = (t) => banners.push({ text: t, t: 6, combo: true, hold: true });
  const showcase = (vals) => { gotBonus = vals.slice(0, 12); }; // test hook: fill both bonus sides
  return { tileAt: (px, py) => [Math.floor((px + cam.x) / T), Math.floor((py + cam.y) / T)], tilePos: (x, y) => [(x + 0.5) * T - cam.x, (y + 0.5) * T - cam.y], comboBanner, showcase, world: () => theme.wall, draw, event, reset, banner: (text) => banners.push({ text, t: 1 }) };
}

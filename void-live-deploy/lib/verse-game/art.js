// Verse art: every sprite is drawn here in code (no image files), animated from the clock, cached where it can be.
// Shapes are Verse's own: star shards from Starfall Stacks, the comet and wisps from Comet Chase, crystal bricks from Verse Breaker.
export const PAL = { I: '#5ee7ff', J: '#6b8cff', L: '#ffb347', O: '#ffe066', S: '#5dff9b', T: '#c77dff', Z: '#ff5d73', G: '#8a84b8' };
const cache = new Map();
const off = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export const tone = (hex, k) => { const n = parseInt(hex.slice(1), 16); const f = (v) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)))); return 'rgb(' + f(n >> 16) + ',' + f((n >> 8) & 255) + ',' + f(n & 255) + ')'; };
export function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
export function glowText(g, s, x, y, size, color = '#fff', align = 'center', glow = color) {
  g.save(); g.font = '800 ' + size + 'px system-ui,sans-serif'; g.textAlign = align; g.textBaseline = 'middle'; g.shadowColor = glow; g.shadowBlur = size * 0.6; g.fillStyle = color; g.fillText(s, x, y); g.shadowBlur = 0; g.restore();
}
// a faceted gem cell: dark rim, lit top-left bevel, a four-point sparkle inside (cached per colour and size)
export function gem(g, x, y, s, color, a = 1) {
  const k = color + s; let c = cache.get(k);
  if (!c) { const d = Math.ceil(s * 2); c = off(d, d); const q = c.getContext('2d'); q.scale(2, 2); const p = s * 0.12;
    const bg = q.createLinearGradient(0, 0, s, s); bg.addColorStop(0, tone(color, 0.35)); bg.addColorStop(1, tone(color, -0.35)); rr(q, 0.5, 0.5, s - 1, s - 1, s * 0.2); q.fillStyle = bg; q.fill();
    q.beginPath(); q.moveTo(p, p); q.lineTo(s - p, p); q.lineTo(s * 0.7, s * 0.3); q.lineTo(s * 0.3, s * 0.3); q.closePath(); q.fillStyle = 'rgba(255,255,255,.45)'; q.fill();
    q.beginPath(); q.moveTo(p, p); q.lineTo(s * 0.3, s * 0.3); q.lineTo(s * 0.3, s * 0.7); q.lineTo(p, s - p); q.closePath(); q.fillStyle = 'rgba(255,255,255,.22)'; q.fill();
    q.beginPath(); q.moveTo(s - p, s - p); q.lineTo(s * 0.7, s * 0.7); q.lineTo(s * 0.3, s * 0.7); q.lineTo(p, s - p); q.closePath(); q.fillStyle = 'rgba(0,0,0,.28)'; q.fill();
    const m = s / 2, r = s * 0.16; q.beginPath(); q.moveTo(m, m - r * 1.6); q.quadraticCurveTo(m, m, m + r * 1.6, m); q.quadraticCurveTo(m, m, m, m + r * 1.6); q.quadraticCurveTo(m, m, m - r * 1.6, m); q.quadraticCurveTo(m, m, m, m - r * 1.6); q.fillStyle = 'rgba(255,255,255,.8)'; q.fill();
    q.strokeStyle = tone(color, 0.6); q.lineWidth = 1; rr(q, 0.5, 0.5, s - 1, s - 1, s * 0.2); q.stroke(); cache.set(k, c); }
  g.globalAlpha = a; g.drawImage(c, x, y, s, s); g.globalAlpha = 1;
}
// the starfield: three layers drifting at their own pace, twinkling, plus a soft nebula in the zone's colour and a planet rim below
const STARS = Array.from({ length: 140 }, (_, i) => ({ x: (i * 97.13) % 1, y: (i * 57.71 + (i % 7) * 0.13) % 1, z: 1 + (i % 3), p: i * 1.7 }));
export function sky(g, W, H, t, hue, warp = 0, still = false) {
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, 'hsl(' + hue + ',60%,7%)'); bg.addColorStop(1, '#05040c'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  for (const [cx, cy, r, h2] of [[0.2, 0.25, 0.6, hue], [0.85, 0.6, 0.5, hue + 60]]) { const n = g.createRadialGradient(cx * W, cy * H, 0, cx * W, cy * H, r * W); n.addColorStop(0, 'hsla(' + h2 + ',90%,60%,.16)'); n.addColorStop(1, 'hsla(' + h2 + ',90%,40%,0)'); g.fillStyle = n; g.fillRect(0, 0, W, H); }
  const tt = still ? 0 : t;
  for (const s of STARS) { const y = ((s.y + tt * 0.01 * s.z * (1 + warp * 30)) % 1) * H, x = s.x * W, a = 0.35 + 0.65 * Math.abs(Math.sin(tt * 1.3 + s.p));
    g.fillStyle = 'rgba(255,255,255,' + (a * s.z / 3).toFixed(2) + ')'; if (warp > 0.05) { g.fillRect(x, y, s.z * 0.6, s.z * (1 + warp * 26)); } else { g.beginPath(); g.arc(x, y, s.z * 0.55, 0, 7); g.fill(); } }
  const pl = g.createRadialGradient(W / 2, H * 1.65, H * 0.3, W / 2, H * 1.65, H * 0.75); pl.addColorStop(0.8, 'hsla(' + hue + ',80%,55%,.0)'); pl.addColorStop(0.93, 'hsla(' + hue + ',80%,60%,.22)'); pl.addColorStop(1, 'hsla(' + hue + ',80%,60%,0)'); g.fillStyle = pl; g.fillRect(0, 0, W, H);
}
// two eyes that look where the owner is going and blink now and then
export function eyes(g, x, y, r, lx, ly, t, seed = 0, white = '#fff', pupil = '#1b1440') {
  const blink = Math.sin(t * 0.9 + seed * 3.1) > 0.985 ? 0.15 : 1;
  for (const sx of [-1, 1]) { g.save(); g.translate(x + sx * r * 0.95, y); g.scale(1, blink); g.beginPath(); g.ellipse(0, 0, r * 0.62, r * 0.78, 0, 0, 7); g.fillStyle = white; g.fill();
    g.beginPath(); g.arc(lx * r * 0.28, ly * r * 0.3, r * 0.36, 0, 7); g.fillStyle = pupil; g.fill(); g.beginPath(); g.arc(lx * r * 0.28 - r * 0.12, ly * r * 0.3 - r * 0.14, r * 0.12, 0, 7); g.fillStyle = '#fff'; g.fill(); g.restore(); }
}
// the comet: a hot white core inside a cyan coma, a flame tail streaming away from where it heads, a face that smiles
export function comet(g, x, y, r, dx, dy, t) {
  const ang = Math.atan2(-dy, -dx); g.save(); g.translate(x, y);
  for (let i = 3; i >= 1; i--) { g.save(); g.rotate(ang + Math.sin(t * 9 + i) * 0.12); const L = r * (2.2 + i * 0.9), tl = g.createLinearGradient(0, 0, L, 0); tl.addColorStop(0, 'rgba(120,240,255,' + (0.5 / i) + ')'); tl.addColorStop(1, 'rgba(120,120,255,0)');
    g.beginPath(); g.moveTo(0, -r * (0.9 - i * 0.1)); g.quadraticCurveTo(L * 0.5, -r * 0.5 * i * 0.4, L, Math.sin(t * 7 + i) * r * 0.4); g.quadraticCurveTo(L * 0.5, r * 0.5 * i * 0.4, 0, r * (0.9 - i * 0.1)); g.fillStyle = tl; g.fill(); g.restore(); }
  const c = g.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r * 1.25); c.addColorStop(0, '#ffffff'); c.addColorStop(0.45, '#9ff6ff'); c.addColorStop(1, 'rgba(60,160,255,0)');
  g.beginPath(); g.arc(0, 0, r * 1.25, 0, 7); g.fillStyle = c; g.fill(); g.beginPath(); g.arc(0, 0, r * 0.82, 0, 7); g.fillStyle = '#e9fdff'; g.fill();
  eyes(g, dx * r * 0.18, -r * 0.12 + dy * r * 0.12, r * 0.3, dx, dy, t, 1); g.beginPath(); g.arc(dx * r * 0.18, r * 0.22, r * 0.28, 0.2, Math.PI - 0.2); g.strokeStyle = '#2a2060'; g.lineWidth = Math.max(1, r * 0.1); g.stroke(); g.restore();
}
// a wisp: a glowing jelly dome with a skirt of waving fronds and eyes that track the comet; pale = frightened blue, flashing near the end
export function wisp(g, x, y, r, color, t, lx, ly, mode = 'out', seed = 0) {
  g.save(); g.translate(x, y + Math.sin(t * 4 + seed) * r * 0.08);
  if (mode !== 'eyes') { const pale = mode === 'pale', flash = mode === 'flash' && Math.floor(t * 8) % 2, col = pale || mode === 'flash' ? (flash ? '#f4f4ff' : '#4a5bff') : color;
    g.shadowColor = col; g.shadowBlur = r * 0.9; const d = g.createRadialGradient(-r * 0.3, -r * 0.5, r * 0.1, 0, 0, r * 1.2); d.addColorStop(0, tone(col.startsWith('#') ? col : '#4a5bff', 0.55)); d.addColorStop(1, col);
    g.beginPath(); g.arc(0, -r * 0.1, r, Math.PI, 0); for (let i = 0; i <= 6; i++) { const fx = r - (2 * r * i) / 6, fy = r * 0.75 + Math.sin(t * 10 + i * 1.3 + seed) * r * 0.18 + (i % 2 ? -r * 0.15 : 0); g.lineTo(fx, fy); } g.closePath(); g.fillStyle = d; g.fill(); g.shadowBlur = 0;
    g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(-r * 0.38, -r * 0.55, r * 0.22, r * 0.12, -0.6, 0, 7); g.fill();
    if (pale || mode === 'flash') { g.strokeStyle = '#fff'; g.lineWidth = r * 0.1; g.beginPath(); for (let i = 0; i <= 4; i++) g.lineTo(-r * 0.5 + i * r * 0.25, r * 0.38 + (i % 2 ? -1 : 1) * r * 0.08); g.stroke(); }
  }
  eyes(g, 0, -r * 0.18, r * 0.3, lx, ly, t, seed, mode === 'pale' || mode === 'flash' ? '#ffd0e0' : '#fff'); g.restore();
}
// a crystal brick: faceted, with a moving glint
export function brick(g, x, y, w, h, color, t, hp = 1) {
  const b = g.createLinearGradient(x, y, x, y + h); b.addColorStop(0, tone(color, 0.4)); b.addColorStop(0.5, color); b.addColorStop(1, tone(color, -0.45)); rr(g, x, y, w, h, 4); g.fillStyle = b; g.fill();
  g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(x + 3, y + 3); g.lineTo(x + w - 3, y + 3); g.lineTo(x + w - 8, y + h * 0.45); g.lineTo(x + 8, y + h * 0.45); g.fill();
  const gx = x + ((t * 60 + x * 3) % (w * 4)) - w; if (gx > x && gx < x + w - 6) { g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(gx, y + 2, 4, h - 4); }
  if (hp > 1) { g.strokeStyle = '#fff'; g.lineWidth = 1.5; rr(g, x + 1, y + 1, w - 2, h - 2, 4); g.stroke(); }
}
// the Breaker paddle as a little star cruiser: hull, canopy, wing lights and thruster flames
export function cruiser(g, x, y, w, t, hot = false) {
  const h = 12; g.save(); g.translate(x, y);
  for (const sx of [-0.32, 0.32]) { const f = g.createLinearGradient(0, h * 0.5, 0, h * 0.5 + 10 + Math.sin(t * 30 + sx) * 3); f.addColorStop(0, '#fff6a8'); f.addColorStop(1, 'rgba(255,90,60,0)'); g.fillStyle = f; g.beginPath(); g.moveTo(sx * w - 4, h * 0.5); g.lineTo(sx * w + 4, h * 0.5); g.lineTo(sx * w, h * 0.5 + 12 + Math.sin(t * 30 + sx) * 3); g.fill(); }
  const b = g.createLinearGradient(0, -h, 0, h); b.addColorStop(0, hot ? '#ffd27a' : '#cfe3ff'); b.addColorStop(1, hot ? '#ff6a3d' : '#4d63c9'); g.fillStyle = b;
  g.beginPath(); g.moveTo(-w / 2, h * 0.4); g.quadraticCurveTo(-w / 2, -h * 0.2, -w * 0.2, -h * 0.5); g.lineTo(w * 0.2, -h * 0.5); g.quadraticCurveTo(w / 2, -h * 0.2, w / 2, h * 0.4); g.closePath(); g.fill();
  g.fillStyle = '#7ff3ff'; g.beginPath(); g.ellipse(0, -h * 0.35, w * 0.12, h * 0.45, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(-w * 0.05, -h * 0.65, w * 0.04, h * 0.3);
  g.fillStyle = Math.floor(t * 4) % 2 ? '#ff5d73' : '#5dff9b'; g.beginPath(); g.arc(-w / 2 + 4, h * 0.15, 2, 0, 7); g.arc(w / 2 - 4, h * 0.15, 2, 0, 7); g.fill(); g.restore();
}
// a bowling ball like a small marbled planet with three finger holes that roll with it
export function planetBall(g, x, y, r, rot, hue = 265) {
  g.save(); g.translate(x, y); g.beginPath(); g.arc(0, 0, r, 0, 7); g.clip();
  const b = g.createRadialGradient(-r * 0.4, -r * 0.4, r * 0.1, 0, 0, r * 1.1); b.addColorStop(0, 'hsl(' + hue + ',90%,72%)'); b.addColorStop(1, 'hsl(' + hue + ',80%,22%)'); g.fillStyle = b; g.fillRect(-r, -r, 2 * r, 2 * r);
  g.rotate(rot); g.strokeStyle = 'hsla(' + (hue + 40) + ',90%,75%,.45)'; g.lineWidth = r * 0.18; for (let i = -2; i <= 2; i++) { g.beginPath(); g.ellipse(0, i * r * 0.42, r * 1.3, r * 0.22, 0.3, 0, 7); g.stroke(); }
  g.fillStyle = '#120a26'; for (const [hx, hy] of [[-0.18, -0.5], [0.18, -0.5], [0, -0.1]]) { g.beginPath(); g.arc(hx * r, hy * r, r * 0.11, 0, 7); g.fill(); }
  g.restore(); g.fillStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.ellipse(x - r * 0.35, y - r * 0.45, r * 0.28, r * 0.14, -0.6, 0, 7); g.fill();
}
// a pin: white body with a pinched neck and two red stripes, shaded round, tipping by tilt
export function pin(g, x, y, s, tilt = 0, down = false) {
  g.save(); g.translate(x, y); g.rotate(tilt); if (down) g.globalAlpha = 0.55;
  const b = g.createLinearGradient(-s * 0.4, 0, s * 0.4, 0); b.addColorStop(0, '#9aa0c0'); b.addColorStop(0.35, '#ffffff'); b.addColorStop(1, '#b8bcd6'); g.fillStyle = b;
  g.beginPath(); g.moveTo(0, -s); g.bezierCurveTo(s * 0.32, -s, s * 0.3, -s * 0.55, s * 0.14, -s * 0.4); g.bezierCurveTo(s * 0.5, -s * 0.1, s * 0.42, s * 0.25, s * 0.2, s * 0.32); g.lineTo(-s * 0.2, s * 0.32); g.bezierCurveTo(-s * 0.42, s * 0.25, -s * 0.5, -s * 0.1, -s * 0.14, -s * 0.4); g.bezierCurveTo(-s * 0.3, -s * 0.55, -s * 0.32, -s, 0, -s); g.fill();
  g.fillStyle = '#ff3d5a'; g.fillRect(-s * 0.17, -s * 0.55, s * 0.34, s * 0.06); g.fillRect(-s * 0.19, -s * 0.45, s * 0.38, s * 0.05); g.restore();
}
// a baseball: leather white with two red stitched seams that turn as it spins
export function baseball(g, x, y, r, spin) {
  g.save(); g.translate(x, y); const b = g.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r); b.addColorStop(0, '#fff'); b.addColorStop(1, '#c9c3b4'); g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = b; g.fill(); g.clip();
  g.rotate(spin); g.strokeStyle = '#e0313f'; g.lineWidth = Math.max(1, r * 0.1);
  for (const sx of [-1, 1]) { g.beginPath(); g.arc(sx * r * 1.25, 0, r * 0.85, 0, 7); g.stroke(); for (let a = -0.9; a <= 0.9; a += 0.3) { const px = sx * r * 1.25 - sx * Math.cos(a) * r * 0.85, py = Math.sin(a) * r * 0.85; g.beginPath(); g.moveTo(px - sx * r * 0.1, py - r * 0.06); g.lineTo(px + sx * r * 0.1, py + r * 0.06); g.stroke(); } }
  g.restore();
}
// a little astronaut batter: suit, helmet with a visor that catches the light, and the bat at the angle of the swing
export function batter(g, x, y, s, swing, t) {
  g.save(); g.translate(x, y);
  g.fillStyle = '#e8ecff'; rr(g, -s * 0.28, -s * 0.2, s * 0.56, s * 0.7, s * 0.18); g.fill(); g.fillStyle = '#c4cbea'; g.fillRect(-s * 0.26, s * 0.35, s * 0.2, s * 0.3); g.fillRect(s * 0.06, s * 0.35, s * 0.2, s * 0.3);
  g.fillStyle = '#ff5d73'; g.fillRect(-s * 0.12, -s * 0.05, s * 0.24, s * 0.12);
  g.beginPath(); g.arc(0, -s * 0.42, s * 0.3, 0, 7); g.fillStyle = '#f2f4ff'; g.fill(); const v = g.createLinearGradient(-s * 0.2, -s * 0.6, s * 0.2, -s * 0.3); v.addColorStop(0, '#7ff3ff'); v.addColorStop(1, '#3b2a8a');
  g.beginPath(); g.ellipse(s * 0.06, -s * 0.42, s * 0.2, s * 0.15, 0, 0, 7); g.fillStyle = v; g.fill(); g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(s * 0.0, -s * 0.5, s * 0.06, s * 0.04);
  g.save(); g.translate(s * 0.2, s * 0.02); g.rotate(-2.2 + swing * 3.2); const bt = g.createLinearGradient(0, 0, s * 1.1, 0); bt.addColorStop(0, '#6b4a2a'); bt.addColorStop(1, '#e0b07a'); g.fillStyle = bt;
  g.beginPath(); g.moveTo(0, -s * 0.04); g.lineTo(s * 1.1, -s * 0.09); g.arc(s * 1.1, 0, s * 0.09, -Math.PI / 2, Math.PI / 2); g.lineTo(0, s * 0.04); g.fill(); g.restore(); g.restore();
}
// the star serpent: glowing scaled body, a crest and a flicking tongue
export function serpent(g, pts, cs, t, ghost = false) {
  g.save(); if (ghost) g.globalAlpha = 0.55;
  for (let i = pts.length - 1; i >= 1; i--) { const [x, y] = pts[i], k = i / pts.length, r = cs * (0.48 - k * 0.14); const b = g.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r); b.addColorStop(0, '#d9ffe9'); b.addColorStop(1, 'hsl(' + (150 - k * 60 + Math.sin(t * 3 + i) * 10) + ',85%,45%)');
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = b; g.fill(); if (i % 3 === 0) { g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(x, y, r * 0.25, 0, 7); g.fill(); } }
  const [hx, hy] = pts[0], [nx, ny] = pts[1] || [hx - 1, hy], dx = Math.sign(hx - nx), dy = Math.sign(hy - ny), r = cs * 0.58;
  if (Math.sin(t * 6) > 0.3) { g.strokeStyle = '#ff5d73'; g.lineWidth = 2; g.beginPath(); g.moveTo(hx + dx * r, hy + dy * r); g.lineTo(hx + dx * r * 1.7, hy + dy * r * 1.7); g.stroke(); }
  const h = g.createRadialGradient(hx - r * 0.3, hy - r * 0.3, 1, hx, hy, r); h.addColorStop(0, '#f0fff5'); h.addColorStop(1, '#19c46f'); g.beginPath(); g.arc(hx, hy, r, 0, 7); g.fillStyle = h; g.fill();
  g.fillStyle = '#ffd86b'; g.beginPath(); g.moveTo(hx - dy * r * 0.2 - dx * r * 0.6, hy + dx * r * 0.2 - dy * r * 0.6); g.lineTo(hx - dx * r * 1.3 + dy * 0, hy - dy * r * 1.3); g.lineTo(hx + dy * r * 0.2 - dx * r * 0.6, hy - dx * r * 0.2 - dy * r * 0.6); g.fill();
  eyes(g, hx + dx * r * 0.2, hy + dy * r * 0.2, r * 0.36, dx || 0.01, dy, t, 4); g.restore();
}
// fruit: a ringed planet berry; gold ones sparkle and are worth three
export function fruit(g, x, y, r, t, gold = false) {
  g.save(); g.translate(x, y + Math.sin(t * 3 + x) * 1.2); const b = g.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 0, r); b.addColorStop(0, gold ? '#fff6c2' : '#ffd0e0'); b.addColorStop(1, gold ? '#e0a400' : '#e0315f');
  g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = b; g.fill(); g.strokeStyle = gold ? '#fff2a8' : '#ffb3c7'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(0, 0, r * 1.5, r * 0.4, -0.4, 0, 7); g.stroke();
  g.fillStyle = '#5dff9b'; g.beginPath(); g.ellipse(r * 0.2, -r * 1.05, r * 0.35, r * 0.16, -0.5, 0, 7); g.fill();
  if (gold) for (let i = 0; i < 3; i++) { const a = t * 2 + i * 2.1; star4(g, Math.cos(a) * r * 1.6, Math.sin(a) * r * 1.6, r * 0.35, '#fff'); } g.restore();
}
export function star4(g, x, y, r, color) { g.fillStyle = color; g.beginPath(); g.moveTo(x, y - r); g.quadraticCurveTo(x, y, x + r, y); g.quadraticCurveTo(x, y, x, y + r); g.quadraticCurveTo(x, y, x - r, y); g.quadraticCurveTo(x, y, x, y - r); g.fill(); }
export function star5(g, x, y, r, color, rot = 0) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = rot - Math.PI / 2 + (i * Math.PI) / 5, rr2 = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); } g.closePath(); g.fillStyle = color; g.fill(); }
export function heart(g, x, y, s, color = '#ff5d73') { g.fillStyle = color; g.beginPath(); g.moveTo(x, y + s * 0.35); g.bezierCurveTo(x - s * 0.9, y - s * 0.3, x - s * 0.3, y - s * 0.9, x, y - s * 0.35); g.bezierCurveTo(x + s * 0.3, y - s * 0.9, x + s * 0.9, y - s * 0.3, x, y + s * 0.35); g.fill(); }
// one piece of debris that hops from one zone into the next, drawn as the thing it came from
export const MORE = { worlds: {}, debris: {} }; // worlds and debris that later planets add (art-more.js)
export function debris(g, kind, x, y, s, t, i = 0) {
  if (MORE.debris[kind]) return MORE.debris[kind](g, x, y, s, t, i);
  if (kind === 'shard') return gem(g, x - s / 2, y - s / 2, s, Object.values(PAL)[i % 7]);
  if (kind === 'wisp') return wisp(g, x, y, s * 0.5, ['#ff5d73', '#ff7ad9', '#39e0c8', '#ffb347'][i % 4], t, 0, 1, 'out', i);
  if (kind === 'brick') return brick(g, x - s / 2, y - s * 0.3, s, s * 0.6, ['#ff7ad9', '#7aa7ff', '#5dff9b', '#ffd86b'][i % 4], t);
  if (kind === 'pin') return pin(g, x, y + s * 0.2, s * 0.6, Math.sin(t * 5 + i) * 0.3);
  if (kind === 'ball') return baseball(g, x, y, s * 0.4, t * 6 + i);
  if (kind === 'seg') return fruit(g, x, y, s * 0.35, t, i % 3 === 0);
  return star5(g, x, y, s * 0.5, '#ffd86b', t);
}

// worlds: each planet is the place that fits its game best (everything is within the Verse). A still layer is painted once and cached; the moving bits go on top.
const worlds = new Map();
export function layer(id, W, H, paint) { const k = id + W + 'x' + H; let c = worlds.get(k); if (!c) { c = off(W * 2, H * 2); const q = c.getContext('2d'); q.scale(2, 2); paint(q, W, H); worlds.set(k, c); } return c; }
const R = (i) => ((Math.sin(i * 127.1) * 43758.5) % 1 + 1) % 1;
const PAINT = {
  stacks(q, W, H) { const b = q.createLinearGradient(0, 0, 0, H); b.addColorStop(0, '#1a0b33'); b.addColorStop(1, '#07041a'); q.fillStyle = b; q.fillRect(0, 0, W, H);
    for (let i = 0; i < 26; i++) { const x = R(i) * W, h = 30 + R(i + 9) * 110, w = 10 + R(i + 3) * 22, top = i % 2 === 0; const c = PAL[Object.keys(PAL)[i % 7]]; const gr = q.createLinearGradient(x, top ? 0 : H, x, top ? h : H - h); gr.addColorStop(0, tone(c, -0.5)); gr.addColorStop(1, tone(c, 0.2)); q.fillStyle = gr; q.globalAlpha = 0.45;
      q.beginPath(); q.moveTo(x - w / 2, top ? 0 : H); q.lineTo(x + w / 2, top ? 0 : H); q.lineTo(x + w * 0.1, top ? h : H - h); q.closePath(); q.fill(); q.globalAlpha = 1; } },
  breaker(q, W, H) { const b = q.createLinearGradient(0, 0, 0, H); b.addColorStop(0, '#12062a'); b.addColorStop(0.6, '#3a0d4a'); b.addColorStop(1, '#0a0418'); q.fillStyle = b; q.fillRect(0, 0, W, H);
    q.fillStyle = '#ffb3e6'; q.globalAlpha = 0.5; q.beginPath(); q.arc(W * 0.78, H * 0.16, 26, 0, 7); q.fill(); q.globalAlpha = 1;
    for (const [base, k, col] of [[H * 0.62, 0, '#1c0d3a'], [H * 0.74, 50, '#120828']]) { let x = -10; while (x < W) { const w = 22 + R(x + k) * 34, h = 60 + R(x * 3 + k) * 170; q.fillStyle = col; q.fillRect(x, base - h, w, H); for (let wy = base - h + 8; wy < H - 10; wy += 12) for (let wx = x + 4; wx < x + w - 5; wx += 8) if (R(wx * 7 + wy) > 0.55) { q.fillStyle = R(wx + wy) > 0.5 ? 'rgba(255,216,107,.55)' : 'rgba(94,231,255,.45)'; q.fillRect(wx, wy, 3, 5); } x += w + 3; } } },
  bowling(q, W, H) { const b = q.createLinearGradient(0, 0, 0, H); b.addColorStop(0, '#2a0e1e'); b.addColorStop(0.45, '#4a1d2c'); b.addColorStop(1, '#140810'); q.fillStyle = b; q.fillRect(0, 0, W, H);
    for (let x = 0; x < W; x += 18) { q.fillStyle = x % 36 ? 'rgba(255,255,255,.03)' : 'rgba(0,0,0,.12)'; q.fillRect(x, 0, 18, H * 0.2); }
    for (let i = 0; i < 6; i++) { const x = 20 + i * 64; q.fillStyle = 'rgba(255,200,140,.14)'; q.beginPath(); q.moveTo(x - 4, 0); q.lineTo(x + 4, 0); q.lineTo(x + 30, H * 0.5); q.lineTo(x - 30, H * 0.5); q.fill(); } },
  baseball(q, W, H) { const b = q.createLinearGradient(0, 0, 0, H); b.addColorStop(0, '#2b1650'); b.addColorStop(0.3, '#d9507a'); b.addColorStop(0.5, '#ffb347'); b.addColorStop(0.62, '#1a2a3a'); b.addColorStop(1, '#0a2a1c'); q.fillStyle = b; q.fillRect(0, 0, W, H);
    q.fillStyle = '#1a1430'; q.beginPath(); q.moveTo(0, H * 0.5); q.quadraticCurveTo(W / 2, H * 0.36, W, H * 0.5); q.lineTo(W, H * 0.62); q.lineTo(0, H * 0.62); q.fill();
    for (let i = 0; i < 260; i++) { q.fillStyle = 'hsl(' + R(i) * 360 + ',60%,' + (40 + R(i + 1) * 30) + '%)'; q.fillRect(R(i + 2) * W, H * 0.44 + R(i + 5) * H * 0.15, 2, 2); }
    for (const x of [W * 0.08, W * 0.92]) { q.fillStyle = '#2b2550'; q.fillRect(x - 2, H * 0.12, 4, H * 0.4); q.fillStyle = '#fff6d0'; q.fillRect(x - 14, H * 0.1, 28, 10); } },
  serpent(q, W, H) { const b = q.createLinearGradient(0, 0, 0, H); b.addColorStop(0, '#05281c'); b.addColorStop(1, '#021208'); q.fillStyle = b; q.fillRect(0, 0, W, H);
    for (let i = 0; i < 40; i++) { const x = R(i) * W, y = R(i + 7) * H, s = 30 + R(i + 2) * 60, a = R(i + 4) * 6.28; q.save(); q.translate(x, y); q.rotate(a); q.fillStyle = 'hsla(' + (110 + R(i) * 50) + ',70%,' + (14 + R(i + 1) * 18) + '%,.8)'; q.beginPath(); q.moveTo(0, 0); q.quadraticCurveTo(s * 0.5, -s * 0.35, s, 0); q.quadraticCurveTo(s * 0.5, s * 0.35, 0, 0); q.fill(); q.restore(); } },
};
export function world(g, W, H, t, id, hue, warp = 0, still = false) {
  if (MORE.worlds[id]) return MORE.worlds[id](g, W, H, still ? 0 : t, warp);
  if (id === 'comet' || !PAINT[id] && id !== 'finale') return sky(g, W, H, t, hue, warp, still);
  if (id === 'finale') { sky(g, W, H, t, hue, warp, still); const ids = ['stacks', 'breaker', 'bowling', 'baseball', 'serpent']; g.globalAlpha = 0.35; ids.forEach((k, i) => { g.save(); g.beginPath(); g.rect((i * W) / 5, 0, W / 5 + 1, H); g.clip(); g.drawImage(layer(k, W, H, PAINT[k]), 0, 0, W, H); g.restore(); }); g.globalAlpha = 1; return; }
  g.drawImage(layer(id, W, H, PAINT[id]), 0, 0, W, H); const tt = still ? 0 : t;
  if (id === 'stacks') for (let i = 0; i < 16; i++) { const x = R(i + 40) * W, y = (R(i + 50) * H + tt * 8 * (1 + R(i))) % H; star4(g, x, H - y, 2 + Math.abs(Math.sin(tt * 2 + i)) * 2, 'rgba(220,200,255,.6)'); }
  if (id === 'breaker') { for (let i = 0; i < 3; i++) { const y = H * (0.3 + i * 0.12), x = ((tt * (30 + i * 12) + i * 140) % (W + 80)) - 40; g.fillStyle = ['#ff7ad9', '#5ee7ff', '#ffd86b'][i]; g.globalAlpha = 0.5; g.fillRect(x, y, 14, 3); g.globalAlpha = 1; } }
  if (id === 'bowling') { const k = 0.5 + 0.5 * Math.sin(tt * 2); g.save(); g.shadowColor = '#ff7ad9'; g.shadowBlur = 16 * k; g.strokeStyle = '#ff7ad9'; g.lineWidth = 3; g.beginPath(); g.moveTo(30, H * 0.06); g.lineTo(W - 30, H * 0.06); g.stroke(); g.restore(); }
  if (id === 'baseball') for (let i = 0; i < 6; i++) if (Math.sin(tt * 7 + i * 13) > 0.97) { g.fillStyle = '#fff'; g.fillRect(R(i + tt | 0) * W, H * 0.45 + R(i * 3) * H * 0.14, 3, 3); }
  if (id === 'serpent') for (let i = 0; i < 18; i++) { const x = (R(i) * W + Math.sin(tt * 0.7 + i) * 20), y = (R(i + 3) * H + Math.cos(tt * 0.5 + i) * 20); g.fillStyle = 'rgba(220,255,140,' + (0.3 + 0.5 * Math.abs(Math.sin(tt * 2 + i))) + ')'; g.beginPath(); g.arc(x, y, 1.8, 0, 7); g.fill(); }
  if (warp > 0.05) { g.fillStyle = 'rgba(255,255,255,' + (warp * 0.25) + ')'; for (let i = 0; i < 40; i++) g.fillRect(R(i) * W, ((R(i + 1) + t * 2) % 1) * H, 1.5, 20 + warp * 60); }
}

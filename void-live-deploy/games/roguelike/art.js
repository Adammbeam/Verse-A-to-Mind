// Voidspire Descent's picture: a lit stone dungeon with torches, a knight, slimes and a horned boss with health bars, pulsing red danger tiles
// where a hit is coming, sliding movement, hit flashes and damage numbers. A phone follows the knight (a window of the room at a readable size);
// a desktop shows the whole room. Drawn at the screen's own size. prefers-reduced-motion: no sliding, flicker, wobble or pulse.
export function makeArt(c, g, reduce, GW, GH) {
  let W = 300, H = 300, dpr = 1, T = 40, vc = GW, vr = GH, ox = 0, oy = 0, cam = { x: 0, y: 0 }, top = 60, bottom = 72; const floaters = [];
  const hash = (x, y, k = 0) => { const n = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return n - Math.floor(n); };
  function resize(t, b) {
    top = t; bottom = b; dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c.style.width = W + 'px'; c.style.height = H + 'px';
    const availH = H - top - bottom, fit = Math.min((W - 16) / GW, availH / GH); T = Math.floor(Math.max(30, Math.min(fit, 84))); vc = Math.min(GW, Math.floor((W - 12) / T)); vr = Math.min(GH, Math.floor(availH / T));
    ox = Math.round((W - vc * T) / 2); oy = Math.round(top + (availH - vr * T) / 2);
  }
  const follow = (px, py, snap) => { const tx = Math.max(0, Math.min(GW - vc, px + 0.5 - vc / 2)), ty = Math.max(0, Math.min(GH - vr, py + 0.5 - vr / 2)); cam.x = snap || reduce ? tx : cam.x + (tx - cam.x) * 0.2; cam.y = snap || reduce ? ty : cam.y + (ty - cam.y) * 0.2; };
  const sx = (x) => ox + (x - cam.x) * T, sy = (y) => oy + (y - cam.y) * T;
  const cellAt = (px, py) => [Math.floor((px - ox) / T + cam.x), Math.floor((py - oy) / T + cam.y)];
  const glide = (o, key, x, y) => { if (!o.sh || reduce) o.sh = { x, y }; o.sh.x += (x - o.sh.x) * 0.3; o.sh.y += (y - o.sh.y) * 0.3; };
  function hurt(o, hp, x, y) { if (o.last != null && hp < o.last) { floaters.push({ x, y, t: 0, txt: '-' + (o.last - hp), col: '#ff6b7e' }); o.flash = 1; } else if (o.last != null && hp > o.last) floaters.push({ x, y, t: 0, txt: '+' + (hp - o.last), col: '#7dffb0' }); o.last = hp; }
  function bar(x, y, w, f, col) { g.fillStyle = '#000a'; g.beginPath(); g.roundRect(x, y, w, T * 0.1, 3); g.fill(); g.fillStyle = col; g.beginPath(); g.roundRect(x, y, Math.max(2, w * f), T * 0.1, 3); g.fill(); }
  function knight(x, y, t, flash, shield) {
    const bob = reduce ? 0 : Math.sin(t * 5) * T * 0.02; g.save(); g.translate(x, y + bob);
    g.fillStyle = '#0006'; g.beginPath(); g.ellipse(0, T * 0.38, T * 0.26, T * 0.08, 0, 0, 7); g.fill();
    g.fillStyle = flash > 0 ? '#fff' : '#3d6fd8'; g.beginPath(); g.roundRect(-T * 0.2, -T * 0.08, T * 0.4, T * 0.46, T * 0.1); g.fill(); g.fillStyle = '#ffd27a'; g.fillRect(-T * 0.2, T * 0.14, T * 0.4, T * 0.05);
    g.fillStyle = '#f2c9a0'; g.beginPath(); g.arc(0, -T * 0.2, T * 0.17, 0, 7); g.fill(); g.fillStyle = flash > 0 ? '#fff' : '#aab4cc'; g.beginPath(); g.arc(0, -T * 0.24, T * 0.19, Math.PI, 0); g.fill(); g.fillStyle = '#e0243c'; g.beginPath(); g.ellipse(0, -T * 0.44, T * 0.05, T * 0.09, 0, 0, 7); g.fill();
    g.fillStyle = '#222'; g.fillRect(-T * 0.08, -T * 0.2, T * 0.04, T * 0.05); g.fillRect(T * 0.04, -T * 0.2, T * 0.04, T * 0.05);
    g.strokeStyle = '#e8eefc'; g.lineWidth = T * 0.06; g.lineCap = 'round'; g.beginPath(); g.moveTo(T * 0.26, T * 0.2); g.lineTo(T * 0.3, -T * 0.22); g.stroke(); g.strokeStyle = '#ffd27a'; g.beginPath(); g.moveTo(T * 0.2, T * 0.12); g.lineTo(T * 0.34, T * 0.12); g.stroke();
    if (shield) { g.strokeStyle = 'rgba(120,220,255,.8)'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, T * 0.46, 0, 7); g.stroke(); }
    g.restore();
  }
  function foe(e, x, y, t) {
    const boss = e.boss, elite = !boss && e.max > 12, sc = boss ? 1.25 : 1, w = reduce ? 0 : Math.sin(t * 4 + e.x) * T * 0.03, col = e.flash > 0 ? '#fff' : boss ? '#c8283c' : elite ? '#6a2fb0' : '#8e5cf0';
    g.save(); g.translate(x, y); g.scale(sc, sc); g.fillStyle = '#0006'; g.beginPath(); g.ellipse(0, T * 0.38, T * 0.3, T * 0.08, 0, 0, 7); g.fill();
    const gr = g.createRadialGradient(-T * 0.1, -T * 0.1, T * 0.05, 0, 0, T * 0.42); gr.addColorStop(0, '#ffffff55'); gr.addColorStop(0.35, col); gr.addColorStop(1, col);
    g.fillStyle = col; g.beginPath(); g.ellipse(0, T * 0.12, T * (0.34 + w / T), T * (0.28 - w / T), 0, Math.PI, 0); g.lineTo(T * 0.34, T * 0.3); g.quadraticCurveTo(0, T * 0.42, -T * 0.34, T * 0.3); g.closePath(); g.fill(); g.fillStyle = gr; g.fill();
    if (boss || elite) { g.fillStyle = boss ? '#ffd27a' : '#d9c6ff'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * T * 0.16, -T * 0.12); g.lineTo(s * T * 0.3, -T * 0.4); g.lineTo(s * T * 0.04, -T * 0.16); g.fill(); } }
    for (const s of [-1, 1]) { g.fillStyle = '#fff'; g.beginPath(); g.arc(s * T * 0.12, T * 0.04, T * 0.09, 0, 7); g.fill(); g.fillStyle = '#1a0b2e'; g.beginPath(); g.arc(s * T * 0.12 + T * 0.02, T * 0.05, T * 0.045, 0, 7); g.fill(); }
    g.strokeStyle = '#1a0b2e'; g.lineWidth = T * 0.03; g.beginPath(); g.moveTo(-T * 0.1, T * 0.2); g.lineTo(-T * 0.04, T * 0.24); g.lineTo(T * 0.02, T * 0.2); g.lineTo(T * 0.08, T * 0.24); g.lineTo(T * 0.12, T * 0.2); g.stroke();
    if (e.frost) { g.fillStyle = 'rgba(150,225,255,.5)'; g.fillRect(-T * 0.4, -T * 0.25, T * 0.8, T * 0.7); g.fillStyle = '#e6f8ff'; g.font = '700 ' + T * 0.3 + 'px system-ui'; g.textAlign = 'center'; g.fillText('❄', 0, -T * 0.22); }
    g.restore(); bar(x - T * 0.3 * sc, y - T * 0.5 * sc, T * 0.6 * sc, Math.max(0, e.hp) / e.max, e.hp / e.max > 0.5 ? '#5fe08a' : '#ff6b7e');
  }
  function draw(S, now, dt) {
    const t = now / 1000; follow(S.p.x, S.p.y, !c.dataset.cam); c.dataset.cam = '1'; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#07060f'; g.fillRect(0, 0, W, H); g.save(); g.beginPath(); g.rect(ox, oy, vc * T, vr * T); g.clip();
    const x0 = Math.max(0, Math.floor(cam.x)), x1 = Math.min(GW - 1, Math.ceil(cam.x + vc)), y0 = Math.max(0, Math.floor(cam.y)), y1 = Math.min(GH - 1, Math.ceil(cam.y + vr)), torches = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = sx(x), py = sy(y), wall = S.grid[y][x] === '#';
      if (!wall) { g.fillStyle = (x + y) % 2 ? '#26294a' : '#2c3055'; g.fillRect(px, py, T + 1, T + 1); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(px, py + T - 2, T, 2); if (hash(x, y) > 0.8) { g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 1; g.beginPath(); g.moveTo(px + T * hash(x, y, 1), py + T * 0.2); g.lineTo(px + T * hash(x, y, 2), py + T * 0.7); g.stroke(); } }
      else { const gr = g.createLinearGradient(px, py, px, py + T); gr.addColorStop(0, '#6a78b8'); gr.addColorStop(0.18, '#46538f'); gr.addColorStop(1, '#2c3668'); g.fillStyle = gr; g.fillRect(px, py, T + 1, T + 1); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(px, py + T * 0.5); g.lineTo(px + T, py + T * 0.5); g.moveTo(px + T * (y % 2 ? 0.3 : 0.7), py); g.lineTo(px + T * (y % 2 ? 0.3 : 0.7), py + T * 0.5); g.moveTo(px + T * (y % 2 ? 0.7 : 0.3), py + T * 0.5); g.lineTo(px + T * (y % 2 ? 0.7 : 0.3), py + T); g.stroke(); if (y === 0 && x % 4 === 2) torches.push([px + T / 2, py + T * 0.55]); }
    }
    for (const e of S.enemies) if (e.hp > 0 && e.intent) { const k = reduce ? 0.7 : 0.55 + 0.35 * Math.sin(t * 6), px = sx(e.intent[0]), py = sy(e.intent[1]); g.fillStyle = 'rgba(255,70,90,' + 0.28 * k + ')'; g.fillRect(px, py, T, T); g.strokeStyle = 'rgba(255,90,110,' + k + ')'; g.lineWidth = 3; g.setLineDash([T * 0.18, T * 0.12]); g.strokeRect(px + 3, py + 3, T - 6, T - 6); g.setLineDash([]); }
    const list = [...S.enemies.filter((e) => e.hp > 0).map((e) => ({ y: e.y, e })), { y: S.p.y, p: 1 }].sort((a, b) => a.y - b.y);
    for (const it of list) if (it.p) { glide(S.p, 'p', S.p.x, S.p.y); hurt(S.p, S.p.hp, S.p.x, S.p.y); knight(sx(S.p.sh.x + 0.5), sy(S.p.sh.y + 0.5), t, S.p.flash, S.p.shield); S.p.flash = Math.max(0, (S.p.flash || 0) - dt * 5); }
      else { const e = it.e; glide(e, 'e', e.x, e.y); hurt(e, e.hp, e.x, e.y); foe(e, sx(e.sh.x + 0.5), sy(e.sh.y + 0.5), t); e.flash = Math.max(0, (e.flash || 0) - dt * 5); }
    g.globalCompositeOperation = 'lighter'; for (const [tx, ty] of torches) { const f = reduce ? 1 : 0.8 + 0.2 * Math.sin(t * 9 + tx); const gr = g.createRadialGradient(tx, ty, 0, tx, ty, T * 2.2); gr.addColorStop(0, 'rgba(255,170,70,' + 0.33 * f + ')'); gr.addColorStop(1, 'rgba(255,170,70,0)'); g.fillStyle = gr; g.fillRect(tx - T * 2.3, ty - T * 2.3, T * 4.6, T * 4.6); } g.globalCompositeOperation = 'source-over';
    for (const [tx, ty] of torches) { g.fillStyle = '#ffd27a'; g.beginPath(); g.ellipse(tx, ty - T * 0.1, T * 0.06, T * 0.12 * (reduce ? 1 : 0.85 + 0.15 * Math.sin(t * 11)), 0, 0, 7); g.fill(); g.fillStyle = '#5a3a1c'; g.fillRect(tx - T * 0.03, ty, T * 0.06, T * 0.2); }
    for (let i = floaters.length - 1; i >= 0; i--) { const f = floaters[i]; f.t += dt; if (f.t > 0.9 || reduce && f.t > 0.9) { floaters.splice(i, 1); continue; } g.globalAlpha = 1 - f.t / 0.9; g.fillStyle = f.col; g.font = '800 ' + T * 0.42 + 'px system-ui'; g.textAlign = 'center'; g.fillText(f.txt, sx(f.x + 0.5), sy(f.y) - (reduce ? 0 : f.t * T * 0.8)); g.globalAlpha = 1; }
    g.restore();
    const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.55)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
    if (S.phase === 'dead') { g.fillStyle = 'rgba(120,0,20,.35)'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.font = '800 34px system-ui'; g.textAlign = 'center'; g.fillText('Fallen at depth ' + S.depth, W / 2, H / 2); }
  }
  return { resize, draw, cellAt };
}

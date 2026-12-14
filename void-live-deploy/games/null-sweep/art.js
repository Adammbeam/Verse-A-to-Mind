// Null Sweep's picture: raised glossy slate tiles on a framed board, sunken cells with bright numbers, red pennant flags, spiked mines
// that all show (and the blown one flashes) when a run is lost, and a small grow-in when a cell opens. Drawn at the screen's own size.
// prefers-reduced-motion: no grow-in, no flash.
const NUM = ['', '#5ab0ff', '#5fe08a', '#ff7a7a', '#b58cff', '#ffb454', '#4fe0d0', '#ffffff', '#b0b0c0'];
export function makeArt(c, g, reduce) {
  let W = 300, H = 300, dpr = 1, GW = 12, GH = 8, T = 40, ox = 0, oy = 0;
  function resize(gw, gh, top, bottom) {
    GW = gw; GH = gh; dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c.style.width = W + 'px'; c.style.height = H + 'px';
    T = Math.floor(Math.min((W - 28) / GW, (H - top - bottom - 12) / GH, 140)); ox = Math.round((W - GW * T) / 2); oy = Math.round(top + (H - top - bottom - GH * T) / 2);
  }
  const cellAt = (px, py) => { const x = Math.floor((px - ox) / T), y = Math.floor((py - oy) / T); return [x, y]; };
  function mine(cx, cy, r, boom) {
    g.save(); g.translate(cx, cy); g.strokeStyle = '#222'; g.lineWidth = r * 0.22; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.beginPath(); g.moveTo(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6); g.lineTo(Math.cos(a) * r * 1.1, Math.sin(a) * r * 1.1); g.stroke(); }
    const gr = g.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r * 0.85); gr.addColorStop(0, boom ? '#ff9a7a' : '#8a93b5'); gr.addColorStop(1, boom ? '#a01818' : '#151a2c'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r * 0.75, 0, 7); g.fill();
    g.fillStyle = '#fff9'; g.beginPath(); g.arc(-r * 0.28, -r * 0.28, r * 0.16, 0, 7); g.fill(); g.restore();
  }
  function flag(cx, cy, s) {
    g.save(); g.translate(cx, cy); g.strokeStyle = '#d8d8e8'; g.lineWidth = s * 0.09; g.lineCap = 'round'; g.beginPath(); g.moveTo(-s * 0.05, s * 0.34); g.lineTo(-s * 0.05, -s * 0.34); g.stroke();
    g.fillStyle = '#ff4a5e'; g.beginPath(); g.moveTo(-s * 0.05, -s * 0.34); g.lineTo(s * 0.34, -s * 0.16); g.lineTo(-s * 0.05, 0.02 * s); g.closePath(); g.fill();
    g.fillStyle = '#3a4468'; g.beginPath(); g.ellipse(-s * 0.05, s * 0.36, s * 0.26, s * 0.08, 0, 0, 7); g.fill(); g.restore();
  }
  function draw(S, now) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = g.createRadialGradient(W / 2, H * 0.4, 20, W / 2, H / 2, Math.max(W, H) * 0.8); bg.addColorStop(0, '#1b2750'); bg.addColorStop(1, '#090c1c'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.save(); g.shadowColor = '#000a'; g.shadowBlur = 22; g.shadowOffsetY = 8; g.fillStyle = '#141a38'; g.beginPath(); g.roundRect(ox - 8, oy - 8, GW * T + 16, GH * T + 16, 14); g.fill(); g.restore();
    g.strokeStyle = '#3a4a8a'; g.lineWidth = 2; g.beginPath(); g.roundRect(ox - 8, oy - 8, GW * T + 16, GH * T + 16, 14); g.stroke();
    const pad = Math.max(1, T * 0.04);
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      const v = S.grid[y][x], px = ox + x * T, py = oy + y * T, cx = px + T / 2, cy = py + T / 2;
      if (v.open) {
        let k = 1; if (!reduce && v.at) k = Math.min(1, (now - v.at) / 140); const s = T - pad * 2, e = 0.75 + 0.25 * (1 - Math.pow(1 - k, 3));
        g.fillStyle = v.mine ? '#6a1620' : '#0d1228'; g.beginPath(); g.roundRect(cx - s * e / 2, cy - s * e / 2, s * e, s * e, T * 0.14); g.fill();
        g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 2; g.beginPath(); g.roundRect(cx - s * e / 2 + 1, cy - s * e / 2 + 1, s * e - 2, s * e - 2, T * 0.14); g.stroke();
        if (v.mine) mine(cx, cy, T * 0.34, true);
        else if (v.n) { g.fillStyle = NUM[v.n]; g.font = '800 ' + T * 0.58 * e + 'px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = NUM[v.n]; g.shadowBlur = T * 0.18; g.fillText(String(v.n), cx, cy + T * 0.04); g.shadowColor = 'transparent'; }
      } else {
        const s = T - pad * 2, x0 = px + pad, y0 = py + pad, gr = g.createLinearGradient(x0, y0, x0, y0 + s); gr.addColorStop(0, '#4a5c9c'); gr.addColorStop(1, '#27346a');
        g.save(); g.shadowColor = '#0008'; g.shadowBlur = T * 0.08; g.shadowOffsetY = T * 0.04; g.fillStyle = gr; g.beginPath(); g.roundRect(x0, y0, s, s, T * 0.14); g.fill(); g.restore();
        g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.roundRect(x0 + 2, y0 + 2, s - 4, s * 0.42, [T * 0.12, T * 0.12, 4, 4]); g.fill();
        if (v.flag) flag(cx, cy, T * (S.over && !v.mine && S.lost ? 0.6 : 0.8));
        else if (S.lost && v.mine) mine(cx, cy, T * 0.32, false);
        if (S.lost && v.flag && !v.mine) { g.strokeStyle = '#ff4a5e'; g.lineWidth = 3; g.beginPath(); g.moveTo(px + T * 0.2, py + T * 0.2); g.lineTo(px + T * 0.8, py + T * 0.8); g.moveTo(px + T * 0.8, py + T * 0.2); g.lineTo(px + T * 0.2, py + T * 0.8); g.stroke(); }
      }
    }
    if (S.lost && S.boom && !reduce) { const k = (now - S.boom.at) / 500; if (k < 1) { const [bx, by] = [ox + S.boom.x * T + T / 2, oy + S.boom.y * T + T / 2]; g.globalAlpha = 1 - k; g.fillStyle = '#ffd27a'; g.beginPath(); g.arc(bx, by, T * (0.4 + k * 1.6), 0, 7); g.fill(); g.globalAlpha = 1; } }
  }
  return { resize, draw, cellAt };
}

// Layouts for the third set of Patience modes: Clock, Accordion, Calculation, Aces Up, Gaps and Monte Carlo.
const COLS3 = { gaps: 13, montecarlo: 5, acesup: 4, calculation: 6, clock: 7, accordion: 8 };
export function layout3(v, mode, W, H) {
  v.W = W; v.H = H; const cols = mode === 'accordion' && W > H ? 13 : (COLS3[mode] || 7);
  v.gap = Math.max(2, Math.round(W * 0.01)); v.cw = Math.floor((W - v.gap * (cols + 1)) / cols);
  if (mode === 'clock') v.cw = Math.floor(Math.min(W, H) / 7.6);
  if (mode === 'montecarlo') v.cw = Math.min(v.cw, Math.floor(H / 7.6));
  if (mode === 'acesup' || mode === 'calculation') v.cw = Math.min(v.cw, Math.floor(W / 5.2), Math.floor(H / 6));
  v.ch = Math.round(v.cw * 1.4); if (H > W * 1.25 && mode !== 'clock' && mode !== 'gaps') v.ch = Math.min(Math.round(v.cw * 1.7), Math.floor(H / 4));
  v.cols = cols; v.x0 = Math.round((W - (v.cw * cols + v.gap * (cols - 1))) / 2); v.yTop = v.gap + 4; v.yTab = v.yTop + v.ch + v.gap + 6;
}
const colX = (v, i) => v.x0 + i * (v.cw + v.gap);
export function places3(v, s) {
  const out = [], m = s.mode, { cw, ch, gap } = v;
  if (m === 'clock') { const cx = v.W / 2, cy = v.H * 0.47, R = Math.min(v.W / 2 - cw * 0.6, v.H * 0.47 - ch * 0.6, cw * 2.9);
    for (let p = 0; p < 12; p++) { const a = (p - 2) * Math.PI / 6; const col = s.tab[p]; out.push({ pile: 't' + p, i: col.length - 1, x: cx + Math.cos(a) * R - cw / 2, y: cy + Math.sin(a) * R - ch / 2, card: col.length ? col[col.length - 1].c : null, up: col.length ? col[col.length - 1].up : false, n: col.length, clock: true }); }
    const mid = s.tab[12]; out.push({ pile: 't12', i: mid.length - 1, x: cx - cw / 2, y: cy - ch / 2, card: mid.length ? mid[mid.length - 1].c : null, up: mid.length ? mid[mid.length - 1].up : false, n: mid.length, clock: true }); return out; }
  if (m === 'accordion') { const per = v.W > v.H ? 13 : 8, step = (v.W - 2 * gap - cw) / (per - 1);
    const rows = Math.ceil(s.tab.length / per), rh = Math.min(ch + gap * 2, (v.H - v.yTop - ch - 8) / Math.max(1, rows)); const y0 = v.yTop + 4;
    for (let k = 0; k < s.tab.length; k++) { const r = Math.floor(k / per), c = k % per; const pile = s.tab[k]; out.push({ pile: 't' + k, i: pile.length - 1, x: gap + c * step + (c ? 0 : 0), y: y0 + r * rh, card: pile[pile.length - 1].c, up: true, n: pile.length }); } return out; }
  if (m === 'gaps') { const sx = cw + Math.max(1, Math.round(gap * 0.5)), sy = ch + Math.max(2, gap); const x0 = Math.round((v.W - (sx * 12 + cw)) / 2); const y0 = v.yTop + 4;
    for (let i = 0; i < 52; i++) out.push({ pile: 'p' + i, i: 0, x: x0 + (i % 13) * sx, y: y0 + Math.floor(i / 13) * sy, card: s.pyr[i], up: true, gapCell: s.pyr[i] === null });
    out.push({ pile: 'stock', i: 0, x: v.W / 2 - cw / 2, y: Math.min(y0 + 4 * sy + gap, v.H - ch - 4), n: 2 - s.redeals }); return out; }
  if (m === 'montecarlo') { const sx = cw + gap, sy = ch + gap, x0 = Math.round((v.W - (sx * 4 + cw)) / 2), y0 = v.yTop + 4;
    for (let i = 0; i < 25; i++) if (s.pyr[i] !== null) out.push({ pile: 'p' + i, i: 0, x: x0 + (i % 5) * sx, y: y0 + Math.floor(i / 5) * sy, card: s.pyr[i], up: true });
    out.push({ pile: 'deck', i: 0, x: x0 + 2 * sx, y: Math.min(y0 + 5 * sy + gap, v.H - ch - 4), card: null, n: s.stock.length, deck: true }); return out; }
  if (m === 'acesup') { out.push({ pile: 'stock', i: 0, x: colX(v, 0), y: v.yTop });
    const wx = colX(v, 3); if (s.waste.length) out.push({ pile: 'discards', i: 0, x: wx, y: v.yTop, card: s.waste[s.waste.length - 1], up: true, n: s.waste.length }); else out.push({ pile: 'discards', i: 0, x: wx, y: v.yTop });
    for (let c = 0; c < 4; c++) { const col = s.tab[c], x = colX(v, c); if (!col.length) out.push({ pile: 't' + c, i: -1, x, y: v.yTab }); let y = v.yTab; const step = Math.min(ch * 0.3, (v.H - v.yTab - ch - 6) / Math.max(1, col.length - 1)); for (let i = 0; i < col.length; i++) { out.push({ pile: 't' + c, i, x, y, card: col[i].c, up: true }); y += step; } } return out; }
  if (m === 'calculation') { out.push({ pile: 'stock', i: 0, x: colX(v, 0), y: v.yTop }); const wn = s.waste.length; out.push({ pile: 'waste', i: wn - 1, x: colX(v, 1), y: v.yTop, card: wn ? s.waste[wn - 1] : null, up: true });
    for (let f = 0; f < 4; f++) { const p = s.found[f]; out.push({ pile: 'f' + f, i: p.length - 1, x: colX(v, 2 + f), y: v.yTop, card: p.length ? p[p.length - 1] : null, up: true, label: '+' + (f + 1) }); }
    for (let c = 0; c < 4; c++) { const col = s.tab[c], x = colX(v, 1 + c); if (!col.length) out.push({ pile: 't' + c, i: -1, x, y: v.yTab }); let y = v.yTab; const step = Math.min(ch * 0.3, (v.H - v.yTab - ch - 6) / Math.max(1, col.length - 1)); for (let i = 0; i < col.length; i++) { out.push({ pile: 't' + c, i, x, y, card: col[i].c, up: true }); y += step; } } return out; }
  return out;
}
export function paint3(v, g, s, d, hintM, hintUntil, t = 0) {
  const P = places3(v, s), { cw, ch } = v, m = s.mode;
  for (const p of P) {
    if (p.pile === 'stock') { if (m === 'gaps') { d.slot(p.x, p.y, '↻'); } else if (s.stock.length) d.cardBack(p.x, p.y); else d.slot(p.x, p.y, ''); if (p.pile === 'stock' && m !== 'gaps' && s.stock.length > 1) { g.fillStyle = '#fff'; g.font = '700 11px system-ui'; g.textAlign = 'right'; g.fillText(String(s.stock.length), p.x + cw - 4, p.y + ch - 6); } continue; }
    if (p.deck) { if (s.stock.length) d.cardBack(p.x, p.y); else d.slot(p.x, p.y, ''); g.fillStyle = '#fff'; g.font = '700 11px system-ui'; g.textAlign = 'right'; g.fillText(String(s.stock.length), p.x + cw - 4, p.y + ch - 6); continue; }
    if (p.gapCell) { d.slot(p.x, p.y, ''); continue; }
    if (p.card === null || p.card === undefined) { d.slot(p.x, p.y, p.label || (p.pile[0] === 'f' ? 'A' : '')); continue; }
    if (!p.up) d.cardBack(p.x, p.y); else d.cardFace(p.x, p.y, p.card);
    if (p.n > 1 && (m === 'accordion' || m === 'clock')) { g.fillStyle = '#1b2a1e'; g.beginPath(); g.arc(p.x + cw - 7, p.y + ch - 8, 7, 0, 6.283); g.fill(); g.fillStyle = '#ffe9a8'; g.font = '700 9px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(p.n), p.x + cw - 7, p.y + ch - 8); }
  }
  const heldPile = m === 'clock' ? (s.clockFrom === null ? null : 't' + s.clockFrom) : s.held === null || s.held === undefined ? null : typeof s.held === 'number' ? (m === 'gaps' || m === 'montecarlo' ? 'p' + s.held : 't' + s.held) : s.held;
  if (heldPile) for (const p of P) if (p.pile === heldPile && (p.pile !== 'waste' || true)) d.glow(p.x, p.y, '#ffe08a');
  if (hintM && t < hintUntil) for (const p of P) { if (p.pile === hintM.from) d.glow(p.x, p.y, '#7dffb0'); if (hintM.to && hintM.to !== hintM.from && p.pile === hintM.to) d.glow(p.x, p.y, '#7dffb0'); }
}

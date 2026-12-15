// Patience modes: layout, pile positions and taps for FreeCell, Spider, Pyramid, TriPeaks, Golf, Yukon and Canfield. Klondike stays in app.js.
import * as M from '/lib/patience/modes.js';
import * as M3 from '/lib/patience/modes3.js';
import { layout3, places3, paint3 } from './modes3-ui.js';
export { M };
const triRow = (i) => (i < 3 ? 0 : i < 9 ? 1 : i < 18 ? 2 : 3);
const triK = (i) => (i < 3 ? i : i < 9 ? i - 3 : i < 18 ? i - 9 : i - 18);
const COLS = { eightoff: 8, simplesimon: 10, beleaguered: 10, labellelucie: 9, russian: 7, fortythieves: 10, bakersdozen: 7, scorpion: 7, spiderette: 7, bakersgame: 8 };
export function createModes(env) {
  // env: {cv, get, set, draw: {table, cardBack, cardFace, slot, glow}, panel, store, buttons}
  const { cv, panel, store } = env;
  const v = { W: 300, H: 400, cw: 40, ch: 56, gap: 6 };
  const MODE_KEY = 'a2m.patience.mode', SAVE_M = (m) => 'a2m.patience.save.' + m + '.v1', BEST_M = (m) => 'a2m.patience.best.' + m + '.v1', WINS_M = (m) => 'a2m.patience.wins.' + m + '.v1';
  let mode = 'klondike', spiderSuits = 1, sel = null, pyrSel = null, lastTap = { t: 0, key: '' };
  const s_ = () => env.get().s;
  const isMode = () => mode !== 'klondike';
  function layout(W, H) {
    if (M3.isMode3(mode)) { layout3(v, mode, W, H); env.get().size(v.cw, v.ch); return; }
    v.W = W; v.H = H; const cols = COLS[mode] || (mode === 'spider' ? 10 : mode === 'freecell' ? 8 : 7);
    v.gap = Math.max(3, Math.round(W * 0.012)); v.cw = Math.floor((W - v.gap * (cols + 1)) / cols); if (mode === 'tripeaks' || mode === 'pyramid') v.cw = Math.min(v.cw, Math.floor((W - 2 * v.gap) / (mode === 'tripeaks' ? 7.4 : 7.2))); v.ch = Math.round(v.cw * 1.4); const tall = H > W * 1.25; if (tall && mode !== 'pyramid' && mode !== 'tripeaks') v.ch = Math.min(Math.round(v.cw * 1.95), Math.floor(H / 3.6));
    const rows = mode === 'pyramid' || mode === 'tripeaks' ? 6.4 : 3.4; if (v.ch * rows > H) { v.ch = Math.floor(H / rows); v.cw = Math.round(v.ch / 1.4); }
    v.cols = cols; v.x0 = Math.round((W - (v.cw * cols + v.gap * (cols - 1))) / 2); v.yTop = v.gap + 4; v.yTab = v.yTop + v.ch + v.gap + 6;
    if (mode === 'canfield') { v.x0 += Math.round((v.cw + v.gap) * 1.5); }
    env.get().size(v.cw, v.ch);
  }
  const colX = (i) => v.x0 + i * (v.cw + v.gap);
  function stackStep(col) { const room = v.H - v.yTab - v.ch - 6; let down = v.ch * 0.16, face = mode === 'freecell' || mode === 'spider' ? v.ch * 0.25 : v.ch * 0.3; if (v.H > v.W * 1.25) { face = Math.max(face, v.ch * 0.72); down = v.ch * 0.4; } const ups = col.slice(0, -1).filter((x) => x.up).length, downs = col.length - 1 - ups;
    if (ups * face + downs * down > room && downs) down = Math.max(v.ch * 0.07, (room - ups * face) / downs); if (ups * face + downs * down > room && ups) face = Math.max(v.ch * 0.21, (room - downs * down) / ups); if (ups * face + downs * down > room) { const k = room / (ups * face + downs * down); face *= k; down *= k; } return { face, down }; }
  function pyrPos(s, i) { const sx = v.cw + v.gap * 0.6, sy = v.ch * 0.4;
    if (s.mode === 'pyramid') { const row = M.rowOf(i), k = i - row * (row + 1) / 2; return { x: v.W / 2 + (k - row / 2) * sx - v.cw / 2, y: v.yTop + row * sy }; }
    const row = triRow(i), k = triK(i), u = row === 3 ? k : row === 2 ? k + 0.5 : row === 1 ? Math.floor(k / 2) * 3 + 1 + (k % 2) : k * 3 + 1.5; return { x: v.x0 + u * sx * 0.68, y: v.yTop + row * v.ch * 0.55 };
  }
  function places(s) {
    if (M3.isMode3(s.mode)) return places3(v, s);
    const out = [], m = s.mode, { cw, ch, gap, yTop } = v;
    if (m === 'pyramid' || m === 'tripeaks') {
      for (let i = 0; i < 28; i++) if (s.pyr[i] !== null) { const p = pyrPos(s, i); out.push({ pile: 'p' + i, i: 0, x: p.x, y: p.y, card: s.pyr[i], up: true, free: M.pyrFree(s, i) }); }
      const yb = Math.min(v.yTop + 4 * sy_tri(s) + ch * 0.25, v.H - ch - 4); out.push({ pile: 'stock', i: 0, x: colX(0), y: yb });
      const wn = s.waste.length, show = Math.min(m === 'pyramid' ? 1 : 1, wn); for (let k = 0; k < show; k++) out.push({ pile: 'waste', i: wn - show + k, x: colX(1) + k * cw * 0.3, y: yb, card: s.waste[wn - show + k], up: true });
      if (!show) out.push({ pile: 'waste', i: -1, x: colX(1), y: yb });
      return out;
    }
    if (m === 'golf') { out.push({ pile: 'stock', i: 0, x: colX(2), y: yTop }); const wn = s.waste.length, f0 = Math.max(0, wn - 3); for (let k = f0; k < wn; k++) out.push({ pile: 'waste', i: k, x: colX(3) + (k - f0) * cw * 0.3, y: yTop, card: s.waste[k], up: true }); }
    else if (m === 'freecell') { for (let c = 0; c < 4; c++) out.push({ pile: 'c' + c, i: 0, x: colX(c), y: yTop, card: s.cells[c], up: true }); for (let f = 0; f < 4; f++) out.push({ pile: 'f' + f, i: s.found[f].length - 1, x: colX(4 + f), y: yTop, card: s.found[f].length ? s.found[f][s.found[f].length - 1] : null, up: true }); }
    else if (m === 'eightoff') { for (let c = 0; c < 4; c++) out.push({ pile: 'c' + c, i: 0, x: colX(c), y: yTop, card: s.cells[c], up: true }); for (let c = 0; c < 4; c++) out.push({ pile: 'c' + (c + 4), i: 0, x: colX(c), y: v.H - ch - gap - 4, card: s.cells[c + 4], up: true }); for (let f = 0; f < 4; f++) out.push({ pile: 'f' + f, i: s.found[f].length - 1, x: colX(4 + f), y: yTop, card: s.found[f].length ? s.found[f][s.found[f].length - 1] : null, up: true }); }
    else if (m === 'simplesimon') { for (let f = 0; f < 4; f++) out.push({ pile: 'done' + f, i: 0, x: colX(3 + f * 1.5), y: yTop, card: f < s.found.length ? s.found[f][0] : null, up: true }); }
    else if (m === 'beleaguered') { for (let f = 0; f < 4; f++) out.push({ pile: 'f' + f, i: s.found[f].length - 1, x: colX(3 + f), y: yTop, card: s.found[f].length ? s.found[f][s.found[f].length - 1] : null, up: true }); }
    else if (m === 'labellelucie') { for (let f = 0; f < 4; f++) out.push({ pile: 'f' + f, i: s.found[f].length - 1, x: colX(2 + f * 1.4), y: yTop, card: s.found[f].length ? s.found[f][s.found[f].length - 1] : null, up: true }); out.push({ pile: 'stock', i: 0, x: colX(8), y: yTop, n: 2 - s.redeals, redeal: true }); }
    else if (m === 'scorpion' || m === 'spiderette') { out.push({ pile: 'stock', i: 0, x: colX(0), y: yTop }); for (let f = 0; f < 4; f++) out.push({ pile: 'done' + f, i: 0, x: colX(3 + f), y: yTop, card: f < s.found.length ? s.found[f][0] : null, up: true }); }
    else if (m === 'fortythieves') { out.push({ pile: 'stock', i: 0, x: colX(0), y: yTop }); const wn = s.waste.length; out.push({ pile: 'waste', i: wn - 1, x: colX(1), y: yTop, card: wn ? s.waste[wn - 1] : null, up: true }); for (let f = 0; f < 8; f++) out.push({ pile: 'f' + f, i: s.found[f].length - 1, x: colX(2 + f), y: yTop, card: s.found[f].length ? s.found[f][s.found[f].length - 1] : null, up: true }); }
    else if (m === 'bakersdozen') { for (let f = 0; f < 4; f++) out.push({ pile: 'f' + f, i: s.found[f].length - 1, x: colX(3 + f), y: yTop, card: s.found[f].length ? s.found[f][s.found[f].length - 1] : null, up: true }); }
    else if (m === 'bakersgame') { for (let c = 0; c < 4; c++) out.push({ pile: 'c' + c, i: 0, x: colX(c), y: yTop, card: s.cells[c], up: true }); for (let f = 0; f < 4; f++) out.push({ pile: 'f' + f, i: s.found[f].length - 1, x: colX(4 + f), y: yTop, card: s.found[f].length ? s.found[f][s.found[f].length - 1] : null, up: true }); }
    else if (m === 'spider') { out.push({ pile: 'stock', i: 0, x: colX(0), y: yTop }); for (let f = 0; f < 8; f++) out.push({ pile: 'done' + f, i: 0, x: colX(2) + f * (cw + gap), y: yTop, card: f < s.found.length ? s.found[f][0] : null, up: true }); }
    else if (m === 'canfield') { const left = colX(0) - (cw + gap) * 1.5; out.push({ pile: 'stock', i: 0, x: left, y: yTop }); const wn = s.waste.length, show = Math.min(3, wn), f0 = wn - show; for (let k = 0; k < show; k++) out.push({ pile: 'waste', i: f0 + k, x: left + cw + gap + k * cw * 0.12, y: yTop, card: s.waste[f0 + k], up: true }); if (!show) out.push({ pile: 'waste', i: -1, x: left + cw + gap, y: yTop });
      out.push({ pile: 'reserve', i: s.reserve.length - 1, x: left, y: v.yTab, card: s.reserve.length ? s.reserve[s.reserve.length - 1].c : null, up: true });
      for (let f = 0; f < 4; f++) out.push({ pile: 'f' + f, i: s.found[f].length - 1, x: colX(f), y: yTop, card: s.found[f].length ? s.found[f][s.found[f].length - 1] : null, up: true }); }
    else for (let f = 0; f < 4; f++) out.push({ pile: 'f' + f, i: s.found[f].length - 1, x: colX(3 + f), y: yTop, card: s.found[f].length ? s.found[f][s.found[f].length - 1] : null, up: true });
    if (m === 'beleaguered') { for (let c = 0; c < 8; c++) { const col = s.tab[c], x = colX(c < 4 ? c : c + 2); let y = v.yTab; if (!col.length) out.push({ pile: 't' + c, i: -1, x, y }); for (let i = 0; i < col.length; i++) { out.push({ pile: 't' + c, i, x, y, card: col[i].c, up: true }); y += ch * 0.42; } } return out; }
    if (m === 'labellelucie') { const per = 9, h2 = ch + 2 * cw * 0.42 + gap * 2; for (let c = 0; c < s.tab.length; c++) { const col = s.tab[c], x = colX(c % per), y0 = v.yTab + Math.floor(c / per) * h2; if (!col.length) out.push({ pile: 't' + c, i: -1, x, y: y0 }); for (let i = 0; i < col.length; i++) { out.push({ pile: 't' + c, i, x: x + i * cw * 0.0, y: y0 + i * ch * 0.42, card: col[i].c, up: true }); } } return out; }
    if (m === 'bakersdozen') { const h2 = v.ch + 3 * v.ch * 0.4 + v.gap * 2; for (let c = 0; c < 13; c++) { const col = s.tab[c], x = colX(c < 7 ? c : c - 6.5), y0 = c < 7 ? v.yTab : v.yTab + h2; let y = y0; for (let i = 0; i < col.length; i++) { out.push({ pile: 't' + c, i, x, y, card: col[i].c, up: true }); y += v.ch * 0.4; } } return out; }
    for (let c = 0; c < s.tab.length; c++) { const col = s.tab[c], x = colX(c); let y = v.yTab; if (!col.length) out.push({ pile: 't' + c, i: -1, x, y }); const st = stackStep(col);
      for (let i = 0; i < col.length; i++) { out.push({ pile: 't' + c, i, x, y, card: col[i].c, up: col[i].up }); y += col[i].up ? st.face : st.down; } }
    return out;
  }
  const sy_tri = (s) => (s.mode === 'pyramid' ? v.ch * 0.4 : v.ch * 0.55) * (s.mode === 'pyramid' ? 6.2 : 4.2);
  function hitAt(s, x, y) { const P = places(s); let best = null; for (const p of P) if (x >= p.x && x <= p.x + v.cw && y >= p.y && y <= p.y + v.ch) { if (p.pile[0] === 'p' && best && best.free && !p.free) continue; best = p; } return best; }
  function paint(g, s, t, hintM, hintUntil) {
    if (M3.isMode3(s.mode)) { paint3(v, g, s, env.draw, hintM, hintUntil, t); return; }
    const d = env.draw, P = places(s), { cw, ch } = v;
    for (const p of P) {
      if (p.pile === 'stock') { if (s.stock.length) d.cardBack(p.x, p.y); else d.slot(p.x, p.y, s.mode === 'canfield' && s.waste.length ? '↻' : ''); continue; }
      if (p.pile[0] === 'd' && p.card === null) { d.slot(p.x, p.y, ''); continue; }
      if (p.card === null || p.card === undefined) { d.slot(p.x, p.y, p.pile[0] === 'f' ? (s.mode === 'canfield' ? String(['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][s.base]) : 'A') : ''); continue; }
      const covered = p.pile[0] === 'p' && !p.free;
      g.save(); if (covered) g.globalAlpha = 0.92; if (!p.up) d.cardBack(p.x, p.y); else d.cardFace(p.x, p.y, p.card); g.restore();
      if (covered) { g.save(); g.fillStyle = '#0a241866'; g.fillRect(p.x, p.y + ch * 0.2, cw, ch * 0.8); g.restore(); }
    }
    const selKey = sel ? sel.from + ':' + sel.i : pyrSel;
    if (selKey) for (const p of P) if ((sel && p.pile === sel.from && p.i >= sel.i && p.up) || (pyrSel && p.pile === pyrSel) || (pyrSel && pyrSel === 'waste' && p.pile === 'waste' && p.i === s.waste.length - 1)) d.glow(p.x, p.y, '#ffe08a');
    if (hintM && t < hintUntil) for (const p of P) { if (p.pile === hintM.from && (hintM.from === 'stock' || p.i === hintM.i || p.pile[0] === 'p' || p.pile === 'reserve')) d.glow(p.x, p.y, '#7dffb0'); if (hintM.to && hintM.to !== hintM.from && p.pile === hintM.to) d.glow(p.x, p.y, '#7dffb0'); }
  }
  function saveGame() { const s = s_(); if (s && isMode()) store.set(SAVE_M(mode), M.save(s)); }
  function hud() { const s = s_(); if (!s || !isMode()) return; const $ = env.$; $('score').textContent = 'Score ' + s.score; const b = +store.get(BEST_M(mode)) || 0; $('best').textContent = 'Best ' + (b || '-'); $('sub').textContent = M.MODES[mode].name + (mode === 'spider' ? ' · ' + spiderSuits + (spiderSuits === 1 ? ' suit' : ' suits') : '') + (env.get().daily ? ' · daily' : '');
    $('draw').hidden = mode !== 'spider'; if (COLS[mode]) $('draw').hidden = true; $('draw').textContent = 'Suits: ' + spiderSuits; }
  function events() { const s = s_(); env.baseEvents(); if (s.phase === 'play' && M.lost(s)) { env.$('msg').textContent = 'No moves left. Undo, or deal again.'; } saveGame(); hud(); }
  function win() { const s = s_(), b = +store.get(BEST_M(mode)) || 0, bonus = Math.max(0, 700 - Math.floor(s.time) * 2), total = s.score + bonus, isBest = total > b; if (isBest) store.set(BEST_M(mode), total); const w = (+store.get(WINS_M(mode)) || 0) + 1; store.set(WINS_M(mode), w);
    panel(M.MODES[mode].name + (isBest ? ': you won! New best ' + total : ': you won! Score ' + total), s.moves + ' moves. Wins in this game so far: ' + w + '.', [['Deal again', () => newDeal()], ['Choose a game', picker]]); }
  function newDeal(seed) { const daily = env.get().daily; s_seed: { const sd = seed ?? (daily ? M.seedOfDay ? 0 : (hashStr(mode + '|' + dayKey()) >>> 0) : (Math.random() * 4294967296) >>> 0); env.get().setState(M.deal(mode, sd, spiderSuits)); }
    sel = null; pyrSel = null; env.get().reset(); env.get().layout(); saveGame(); hud(); env.panel0(); }
  const dayKey = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  const hashStr = (t) => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return h; };
  function setMode(m, start) { if (isMode()) saveGame(); else env.get().saveKlondike(); mode = M.MODES[m] ? m : 'klondike'; store.set(MODE_KEY, mode); sel = null; pyrSel = null;
    if (!isMode()) { env.$('draw').hidden = false; env.$('draw').textContent = 'Draw ' + env.get().draw; if (start) env.get().klondikeIntro(); return; }
    const raw = start ? null : store.get(SAVE_M(mode)); let resumed = false;
    if (raw) { try { const st = M.deal(mode, 1, spiderSuits); M.load(st, raw); if (st.mode === mode) { env.get().setState(st); resumed = st.phase === 'play'; } } catch (e) { console.debug('patience mode resume', e && e.message); } }
    if (!resumed) { env.get().setState(M.deal(mode, (Math.random() * 4294967296) >>> 0, spiderSuits)); }
    env.get().reset(true); env.get().layout(); hud();
    if (resumed) env.panel0(); else panel('Patience · ' + M.MODES[mode].name, M.MODES[mode].help, [['Deal', () => { env.get().setState(s_()); env.panel0(); }], ['Choose a game', picker]]);
    if (!resumed) env.get().started(false); }
  function picker() { const btns = Object.keys(M.MODES).map((m) => [M.MODES[m].name, () => setMode(m, true)]); panel('Choose a game', (Object.keys(M.MODES).length + 1) + ' kinds of solitaire on the same table. Each keeps its own saved game and best score.', btns); }
  // taps
  function tap(p) { const s = s_(), m = s.mode; if (s.phase !== 'play') return;
    if (M3.isMode3(m)) { M3.tap3(s, p.pile); events(); return; }
    if (p.pile === 'stock') { sel = null; pyrSel = null; M.drawCard(s); events(); return; }
    if (m === 'pyramid') { const id = p.pile === 'waste' ? (p.i === s.waste.length - 1 ? 'waste' : null) : p.pile[0] === 'p' ? p.pile : null; if (!id) { pyrSel = null; return; }
      if (id[0] === 'p' && M.pick(s, id)) { pyrSel = null; events(); return; }
      if (pyrSel && pyrSel !== id && M.pair(s, pyrSel, id)) { pyrSel = null; events(); return; }
      pyrSel = pyrSel === id ? null : id; return; }
    if (m === 'tripeaks') { if (p.pile[0] === 'p') M.pick(s, p.pile); events(); return; }
    if (m === 'golf') { if (p.pile[0] === 't') M.move(s, p.pile, p.i, 'waste'); events(); return; }
    if (sel) { const same = sel.from === p.pile && sel.i === p.i; if (same) { sel = null; return; } const to = p.pile[0] === 'd' ? null : p.pile; if (to && M.move(s, sel.from, sel.i, to)) { sel = null; events(); checkWin(); return; } }
    if (p.i < 0 || p.pile[0] === 'd' || (p.pile[0] === 't' && !p.up)) { sel = null; return; }
    if (!M.runAt(s, p.pile, p.i)) { sel = null; return; }
    const key = p.pile + ':' + p.i, now = performance.now();
    if (lastTap.key === key && now - lastTap.t < 380 && M.sendHome(s, p.pile, p.i)) { sel = null; lastTap.key = ''; events(); checkWin(); return; }
    lastTap = { t: now, key }; sel = { from: p.pile, i: p.i }; }
  const checkWin = () => {};
  function drop(x, y) { const s = s_(); if (!sel && !dragFrom) return false; return false; }
  let dragFrom = null;
  function startDrag(p) { const s = s_(); if (!p || p.i < 0 || p.pile === 'stock' || p.pile[0] === 'p' || p.pile[0] === 'd' || (p.pile[0] === 't' && !p.up)) return null; const run = M.runAt(s, p.pile, p.i); if (!run || s.mode === 'golf') return null; sel = null; return { from: p.pile, i: p.i, cards: run }; }
  function endDrag(dr, x, y) { const s = s_(); let best = null, bd = 1e9; for (const p of places(s)) { if (p.pile[0] === 'd' || p.pile === 'stock' || p.pile === 'reserve') continue; const d = Math.hypot(x - p.x - v.cw / 2, y - p.y - v.ch / 2); if (d < bd && M.legal(s, dr.from, dr.i, p.pile)) { bd = d; best = p.pile; } }
    if (best && bd < v.cw * 1.8) { M.move(s, dr.from, dr.i, best); events(); } }
  function undo() { const s = s_(); if (M.undo(s)) { sel = null; pyrSel = null; events(); } }
  function hint() { const s = s_(); const h = M.hint(s); env.get().setHint(h); env.$('msg').textContent = h ? (h.from === 'stock' ? 'Tap the deck.' : 'Try the glowing card.') : 'No moves left. Undo, or deal again.'; }
  function cycleSpider() { spiderSuits = spiderSuits === 1 ? 2 : spiderSuits === 2 ? 4 : 1; store.set('a2m.patience.spider', spiderSuits); newDeal(); }
  spiderSuits = [1, 2, 4].includes(+store.get('a2m.patience.spider')) ? +store.get('a2m.patience.spider') : 1;
  return { isMode, get mode() { return mode; }, layout, places, paint, tap, startDrag, endDrag, newDeal, setMode, picker, undo, hint, saveGame, hud, cycleSpider, M, won: win, hitAt, savedMode: () => store.get(MODE_KEY), view: v };
}

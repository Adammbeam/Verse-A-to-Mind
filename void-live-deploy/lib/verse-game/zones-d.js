// Verse planet 9: Beacon Keeper, the Kaypro II-style text adventure, played on its real engine and its whole station (lib/kaypro/).
// The adventure carries on from visit to visit within a run, so each stop is the next stretch of one story, not a fresh start.
// Type on a keyboard, or tap: exits go at once, a verb then a thing makes the command (the same shortcuts the full game gives a phone).
import { createGame } from '../kaypro/engine.js';
import { WORLD } from '../kaypro/world.js';
import { debris, glowText, rr } from './art.js';
import { brassKey } from './art-more.js';
import { NAMES } from './zones-a.js';
const plural = (n, k) => n + ' ' + (NAMES[k] || 'star') + (n === 1 ? '' : 's');
const SAVES = new Map(), COLS = 41, LH = 13.2;
const VERBS = ['look', 'examine', 'take', 'open', 'read', 'use', 'push', 'pull', 'turn', 'put', 'give', 'wear', 'clean', 'focus', 'talk', 'pet', 'play', 'wave', 'sing', 'hint', 'inventory'];
const ALONE = new Set(['look', 'sing', 'hint', 'inventory', 'wave']), TWO = { put: 'in', give: 'to' }, SHORT = { inventory: 'inv' };
const wrap = (s) => { const out = []; for (const para of String(s).split('\n')) { let line = ''; for (const w of para.split(' ')) { if ((line + ' ' + w).trim().length > COLS) { out.push(line); line = w; } else line = (line ? line + ' ' : '') + w; } out.push(line); } return out; };

function beacon(api) {
  const key = api.seed, G = createGame(WORLD, { seed: key || 1 }), goal = 5 * Math.min(2, api.lap);
  let log = [], buf = '', gained = 0, rooms0 = 0, chips = [], wisps = [], caught = 0, boost = 0, flash = 0, done = false;
  const say = (s, me) => { for (const l of wrap(s)) log.push({ l, me }); if (log.length > 120) log = log.slice(-120); };
  function submit(line = buf) {
    line = line.trim(); buf = ''; if (!line || done) return;
    const before = G.state.score, seenBefore = G.state.visited.length; say('> ' + line.toUpperCase(), true); say(G.run(line)); SAVES.set(key, G.snap());
    api.score(10); const d = G.state.score - before, nr = G.state.visited.length - seenBefore;
    if (nr > 0) { api.score(200 * nr, 180, 150, 'New room'); api.good(0.15); for (let i = 0; i < nr && wisps.length; i++) { const w = wisps.shift(); caught++; api.score(300, w.x, w.y, '+300'); api.burst(w.x, w.y, '#5dff9b', 14, 120); } }
    if (d > 0) { gained += d; flash = 1; api.score(d * 120 * (boost ? 2 : 1), 180, 120, '+' + d + ' Beacon points'); boost = 0; api.good(0.4); api.beep(880, 0.2, 'triangle'); if (d >= 10) api.star(180, 120); }
    else api.beep(330, 0.03);
    if (G.state.won) { done = true; api.score(10000, 180, 150, 'The Beacon is lit!'); return api.clear(); }
    if (gained >= goal) { done = true; api.clear(); }
  }
  function tap(c) {
    api.beep(600, 0.02);
    if (c.kind === 'exit') return submit('go ' + c.word);
    if (c.kind === 'enter') return submit();
    if (c.kind === 'back') { buf = buf.trimEnd().split(' ').slice(0, -1).join(' '); if (buf) buf += ' '; return; }
    if (c.kind === 'verb') { if (ALONE.has(c.word)) return submit(c.word); buf = c.word + ' '; return; }
    const parts = buf.trim().split(' '), v = parts[0];
    if (!buf.trim()) { buf = 'examine ' + c.word; return submit(); }
    if (TWO[v] && parts.length === 2) { buf = buf.trim() + ' ' + TWO[v] + ' ' + c.word; return submit(); }
    buf = buf.trim() + ' ' + c.word; if (!TWO[v]) submit(); else buf += ' ';
  }
  function layout() {
    const s = G.state, out = []; let x = 8, y = 318;
    const add = (label, kind, word, w = Math.max(30, label.length * 6.6 + 12)) => { if (x + w > 352) { x = 8; y += 26; } out.push({ label, kind, word, x, y, w, h: 22 }); x += w + 4; };
    for (const d of Object.keys(WORLD.rooms[s.room].exits)) add(d.toUpperCase(), 'exit', d, 34 + d.length * 3);
    x = 8; y += 28; for (const v of VERBS) add((SHORT[v] || v).toUpperCase(), 'verb', v);
    x = 8; y += 28; for (const n of G.nouns().slice(0, 10)) add(n.name.length > 14 ? n.name.slice(0, 13) + '…' : n.name, 'noun', n.word);
    add('⌫', 'back', '', 30); add('ENTER', 'enter', '', 54); return out;
  }
  return {
    goal: () => 'Beacon +' + Math.min(gained, goal) + '/' + goal + ' · ' + G.state.score + '/' + WORLD.max,
    start(c) { const saved = SAVES.get(key); if (saved) { G.load(saved); say('Back at the station. ' + G.run('look')); } else say(G.intro()); rooms0 = G.state.visited.length;
      for (let i = 0; i < c.debris; i++) wisps.push({ x: 30 + (i * 300) / Math.max(1, c.debris - 1), y: 296, kind: c.kind, i }); chips = layout(); },
    crossText: (c) => plural(c.debris, c.kind) + ' drift through the station: each new room you reach catches one',
    update(dt) { flash = Math.max(0, flash - dt); chips = layout(); },
    wide: () => (api.viewW || 360) > 360, fit: () => ({ sx: (api.viewW || 360) / 360, sy: 1, ox: 0, oy: 0 }),
    draw(g) {
      const t = api.t, cur = Math.floor(t * 2) % 2;
      const bz = g.createLinearGradient(0, 4, 0, 300); bz.addColorStop(0, '#6f7e94'); bz.addColorStop(1, '#3c4658'); rr(g, 4, 4, 352, 296, 14); g.fillStyle = bz; g.fill();
      g.fillStyle = 'rgba(255,255,255,.5)'; g.font = 'bold 8px system-ui'; g.textAlign = 'right'; g.fillText('VERSE  II', 344, 296);
      rr(g, 14, 12, 332, 274, 18); const sc = g.createRadialGradient(180, 150, 30, 180, 150, 220); sc.addColorStop(0, flash ? 'rgba(20,70,30,1)' : '#06160a'); sc.addColorStop(1, '#010502'); g.fillStyle = sc; g.fill();
      g.save(); g.clip(); g.font = '11.5px ui-monospace, Menlo, Consolas, monospace'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.shadowColor = '#39ff6a'; g.shadowBlur = 6;
      const lines = log.slice(-18); lines.forEach((o, i) => { g.fillStyle = o.me ? '#b8ffc8' : '#4dff7a'; g.fillText(o.l, 22, 30 + i * LH); });
      g.fillStyle = '#b8ffc8'; const p = '> ' + buf.toUpperCase(); g.fillText(p + (cur ? '█' : ''), 22, 30 + 18 * LH + 6); g.shadowBlur = 0;
      g.fillStyle = 'rgba(0,0,0,.25)'; for (let y = 12; y < 286; y += 3) g.fillRect(14, y, 332, 1);
      const vg = g.createRadialGradient(180, 150, 120, 180, 150, 230); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.55)'); g.fillStyle = vg; g.fillRect(14, 12, 332, 274); g.restore();
      for (const w of wisps) debris(g, w.kind, w.x + Math.sin(t * 2 + w.i) * 6, w.y + Math.cos(t * 3 + w.i) * 3, 18, t, w.i);
      for (const c of chips) { rr(g, c.x, c.y, c.w, c.h, 6); g.fillStyle = c.kind === 'exit' ? 'rgba(93,255,155,.2)' : c.kind === 'noun' ? 'rgba(255,216,107,.18)' : c.kind === 'enter' ? 'rgba(122,167,255,.3)' : 'rgba(255,255,255,.08)'; g.fill();
        g.strokeStyle = buf.startsWith(c.word + ' ') && c.kind === 'verb' ? '#5dff9b' : 'rgba(255,255,255,.18)'; g.lineWidth = 1; g.stroke(); glowText(g, c.label, c.x + c.w / 2, c.y + 15, 10, c.kind === 'noun' ? '#ffd86b' : '#e9f5ee', 'center', 'transparent'); }
      brassKey(g, 338, 22, 10, t);
    },
    type(k) { if (k === 'Enter') submit(); else if (k === 'Backspace') buf = buf.slice(0, -1); else if (k.length === 1 && buf.length < 60) buf += k.toLowerCase(); else return false; return true; },
    press(k) { if (k === 'act') submit(); },
    pointer(type, x, y) { if (type !== 'up') return true; const c = chips.find((o) => x >= o.x && x <= o.x + o.w && y >= o.y - 2 && y <= o.y + o.h + 2); if (c) tap(c); return true; },
    usePower() { say(G.run('hint')); boost = 1; return true; },
    result: () => ({ debris: Math.ceil(gained / 2) + (G.state.visited.length - rooms0) + caught, kind: 'key' }),
    state: () => ({ room: G.state.room, score: G.state.score, gained, goal, buf, visited: G.state.visited.length, moves: G.state.moves, chips: chips.map((c) => c.kind + ':' + c.word), lines: log.length }),
    tap: (label) => { const c = chips.find((o) => o.word === label || o.label === label); if (c) tap(c); return !!c; },
  };
}

export const ZONES = [
  { id: 'beacon', name: 'Beacon Keeper', game: '/games/kaypro/', color: '#5dff9b', hue: 140, time: 2.4, make: beacon, icon: (g, x, y, t) => { rr(g, x - 16, y - 12, 32, 24, 4); g.fillStyle = '#4b566a'; g.fill(); g.fillStyle = '#062a10'; g.fillRect(x - 12, y - 9, 24, 16); g.fillStyle = '#4dff7a'; g.fillRect(x - 9, y - 6, 12, 2); g.fillRect(x - 9, y - 2, 16, 2); if (Math.floor(t * 2) % 2) g.fillRect(x - 9, y + 2, 4, 2); } },
];

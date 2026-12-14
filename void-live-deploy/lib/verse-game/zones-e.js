// Verse planets 10-12, the puzzle worlds: Starcode's Code on its real engine and coach (lib/starcode/engine.js), Null Sweep (first reveal always
// safe, numbers count the nulls around, flags, flood-open of empty cells) and Merge Verse (slide, equal orbs merge, merges in one slide make the combo,
// star tiles). The clock is the twist: crack, clear or merge before the planet moves on.
import { createCode } from '../starcode/engine.js';
import { orb, pennant, voidOrb, gem, PAL, rr, glowText } from './art-puzzle.js';
import { debris } from './art.js';
import { NAMES } from './zones-a.js';
Object.assign(NAMES, { flag: 'flag', orb: 'orb' });
const plural = (n, k) => n + ' ' + (NAMES[k] || 'star') + (n === 1 ? '' : 's');
const COLORS = [PAL.Z, PAL.L, PAL.O, PAL.S, PAL.I, PAL.T];

// ---- Starcode: crack the four-gem code; gold = right gem, right place; silver = right gem, wrong place ----
function vault(api) {
  const tries = api.lap > 1 ? 7 : 8, C = createCode({ kind: 'colors', tries, seed: (api.rand() * 4294967296) >>> 0 }); let row = [0, 1, 2, 3], slot = 0, shown = [], secret = null, coach = '';
  function submit() { const r = C.guess(row.slice()); if (!r.ok) return api.say(C.state.msg, '#ff5d73'); api.beep(500 + r.black * 120, 0.08);
    api.score(r.black * 120 + r.white * 40, 180, 60 + C.state.rows.length * 46); if (r.black) api.good(0.06 * r.black);
    if (r.phase === 'won') { api.score(900 * (tries - C.state.rows.length + 1), 180, 200, 'Cracked!'); api.burst(180, 200, '#ffd86b', 30, 220); if (C.state.rows.length <= 4) api.star(180, 200); api.clear(); }
    else if (r.phase === 'lost') { secret = C.secret(); api.fail('The vault stayed shut'); } }
  return {
    goal: () => 'Tries ' + C.state.rows.length + '/' + tries,
    start(c) { const n = Math.min(2, Math.floor((c.debris || 0) / 3)), sec = JSON.parse(C.save()).secret; shown = [0, 2].slice(0, n).map((i) => ({ i, c: sec[i] })); }, // carried pieces pry the door: a gem shows through
    crossText: (c) => plural(c.debris, c.kind) + (c.debris >= 3 ? ' pry the vault: a gem shows through' : ' rattle the vault door'),
    update() {},
    draw(g) { const t = api.t, rows = C.state.rows, fb = C.state.fb, x0 = 70;
      rr(g, 40, 14, 280, 26 + tries * 46, 16); const d = g.createLinearGradient(0, 14, 0, 400); d.addColorStop(0, 'rgba(60,34,70,.92)'); d.addColorStop(1, 'rgba(28,14,36,.92)'); g.fillStyle = d; g.fill(); g.strokeStyle = '#c9a26a'; g.lineWidth = 3; g.stroke();
      for (let r = 0; r < tries; r++) { const y = 28 + r * 46, done = r < rows.length, live = r === rows.length && !secret;
        for (let i = 0; i < 4; i++) { const x = x0 + i * 46; rr(g, x - 2, y - 2, 40, 40, 10); g.fillStyle = live && i === slot ? 'rgba(255,216,107,.25)' : 'rgba(0,0,0,.3)'; g.fill();
          const c = done ? rows[r][i] : live ? row[i] : null; if (c != null) gem(g, x + 2, y + 2, 32, COLORS[c], live ? 0.95 : 1); }
        if (done) { const [b, w] = fb[r]; for (let k = 0; k < 4; k++) { const px = 270 + (k % 2) * 16, py = y + 10 + Math.floor(k / 2) * 16; g.fillStyle = k < b ? '#ffd86b' : k < b + w ? '#d9e2f2' : 'rgba(255,255,255,.1)'; g.beginPath(); g.arc(px, py, 5.5, 0, 7); g.fill(); } } }
      for (const s of shown) { const x = x0 + s.i * 46; glowText(g, '▼', x + 18, 22, 10, COLORS[s.c], 'center'); }
      if (secret) secret.forEach((c, i) => gem(g, x0 + i * 46 + 2, 40 + tries * 46, 32, COLORS[c]));
      const by = 52 + tries * 46; for (let i = 0; i < 6; i++) gem(g, 48 + i * 46, by, 30, COLORS[i]); rr(g, 120, by + 40, 120, 30, 10); g.fillStyle = 'rgba(255,216,107,.25)'; g.fill(); glowText(g, 'Try it', 180, by + 56, 14, '#ffd86b');
      glowText(g, coach || '↑ ↓ gem · ← → slot · Space tries · tap gems', 180, by + 86, 11, '#d9d3f7', 'center', 'transparent'); },
    press(k) { if (secret) return; if (k === 'left' || k === 'right') slot = (slot + (k === 'left' ? 3 : 1)) % 4; else if (k === 'up' || k === 'down') row[slot] = (row[slot] + (k === 'up' ? 1 : 5)) % 6; else if (k === 'act') submit(); },
    pointer(type, x, y) { if (type !== 'up') return true; const by = 52 + tries * 46, r = C.state.rows.length;
      if (y > by && y < by + 32) { const c = Math.floor((x - 48) / 46); if (c >= 0 && c < 6) { row[slot] = c; slot = (slot + 1) % 4; api.beep(600, 0.03); } }
      else if (y > by + 38 && y < by + 72 && x > 110 && x < 250) submit();
      else { const ry = 28 + r * 46; if (y > ry - 6 && y < ry + 42) { const i = Math.floor((x - 70) / 46); if (i >= 0 && i < 4) { slot = i; row[i] = (row[i] + 1) % 6; } } } return true; },
    usePower() { if (secret) return false; const h = C.coach(); row = h.code.slice(); coach = h.say; return true; },
    result: () => ({ debris: Math.max(0, tries - C.state.rows.length) + 2, kind: 'shard' }),
    state: () => ({ rows: C.state.rows.length, tries, phase: C.state.phase, row: row.slice(), shown: shown.length, left: C.state.left }),
    secret: () => JSON.parse(C.save()).secret,
  };
}

// ---- Null Sweep: open every safe cell; numbers count the nulls next door; flag what you are sure of ----
function sweep(api) {
  const GW = 9, GH = 11, T = 38, OX = (360 - GW * T) / 2, OY = 20, MINES = 12 + (api.lap - 1) * 4;
  let grid = Array.from({ length: GH }, () => Array.from({ length: GW }, () => ({ mine: false, open: false, flag: false, n: 0, gift: null }))), first = true, cur = [4, 5], opened = 0, down = null, gone = false, boomAt = null;
  const nb = (x, y) => { const o = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const a = x + dx, b = y + dy; if ((dx || dy) && a >= 0 && a < GW && b >= 0 && b < GH) o.push([a, b]); } return o; };
  function plant(x, y) { const safe = new Set([x + ',' + y, ...nb(x, y).map((p) => p.join())]), cells = []; for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) if (!safe.has(i + ',' + j) && !grid[j][i].gift) cells.push([i, j]);
    for (let i = cells.length - 1; i > 0; i--) { const k = Math.floor(api.rand() * (i + 1)); [cells[i], cells[k]] = [cells[k], cells[i]]; } for (const [i, j] of cells.slice(0, MINES)) grid[j][i].mine = true;
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) grid[j][i].n = nb(i, j).filter(([a, b]) => grid[b][a].mine).length; }
  function open(x, y, chain = false) { const c = grid[y][x]; if (gone || c.open || c.flag) return; if (first) { plant(x, y); first = false; }
    if (c.mine) { gone = true; c.open = true; boomAt = [x, y]; api.burst(OX + x * T + T / 2, OY + y * T + T / 2, '#c77dff', 40, 240); api.shake(0.4); return api.fail('You opened a null'); }
    c.open = true; opened++; api.score(c.gift ? 250 : 15); if (c.gift) { api.good(0.2); api.burst(OX + x * T + T / 2, OY + y * T + T / 2, '#ffd86b', 14, 120); }
    if (c.n === 0) for (const [a, b] of nb(x, y)) open(a, b, true);
    if (!chain) { api.beep(420 + Math.min(opened, 40) * 8, 0.04); api.good(0.04); }
    if (!chain && opened >= GW * GH - MINES) { gone = true; api.score(2500, 180, 200, 'Field clear!'); api.star(180, 200); api.clear(); } }
  function flag(x, y) { const c = grid[y][x]; if (c.open || gone) return; c.flag = !c.flag; api.beep(700, 0.04); }
  const cell = (x, y) => [Math.floor((x - OX) / T), Math.floor((y - OY) / T)], ok = ([a, b]) => a >= 0 && a < GW && b >= 0 && b < GH;
  return {
    goal: () => 'Safe ' + opened + '/' + (GW * GH - MINES) + ' · nulls ' + MINES,
    start(c) { const n = Math.min(6, c.debris || 0); for (let i = 0; i < n; i++) { const x = Math.floor(api.rand() * GW), y = Math.floor(api.rand() * GH); grid[y][x].gift = { kind: c.kind, i }; } },
    crossText: (c) => plural(c.debris, c.kind) + ' land on the field: they only sit on safe ground',
    update() {},
    draw(g) { const t = api.t; rr(g, OX - 8, OY - 8, GW * T + 16, GH * T + 16, 14); g.fillStyle = 'rgba(6,16,34,.75)'; g.fill();
      for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const c = grid[y][x], px = OX + x * T, py = OY + y * T;
        rr(g, px + 2, py + 2, T - 4, T - 4, 7);
        if (c.open) { g.fillStyle = 'rgba(220,238,255,.16)'; g.fill(); if (c.mine) voidOrb(g, px + T / 2, py + T / 2, 10, t); else if (c.n) glowText(g, String(c.n), px + T / 2, py + T / 2 + 1, 17, ['#7aa7ff', '#5dff9b', '#ff7ad9', '#c77dff', '#ffb347', '#5ee7ff', '#fff', '#ffd86b'][c.n - 1]); }
        else { const f = g.createLinearGradient(px, py, px, py + T); f.addColorStop(0, '#d8ecff'); f.addColorStop(1, '#7aa0c8'); g.fillStyle = f; g.fill(); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1; g.stroke();
          if (c.gift) debris(g, c.gift.kind, px + T / 2, py + T / 2, 22, t, c.gift.i); if (c.flag) pennant(g, px + T / 2, py + T / 2, 24, t); if (gone && c.mine && !c.flag) voidOrb(g, px + T / 2, py + T / 2, 8, t); } }
      g.strokeStyle = '#ffd86b'; g.lineWidth = 2; rr(g, OX + cur[0] * T, OY + cur[1] * T, T, T, 8); g.stroke();
      glowText(g, 'Tap opens · hold to flag · C flags', 180, OY + GH * T + 26, 12, '#14304e', 'center', 'transparent'); },
    press(k) { const m = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[k]; if (m) cur = [(cur[0] + m[0] + GW) % GW, (cur[1] + m[1] + GH) % GH]; else if (k === 'act') open(...cur); else if (k === 'alt' || k === 'ccw') flag(...cur); },
    pointer(type, x, y, info) { const p = cell(x, y); if (type === 'down') { down = { p, t: api.t }; return true; } if (type !== 'up') return true;
      if (ok(p) && down && !info.moved) { cur = p; if (api.t - down.t > 0.35) flag(...p); else open(...p); } down = null; return true; },
    usePower() { if (first) return false; let n = 0; for (let y = 0; y < GH && n < 3; y++) for (let x = 0; x < GW && n < 3; x++) { const c = grid[y][x]; if (c.mine && !c.flag) { c.flag = true; n++; } } return n > 0; },
    result: () => ({ debris: Math.ceil(opened / 12), kind: 'flag' }),
    state: () => ({ opened, safe: GW * GH - MINES, mines: MINES, first, flags: grid.flat().filter((c) => c.flag).length, gifts: grid.flat().filter((c) => c.gift).length }),
    open, grid: () => grid,
  };
}

// ---- Merge Verse: slide the sky; equal orbs merge and grow, several merges in one slide build the combo; star tiles double ----
function merge(api) {
  const N = 4, T = 80, OX = (360 - N * T) / 2, OY = 40, target = api.lap > 1 ? 128 : 64; let grid = Array.from({ length: N }, () => Array(N).fill(0)), spawns = 0, combo = 1, top = 2, anim = [], over = false, stars = 0;
  const free = () => { const o = []; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!grid[y][x]) o.push([x, y]); return o; };
  const spawn = (v) => { const f = free(); if (!f.length) return; const [x, y] = f[Math.floor(api.rand() * f.length)]; spawns++; grid[y][x] = v || (spawns % 9 === 0 ? -2 : api.rand() < 0.9 ? 2 : 4); anim.push({ x, y, t: 0 }); };
  const canMove = () => free().length || grid.some((r, y) => r.some((v, x) => (x < N - 1 && Math.abs(r[x + 1]) === Math.abs(v)) || (y < N - 1 && Math.abs(grid[y + 1][x]) === Math.abs(v))));
  function slide(dx, dy) { if (over) return; let merges = 0, moved = false, gain = 0; const order = dx > 0 || dy > 0 ? [3, 2, 1, 0] : [0, 1, 2, 3], done = new Set();
    for (const i of order) for (const j of order) { const x = dx ? j : i, y = dy ? j : i, v = grid[y][x]; if (!v) continue; let nx = x, ny = y;
      while (true) { const ax = nx + dx, ay = ny + dy; if (ax < 0 || ax >= N || ay < 0 || ay >= N || grid[ay][ax]) break; nx = ax; ny = ay; }
      const ax = nx + dx, ay = ny + dy, tgt = ax >= 0 && ax < N && ay >= 0 && ay < N ? grid[ay][ax] : null;
      if (tgt && (Math.abs(tgt) !== Math.abs(v) || done.has(ax + ',' + ay))) { if (nx !== x || ny !== y) { grid[y][x] = 0; grid[ny][nx] = v; moved = true; } continue; }
      grid[y][x] = 0; moved = true;
      if (tgt) { const b = Math.abs(v) * 2, st = v < 0 || tgt < 0; grid[ay][ax] = st ? -b : b; done.add(ax + ',' + ay); merges++; gain += b * (st ? 2 : 1); top = Math.max(top, b); anim.push({ x: ax, y: ay, t: 0, pop: true }); }
      else grid[ny][nx] = v; }
    if (!moved) return; combo = Math.max(1, Math.min(8, merges));
    if (merges) { api.score(gain * 10 * combo, OX + N * T / 2, OY + N * T + 20, merges > 1 ? 'Combo ×' + combo : null); api.good(0.05 * merges + (merges > 1 ? 0.15 : 0)); api.beep(440 + merges * 90, 0.06); } else api.beep(300, 0.02);
    spawn(); if (top >= target) { over = true; api.score(3000, 180, 200, top + '!'); api.star(180, 200); return api.clear(); } if (!canMove()) { over = true; api.fail('The sky filled up'); } }
  return {
    goal: () => 'Make ' + target + ' · top ' + top,
    start(c) { spawn(); spawn(); stars = Math.min(3, Math.max(1, Math.ceil((c.debris || 0) / 3))); for (let i = 0; i < stars; i++) spawn(-2); this.carry = c; },
    crossText: (c) => plural(c.debris, c.kind) + ' turn into star orbs: their merges count double',
    update(dt) { for (const a of anim) a.t += dt; anim = anim.filter((a) => a.t < 0.25); },
    draw(g) { const t = api.t; rr(g, OX - 10, OY - 10, N * T + 20, N * T + 20, 22); g.fillStyle = 'rgba(255,255,255,.35)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2; g.stroke();
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const v = grid[y][x], cx = OX + x * T + T / 2, cy = OY + y * T + T / 2; rr(g, cx - T / 2 + 5, cy - T / 2 + 5, T - 10, T - 10, 16); g.fillStyle = 'rgba(40,90,160,.18)'; g.fill();
        if (!v) continue; const a = anim.find((q) => q.x === x && q.y === y), s = a ? (a.pop ? 1 + Math.sin(a.t / 0.25 * Math.PI) * 0.18 : a.t / 0.25) : 1;
        orb(g, cx, cy, (14 + Math.log2(Math.abs(v)) * 2.6) * s, v, t, v < 0); glowText(g, String(Math.abs(v)), cx, cy + T / 2 - 12, 12, '#fff', 'center', '#2a3a6a'); }
      glowText(g, 'Swipe or arrows slide the sky · equal orbs merge', 180, OY + N * T + 44, 11, '#1a2a4a', 'center', 'transparent'); },
    press(k) { const d = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[k]; if (d) slide(...d); },
    usePower() { if (over) return false; let n = 0; for (const r of grid) for (let x = 0; x < N; x++) if (Math.abs(r[x]) === 2 && n < 4) { r[x] = 0; n++; } return n > 0; },
    result: () => ({ debris: Math.log2(top), kind: 'orb' }),
    state: () => ({ top, target, combo, grid: grid.map((r) => r.slice()), over }),
    slide,
  };
}

export const ZONES = [
  { id: 'code', name: 'Starcode', game: '/games/starcode/', color: '#ffb347', hue: 30, time: 1.6, make: vault, icon: (g, x, y) => { for (let i = 0; i < 4; i++) gem(g, x - 22 + i * 11, y - 5, 10, COLORS[i]); } },
  { id: 'sweep', name: 'Null Sweep', game: '/games/null-sweep/', color: '#9ff6ff', hue: 200, time: 1.5, make: sweep, icon: (g, x, y, t) => { voidOrb(g, x - 6, y, 7, t); pennant(g, x + 9, y, 18, t); } },
  { id: 'merge', name: 'Merge Verse', game: '/games/merge-void/', color: '#5ec8ff', hue: 205, make: merge, icon: (g, x, y, t) => { orb(g, x - 7, y, 7, 8, t); orb(g, x + 8, y, 9, 32, t); } },
];

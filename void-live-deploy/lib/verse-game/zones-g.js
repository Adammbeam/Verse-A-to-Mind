// Verse planets 16-17, the flyers: Verse Skyway (river, cloud canyons and reef scroll by; shoot boats, copters and jets, refuel at depots, rescue swimmers,
// blow the bridge that ends each stretch) and Sky Garden Guard (a marching formation that speeds up as it thins, divers, melting shelters, splitting critters,
// a flyer across the top, a drop of power-ups). Both run on their full games' own engines (lib/skyway, lib/sky-guard) and their own drawing, scaled into the run.
// Score and lives are the run's: a crash or a hit costs the run a heart, the engine's own lives never end the stop.
import { createRun } from '../skyway/engine.js';
import { paint as paintSky } from '../skyway/art.js';
import { createGame } from '../sky-guard/engine.js';
import { paint as paintGuard } from '../sky-guard/art.js';
import { debris } from './art.js';
import { NAMES } from './zones-a.js';
const plural = (n, k) => n + ' ' + (NAMES[k] || 'piece') + (n === 1 ? '' : 's');
const K = 0.75, KEY = { left: 'left', right: 'right', up: 'up', down: 'down', act: 'fire', alt: 'fire' };

function flyer(api, o) {
  const G = o.make(api), s = G.state, seen = new WeakSet(); let fx = [], lastScore = 0, held = false, carried = [], kind = null;
  s.lives = 99;
  const sync = () => { const sc = s.score, lv = s.lives; s.score = api.runScore; s.lives = 0; return () => { s.score = sc; s.lives = lv; }; };
  function events() { for (const e of s.events) { if (seen.has(e)) continue; seen.add(e); o.event(e, api, G); } }
  return {
    goal: () => o.goal(s),
    start(c) { kind = c.kind; carried = o.carry ? o.carry(G, c.debris || 0) : []; },
    crossText: (c) => plural(c.debris, c.kind) + o.cross,
    update(dt) { for (let r = dt; r > 0; r -= 1 / 120) G.tick(Math.min(1 / 120, r)); const d = s.score - lastScore; lastScore = s.score; if (d > 0) api.score(Math.round(d * o.mult)); events();
      if (o.done(s)) api.clear(); carried = carried.filter((f) => !f.dead && (f.wy === undefined || G.sy(f.wy) > -40)); },
    draw(g) { g.save(); g.translate(0, o.oy); g.scale(K, K); g.beginPath(); g.rect(0, 0, 480, o.h); g.clip(); const back = sync(), ft = g.fillText; g.fillText = function (t, ...r) { if (/^\d{6}$/.test(String(t))) return; return ft.call(this, t, ...r); }; try { o.paint(g, G, s, api.t, fx, api.still); } finally { g.fillText = ft; back(); }
      for (const f of carried) { const x = f.x, y = f.wy !== undefined ? G.sy(f.wy) : f.y; if (y > -30 && y < o.h + 30) debris(g, kind, x, y - 4, 34, api.t, f.i); }
      g.restore(); },
    press(k) { if (KEY[k]) { if (k === 'left' || k === 'right') G.aim(null); G.press(KEY[k]); } },
    release(k) { if (KEY[k]) G.release(KEY[k]); },
    pointer(type, x, y) { const ex = x / K; if (type === 'down') { held = true; G.aim(ex); G.press('fire'); } else if (type === 'move') { if (held) G.aim(ex); } else { held = false; G.release('fire'); G.aim(null); } return true; },
    usePower() { return o.power(G, s); },
    result: () => o.result(s),
    state: () => ({ ...o.state(s), score: s.score }),
    engine: G,
  };
}

export const ZONES = [
  { id: 'skyway', name: 'Verse Skyway', game: '/games/skyway/', color: '#7fe0ff', hue: 190, time: 1.3,
    icon: (g, x, y, t) => { g.save(); g.translate(x, y); g.rotate(-0.5 + Math.sin(t * 2) * 0.08); g.fillStyle = '#ffb347'; g.beginPath(); g.moveTo(16, 0); g.lineTo(-8, -7); g.lineTo(-4, 0); g.lineTo(-8, 7); g.closePath(); g.fill(); g.fillStyle = '#7fe0ff'; g.beginPath(); g.ellipse(-1, -1, 5, 3, 0, 0, 7); g.fill(); g.fillStyle = '#fff6a8'; g.fillRect(-16, -1.5, 6, 3); g.restore(); },
    make: (api) => flyer(api, { make: () => createRun({ mode: 'raid', seed: (api.rand() * 1e6 | 0) + 1 }), paint: (g, G, s, t, fx, calm) => paintSky(g, G, s, t, fx, calm), oy: 1, h: 720, mult: 1, time: 1.3,
      cross: ' wait in the river as stranded swimmers: fly through them for points',
      goal: (s) => 'Bridges ' + s.stats.bridges + '/' + (api.lap > 1 ? 3 : 2) + ' · fuel ' + Math.round(s.fuel * 100) + '%',
      done: (s) => s.stats.bridges >= (api.lap > 1 ? 3 : 2),
      carry: (G, n) => { const out = []; for (let i = 0; i < Math.min(8, n); i++) { const row = 24 + i * 11, r = G.state.rows[row]; if (!r) continue; const f = { kind: 'rescue', x: (r.l + r.r) / 2 + ((i % 3) - 1) * 30, wy: row * 8, vx: 0, hp: 1, wake: 0, i }; G.state.foes.push(f); out.push(f); } return out; },
      event(e, api, G) { const s = G.state;
        if (e.type === 'fire') api.beep(900, 0.02); else if (e.type === 'boom') { api.burst(e.x * K, e.y * K - 1, '#ffb347', 14, 160); api.good(0.06); api.beep(200 + Math.random() * 120, 0.1, 'sawtooth'); }
        else if (e.type === 'rescue') { api.burst(e.x * K, e.y * K, '#ff8ac4', 14, 130); api.good(0.15); api.beep(1100, 0.15, 'triangle'); api.say('Rescued!', '#ff8ac4'); }
        else if (e.type === 'bridge') { api.shake(0.5); api.good(0.4); api.say('Bridge ' + e.n + '!', '#ffd86b'); api.beep(160, 0.3, 'sawtooth'); if (e.n % 2 === 0) api.star(180, 200); }
        else if (e.type === 'refuel') api.beep(660, 0.12, 'triangle'); else if (e.type === 'world') api.say({ river: 'Jungle River', sky: 'Cloud Canyons', reef: 'Coral Reef' }[e.world], '#9ff6ff');
        else if (e.type === 'crash') { api.burst(e.x * K, e.y * K, '#ff6a3d', 30, 220); api.hurt(e.why === 'fuel' ? 'Out of fuel' : e.why === 'bridge' ? 'Into the bridge' : e.why === 'bank' ? 'Hit the bank' : 'Shot down'); } },
      power: (G, s) => { s.fuel = 1; s.player.safe = 5; return true; },
      result: (s) => ({ debris: s.stats.rescues + s.stats.bridges * 2 + Math.floor(s.stats.hits / 4), kind: 'flag' }),
      state: (s) => ({ bridges: s.stats.bridges, fuel: +s.fuel.toFixed(2), rescues: s.stats.rescues, stretch: s.stretch, alive: s.player.alive, x: Math.round(s.player.x) }) }) },
  { id: 'guard', name: 'Sky Garden Guard', game: '/games/sky-guard/', color: '#ff8fc4', hue: 330, time: 1.5,
    icon: (g, x, y, t) => { g.fillStyle = '#ff8fc4'; g.beginPath(); g.arc(x, y - 3, 10, Math.PI, 0); g.lineTo(x + 10, y + 5); for (let k = 3; k >= -3; k -= 2) g.lineTo(x + k * 3, y + 5 + (Math.floor(t * 6 + k) % 2) * 3); g.closePath(); g.fill(); g.fillStyle = '#fff'; g.fillRect(x - 5, y - 5, 3, 4); g.fillRect(x + 2, y - 5, 3, 4); g.restore(); },
    make: (api) => flyer(api, { make: () => createGame({ mode: 'waves', seed: (api.rand() * 1e6 | 0) + 1 }), paint: (g, G, s, t, fx, calm) => paintGuard(g, s, t, fx, calm), oy: 31, h: 640, mult: 2, time: 1.5,
      cross: ' fall from the sky as power-ups: catch them under the cannon',
      goal: (s) => 'Critters ' + Math.min(s.stats.hits, 14 + 4 * api.lap) + '/' + (14 + 4 * api.lap) + ' · wave ' + s.wave,
      done: (s) => s.stats.hits >= 14 + 4 * api.lap,
      carry: (G, n) => { const out = []; for (let i = 0; i < Math.min(6, n); i++) { const d = { x: 60 + i * 72, y: -20 - i * 90, kind: 'power', i }; G.state.drops.push(d); out.push(d); } return out; },
      event(e, api, G) {
        if (e.type === 'fire') api.beep(800, 0.02); else if (e.type === 'pop' && e.kind) { api.burst(e.x * K, e.y * K + 31, '#ff8fc4', 10, 130); api.good(0.05); api.beep(600, 0.03); }
        else if (e.type === 'split') { api.say('It splits!', '#ffd86b'); api.beep(520, 0.05); } else if (e.type === 'flyer') { api.star(e.x * K, 80); api.say('Bonus flyer!', '#ffd86b'); api.good(0.2); }
        else if (e.type === 'bossdown') { api.shake(0.5); api.good(0.5); } else if (e.type === 'got') { api.score(200); api.say(e.kind === 'power' ? 'Double shot!' : 'Bubble shield!', '#9ff6ff'); api.good(0.15); }
        else if (e.type === 'down') { api.burst(e.x * K, e.y * K + 31, '#ff5d73', 24, 200); api.hurt('The cannon was hit'); } },
      power: (G, s) => { s.player.bubble = 30; s.player.power = 12; return true; },
      result: (s) => ({ debris: Math.ceil(s.stats.hits / 3), kind: 'wisp' }),
      state: (s) => ({ hits: s.stats.hits, wave: s.wave, foes: s.foes.filter((f) => f.alive).length, drops: s.drops.length, power: s.player.power > 0, x: Math.round(s.player.x) }) }) },
];

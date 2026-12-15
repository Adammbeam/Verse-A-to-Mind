// Verse planet 21: Verse Cubes, the real action-puzzle game from lib/cubes (Pyramid: hop and paint every cube top; Claim: fence off
// the meadow), on its own engine and art. Stages alternate Pyramid then Claim, one stage per visit, like the original's Mix mode.
import { createPyramid, pos } from '../cubes/pyramid.js';
import { createClaim } from '../cubes/claim.js';
import { paintCubesWorld as paint } from './cubes-art.js';
import { debris, glowText } from './art.js';
import { NAMES } from './zones-a.js';
const plural = (n, k) => n + ' ' + (NAMES[k] || 'piece') + (n === 1 ? '' : 's');
const DIAG = { left: 'ul', up: 'ur', down: 'dl', right: 'dr' };

function cubes(api) {
  const pyr = ((api.lap - 1) % 2) === 0, stage = Math.ceil(api.lap / 2);
  const G = (pyr ? createPyramid : createClaim)({ seed: (api.rand() * 1e6 | 0) + 1, stage }), s = G.state, seen = new WeakSet();
  s.lives = 99;
  let lastScore = 0, kind = null, carried = [], downs = 0, done = false;
  const kk = () => Math.min(api.H / 640, Math.max(360, api.viewW || 360) / 480), vw = () => Math.max(480, Math.max(360, api.viewW || 360) / kk());
  function events() { for (const e of s.events) { if (seen.has(e)) continue; seen.add(e);
      if (e.type === 'paint') { api.burst(0, 0, '#ffd35a', 0); api.beep(660, 0.05, 'triangle'); }
      else if (e.type === 'claim') { api.say('+' + e.add, '#ffd35a'); api.good(0.12); api.beep(700, 0.1, 'triangle'); }
      else if (e.type === 'down' || e.type === 'pop') { downs++; api.hurt(e.type === 'pop' ? 'Caught on your own trail' : 'Knocked off the pyramid'); }
      else if (e.type === 'clear') { done = true; api.score(1500, 180, 220, 'Stage clear!'); api.good(0.4); api.clear(); } } }
  return {
    goal: () => (pyr ? 'Paint the pyramid · stage ' + stage : 'Fence the meadow · ' + Math.round(s.pct || 0) + '%'),
    start(c) { kind = c.kind; const n = Math.min(3, c.debris || 0); for (let i = 0; i < n; i++) carried.push({ x: pyr ? 60 + i * 180 : 80 + i * 160, y: pyr ? 600 : 560, i }); },
    crossText: (c) => plural(c.debris, c.kind) + (pyr ? ' rest at the foot of the pyramid: hop by to collect them' : ' lie in the meadow: fence them in for bonus points'),
    update(dt) { for (let r = dt; r > 0; r -= 1 / 120) G.tick(Math.min(1 / 120, r)); const d = s.score - lastScore; lastScore = s.score; if (d > 0) api.score(Math.round(d * 0.5)); events();
      if (!pyr) { const px = (s.p.x + 0.5) * 12, py = 8 + (s.p.y + 0.5) * 12; for (const c of carried) if (!c.got && Math.abs(c.x - px) < 18 && Math.abs(c.y - py) < 18) { c.got = true; api.score(250, 180, 300, 'Bonus!'); api.good(0.12); } } },
    draw(g) { const k = kk(), ox = (Math.max(360, api.viewW || 360) - 480 * k) / 2; const oy = (api.H - 640 * k) / 2; g.save(); g.translate(ox, oy); g.scale(k, k);
      const lv = s.lives; s.lives = Math.max(0, Math.min(5, api.runLives ?? 3)); paint(g, s, api.t, api.still, pyr ? vw() : 480); s.lives = lv; // the art prints one heart per life; the world keeps 99 so the run's own hearts decide
      for (const c of carried) debris(g, kind, c.x, c.y + Math.sin(api.t * 3 + c.i) * 3, 26, api.t, c.i);
      g.restore();
 },
    press(k) { if (pyr) { const d = DIAG[k]; if (d) G.press(d); } else if (['left', 'right', 'up', 'down'].includes(k)) G.press(k); },
    release(k) { if (pyr) { const d = DIAG[k]; if (d) G.release(d); } else G.release(k); },
    pointer(type, x, y) { if (type !== 'down' || !pyr) return true; const k = kk(), ox = (Math.max(360, api.viewW || 360) - 480 * k) / 2, ax = (x - ox) / k, ay = (y - (api.H - 640 * k) / 2) / k, h = s.hero, p = pos(h.r, h.c);
      G.press(ay < p.y - 4 ? (ax < p.x ? 'ul' : 'ur') : (ax < p.x ? 'dl' : 'dr')); return true; },
    wide: () => (api.viewW || 360) > 360,
    usePower() { if (pyr) s.invuln = 6; else s.invuln = 6; api.say('Safe for a while!', '#9ff6ff'); return true; },
    result: () => ({ debris: done ? 4 : 2, kind: 'brick' }),
    state: () => ({ game: s.game, stage, downs, done, pct: s.pct || 0 }),
    engine: G,
  };
}

export const ZONES = [
  { id: 'cubes', name: 'Verse Cubes', game: '/games/cubes/', color: '#ff7ab8', hue: 320, time: 1.6, make: cubes,
    icon: (g, x, y) => { g.fillStyle = '#ffd35a'; for (const [dx, dy] of [[0, -8], [-7, 3], [7, 3]]) { g.beginPath(); g.moveTo(dx + x, dy + y - 5); g.lineTo(dx + x + 6, dy + y - 2); g.lineTo(dx + x + 6, dy + y + 3); g.lineTo(dx + x, dy + y + 6); g.lineTo(dx + x - 6, dy + y + 3); g.lineTo(dx + x - 6, dy + y - 2); g.closePath(); g.fill(); } } },
];

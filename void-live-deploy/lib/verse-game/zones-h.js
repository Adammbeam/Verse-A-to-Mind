// Verse planet 18, Courts (Verse Breaker Courts, the Paddle & Ball family): the real Courts match on lib/pong/engine.js with its own drawn settings
// (neon arcade, ice rink, glass squash court, sunny tennis stadium). The court is turned upright so it fills the tall play area, your paddle at the bottom.
// Each visit plays one court in turn: Classic, Hockey, Tennis, Squash, Doubles. Win points by sending the ball past Verse; a ball past you costs a heart.
// Pieces left by the world before float in the court as bonus targets the ball can knock.
import { createMatch, MODES, W as PW, H as PH } from '../pong/engine.js';
import { paint } from '../pong/art.js';
import { debris, glowText } from './art.js';
import { NAMES } from './zones-a.js';
const ORDER = ['classic', 'hockey', 'tennis', 'squash', 'doubles'];
const KM = { left: 'up', right: 'down', up: 'right', down: 'left' };
const plural = (n, k) => n + ' ' + (NAMES[k] || 'piece') + (n === 1 ? '' : 's');

function courts(api) {
  const mode = ORDER[((api.lap - 1) * 2 + Math.floor(api.rand() * 2)) % ORDER.length];
  const G = createMatch({ mode, seed: (api.rand() * 1e6 | 0) + 1, p2: 'verse', level: api.lap > 1 ? 'hard' : 'normal' }), s = G.state, seen = new WeakSet();
  const ZH = api.H, SY = (ZH - 20) / PW, SX = 440 / PH, ox = (360 - 440) / 2, oy = 8; // stretched a little across so the court fills the tall play area
  const goal = 3 + (api.lap > 1 ? 1 : 0);
  let won = 0, lost = 0, hits = 0, targets = [], kind = null, banner = null, trail = [], fx = [], wide = 0;
  // on a wide desktop the court lies landscape across the middle column, as the full Courts game does; on a phone it stands upright
  const land = () => (api.viewW || 360) >= 520, ZS = ZX0 => ZX0;
  const LS = () => Math.min(((api.viewW || 360) - 16) / PW, (ZH - 40) / PH), LX = () => ((api.viewW || 360) - PW * LS()) / 2, LY = () => (ZH - PH * LS()) / 2 + 6;
  // engine (ex, ey) -> zone: turn a quarter so the engine's left side (you) is at the bottom
  const toZone = (ex, ey) => land() ? [LX() + ex * LS(), LY() + ey * LS()] : [ox + ey * SX, oy + (PW - ex) * SY];
  const toEngine = (x, y) => land() ? [(x - LX()) / LS(), (y - LY()) / LS()] : [(PW - (y - oy) / SY), (x - ox) / SX];
  function events() { for (const e of s.events) { if (seen.has(e)) continue; seen.add(e); const [zx, zy] = toZone(e.x ?? PW / 2, e.y ?? PH / 2);
      if (e.type === 'hit') { api.beep(420 + Math.min(20, s.rally) * 18, 0.04); if (e.side === 0) { hits++; api.score(20 + Math.min(s.rally, 10) * 5, zx, zy); api.good(0.03); }
        for (const t of targets) if (!t.dead && Math.hypot(t.ex - s.ball.x, t.ey - s.ball.y) < 60) { t.dead = true; api.score(250, zx, zy, 'Bonus!'); api.good(0.12); api.burst(zx, zy, '#ffd86b', 14, 140); } }
      else if (e.type === 'wall' || e.type === 'bounce') api.beep(300, 0.03);
      else if (e.type === 'point') { if (e.side === 0) { won++; api.score(400 + Math.min(e.rally, 12) * 25, 180, 260, 'Point!'); api.good(0.2); banner = { t: 1.1, text: 'Point to you!' }; api.beep(880, 0.18, 'triangle'); if (won >= goal) api.clear(); }
          else { lost++; banner = { t: 1.1, text: 'Verse scored' }; api.hurt('The ball got past you'); } }
      else if (e.type === 'over') { s.phase = 'play'; s.score = [0, 0]; s.winner = -1; s.serveT = 0.8; } } }
  const aim = (x, y) => { const [ex, ey] = toEngine(x, y); G.setTarget(0, ex, ey); };
  return {
    goal: () => MODES[mode].label + ' · points ' + Math.min(won, goal) + '/' + goal,
    start(c) { kind = c.kind; const n = Math.min(6, c.debris || 0); targets = Array.from({ length: n }, (_, i) => ({ ex: 250 + (i % 3) * 150, ey: 80 + ((i * 97) % 290), i, dead: false })); },
    crossText: (c) => plural(c.debris, c.kind) + ' float in the court: knock them with the ball for bonus points',
    update(dt) { for (let r = dt; r > 0; r -= 1 / 120) G.tick(Math.min(1 / 120, r)); events();
      if (s.ball.live) { trail.push([s.ball.x, s.ball.y]); if (trail.length > 10) trail.shift(); } else trail = [];
      if (banner && (banner.t -= dt) <= 0) banner = null; wide = Math.max(0, wide - dt);
      for (const t of targets) if (!t.dead && s.ball.live && Math.hypot(t.ex - s.ball.x, t.ey - s.ball.y) < 26) { t.dead = true; const [zx, zy] = toZone(t.ex, t.ey); api.score(250, zx, zy, 'Bonus!'); api.good(0.12); api.burst(zx, zy, '#ffd86b', 14, 140); } },
    wide: () => land(), wideShift: () => 0,
    draw(g) { g.save();
      if (land()) { g.translate(LX(), LY()); g.scale(LS(), LS()); } else { g.beginPath(); g.rect(0, 0, 360, ZH); g.clip(); g.translate(ox, oy + PW * SY); g.rotate(-Math.PI / 2); g.scale(SY, SX); }
      const ft = g.fillText; g.fillText = function (t, ...r) { if (/^\d{1,2}$/.test(String(t)) && /64px/.test(this.font)) return; return ft.call(this, t, ...r); };
      try { paint(g, s, api.t, fx, trail, { calm: api.still, banner, cheer: 0 }); } finally { g.fillText = ft; }
      for (const t of targets) if (!t.dead) { g.save(); g.translate(t.ex, t.ey); if (!land()) g.rotate(Math.PI / 2); debris(g, kind, 0, 0, 34 + Math.sin(api.t * 4 + t.i) * 3, api.t, t.i); g.restore(); }
      g.restore();
      if (!land()) glowText(g, 'You', 180, ZH - 4, 10, '#4fd8ff', 'center', 'transparent'); else { glowText(g, 'You', LX() - 0, LY() + PH * LS() + 14, 11, '#4fd8ff', 'left', 'transparent'); glowText(g, 'Verse', LX() + PW * LS(), LY() + PH * LS() + 14, 11, '#ff7ab8', 'right', 'transparent'); }
      if (!s.ball.live && s.phase === 'play') glowText(g, 'Get ready', 180, ZH * 0.5, 14, '#fff'); },
    // the court is turned: screen left/right slide the paddle across (engine up/down); in Tennis screen up/down run in and back (engine right/left)
    press(k) { const m = land() ? k : KM[k]; if (m && m !== 'act' && m !== 'star') G.press(0, m); },
    release(k) { const m = land() ? k : KM[k]; if (m && m !== 'act' && m !== 'star') G.release(0, m); },
    pointer(type, x, y) { if (type === 'down' || type === 'move') aim(x, y); return true; },
    usePower() { wide = 8; for (const p of s.pads) if (p.side === 0) p.h = Math.max(p.h, 130); api.say('Wide paddle!', '#ffd86b'); return true; },
    result: () => ({ debris: Math.max(2, won * 2 + Math.floor(hits / 3)), kind: 'ball' }),
    state: () => ({ mode, won, lost, hits, goal, score: s.score.slice(), targets: targets.filter((t) => !t.dead).length, ball: [Math.round(s.ball.x), Math.round(s.ball.y)], pad: Math.round(s.pads[0].y) }),
    engine: G,
  };
}

export const ZONES = [
  { id: 'courts', name: 'Courts', game: '/games/void-breaker/courts/', color: '#4fd8ff', hue: 230, time: 1.6, make: courts,
    icon: (g, x, y) => { g.fillStyle = '#4fd8ff'; g.fillRect(x - 16, y - 12, 5, 24); g.fillStyle = '#ff7ab8'; g.fillRect(x + 11, y - 12, 5, 24); g.fillStyle = '#ffe38a'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); } },
];

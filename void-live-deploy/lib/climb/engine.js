// Verse Climb: the rules for the Platform, Climb & Brawl family (Donkey Kong 1981, Pitfall! 1982, Kung-Fu Master 1984, Space Panic 1980, Kangaroo 1982,
// Jungle Hunt 1982, Mario Bros. 1983). One run-jump-climb-punch character across three stages: the Treehouse (girders, ladders, rolling logs, a mallet),
// the Jungle (rooms of pits, vines, ponds, logs and treasure against a clock) and the Dojo (sparring critters from both sides, duck and punch, a big panda).
// Pure and seeded: no DOM, so node tests run it.
import { rng, clamp } from '../game-kit.js';

export const W = 480, H = 640, G = 1500, P = { run: 150, jump: 520, climb: 85, lives: 3, extra: 20000 };
export const STAGES = ['tower', 'jungle', 'dojo'];
export const MODES = { story: { label: 'Story', stages: STAGES }, tower: { label: 'Treehouse', stages: ['tower'] }, jungle: { label: 'Jungle', stages: ['jungle'] }, dojo: { label: 'Dojo', stages: ['dojo'] }, daily: { label: 'Daily', stages: STAGES } };
export const dailySeed = (d = new Date()) => d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
export const yOn = (pl, x) => pl.y1 + (pl.y2 - pl.y1) * clamp((x - pl.x1) / (pl.x2 - pl.x1), 0, 1);

export function createRun({ mode = 'story', seed = 1 } = {}) {
  const M = MODES[mode] || MODES.story, R = rng(seed);
  const s = { mode, label: M.label, phase: 'play', t: 0, score: 0, lives: P.lives, nextLife: P.extra, loop: 0, si: 0, stage: '', clock: 0, room: 0, plats: [], ladders: [], foes: [], items: [], vine: null, hearts: 5, beaten: 0,
    me: { x: 40, y: 0, vx: 0, vy: 0, on: false, climb: null, face: 1, punch: 0, duck: false, alive: true, safe: 0, respawn: 0, hammer: 0, swing: null }, keys: {}, target: null, events: [], stats: { jumps: 0, clears: 0, treasure: 0, smashed: 0, ko: 0 } };
  const ev = (e) => { s.events.push(e); if (s.events.length > 60) s.events.shift(); };
  const add = (n, x, y) => { s.score += n; ev({ type: 'pts', n, x, y }); if (s.score >= s.nextLife) { s.lives++; s.nextLife += P.extra; ev({ type: 'life' }); } };
  const hard = () => s.loop + (mode === 'daily' ? 1 : 0);
  function setRoom() { // a Jungle room: one obstacle and maybe treasure, seeded by the room number
    const kinds = ['logs', 'pit', 'pond', 'snake', 'pit', 'logs', 'pond', 'snake'], k = s.room === 0 ? 'plain' : kinds[(s.room * 5 + Math.floor(R() * 3)) % kinds.length];
    s.foes = []; s.items = []; s.vine = null; s.roomKind = k; const gy = 540;
    s.plats = k === 'pit' || k === 'pond' ? [{ x1: -20, y1: gy, x2: 160, y2: gy }, { x1: 320, y1: gy, x2: W + 20, y2: gy }] : [{ x1: -20, y1: gy, x2: W + 20, y2: gy }];
    if (k === 'pit') s.vine = { px: 240, py: 300, len: 190, a: 0.9, t: R() * 6 };
    if (k === 'pond') for (let i = 0; i < 3; i++) s.foes.push({ kind: 'croc', x: 186 + i * 54, y: gy, t: R() * 3, open: false });
    if (k === 'logs') for (let i = 0; i < 2 + Math.min(2, hard()); i++) s.foes.push({ kind: 'log', x: W + 40 + i * 170, y: gy, vx: -(90 + 20 * hard()), r: 14, jumped: false });
    if (k === 'snake') s.foes.push({ kind: 'snake', x: 200 + R() * 120, y: gy, t: 0 });
    if (s.room > 0 && R() < 0.45) s.items.push({ kind: ['ring', 'gold', 'gem'][Math.floor(R() * 3)], x: 380 + R() * 60, y: gy - 20 });
  }
  function stage(name) {
    s.stage = name; s.foes = []; s.items = []; s.vine = null; s.ladders = []; s.plats = []; const me = s.me; me.climb = null; me.swing = null; me.vx = me.vy = 0; me.hammer = 0;
    if (name === 'tower') { // five sloped branches; each leans toward its open end so logs roll down and drop to the next
      for (let k = 0; k < 5; k++) { const y = 590 - k * 104, left = k % 2 === 0, x1 = left ? 12 : 52, x2 = left ? 428 : 468, d = 14;
        s.plats.push(left ? { x1, y1: y - d, x2, y2: y } : { x1, y1: y, x2, y2: y - d }); }
      s.plats[0] = { x1: 0, y1: 590, x2: W, y2: 590 }; s.plats.push({ x1: 150, y1: 84, x2: 330, y2: 84 }); // the ground and the top deck
      for (let k = 0; k < 5; k++) { const lo = s.plats[k], hi = s.plats[k + 1], xs = k === 4 ? [300] : k % 2 === 0 ? [404, 170 + Math.floor(R() * 140)] : [76, 170 + Math.floor(R() * 140)]; // one whole ladder per branch; the others are broken log chutes
        xs.forEach((x, i) => s.ladders.push({ x, top: yOn(hi, x), bot: yOn(lo, x), broken: i > 0 })); }
      s.items.push({ kind: 'mallet', x: 70, y: yOn(s.plats[2], 70) - 26 }); s.items.push({ kind: 'friend', x: 250, y: 84 });
      s.clock = 0; s.spawn = 0.5; me.x = 40; me.y = 590;
    } else if (name === 'jungle') { s.room = 0; s.clock = 150; setRoom(); me.x = 30; me.y = 540; }
    else { s.plats = [{ x1: -20, y1: 540, x2: W + 20, y2: 540 }]; s.beaten = 0; s.hearts = 5; s.clock = 0; s.spawn = 1.2; me.x = W / 2; me.y = 540; }
    me.on = true; me.safe = 1.2; ev({ type: 'stage', stage: name });
  }
  stage(M.stages[0]);
  function lose(why) { const me = s.me; if (!me.alive || me.safe > 0) return; me.alive = false; s.lives--; ev({ type: 'down', x: me.x, y: me.y, why });
    if (s.lives < 0) { s.lives = 0; s.phase = 'over'; ev({ type: 'over', score: s.score }); } else me.respawn = 1.6; }
  function clear() { s.stats.clears++; add(s.stage === 'jungle' ? Math.round(s.clock) * 20 : s.stage === 'tower' ? Math.max(500, 3000 - Math.round(s.clock) * 20) : 2000, s.me.x, s.me.y); ev({ type: 'clear', stage: s.stage });
    s.si++; if (s.si >= M.stages.length) { s.si = 0; s.loop++; } stage(M.stages[s.si]); }
  function respawn() { const me = s.me; me.alive = true; me.safe = 1.6; me.vx = me.vy = 0; me.climb = null; me.swing = null; me.on = true;
    if (s.stage === 'tower') { me.x = 40; me.y = 590; s.foes = []; } else if (s.stage === 'jungle') { me.x = 30; me.y = 540; } else { me.x = W / 2; me.y = 540; s.hearts = 5; s.foes = s.foes.filter((f) => f.kind === 'panda'); } }
  function jump() { const me = s.me; if (!me.alive) return false;
    if (me.swing) { const v = s.vine, sp = Math.cos(v.t * 1.9) * v.a * 1.9 * v.len; me.swing = null; me.vx = sp * Math.cos(v.ang || 0) * 0.8 + 60 * me.face; me.vy = -300; me.on = false; ev({ type: 'jump' }); return true; }
    if (me.on && !me.climb && !me.duck) { me.vy = -P.jump; me.on = false; s.stats.jumps++; ev({ type: 'jump' }); return true; } return false; }
  function punch() { const me = s.me; if (!me.alive || me.punch > 0 || me.climb) return false; me.punch = 0.28; ev({ type: 'punch', x: me.x, y: me.y, face: me.face }); return true; }
  function tick(dt) {
    if (s.phase !== 'play') return; dt = Math.min(dt, 0.04); s.t += dt; const me = s.me, k = s.keys;
    if (!me.alive) { me.respawn -= dt; if (me.respawn <= 0) respawn(); return; }
    me.safe -= dt; me.punch -= dt; me.hammer -= dt; s.clock += s.stage === 'jungle' ? -dt : dt; if (s.stage === 'jungle' && s.clock <= 0) { s.clock = 0; lose('time'); s.clock = 60; }
    let dir = (k.right ? 1 : 0) - (k.left ? 1 : 0); if (s.target != null && !dir) { const d = s.target - me.x; dir = Math.abs(d) < 6 ? 0 : Math.sign(d); }
    if (dir) me.face = dir; me.duck = !!k.down && me.on && !me.climb && !s.ladders.some((l) => Math.abs(l.x - me.x) < 12 && Math.abs(l.top - me.y) < 4);
    // ladders: up near one starts climbing, the ends step off
    if (!me.climb && me.on && (k.up || k.down)) { const l = s.ladders.find((l) => !l.broken && Math.abs(l.x - me.x) < 12 && (k.up ? Math.abs(l.bot - me.y) < 6 : Math.abs(l.top - me.y) < 6)); if (l) { me.climb = l; me.x = l.x; me.on = false; } }
    if (me.climb) { const l = me.climb, v = (k.down ? 1 : 0) - (k.up ? 1 : 0); me.y = clamp(me.y + v * P.climb * dt, l.top, l.bot);
      if ((me.y <= l.top && k.up) || (me.y >= l.bot && k.down) || (dir && (me.y <= l.top + 1 || me.y >= l.bot - 1))) { me.climb = null; me.on = true; me.vy = 0; } }
    else if (me.swing) { const v = s.vine; me.x = v.px + Math.sin(v.ang) * v.len; me.y = v.py + Math.cos(v.ang) * v.len + 30; }
    else { me.vx = me.on ? (me.duck || me.punch > 0.1 ? 0 : dir * P.run) : me.vx + (dir * P.run - me.vx) * Math.min(1, dt * 2.5);
      const py = me.y; me.vy += G * dt; me.x = clamp(me.x + me.vx * dt, 8, W - 8); me.y += me.vy * dt; me.on = false;
      for (const pl of s.plats) { if (me.x < pl.x1 || me.x > pl.x2) continue; const g = yOn(pl, me.x); if (me.vy >= 0 && py <= g + 6 && me.y >= g) { me.y = g; me.vy = 0; me.on = true; } }
      if (me.y > H + 40) lose('fall'); }
    if (s.vine) { const v = s.vine; v.t += dt; v.ang = Math.sin(v.t * 1.9) * v.a; if (!me.swing && !me.on && !me.climb) { const vx = v.px + Math.sin(v.ang) * v.len, vy = v.py + Math.cos(v.ang) * v.len; if (Math.abs(me.x - vx) < 16 && Math.abs(me.y - 30 - vy) < 26) { me.swing = true; ev({ type: 'vine' }); } } }
    if (k.jump) { jump(); k.jump = false; } if (k.punch) { punch(); k.punch = false; }
    const reach = (f, r) => Math.abs(f.x - me.x) < r && Math.abs((f.y - 14) - (me.y - 20)) < 26;
    if (s.stage === 'tower') { s.spawn -= dt; if (s.spawn <= 0) { s.spawn = Math.max(1.1, 2.0 - 0.25 * hard()) + R() * 1.0; s.foes.push({ kind: 'log', x: 190, y: 84, vx: -1, on: 5, r: 11, jumped: false, fall: false, vy: 0, spin: 0 }); ev({ type: 'toss' }); }
      for (const f of s.foes) { f.spin += dt * 8; if (f.fall) { f.vy += G * dt; f.y += f.vy * dt; const pl = s.plats[f.on]; if (pl && f.y >= yOn(pl, f.x)) { f.y = yOn(pl, f.x); f.fall = false; f.vy = 0; f.vx = pl.y1 > pl.y2 ? -1 : 1; if (f.on === 0) f.vx = -1; } continue; }
        const pl = s.plats[f.on], sp = 130 + 15 * hard(); f.x += f.vx * sp * dt; f.y = yOn(pl, f.x);
        const lad = f.on > 0 && s.ladders.find((l) => Math.abs(l.x - f.x) < 2 && Math.abs(l.top - f.y) < 3); if (lad && !f.lastL && R() < 0.4) { f.fall = true; f.on--; f.x = lad.x; } f.lastL = lad;
        if (f.x < pl.x1 - 4 || f.x > pl.x2 + 4) { if (f.on === 0) f.gone = true; else { f.fall = true; f.on--; } } }
      for (const f of s.foes) { if (f.gone) continue; if (reach(f, 16) && !me.climb) { if (me.hammer > 0) { f.gone = true; s.stats.smashed++; add(300, f.x, f.y); ev({ type: 'smash', x: f.x, y: f.y }); } else lose('log'); }
        else if (!f.jumped && !me.on && Math.abs(f.x - me.x) < 14 && me.y < f.y - 18 && me.y > f.y - 90) { f.jumped = true; add(100, f.x, f.y - 30); } }
      s.foes = s.foes.filter((f) => !f.gone);
      for (const it of s.items) { if (it.got) continue; if (Math.abs(it.x - me.x) < 18 && Math.abs(it.y - me.y + 10) < 30) { if (it.kind === 'mallet') { it.got = true; me.hammer = 9; ev({ type: 'mallet' }); } else if (it.kind === 'friend') return clear(); } } }
    if (s.stage === 'jungle') {
      for (const f of s.foes) { if (f.kind === 'log') { f.x += f.vx * dt; if (f.x < -30) { f.x = W + 30; f.jumped = false; } if (reach(f, 16)) lose('log'); else if (!f.jumped && !me.on && Math.abs(f.x - me.x) < 14) { f.jumped = true; add(100, f.x, f.y - 30); } }
        if (f.kind === 'croc') { f.t += dt; f.open = (f.t % 2.4) > 1.5; if (Math.abs(f.x - me.x) < 18 && Math.abs(me.y - f.y) < 4 && me.on) { if (f.open) lose('croc'); } }
        if (f.kind === 'snake') { f.t += dt; if (reach(f, 14)) lose('snake'); } }
      // closed crocs are stepping stones; open ones are not
      s.plats = s.plats.filter((p) => !p.croc); for (const f of s.foes) if (f.kind === 'croc' && !f.open) s.plats.push({ x1: f.x - 18, y1: f.y, x2: f.x + 18, y2: f.y, croc: true });
      for (const it of s.items) if (!it.got && Math.abs(it.x - me.x) < 18 && Math.abs(it.y - me.y + 10) < 30) { it.got = true; s.stats.treasure++; add({ ring: 2000, gold: 3000, gem: 4000 }[it.kind], it.x, it.y); ev({ type: 'treasure', x: it.x, y: it.y }); }
      if (me.x >= W - 14 && me.on) { if (s.room >= 7) return clear(); s.room++; setRoom(); me.x = 12; ev({ type: 'room', room: s.room }); } }
    if (s.stage === 'dojo') { s.spawn -= dt; const boss = s.foes.find((f) => f.kind === 'panda');
      if (s.spawn <= 0 && s.beaten < 16 && s.foes.length < 3 + hard()) { s.spawn = Math.max(0.6, 1.3 - 0.15 * hard()) + R() * 0.8; const side = R() < 0.5 ? -1 : 1, kind = R() < 0.25 ? 'thrower' : 'walker';
        s.foes.push({ kind, x: side < 0 ? -20 : W + 20, y: 540, dir: -side, hp: 1, cool: 1 + R(), hit: 0 }); }
      if (s.beaten >= 16 && !boss && !s.bossDone) { s.foes.push({ kind: 'panda', x: W + 30, y: 540, dir: -1, hp: 6 + hard() * 2, cool: 1, hit: 0, guard: 0 }); ev({ type: 'boss' }); }
      for (const f of s.foes) { f.hit -= dt; f.cool -= dt; const d = me.x - f.x, close = Math.abs(d) < 26;
        if (f.kind === 'cone') { f.x += f.dir * 260 * dt; if (Math.abs(f.x - me.x) < 12 && !me.duck && me.alive) { f.gone = true; hurt(); } if (f.x < -30 || f.x > W + 30) f.gone = true; continue; }
        f.dir = Math.sign(d) || f.dir; const stop = f.kind === 'thrower' ? Math.abs(d) < 150 : close; if (!stop) f.x += f.dir * (f.kind === 'panda' ? 70 : 85 + 10 * hard()) * dt;
        if (f.kind === 'thrower' && Math.abs(d) < 170 && f.cool <= 0) { f.cool = 1.8; s.foes.push({ kind: 'cone', x: f.x, y: 512, dir: f.dir }); ev({ type: 'throw' }); }
        if (close && f.cool <= 0 && f.kind !== 'thrower') { f.cool = f.kind === 'panda' ? 0.9 : 0.7; hurt(); }
        if (me.punch > 0.12 && me.punch < 0.26 && Math.sign(-d) === me.face && Math.abs(d) < 46 && f.hit <= 0) { f.hit = 0.3; if (f.kind === 'panda' && R() < 0.25) { ev({ type: 'block', x: f.x }); continue; }
          if (--f.hp <= 0) { f.gone = true; s.stats.ko++; if (f.kind === 'panda') { s.bossDone = true; add(5000, f.x, f.y - 40); } else { s.beaten++; add(f.kind === 'thrower' ? 300 : 200, f.x, f.y - 40); } ev({ type: 'ko', x: f.x, y: f.y }); } else ev({ type: 'hit', x: f.x, y: f.y }); } }
      s.foes = s.foes.filter((f) => !f.gone); if (s.bossDone && !s.foes.some((f) => f.kind !== 'cone')) { s.bossDone = false; return clear(); } }
  }
  function hurt() { if (s.me.safe > 0 || !s.me.alive) return; s.hearts--; s.me.safe = 0.7; ev({ type: 'ouch', x: s.me.x, y: s.me.y }); if (s.hearts <= 0) { s.me.safe = 0; lose('ko'); } }
  return { state: s, tick, jump, punch, stage, press: (n) => { s.keys[n] = true; }, release: (n) => { if (n !== 'jump' && n !== 'punch') s.keys[n] = false; }, aim: (x) => { s.target = x == null ? null : clamp(x, 8, W - 8); } };
}

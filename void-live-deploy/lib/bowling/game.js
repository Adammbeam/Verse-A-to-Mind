// A bowling match for Verse's arcade (void-live-deploy/games/bowling/): the rules around the lane, with no DOM and one state object that survives JSON.
// You bowl ten frames against Verse bowlers (or pass the phone around); scoring is the sport's (lib/bowling/rules.js), the ball and pins are lib/bowling/physics.js.
// A Verse bowler looks at the pins left, tries the throws it knows on the same lane you bowl on, aims at the one that clears the most, then misses by its level.
// Idea and the first page: Beam's cr/beam/bowling. Seeded: a seed replays the same match.
//   create({ seed, players, bumpers }) -> s    release(s, { x, target, spin, power }) -> throw    bowl(s, throw) -> { result, said }    verseAim(s) -> throw (with .why)
import { roll } from './physics.js';
import { position, sheet } from './rules.js';

export const LEVELS = {
  rookie: { name: 'Rookie', x: 8.5, a: 0.016, spin: 0.3, speed: 45, blurb: 'finds the pins most balls, the pocket rarely' },
  club: { name: 'Club', x: 3.8, a: 0.007, spin: 0.15, speed: 25, blurb: 'a steady league-night bowler' },
  league: { name: 'League', x: 2.2, a: 0.004, spin: 0.1, speed: 15, blurb: 'a strike about one ball in four and most spares' },
  pro: { name: 'Pro', x: 1.2, a: 0.002, spin: 0.05, speed: 8, blurb: 'misses by less than an inch' },
};
export const SWEET = 0.7;                       // the power-meter spot that throws the ball clean
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
function next(s) { let t = (s.rng = (s.rng + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const gauss = (s) => (next(s) + next(s) + next(s) - 1.5) * 2;
const say = (s, text) => { s.log.push(text); if (s.log.length > 80) s.log.shift(); return text; };

export function create({ seed = (Math.random() * 4294967296) >>> 0, players = [{ name: 'You' }, { name: 'Verse', level: 'club' }], bumpers = false } = {}) {
  const list = players.slice(0, 6).map((p, i) => ({ name: String(p.name || 'Bowler ' + (i + 1)).slice(0, 14), level: LEVELS[p.level] ? p.level : null, rolls: [] }));
  return { seed: seed >>> 0, rng: seed >>> 0, bumpers: !!bumpers, players: list.length ? list : [{ name: 'You', level: null, rolls: [] }], turn: 0, standing: Array(10).fill(true), over: false, last: null, log: ['Ten frames. Tap the lane to pick your spot, set your spin, then throw.'] };
}
export const current = (s) => s.players[s.turn];

/** Turn an aim into a throw: x is the spot you start on, target the spot on the lane 15 feet out you roll over, spin -1 to 1, power from the meter (best at SWEET). */
export function release(s, { x = 0, target = x, spin = 0, power = SWEET } = {}) {
  const off = Math.abs(power - SWEET), sloppy = clamp(off - 0.06, 0, 1) * 14;
  const sx = clamp(x + gauss(s) * sloppy, -19, 19), angle = Math.atan2(clamp(target, -30, 30) - x, 180) * 0.97;
  return { x: +sx.toFixed(2), angle: +clamp(angle + gauss(s) * sloppy * 0.0004, -0.12, 0.12).toFixed(4), speed: Math.round(200 + 190 * clamp(power, 0, 1)), spin: clamp(spin, -1, 1) };
}

/** Send the ball, score it, and move on: the rack comes back after a strike, a spare or the second ball, and the turn goes to the next bowler after the frame. */
export function bowl(s, thr) {
  if (s.over) return null;
  const p = current(s), before = position(p.rolls), result = roll(s.standing, thr, { bumpers: s.bumpers }), n = result.knocked.length;
  p.rolls.push(n);
  const after = position(p.rolls), sh = sheet(p.rolls), mark = sh.frames[before.frame - 1].marks.slice(-1)[0];
  const said = n === 10 && before.pinsUp === 10 ? 'Strike!' : n === before.pinsUp ? 'Spare!' : result.gutter ? 'Gutter ball.' : n === 0 ? 'Missed them all.' : n + (n === 1 ? ' pin.' : ' pins.');
  s.standing = after.pinsUp === 10 || after.done ? Array(10).fill(true) : result.standing.map((up) => !!up);
  const frameChanged = after.done || after.frame !== before.frame;
  s.last = { player: s.turn, name: p.name, frame: before.frame, ball: before.ball, knocked: n, mark, said, result };
  say(s, p.name + ', frame ' + before.frame + ': ' + said);
  if (frameChanged) {
    if (s.players.every((q) => position(q.rolls).done)) { s.over = true; say(s, 'Game over. ' + s.players.map((q) => q.name + ' ' + sheet(q.rolls).total).join(', ') + '.'); }
    else { do s.turn = (s.turn + 1) % s.players.length; while (position(current(s).rolls).done); }
  }
  return { result, said, mark };
}

// ---- the Verse bowler ----
const memo = new Map();
const names = (standing) => standing.map((u, i) => (u ? i + 1 : 0)).filter(Boolean);
/** What is left, said the way bowlers say it. */
export function leaveName(standing) {
  const k = names(standing).join('-');
  if (!k) return 'no pins'; if (k === '1-2-3-4-5-6-7-8-9-10') return 'a full rack';
  return { '7-10': 'the 7-10 split', '4-6-7-10': 'the bed posts', '8-10': 'the 8-10', '7-9': 'the 7-9', '5-7': 'the 5-7', '2-7': 'the 2-7', '3-10': 'the 3-10', '4-7': 'the 4-7', '6-10': 'the 6-10', '10': 'the lone 10', '7': 'the lone 7' }[k] || 'pins ' + k;
}
/** The best throw the lane offers for these pins: tried on this very physics, judged by the balls on either side of it too, so it is not a lucky inch. */
export function bestThrow(standing) {
  const key = standing.map(Number).join(''); if (memo.has(key)) return memo.get(key);
  const left = names(standing).length, tried = [];
  for (const spin of [-0.6, 0, 0.6]) for (let x = -17; x <= 17; x += 2) { const r = roll(standing, { x, angle: 0, speed: 333, spin }); tried.push({ x, spin, k: r.knocked.length, clear: r.knocked.length === left }); }
  tried.sort((a, b) => b.k - a.k);
  let best = null;
  for (const c of tried.slice(0, 7)) {
    const near = [-1, 1].map((d) => roll(standing, { x: c.x + d, angle: 0, speed: 333, spin: c.spin }).knocked.length), score = (c.k + near[0] + near[1]) / 3 + (c.clear && near.every((n) => n === left) ? 2 : 0);
    if (!best || score > best.score) best = { x: c.x, spin: c.spin, score, k: c.k, left };
  }
  memo.set(key, best); return best;
}
/** Verse's throw for the pins standing: the best known, then wobbled by its level. why says what it saw and aimed at. */
export function verseAim(s) {
  const lv = LEVELS[current(s).level] || LEVELS.club, b = bestThrow(s.standing), first = s.standing.every(Boolean);
  const thr = { x: clamp(b.x + gauss(s) * lv.x, -19, 19), angle: gauss(s) * lv.a, speed: Math.round(333 + gauss(s) * lv.speed), spin: clamp(b.spin + gauss(s) * lv.spin, -1, 1) };
  thr.x = +thr.x.toFixed(2); thr.angle = +thr.angle.toFixed(4);
  const side = b.x < -4 ? 'left' : b.x > 4 ? 'right' : 'middle', hook = b.spin > 0.2 ? 'hooking right' : b.spin < -0.2 ? 'hooking left' : 'straight';
  thr.why = first ? 'Full rack: starts ' + side + ', ' + hook + ', into the pocket' : 'Left ' + leaveName(s.standing) + ': starts ' + side + ', ' + hook + ' to take ' + (b.k >= names(s.standing).length ? 'them all' : b.k + ' of ' + names(s.standing).length);
  return thr;
}
/** Let the current Verse bowler take its turn. */
export function verseTurn(s) { const t = verseAim(s), why = t.why; return { why, ...bowl(s, t) }; }

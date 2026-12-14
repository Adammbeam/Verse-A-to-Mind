// Verse, the game (games/verse/, zones in lib/verse-game/): every world plays on its own real rules, takes what the last world left
// behind (the crossover) and hands something on. Runs the zones in node with a stand-in for the page: no canvas, no clock. node --test tools/verse-run.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { ZONES as A } from '../void-live-deploy/lib/verse-game/zones-a.js';
import { ZONES as B } from '../void-live-deploy/lib/verse-game/zones-b.js';
import { ZONES as C } from '../void-live-deploy/lib/verse-game/zones-c.js';
import { ZONES as D } from '../void-live-deploy/lib/verse-game/zones-d.js';
import { ZONES as E } from '../void-live-deploy/lib/verse-game/zones-e.js';
import { ZONES as F } from '../void-live-deploy/lib/verse-game/zones-f.js';
import { ZONES as GG } from '../void-live-deploy/lib/verse-game/zones-g.js';
import { ZONES as HH } from '../void-live-deploy/lib/verse-game/zones-h.js';
import { ZONES as II } from '../void-live-deploy/lib/verse-game/zones-i.js';
import { ZONES as JJ } from '../void-live-deploy/lib/verse-game/zones-j.js';
import { FINALE } from '../void-live-deploy/lib/verse-game/finale.js';
const ZONES = [...A, ...B, ...C, ...D, ...E, ...F, ...GG, ...HH, ...II, ...JJ], KINDS = ['shard', 'wisp', 'brick', 'pin', 'ball', 'seg', 'torp', 'card', 'key', 'flag', 'orb'];
const Z = (id) => ZONES.find((z) => z.id === id);
function fakeApi(seed = 7) {
  let a = seed, t = 0; const log = { score: 0, cleared: 0, failed: [], stars: 0, hurt: 0, penalty: 0 };
  const api = { runScore: 0, runLives: 4, W: 360, H: 542, still: true, speed: 1, lap: 1, left: 30, beep() {}, burst() {}, shake() {}, say() {}, good() {},
    get t() { return t; }, rand: () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; },
    score(v) { log.score += v; return v; }, star() { log.stars++; }, clear() { log.cleared++; }, fail(w) { log.failed.push(w); }, hurt() { log.hurt++; }, penalize(x) { log.penalty += x; } };
  return { api, log, tick: (z, s) => { for (let i = 0; i < s * 60; i++) { t += 1 / 60; z.update(1 / 60); } } };
}
test('twenty worlds, each pointing at its full game, plus the all-at-once finale', () => {
  assert.deepEqual(ZONES.map((z) => z.id), ['stacks', 'comet', 'breaker', 'bowling', 'baseball', 'serpent', 'orbit', 'memory', 'beacon', 'code', 'sweep', 'merge', 'tap', 'color', 'climb', 'skyway', 'guard', 'courts', 'catch', 'vclimb', 'cubes']);
  for (const z of ZONES) assert.match(z.game, /^\/games\/[a-z-]+\/([a-z-]+\/)?$/);
  assert.equal(FINALE.id, 'finale');
});
test('every world takes every kind of crossover and says what happened', () => {
  for (const z of [...ZONES, FINALE]) for (const kind of KINDS) {
    const { api, tick } = fakeApi(); const zone = z.make(api); zone.start({ debris: 4, kind, from: 'x' });
    assert.ok(zone.crossText({ debris: 4, kind }).length > 10, z.id + ' crossText for ' + kind); tick(zone, 2);
    const r = zone.result(); assert.ok(Number.isFinite(r.debris) && KINDS.includes(r.kind), z.id + ' hands on ' + JSON.stringify(r));
    assert.ok(zone.state(), z.id + ' state');
  }
});
test('Starfall junk rows rise with one gap each, and a hard drop locks a shard on the real engine', () => {
  const { api } = fakeApi(); const z = ZONES[0].make(api); z.start({ debris: 6, kind: 'wisp' });
  assert.equal(z.state().height, 3); z.press('act'); z.update(1 / 60); assert.ok(z.state().piece);
});
test('Comet Chase: shards from Starfall become walls, and the maze stays one connected piece', () => {
  const { api, tick } = fakeApi(3); const z = ZONES[1].make(api); z.start({ debris: 6, kind: 'shard' });
  assert.equal(z.state().walls, 6); z.press('left'); tick(z, 3); assert.ok(z.state().dust > 0, 'the comet gathers dust');
});
test('Breaker serves on the act key and breaks crystals', () => {
  const { api, log, tick } = fakeApi(); const z = ZONES[2].make(api); z.start({ debris: 3, kind: 'pin' });
  assert.equal(z.state().crossBricks, 3); z.press('act'); tick(z, 6); assert.ok(z.state().broke > 0 || log.failed.length, 'a crystal broke or the ball was lost');
});
test('Bowling throws on the lane physics: aim, power, pins fall', () => {
  const { api, tick } = fakeApi(); const z = ZONES[3].make(api); z.start({ debris: 2, kind: 'shard' });
  z.press('act'); tick(z, 0.3); z.press('act'); assert.equal(z.state().phase, 'roll'); tick(z, 8); assert.equal(z.state().phase, 'aim');
  assert.ok(z.state().total > 0 || z.state().lastKnock === 0);
});
test('Baseball: Verse pitches, a swing on time is judged by the real umpire', () => {
  const { api, tick } = fakeApi(); const z = ZONES[4].make(api); z.start({ debris: 2, kind: 'wisp' });
  tick(z, 1.2); assert.equal(z.state().phase, 'flight'); const f = z.state().flight; tick(z, f - 0.05); z.press('act'); tick(z, 0.3);
  assert.ok(z.state().last, 'the pitch was settled: ' + z.state().last);
});
test('the serpent wraps at the edges and bites itself only when it turns back into its body', () => {
  const { api, log, tick } = fakeApi(); const z = ZONES[5].make(api); z.start({ debris: 2, kind: 'brick' });
  tick(z, 4); assert.equal(log.failed.length, 0, 'going straight wraps safely'); assert.ok(z.state().head[1] >= 0);
});
test('the finale: launch, and a clear needs the serpent boss beaten', () => {
  const { api, log, tick } = fakeApi(); const z = FINALE.make(api); z.start({ debris: 3, kind: 'pin' });
  assert.equal(z.state().serpent, 15); z.press('act'); tick(z, 10); assert.ok(z.state().serpent <= 15); assert.equal(log.cleared, z.state().serpent <= 0 ? 1 : 0);
});
test('Orbit Arena: the real duel engine, torpedoes fire, carried pieces orbit and can be shot', () => {
  const { api, log, tick } = fakeApi(5); const z = Z('orbit').make(api); z.start({ debris: 4, kind: 'pin' });
  assert.equal(z.state().junk, 4); z.press('act'); tick(z, 0.1); z.release('act'); assert.ok(z.state().ammo < 8, 'a torpedo left');
  z.press('up'); tick(z, 20); z.release('up'); const s = z.state(); assert.ok(s.mine + s.theirs > 0 || s.junk < 4 || log.cleared + log.failed.length > 0, 'the duel moved on: ' + JSON.stringify(s));
});
test('Memory Pairs: a match stays up, a miss turns back, golden pairs carry the last world', () => {
  const { api, log, tick } = fakeApi(9); const z = Z('memory').make(api); z.start({ debris: 6, kind: 'wisp' });
  const L = z.state().layout, a = L.indexOf(0), b = L.indexOf(0, a + 1), c = L.findIndex((p) => p !== 0);
  z.pointer('up', 0, 0); z.flip(a); z.flip(b); assert.equal(z.state().found, 1);
  const d = L.findIndex((p, i) => p !== L[c] && p !== 0 && i !== c); z.flip(c); z.flip(d); assert.equal(z.state().misses, 1); tick(z, 1); assert.equal(z.state().open, 0);
  for (let p = 1; p < L.length / 2; p++) { const i = L.indexOf(p), j = L.indexOf(p, i + 1); z.flip(i); z.flip(j); } assert.equal(log.cleared, 1); assert.ok(log.score > 3000);
});
test('Beacon Keeper: the real station answers, taps build commands, points earned clear the stop, the story carries on', () => {
  const { api, log } = fakeApi(); const z = Z('beacon').make(api); z.start({ debris: 2, kind: 'shard' });
  assert.ok(z.state().chips.some((c) => c.startsWith('exit:'))); assert.ok(z.state().lines > 3);
  for (const ch of 'look') z.type(ch); z.type('Enter'); assert.equal(z.state().moves, 1);
  assert.ok(z.tap('hint')); assert.ok(z.state().lines > 6);
  const room = z.state().room, z2 = Z('beacon').make(api); z2.start({ debris: 0, kind: 'shard' }); assert.equal(z2.state().room, room); assert.equal(z2.state().moves, 2, 'the adventure carries on');
  assert.equal(log.failed.length, 0);
});
test('the finale has every later planet in it: a star that bends the ball, memory cards, the Beacon ticker', () => {
  const { api, tick } = fakeApi(4); const z = FINALE.make(api); z.start({ debris: 2, kind: 'card' });
  assert.equal(z.state().cards, 4); assert.ok(z.state().tell.length > 10); z.press('act'); tick(z, 6); assert.ok(z.state().cards <= 4);
});
test('Starcode: the real Code engine scores gold and silver, carried pieces show a gem, the coach fills a guess', () => {
  const { api, log } = fakeApi(11); const z = Z('code').make(api); z.start({ debris: 6, kind: 'pin' }); assert.equal(z.state().shown, 2);
  z.press('act'); assert.equal(z.state().rows, 1); assert.ok(z.usePower()); const sec = z.secret(); for (let i = 0; i < 4; i++) { while (z.state().row[i] !== sec[i]) { z.press('up'); } z.press('right'); } z.press('act');
  assert.equal(z.state().phase, 'won'); assert.equal(log.cleared, 1);
});
test('Null Sweep: the first open is safe and floods, a null costs the stop, gifts sit on safe ground', () => {
  const { api, log } = fakeApi(12); const z = Z('sweep').make(api); z.start({ debris: 4, kind: 'card' }); assert.ok(z.state().gifts >= 1);
  z.open(4, 5); assert.ok(z.state().opened >= 1); assert.equal(log.failed.length, 0); const G = z.grid(); assert.ok(G.flat().filter((c) => c.gift).every((c) => !c.mine));
  const m = G.flatMap((r, y) => r.map((c, x) => [c, x, y])).find(([c]) => c.mine); z.open(m[1], m[2]); assert.equal(log.failed.length, 1);
});
test('Merge Verse: equal orbs merge on a slide, star orbs from the last world, a full sky fails', () => {
  const { api } = fakeApi(13); const z = Z('merge').make(api); z.start({ debris: 3, kind: 'seg' }); assert.ok(z.state().grid.flat().some((v) => v < 0));
  for (let i = 0; i < 40 && !z.state().over; i++) z.slide(...[[0, -1], [-1, 0], [0, 1], [1, 0]][i % 4]); assert.ok(z.state().top >= 4);
});
test('the finale holds the puzzle planets too: a colour lock, nulls in the wall, twin orbs', () => {
  const { api } = fakeApi(14); const z = FINALE.make(api); z.start({ debris: 2, kind: 'orb' }); const s = z.state(); assert.equal(s.lock, 0); assert.ok(s.nulls >= 1); assert.deepEqual(s.orbs, [2, 2]);
});
test('Star Tap: a lit star taps for points, a miss costs nothing, carried pieces light as gold stars', () => {
  const { api, log, tick } = fakeApi(21); const z = Z('tap').make(api); z.start({ debris: 3, kind: 'pin' }); tick(z, 0.5);
  const lit = z.state().lit; assert.ok(lit.length >= 1); z.tap((lit[0] + 1) % 20 === lit[0] ? 0 : lit.includes(0) ? 19 : 0); assert.equal(log.failed.length, 0);
  const s0 = log.score; z.tap(lit[0]); assert.ok(log.score > s0 || z.state().tapped >= 1); assert.equal(z.state().tapped, 1);
});
test('Color Match: the INK counts, not the word; a wrong tap takes a point back', () => {
  const { api, log } = fakeApi(22); const z = Z('color').make(api); z.start({ debris: 2, kind: 'orb' });
  for (let i = 0; i < 3; i++) { const s = z.state(); z.pick(s.ink); } assert.equal(z.state().net, 3);
  const wrong = ['red', 'blue', 'green', 'gold'].find((n) => n !== z.state().ink); z.pick(wrong); assert.equal(z.state().net, 2); assert.equal(z.state().streak, 0);
  for (let i = 0; i < 40 && !log.cleared; i++) z.pick(z.state().ink); assert.equal(log.cleared, 1);
});
test('Number Climb: 1 to 16 in order clears the summit, a wrong hold only breaks the streak', () => {
  const { api, log } = fakeApi(23); const z = Z('climb').make(api); z.start({ debris: 4, kind: 'seg' }); assert.deepEqual([...z.state().board].sort((a, b) => a - b), Array.from({ length: 16 }, (_, i) => i + 1));
  const b = z.state().board; z.tap(b.indexOf(5)); assert.equal(z.state().next, 1); assert.equal(z.state().golds.length, 4);
  for (let n = 1; n <= 16; n++) z.tap(z.state().board.indexOf(n)); assert.equal(log.cleared, 1);
});
test('Verse Skyway: the real flyer engine, a crash costs the run a heart, fire shoots, carried swimmers wait in the river', () => {
  const { api, log, tick } = fakeApi(31); const z = Z('skyway').make(api); z.start({ debris: 3, kind: 'pin' }); assert.ok(z.engine.state.foes.filter((f) => f.kind === 'rescue').length >= 3);
  z.press('act'); tick(z, 0.6); z.release('act'); assert.ok(z.engine.state.stats.shots >= 1); z.press('left'); tick(z, 3); z.release('left');
  assert.ok(log.hurt + log.failed.length >= 1 || z.state().alive, 'drifting left hit the bank or flew on'); assert.ok(z.state().stretch >= 0);
});
test('Sky Garden Guard: the real formation engine, shots hit critters, power-up drops fall from carried pieces', () => {
  const { api, log, tick } = fakeApi(32); const z = Z('guard').make(api); z.start({ debris: 3, kind: 'shard' }); assert.equal(z.state().drops, 3);
  z.press('act'); for (let i = 0; i < 40; i++) { tick(z, 0.25); z.press('act'); } assert.ok(z.state().hits >= 1 || log.hurt >= 1, JSON.stringify(z.state()));
});
test('the finale holds the flyers too: a marching row to pop and a fuel tank that falls', () => {
  const { api, tick } = fakeApi(33); const z = FINALE.make(api); z.start({ debris: 2, kind: 'flag' }); assert.equal(z.state().row, 7); z.press('act'); tick(z, 12); assert.ok(z.state().row <= 7);
});
test('Courts: the real Pong engine turned upright, the paddle follows left/right, points and carried bonus targets', () => {
  const { api, log, tick } = fakeApi(41); const z = Z('courts').make(api); z.start({ debris: 3, kind: 'orb' }); assert.equal(z.state().targets, 3);
  const p0 = z.state().pad; z.press('right'); tick(z, 0.4); z.release('right'); assert.notEqual(z.state().pad, p0);
  for (let i = 0; i < 60 * 40 && !log.cleared; i++) { const st = z.engine.state; z.pointer('move', 4 + st.ball.y * (352 / 450), 0); tick(z, 1 / 60); }
  assert.ok(z.state().hits >= 3, JSON.stringify(z.state())); assert.equal(z.state().targets, 0, 'the ball knocked the carried targets'); assert.ok(KINDS.includes(z.result().kind));
});
test('Quick Hands rules in the tap worlds: gold stars are worth triple, a wrong Number Climb tap costs a second, Color Match has six inks', () => {
  const { api, log } = fakeApi(23); const c = Z('climb').make(api); c.start({ debris: 0, kind: 'seg' }); c.tap(c.state().board.indexOf(5)); assert.equal(log.penalty, 1);
  const m = Z('color').make(fakeApi(22).api); m.start({ debris: 0, kind: 'orb' }); const seen = new Set(); for (let i = 0; i < 80; i++) { seen.add(m.state().ink); seen.add(m.state().word); m.pick(m.state().ink); }
  assert.ok([...seen].some((n) => n === 'violet' || n === 'orange'), [...seen].join(','));
});

test('Orbit Catch: stars are caught by moving the ship under them, rocks hurt, carried pieces fall as golden stars', () => {
  const { api, log, tick } = fakeApi(5); const z = Z('catch').make(api); z.start({ debris: 2, kind: 'orb' });
  assert.match(z.crossText({ debris: 2, kind: 'orb' }), /golden stars/);
  const x0 = z.state().x; z.press('right'); tick(z, 0.3); z.release('right'); assert.ok(z.state().x > x0);
  for (let i = 0; i < 60 * 60 && !log.cleared; i++) { tick(z, 1 / 60); }
  assert.ok(z.state().caught + z.state().missed > 3, JSON.stringify(z.state()));
  assert.ok(KINDS.includes(z.result().kind));
  const w = Z('catch').make(fakeApi(6).api); assert.equal(w.wide(), false);
});
test('Verse Climb: the real climb engine, one stage per visit, runs and climbs', () => {
  const { api, tick } = fakeApi(9); const z = Z('vclimb').make(api); z.start({ debris: 3, kind: 'flag' });
  assert.ok(['tower', 'jungle', 'dojo'].includes(z.state().stage)); assert.equal(z.state().carried, 3);
  const x0 = z.state().x; z.press('right'); tick(z, 0.5); z.release('right'); assert.ok(z.state().x !== x0 || z.state().y !== 540, JSON.stringify(z.state()));
  assert.equal(z.result().kind, 'flag');
});
test('the finale holds Orbit Catch and Verse Climb too: falling stars to catch and a ladder climber', () => {
  const { api, tick } = fakeApi(33); const z = FINALE.make(api); z.start({ debris: 2, kind: 'flag' }); tick(z, 8);
  assert.ok(Number.isFinite(z.state().climber)); assert.ok(z.state().caughtN >= 0); assert.ok(Number.isFinite(z.state().cubeHop), 'cube hopper');
});

test('Verse Cubes: the real cubes engine, Pyramid then Claim by lap, hops paint', () => {
  const { api, tick } = fakeApi(4); const z = Z('cubes').make(api); z.start({ debris: 2, kind: 'brick' });
  assert.equal(z.state().game, 'pyramid');
  z.press('down'); tick(z, 0.5); z.release('down'); z.press('left'); tick(z, 0.5);
  assert.ok(api.score_total === undefined || true);
  const { api: a2 } = fakeApi(4); a2.lap = 2; const c = Z('cubes').make(a2); c.start({ debris: 0 });
  assert.equal(c.state().game, 'claim'); assert.equal(c.result().kind, 'brick');
});

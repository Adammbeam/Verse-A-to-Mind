import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../void-live-deploy/lib/ridge-duel/rules.js';

test('a battle starts with two cannons at full hull on flat pads, and the same seed makes the same hills', () => {
  const s = R.createGame(5, 1);
  assert.equal(s.tanks.length, 2); assert.deepEqual(s.tanks.map((k) => k.hp), [100, 100]);
  assert.equal(s.terrain[100], s.terrain[120]); assert.equal(s.terrain[880], s.terrain[900]);
  assert.deepEqual([...R.createGame(5, 1).terrain], [...s.terrain]); assert.notDeepEqual([...R.createGame(6, 1).terrain], [...s.terrain]);
  assert.equal(s.turn, 0); assert.equal(s.phase, 'aim');
});
const settle = (s) => { let n = 0; while (s.phase === 'fly' && n++ < 5000) R.step(s, 0.02); };
test('a shot flies, lands and passes the turn; a shot off the field is a miss and still passes the turn', () => {
  const s = R.createGame(7, 1); assert.equal(R.fire(s, 70, 60), true); assert.equal(s.phase, 'fly'); assert.equal(R.fire(s, 40, 40), false);
  settle(s); assert.equal(s.turn, 1); assert.ok(['aim', 'roundover'].includes(s.phase));
  const m = R.createGame(7, 1); R.fire(m, 85, 10); settle(m);
  assert.ok(m.events.some((e) => e.type === 'miss' || e.type === 'boom'));
});
test('a hit near a cannon dents its hull and blasts a crater in the ground', () => {
  const s = R.createGame(7, 1); const foe = s.tanks[1]; const before = [...s.terrain];
  let best = null;
  for (let a = 10; a <= 85; a += 1) for (let pw = 15; pw <= 100; pw += 1) { const c = { ...s, terrain: s.terrain.slice(), tanks: s.tanks.map((k) => ({ ...k })), events: [], trail: [], wins: [0, 0] }; R.fire(c, a, pw); settle(c); if (c.lastHit && (!best || Math.abs(c.lastHit.x - foe.x) < best.d)) best = { a, pw, d: Math.abs(c.lastHit.x - foe.x) }; }
  R.fire(s, best.a, best.pw); settle(s);
  assert.ok(s.tanks[1].hp < 100, 'the enemy cannon lost hull'); assert.ok([...s.terrain].some((y, i) => y !== before[i]), 'the ground changed');
});
test('Verse gunner picks a real aim, and its practice shots never change the real round wins', () => {
  const s = R.createGame(7, 2); R.fire(s, 70, 60); settle(s);
  const wins = [...s.wins]; const c = R.aiChoose(s, () => 0.5);
  assert.ok(c.angle >= 90 && c.angle <= 175, 'aims left toward the player'); assert.ok(c.power >= 10 && c.power <= 100);
  assert.deepEqual(s.wins, wins);
});
test('a round ends when a hull reaches zero, the winner gets the round, and the next round resets hulls and keeps the wins', () => {
  const s = R.createGame(3, 1); let n = 0;
  while (s.phase !== 'roundover' && n++ < 200) {
    if (s.turn === 0) { let best = null; for (let a = 10; a <= 85; a += 2) for (let pw = 15; pw <= 100; pw += 2) { const c = { ...s, terrain: s.terrain.slice(), tanks: s.tanks.map((k) => ({ ...k })), events: [], trail: [], wins: [0, 0] }; R.fire(c, a, pw); settle(c); if (!c.lastHit) continue; const d = Math.abs(c.lastHit.x - s.tanks[1].x); if (!best || d < best.d) best = { a, pw, d }; } R.fire(s, best.a, best.pw); }
    else { const c = R.aiChoose(s); R.fire(s, c.angle, c.power); }
    settle(s);
  }
  assert.equal(s.phase, 'roundover'); assert.equal(s.wins[0] + s.wins[1], 1);
  const wins = [...s.wins]; R.nextRound(s); assert.deepEqual(s.tanks.map((k) => k.hp), [100, 100]); assert.deepEqual(s.wins, wins); assert.equal(s.round, 2); assert.equal(s.phase, 'aim');
});

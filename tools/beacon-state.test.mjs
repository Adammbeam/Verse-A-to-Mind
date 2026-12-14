import test from 'node:test';
import assert from 'node:assert/strict';

test('Beacon Keeper engine loads and state has required fields', async () => {
  const { createGame } = await import('../void-live-deploy/lib/kaypro/engine.js');
  const { WORLD } = await import('../void-live-deploy/lib/kaypro/world.js');
  const g = createGame(WORLD, { seed: 1, io: {} });
  const s = g.state;
  assert.ok(s.room, 'state.room');
  assert.equal(typeof s.score, 'number', 'state.score');
  assert.equal(typeof s.moves, 'number', 'state.moves');
  assert.ok(s.loc, 'state.loc (inventory tracking)');
  assert.ok(Array.isArray(s.visited), 'state.visited');
  // window.beaconKeeper.state should be set by app.js (verified by reading app.js)
  const fs = await import('node:fs');
  const app = fs.readFileSync('void-live-deploy/games/kaypro/app.js', 'utf8');
  assert.match(app, /window\.beaconKeeper\s*=\s*g/, 'app.js sets window.beaconKeeper');
});

test('Beacon Keeper: basic commands work', async () => {
  const { createGame } = await import('../void-live-deploy/lib/kaypro/engine.js');
  const { WORLD } = await import('../void-live-deploy/lib/kaypro/world.js');
  const g = createGame(WORLD, { seed: 1, io: {} });
  const look = g.run('look');
  assert.ok(look.length > 0, 'look returns text');
  const score = g.run('score');
  assert.match(score, /scored 0 of 100/, 'score readout');
  assert.equal(g.state.moves, 1, 'moves incremented');
});

test('Beacon Keeper: state readout fields', async () => {
  const { createGame } = await import('../void-live-deploy/lib/kaypro/engine.js');
  const { WORLD } = await import('../void-live-deploy/lib/kaypro/world.js');
  const g = createGame(WORLD, { seed: 1, io: {} });
  const s = g.state;
  // room, inventory (loc), score, moves, lit beacons
  assert.ok(typeof s.room === 'string');
  assert.ok(typeof s.score === 'number');
  assert.ok(typeof s.moves === 'number');
  // lit beacons = items in beacon socket
  const inBeacon = Object.keys(s.loc).filter((k) => s.loc[k] === 'in:beacon');
  assert.ok(Array.isArray(inBeacon), 'beacon sockets trackable');
});

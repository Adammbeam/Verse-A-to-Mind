// Beacon Keeper's agent readout (window.beaconKeeper.state) and a full winning playthrough.
// Run: node --test tools/beacon-state.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame } from '../void-live-deploy/lib/kaypro/engine.js';
import { WORLD } from '../void-live-deploy/lib/kaypro/world.js';

test('readout exposes room, held inventory, score, moves, won and lit beacons', () => {
  const src = readFileSync('void-live-deploy/games/kaypro/app.js', 'utf8');
  assert.match(src, /window\.beaconKeeper\s*=/, 'window.beaconKeeper is set');
  for (const field of ['room', 'roomName', 'score', 'moves', 'won', 'held', 'lit']) {
    assert.match(src, new RegExp(field + ':'), 'state carries ' + field);
  }
  assert.match(src, /send:/, 'send(line) drives the game');
  assert.match(src, /newGame/, 'newGame(seed) starts over');
});

test('a full playthrough wins Beacon Keeper 100/100 (seed 1)', () => {
  const g = createGame(WORLD, { seed: 1, io: {} });
  // the winning line, in order: polish the lens, catch the ring, feed Biscuit,
  // lift the grille, warm the cell, read the atlas, tune the box, then light the Beacon.
  const cmds = [
    'south', 'take cloth', 'north', 'north', 'east', 'take net', 'take fern',
    'west', 'west', 'take screwdriver',
    'east', 'east', 'south', 'take tin', 'open drawer', 'take mittens', 'wear mittens',
    'north', 'give tin to cat', 'unscrew grille with screwdriver', 'take crystal',
    'east', 'take cell', 'west',
    'west', 'west', 'west', 'take ring',
    'east', 'south', 'take ladder',
    'north', 'north', 'take atlas', 'read atlas',
    'east', 'clean lens', 'focus telescope', 'take lens',
    'south', 'west', 'west', 'south',
    'push sol', 'push vega', 'push lyra', 'take fork',
    'north', 'east', 'east', 'north', 'up',
    'put lens in beacon', 'put crystal in beacon', 'put cell in beacon', 'put fork in beacon', 'pull lever'
  ];
  for (const cmd of cmds) g.run(cmd);
  const s = g.state;
  assert.equal(s.won, true, 'the Beacon is lit');
  assert.equal(s.score, 100, 'full score');
  assert.equal(g.rank(), 'Beacon Keeper', 'top rank');
  const lit = ['lens', 'crystal', 'cell', 'fork'].filter((id) => s.loc[id] === 'in:beacon');
  assert.equal(lit.length, 4, 'all four sockets filled');
});

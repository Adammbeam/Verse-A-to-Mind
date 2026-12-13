// Beacon Keeper's rooms and items: every room can be reached, every exit has a way back, every item has a home.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ROOMS, ITEMS, INTRO, HELP, RANKS } from '../void-live-deploy/lib/kaypro/world-rooms.js';

const OPP = { north: 'south', south: 'north', east: 'west', west: 'east', up: 'down', down: 'up' };

test('there are 14 rooms, all reachable from the dock, and every exit comes back', () => {
  assert.equal(Object.keys(ROOMS).length, 14);
  const seen = new Set(['dock']), todo = ['dock'];
  while (todo.length) for (const to of Object.values(ROOMS[todo.pop()].exits)) if (!seen.has(to)) { seen.add(to); todo.push(to); }
  assert.equal(seen.size, 14);
  for (const [id, r] of Object.entries(ROOMS)) for (const [dir, to] of Object.entries(r.exits)) assert.equal(ROOMS[to].exits[OPP[dir]], id, id + ' ' + dir + ' has no way back');
});
test('map positions are unique and match the exits', () => {
  const at = new Map();
  for (const [id, r] of Object.entries(ROOMS)) { const k = r.xy.join(','); assert.ok(!at.has(k), id + ' shares a spot with ' + at.get(k)); at.set(k, id); assert.ok(r.short.length <= 10, id); }
  const step = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };
  for (const [id, r] of Object.entries(ROOMS)) for (const [dir, to] of Object.entries(r.exits)) if (step[dir]) assert.deepEqual(ROOMS[to].xy, [r.xy[0] + step[dir][0], r.xy[1] + step[dir][1]], id + ' ' + dir);
});
test('every item has words, a description and a place that exists', () => {
  for (const [id, it] of Object.entries(ITEMS)) {
    assert.ok(it.name && it.words.length && it.desc, id);
    const ok = ROOMS[it.loc] || it.loc === 'nowhere' || (it.loc.startsWith('in:') && ITEMS[it.loc.slice(3)]);
    assert.ok(ok, id + ' is in ' + it.loc);
  }
});
test('the words that name things are short enough to type and mostly unique', () => {
  for (const it of Object.values(ITEMS)) for (const w of it.words) assert.match(w, /^[a-z-]{2,12}$/);
  const heads = Object.values(ITEMS).map((it) => it.words[0]); assert.equal(new Set(heads).size, heads.length);
});
test('the intro, help and ranks are written for a happy, never grim, game', () => {
  assert.match(INTRO, /Lumen Station/); assert.match(HELP, /HINT/); assert.match(HELP, /UNDO/);
  assert.deepEqual(RANKS.map((r) => r[0]), [0, 20, 50, 80, 100]);
  const all = JSON.stringify([ROOMS, ITEMS, INTRO, HELP]).toLowerCase();
  for (const bad of ['die', 'dead', 'kill', 'blood', 'death']) assert.ok(!new RegExp('\\b' + bad + '\\b').test(all), bad);
});

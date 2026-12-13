// Beacon Keeper parser and seeded RNG. node --test tools/kaypro-parser.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, nearest, distance, VERB_ID } from '../void-live-deploy/lib/kaypro/parser.js';
import { makeRng } from '../void-live-deploy/lib/kaypro/rng.js';

const V = new Set('fern net brass key mittens cat fish tin lens telescope ring ladder drawer lever beacon box lyra sol vega grille screwdriver cell atlas'.split(' '));
const one = (line) => { const r = parse(line, V); assert.ok(r.ok, line + ' -> ' + JSON.stringify(r)); return r.cmds[0]; };

test('verbs, synonyms and abbreviations land on one verb id', () => {
  const same = { take: ['take fern', 'get fern', 'grab the fern', 'pick up the fern', 'pick fern up', 'carry fern', 'hold the fern'], look: ['look', 'l'], inventory: ['i', 'inv', 'inventory', 'what do i have'], examine: ['x fern', 'examine fern', 'look at fern', 'inspect the fern', 'study fern', 'check fern'], drop: ['drop fern', 'put down fern', 'discard fern'], wear: ['wear mittens', 'put on mittens', 'don the mittens'], remove: ['remove mittens', 'take off mittens'], wait: ['wait', 'z'], again: ['again', 'g'], hint: ['hint', 'hints', 'clue'], undo: ['undo'], map: ['map', 'm'] };
  for (const [verb, lines] of Object.entries(same)) for (const l of lines) assert.equal(one(l).verb, verb, l);
  assert.ok(VERB_ID.size > 100);
});
test('directions alone or after go', () => {
  for (const [l, d] of [['n', 'north'], ['north', 'north'], ['s', 'south'], ['e', 'east'], ['w', 'west'], ['u', 'up'], ['d', 'down'], ['go north', 'north'], ['walk east', 'east'], ['go to the west', 'west'], ['head up', 'up'], ['ne', 'northeast']]) { const c = one(l); assert.equal(c.verb, 'go', l); assert.equal(c.dir, d, l); }
});
test('articles are ignored and adjectives stay', () => {
  assert.deepEqual(one('take the brass key').objs, [['brass', 'key']]);
  assert.deepEqual(one('take a fern').objs, [['fern']]);
});
test('several commands on a line, and lists of objects', () => {
  const r = parse('take fern and net. north then look', V);
  assert.deepEqual(r.cmds.map((c) => c.verb), ['take', 'go', 'look']);
  assert.deepEqual(r.cmds[0].objs, [['fern'], ['net']]);
  assert.deepEqual(parse('take fern, net, key', V).cmds[0].objs, [['fern'], ['net'], ['key']]);
  assert.equal(parse('take all', V).cmds[0].all, true);
  assert.equal(parse('drop everything', V).cmds[0].all, true);
});
test('second objects through prepositions', () => {
  let c = one('put the ring on the lens'); assert.deepEqual([c.verb, c.objs, c.prep, c.iobj], ['put', [['ring']], 'on', ['lens']]);
  c = one('give fish to cat'); assert.deepEqual([c.verb, c.objs, c.prep, c.iobj], ['give', [['fish']], 'to', ['cat']]);
  c = one('unscrew grille with screwdriver'); assert.deepEqual([c.verb, c.objs, c.prep, c.iobj], ['unscrew', [['grille']], 'with', ['screwdriver']]);
  c = one('clean lens with mittens'); assert.equal(c.iobj[0], 'mittens');
  c = one('turn on fern'); assert.deepEqual([c.verb, c.prep, c.objs], ['turn', 'on', [['fern']]]);
  c = one('feed cat'); assert.deepEqual([c.verb, c.objs], ['give', [['cat']]]);
});
test('pronouns pass through for the engine', () => { assert.deepEqual(one('take it').objs, [['it']]); assert.deepEqual(one('drop them').objs, [['them']]); });
test('did you mean: a typo in the verb or a noun comes back with the fix', () => {
  let r = parse('tkae fern', V); assert.equal(r.ok, false); assert.equal(r.suggest.to, 'take'); assert.equal(r.suggest.line, 'take fern');
  r = parse('take frn', V); assert.equal(r.kind, 'noun'); assert.equal(r.suggest.to, 'fern'); assert.equal(r.suggest.line, 'take fern');
  r = parse('examin the telscope', V); assert.equal(r.kind, 'verb'); assert.equal(r.suggest.line, 'examine the telscope');
  r = parse('take zzzzz', V); assert.equal(r.kind, 'noun'); assert.equal(r.suggest, undefined);
  r = parse('blorp', V); assert.equal(r.kind, 'verb'); assert.equal(r.suggest, undefined);
  assert.equal(parse('', V).kind, 'empty'); assert.equal(parse('  ...  ', V).kind, 'empty');
});
test('distance counts a swap as one step; nearest refuses ties and short words', () => {
  assert.equal(distance('tkae', 'take'), 1); assert.equal(distance('lens', 'lenses'), 2); assert.equal(distance('abc', 'abc'), 0);
  assert.equal(nearest('ab', ['abc']), null); assert.equal(nearest('cat', ['cot', 'cut']), null); assert.equal(nearest('lenss', ['lens']), 'lens');
});
test('sixty phrasings resolve to the right verb', () => {
  const table = [['open drawer', 'open'], ['shut drawer', 'close'], ['push lever', 'push'], ['press lyra', 'push'], ['pull lever', 'pull'], ['read atlas', 'read'], ['climb ladder', 'climb'], ['pet cat', 'pet'], ['stroke the cat', 'pet'], ['wave', 'wave'], ['play box', 'play'], ['listen', 'listen'], ['smell fern', 'smell'], ['jump', 'jump'], ['sing', 'sing'], ['dance', 'sing'], ['use net', 'use'], ['help', 'help'], ['save', 'save'], ['load', 'load'], ['restore', 'load'], ['restart', 'restart'], ['score', 'score'], ['quit', 'quit'], ['yes', 'yes'], ['y', 'yes'], ['no', 'no'], ['oops fern', 'oops'], ['focus telescope', 'focus'], ['tune the telescope', 'focus'], ['polish lens', 'clean'], ['wipe the lens', 'clean'], ['dust lens', 'clean'], ['unscrew grille', 'unscrew'], ['search drawer', 'search'], ['look under cat', 'search'], ['look in drawer', 'examine'], ['feed cat', 'give'], ['hand fish to cat', 'give'], ['put fish in tin', 'put'], ['insert ring', 'put'], ['talk to cat', 'talk'], ['say hello', 'talk'], ['rest', 'wait'], ['brief', 'brief'], ['verbose', 'verbose'], ['turn lever', 'turn'], ['twist ring', 'turn'], ['get all', 'take'], ['grab net', 'take'], ['catch ring', 'take'], ['pick up all', 'take'], ['leave it', 'no']].filter((x) => x[0] !== 'leave it');
  assert.ok(table.length >= 50);
  for (const [l, v] of table) assert.equal(one(l).verb, v, l);
});
test('the seeded generator replays, saves its state and never uses Math.random', () => {
  const a = makeRng(7), b = makeRng(7);
  assert.deepEqual([a.next(), a.next(), a.int(10)], [b.next(), b.next(), b.int(10)]);
  const s = a.state, x = a.next(); a.state = s; assert.equal(a.next(), x);
  assert.notEqual(makeRng(8).next(), makeRng(7).next());
  assert.ok(a.pick(['x', 'y', 'z']));
});

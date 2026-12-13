// Beacon Keeper's engine on a tiny made-up world. node --test tools/kaypro-engine.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../void-live-deploy/lib/kaypro/engine.js';

const world = () => ({
  title: 'Fixture', max: 10, start: 'hall', intro: 'FIXTURE', help: 'HELP TEXT', ranks: [[0, 'Visitor'], [10, 'Winner']], vocab: [],
  rooms: {
    hall: { name: 'Hall', short: 'Hall', xy: [0, 0], words: ['hall'], desc: 'A plain hall.', exits: { east: 'attic', south: 'cellar' } },
    attic: { name: 'Attic', short: 'Attic', xy: [1, 0], words: ['attic'], desc: 'A dusty attic.', exits: { west: 'hall' } },
    cellar: { name: 'Cellar', short: 'Cellar', xy: [0, 1], words: ['cellar'], dark: true, desc: 'A cool cellar.', exits: { north: 'hall' } },
  },
  items: {
    lamp: { name: 'lamp', words: ['lamp', 'brass'], desc: 'A brass lamp.', loc: 'hall', light: true },
    key: { name: 'brass key', words: ['key', 'brass'], desc: 'A small key.', loc: 'attic' },
    box: { name: 'box', words: ['box'], desc: 'A wooden box.', loc: 'hall', fixed: true, container: true, openable: true },
    coin: { name: 'coin', words: ['coin'], desc: 'A gold coin.', loc: 'in:box' },
    statue: { name: 'statue', words: ['statue'], desc: 'Too heavy.', loc: 'attic', fixed: true, scenery: true },
    hat: { name: 'hat', words: ['hat'], desc: 'A hat.', loc: 'hall', wearable: true },
  },
  rules: [
    { verb: 'push', obj: 'statue', run: (c) => { c.say('The statue slides.'); c.award('push', 5, 'Nice.'); } },
    { verb: 'give', obj: 'coin', iobj: 'statue', when: (c) => c.held('coin'), run: (c) => { c.move('coin', 'nowhere'); c.award('coin', 5); c.win('You win.'); } },
    { verb: 'jump', run: (c) => c.say('Jump ' + c.rng.int(1000)) },
  ],
  hints: [
    { id: 'coin', done: (c) => c.held('coin') || c.S.won, tiers: ['Open something.', 'Open the box.', 'Type OPEN BOX, then TAKE COIN.'] },
    { id: 'statue', done: (c) => c.S.won, tiers: ['The statue likes gifts.', 'Give it the coin.'] },
  ],
});
const play = (seed = 1, io) => { const g = createGame(world(), { seed, io }); return { g, say: (l) => g.run(l) }; };

test('look, go, and the room description lists items and exits', () => {
  const { g, say } = play();
  assert.match(g.intro(), /HALL/); assert.match(say('look'), /A plain hall\..*lamp.*hat.*Exits: east, south/s);
  assert.match(say('e'), /ATTIC/); assert.match(say('go west'), /HALL/); assert.match(say('walk to the attic'), /ATTIC/);
  assert.match(say('up'), /cannot go up/);
});
test('take, drop, inventory, take all, pronouns', () => {
  const { say } = play();
  assert.equal(say('take lamp'), 'Taken.'); assert.match(say('take lamp'), /already/); assert.match(say('i'), /carrying: a lamp/);
  assert.match(say('take all'), /hat: Taken/); assert.match(say('drop it'), /Dropped/); assert.match(say('take it'), /Taken/);
  assert.match(say('drop all'), /Dropped/); assert.match(say('inventory'), /not carrying/); assert.match(say('take box'), /cannot pick up/);
});
test('containers open and close, and show what is inside', () => {
  const { say } = play();
  assert.match(say('take coin'), /do not see/); assert.match(say('open box'), /Inside you see a coin/); assert.match(say('open box'), /already open/);
  assert.equal(say('take coin'), 'Taken.'); assert.match(say('put coin in box'), /You put the coin in the box/); assert.match(say('close box'), /close/);
  say('open box'); say('take coin'); say('close box'); assert.match(say('put coin in box'), /closed/);
});
test('wear and remove; the implied take', () => {
  const { say } = play();
  assert.match(say('wear hat'), /first taking the hat.*You put on the hat/s); assert.match(say('i'), /hat \(worn\)/); assert.match(say('remove hat'), /take off/);
});
test('a dark room hides things until a light comes along', () => {
  const { say } = play();
  say('s'); assert.match(say('look'), /pitch dark/);
  say('n'); say('take lamp'); assert.match(say('s'), /A cool cellar/);
});
test('two matching things ask which, and a word settles it', () => {
  const { say } = play(); say('take lamp'); say('e');
  assert.match(say('take brass'), /Taken/); say('drop brass'); say('take brass');
  assert.match(say('examine brass'), /Which do you mean, the .+ or the .+\?/);
  assert.equal(say('key'), 'A small key.'); assert.match(say('examine lamp'), /A brass lamp/);
});
test('score, rank, a win, and what is allowed after it', () => {
  const { g, say } = play(); say('e'); assert.match(say('push statue'), /Your score went up by 5/);
  assert.doesNotMatch(say('push statue'), /score went up/);
  say('w'); say('open box'); say('take coin'); say('e'); const end = say('give coin to statue');
  assert.match(end, /You win\..*10 of 10.*Rank: Winner/s); assert.equal(g.state.won, true);
  assert.match(say('take lamp'), /game is complete/); assert.match(say('score'), /10 of 10/);
});
test('undo steps back exactly, including the random numbers', () => {
  const { g, say } = play(3); const a = say('jump'); const snapshot = g.snap();
  const b = say('jump'); say('take lamp'); assert.equal(g.undoDepth, 3);
  say('undo'); say('undo'); assert.equal(g.snap(), snapshot); assert.equal(say('jump'), b); assert.match(say('undo') + say('undo') + say('undo'), /nothing to undo/i);
});
test('same seed, same commands, same transcript; another seed differs', () => {
  const t = (seed) => { const { say } = play(seed); return ['jump', 'take lamp', 'jump', 'wait', 'jump', 'wait'].map(say).join('|'); };
  assert.equal(t(5), t(5)); assert.notEqual(t(5), t(6));
});
test('save, load and restart', () => {
  const store = {}; const { g, say } = play(1, { save: (s, t) => { store[s] = t; }, load: (s) => store[s] });
  say('take lamp'); assert.match(say('save'), /Saved to slot 1/); say('e'); say('take key');
  assert.match(say('load'), /Loaded slot 1.*HALL/s); assert.equal(g.state.room, 'hall'); assert.match(say('i'), /lamp/); assert.doesNotMatch(say('i'), /key/);
  assert.match(say('load 9'), /no save in slot 9/); assert.match(say('restart'), /FIXTURE/); assert.match(say('i'), /not carrying/);
});
test('again, oops, and did-you-mean with yes', () => {
  const { say } = play(); say('take lamp'); assert.match(say('again'), /already/);
  assert.match(say('tkae hat'), /Did you mean "take"/); assert.equal(say('y'), 'Taken.');
  assert.match(say('take hta'), /Did you mean "hat"/); assert.match(say('no'), /All right/);
  assert.match(say('drop hta'), /Did you mean/); assert.match(say('oops hat'), /Dropped/);
  assert.match(say('blorp'), /do not know how to "blorp"/); assert.match(say(''), /Say what you want/); assert.match(say('take zzzzz'), /do not know the word/);
});
test('hints climb three tiers, move on when solved, and never cost points', () => {
  const { g, say } = play(); const s0 = g.state.score;
  assert.match(say('hint'), /Hint 1 of 3: Open something/); assert.match(say('hint'), /Hint 2 of 3: Open the box/); assert.match(say('hint'), /Hint 3 of 3: Type OPEN BOX/);
  say('open box'); say('take coin'); assert.match(say('hint'), /Hint 1 of 2: The statue likes gifts/); assert.equal(g.state.score, s0);
});
test('the map shows the rooms you have seen with a star where you are', () => {
  const { say } = play(); const m1 = say('map'); assert.match(m1, /\*Hall/); assert.match(m1, /\?/);
  say('e'); const m2 = say('map'); assert.match(m2, /\*Attic/); assert.match(m2, /\[Hall/); assert.ok(m2.split('\n').every((l) => l.length <= 80));
});
test('several commands on a line run in order; brief mode; help', () => {
  const { say } = play(); const out = say('take lamp. e then take key. wait'); assert.match(out, /Taken\.[\s\S]*ATTIC[\s\S]*Taken/);
  assert.match(say('brief'), /Short/); assert.match(say('w'), /HALL\n/); assert.equal(say('help'), 'HELP TEXT');
});

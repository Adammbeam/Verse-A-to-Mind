// Beacon Keeper from start to finish, through the parser. node --test tools/kaypro.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../void-live-deploy/lib/kaypro/engine.js';
import { WORLD } from '../void-live-deploy/lib/kaypro/world.js';
import { ROOMS, ITEMS } from '../void-live-deploy/lib/kaypro/world-rooms.js';
import { HINTS } from '../void-live-deploy/lib/kaypro/world-rules.js';
import { makeRng } from '../void-live-deploy/lib/kaypro/rng.js';

const fresh = (seed = 1) => createGame(JSON.parse(JSON.stringify(WORLD)) && WORLD, { seed });
const head = (id) => ITEMS[id].words[0];

// A walkthrough written as a person would type it. It reads the order of the stars off the atlas, as a player must.
function walkthrough(g, log = []) {
  const say = (l) => { const o = g.run(l); log.push('> ' + l, o); return o; };
  for (const l of ['s', 'take cloth', 'n', 'e', 'take tin', 'open drawer', 'take mittens', 'wear mittens', 'n', 'take net', 'take fern', 'give tin to cat', 'e', 'take cell', 'w', 'w', 'w', 'take screwdriver', 's', 'take ladder', 'n', 'n', 'take atlas']) say(l);
  const order = /in this order: (\w+), then (\w+), then (\w+)/.exec(say('read atlas')); assert.ok(order, 'the atlas names three stars');
  for (const l of ['s', 'w', 'take ring', 's', ...order.slice(1).map((s) => 'press ' + s), 'take fork', 'n', 'e', 'e', 'e', 'unscrew grille with screwdriver', 'take crystal', 'w', 'n', 'clean lens with cloth', 'focus telescope', 'take lens', 'u', 'put lens in beacon', 'put crystal in beacon', 'put cell in beacon', 'put fork in beacon']) say(l);
  return say('pull lever');
}

test('a full playthrough wins with all 100 points, whatever the seed', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const g = fresh(seed), log = [];
    const end = walkthrough(g, log);
    assert.match(end, /THE END/, 'seed ' + seed); assert.match(end, /100 of 100 in \d+ moves\. Rank: Beacon Keeper/);
    assert.equal(g.state.score, 100); assert.equal(g.state.won, true);
  }
});
test('the order of the stars comes from the seed, so seeds differ and replays match', () => {
  const orders = new Set();
  for (let seed = 1; seed <= 6; seed++) { const g = fresh(seed); const log = []; walkthrough(g, log); orders.add(log.find((l) => /in this order/.test(l)).match(/order: (.*)\."/)[1]); }
  assert.equal(orders.size, 6);
  const a = [], b = []; walkthrough(fresh(4), a); walkthrough(fresh(4), b); assert.deepEqual(a, b);
});
test('every puzzle gives its points once, and they add up to a hundred', () => {
  const g = fresh(2), got = {}; const say = (l) => g.run(l);
  const log = []; walkthrough(g, log);
  for (const m of log.join('\n').matchAll(/\[Your score went up by (\d+)/g)) got[m[1]] = (got[m[1]] || 0) + 1;
  assert.equal(Object.entries(got).reduce((s, [p, k]) => s + p * k, 0), 100); assert.equal(g.state.scored.length, 12);
  assert.match(say('score'), /100 of 100/);
});
test('the parser is forgiving: typos, synonyms, pronouns, and several commands on a line', () => {
  const g = fresh(1); const say = (l) => g.run(l);
  assert.match(say('tkae tin'), /Did you mean "take"/); assert.match(say('yes'), /Taken|do not see/);
  assert.match(say('e. take tin. take it'), /Taken/); assert.match(say('x draer'), /Did you mean "drawer"/);
  assert.match(say('y'), /drawer|A drawer/); assert.match(say('open drawer then take all'), /oven mittens: Taken/);
  assert.match(say('put on mitts'), /pull on the mittens/); assert.match(say('grab the glow-fern'), /do not see/);
  assert.match(say('inv'), /oven mittens/); assert.match(say('l'), /THE GALLEY/);
});
test('hints cost nothing, climb three tiers, and follow what you have done', () => {
  assert.ok(HINTS.length >= 10 && HINTS.every((h) => h.tiers.length === 3));
  const g = fresh(3); const say = (l) => g.run(l); const score = () => g.state.score;
  const h1 = say('hint'); assert.match(h1, /Hint 1 of 3.*Boiler Nook/); assert.match(say('hint'), /Hint 2 of 3/); assert.match(say('hint'), /Hint 3 of 3/); assert.equal(score(), 0);
  for (const l of ['s', 'take cloth', 'n', 'e', 'open drawer', 'take mittens', 'wear mittens', 'n', 'e', 'take cell']) say(l);
  const h2 = say('hint'); assert.notEqual(h2, h1); assert.match(h2, /Hint 1 of 3: A sleepy cat/);
  walkthrough(fresh(3)); assert.match(createGameDone(), /Beacon/);
  function createGameDone() { const d = fresh(3); walkthrough(d); return d.run('hint'); }
});
test('wrong tries are kind: the puzzles say what is missing and nothing breaks', () => {
  const g = fresh(1); const say = (l) => g.run(l);
  for (const l of ['n', 'e', 'e']) say(l);
  assert.match(say('take cell'), /too hot/); assert.match(say('w'), /GREENHOUSE/); assert.match(say('take ring'), /do not see/);
  assert.match(say('unscrew grille'), /asleep on the grille/); assert.match(say('give cat'), /nothing to offer/); assert.match(say('pet cat'), /snack/);
  say('w'); say('w'); say('n'); assert.match(say('take atlas'), /far above you/);
  say('e'); assert.match(say('take lens'), /dust/); say('u'); assert.match(say('pull lever'), /Still missing: lens, crystal, power cell, tuning fork/);
  assert.match(say('put net in beacon'), /do not see|no socket/);
});
test('the music box forgives wrong notes and starts over', () => {
  const g = fresh(1); const say = (l) => g.run(l);
  for (const l of ['n', 'w', 'w', 's', 'n', 'n']) say(l); // the Library
  g.state.loc.atlas = 'inv'; say('read atlas'); for (const l of ['s', 'w', 's']) say(l);
  assert.match(say('open box'), /lid is shut tight/); assert.match(say('press vega'), /wrong note|Ping/); assert.match(say('press button'), /Which do you mean/);
});
test('no dead ends: after 500 random commands the game can still be won (three seeds)', () => {
  const nouns = [...new Set(Object.values(ITEMS).flatMap((it) => it.words))], verbs = ['take', 'drop', 'put', 'give', 'open', 'close', 'push', 'pull', 'wear', 'remove', 'clean', 'climb', 'pet', 'wave', 'play', 'read', 'unscrew', 'focus', 'use', 'turn', 'search', 'examine'];
  const dirs = ['n', 's', 'e', 'w', 'u', 'd'];
  for (const seed of [11, 12, 13]) {
    const g = fresh(seed), r = makeRng(seed * 7);
    for (let k = 0; k < 500 && !g.state.won; k++) {
      const x = r.next();
      g.run(x < 0.3 ? r.pick(dirs) : x < 0.6 ? r.pick(verbs) + ' ' + r.pick(nouns) : r.pick(verbs) + ' ' + r.pick(nouns) + ' ' + r.pick(['in', 'on', 'to', 'with']) + ' ' + r.pick(nouns));
    }
    solve(g); assert.equal(g.state.won, true, 'seed ' + seed + ' could not be finished'); assert.equal(g.state.score, 100);
  }
});

test('the arcade lists the game, the ask "play beacon keeper" finds it, and the pages link to it', async () => {
  const { GAMES } = await import('../void-live-deploy/lib/arcade-list.js'), { verseGameOf } = await import('../void-live-deploy/skills/verse-game.js');
  const row = GAMES.find((x) => x.id === 'kaypro'); assert.equal(row.where, '/games/kaypro/'); assert.equal(verseGameOf('play beacon keeper')?.id, 'kaypro'); assert.equal(verseGameOf('Beacon Keeper')?.id, 'kaypro');
  const { readFileSync } = await import('node:fs');
  for (const page of ['arcade/index.html', 'games/rom-workbench/index.html', 'nes/index.html']) assert.match(readFileSync(new URL('../void-live-deploy/' + page, import.meta.url), 'utf8'), /\/games\/kaypro\//, page);
  assert.ok(JSON.parse(readFileSync(new URL('../data/game-manifest.json', import.meta.url), 'utf8')).games.kaypro);
});

// A solver that works from any state: it walks to things, fetches them, and does each puzzle that is not done yet.
function solve(g) {
  const S = () => g.state, run = (l) => g.run(l);
  const path = (from, to) => { const seen = new Map([[from, []]]), q = [from]; while (q.length) { const at = q.shift(); if (at === to) return seen.get(at); for (const [d, nx] of Object.entries(ROOMS[at].exits)) if (!seen.has(nx)) { seen.set(nx, [...seen.get(at), d]); q.push(nx); } } throw new Error('no path ' + from + ' ' + to); };
  const goto = (room) => { for (const d of path(S().room, room)) run(d); assert.equal(S().room, room); };
  const roomOf = (id) => { let l = S().loc[id]; while (l.startsWith('in:')) l = S().loc[l.slice(3)]; return l; };
  const fetch = (id) => {
    const l = S().loc[id]; if (l === 'inv' || l === 'worn') return;
    if (l === 'nowhere') return;
    goto(roomOf(id)); if (l.startsWith('in:')) run('open ' + head(l.slice(3))); run('take ' + head(id));
  };
  if (S().loc.lens === 'in:beacon' && S().loc.crystal === 'in:beacon' && S().loc.cell === 'in:beacon' && S().loc.fork === 'in:beacon') { goto('beacon'); run('pull lever'); return; }
  const done = (id) => S().loc[id] === 'in:beacon';
  for (const id of ['cloth', 'tin', 'mittens', 'fern', 'net', 'screwdriver']) fetch(id); run('wear mittens');
  if (!S().flags.fed) { goto('greenhouse'); run('give tin to cat'); }
  if (!done('cell')) { fetch('cell'); }
  if (!S().flags.grilled) { goto('greenhouse'); run('unscrew grille with screwdriver'); }
  if (!done('crystal')) fetch('crystal');
  if (!S().flags.ringed && S().loc.ring !== 'inv') { fetch('ring'); }
  if (!S().flags.tuned) {
    fetch('ladder'); fetch('atlas'); const m = /in this order: (\w+), then (\w+), then (\w+)/.exec(run('read atlas'));
    goto('music'); for (const s of m.slice(1)) run('press ' + s);
  }
  if (!done('fork')) fetch('fork');
  if (!S().flags.clean) { goto('dome'); run('clean lens with cloth'); }
  if (!S().flags.ringed) { fetch('ring'); goto('dome'); run('focus telescope'); }
  if (!done('lens')) fetch('lens');
  goto('beacon'); for (const id of ['lens', 'crystal', 'cell', 'fork']) if (!done(id)) run('put ' + head(id) + ' in beacon');
  run('pull lever');
}

// Ask finds every Verse game: each /games/ page, Parlor room, Patience game, Cubes mode and combination-game world, by name and by a rival's name.
// node --test tools/games-search.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GAMES, LINKED_PAGES } from '../void-live-deploy/lib/arcade-list.js';
import { entries, findGame } from '../void-live-deploy/lib/games-search.js';
import { verseGameOf } from '../void-live-deploy/skills/verse-game.js';
import { MODES as PATIENCE } from '../void-live-deploy/lib/patience/modes.js';
import { MODES as PARLOR } from '../void-live-deploy/lib/parlor/engine.js';
import { MODES as CUBES } from '../void-live-deploy/lib/cubes/engine.js';
import { withList } from './arcade-static-list.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(root + p, 'utf8');
// pages under /games/ that are not rows of their own: old names that open the game that absorbed them, and a tool
const ABSORBED = { 'maze-dash': 'maze dash', 'memory-pairs': 'memory pairs', 'number-climb': 'number climb', 'color-match': 'color match', 'star-tap': 'star tap', 'stack-tower': 'stack tower', pong: 'pong' };
const NOT_GAMES = new Set(['rom-workbench', 'timeline']);

test('every /games/ page and every arcade row can be asked for by name', () => {
  for (const d of readdirSync(root + 'void-live-deploy/games', { withFileTypes: true })) {
    if (!d.isDirectory() || !existsSync(root + 'void-live-deploy/games/' + d.name + '/index.html') || NOT_GAMES.has(d.name)) continue;
    const row = GAMES.find((g) => g.where === '/games/' + d.name + '/');
    if (d.name === 'blackjack') { assert.ok(LINKED_PAGES.find((p) => p.where === '/games/blackjack/'), 'blackjack is in the linked pages'); continue; } // the Card table answers "blackjack" and opens it
    if (d.name === 'voidquest') { assert.ok(GAMES.find((g) => g.id === 'voidquest'), 'voidquest has an arcade row'); continue; } // its page forwards to the ask "play voidquest"
    const ask = row ? row.name : ABSORBED[d.name];
    assert.ok(ask, '/games/' + d.name + '/ has no arcade row and is not listed as absorbed');
    for (const q of [ask, 'play ' + ask]) { const g = verseGameOf(q); assert.ok(g, q + ' finds nothing'); assert.ok(g.where.startsWith('/games/'), q + ' -> ' + g.where); }
  }
});

test('every room, game mode and world inside a game is found', () => {
  const miss = [];
  const want = (q, where) => { const g = verseGameOf(q); if (!g || !g.where.startsWith(where)) miss.push(q + ' -> ' + (g && g.where)); };
  for (const m of Object.keys(PARLOR)) want('parlor ' + m + ' room', '/games/parlor/?mode=' + m);
  for (const [m, v] of Object.entries(PATIENCE)) want('play ' + v.name, '/games/patience/?mode=' + m), want(v.name + ' solitaire', '/games/patience/');
  for (const m of Object.keys(CUBES)) want('verse cubes ' + m, '/games/cubes/?mode=' + m);
  const zones = new Set();
  for (const f of readdirSync(root + 'void-live-deploy/lib/verse-game')) if (/^(zones-[a-j]|finale)\.js$/.test(f)) for (const m of read('void-live-deploy/lib/verse-game/' + f).matchAll(/\{ id: '[a-z0-9-]+', name: '([^']+)', game: '/g)) zones.add(m[1]);
  assert.ok(zones.size >= 20, 'found ' + zones.size + ' worlds');
  for (const z of zones) want(z + ' world', '/games/verse/');
  assert.deepEqual(miss, []);
});

test('rival names, old names and styles find the Verse game that answers them', () => {
  const cases = { 'pac-man': 'comet-chase', 'Pac Man': 'comet-chase', 'donkey kong': 'climb', qbert: 'cubes', tetris: 'starfall-stacks', minesweeper: 'null-sweep', wordle: 'starcode',
    'verse jrpg': 'jrpg', 'Lantern Kingdom': 'jrpg', 'play jrpg': 'jrpg', kaypro: 'kaypro', 'kaypro ii': 'kaypro', solitaire: 'patience', 'space invaders': 'sky-guard', 'river raid': 'skyway', 'play snake': 'snake', breakout: 'void-breaker', 'lights out': 'dim-void', 2048: 'merge-void', nethack: 'roguelike', spacewar: 'orbit-arena', frogger: 'orbit-catch', 'play verse adventure': 'adventure' };
  for (const [q, id] of Object.entries(cases)) { const g = verseGameOf(q); assert.ok(g, q + ' finds nothing'); assert.equal(String(g.id).split(':')[0], id, q); }
  assert.equal(verseGameOf('pac-man history'), null);
  assert.equal(findGame('snake'), null); // a bare animal word is not a game ask
});

test('the entries are generated from GAMES: a new /games/ row is found with no other edit', () => {
  const fake = [...GAMES, { id: 'zz-new', name: 'Zed Quest', mode: 'solo', where: '/games/zz-new/', line: 'x' }];
  assert.equal(findGame('zed quest', fake).where, '/games/zz-new/');
  assert.equal(findGame('play zz new', fake).where, '/games/zz-new/');
  assert.ok(entries(GAMES).length > 90);
});

test('the no-script list on /arcade/ links every /games/ row, including Verse Adventure, Orbit Catch and Blackjack', () => {
  const html = read('void-live-deploy/arcade/index.html');
  assert.equal(withList(html), html, 'run node tools/arcade-static-list.mjs --write');
  for (const p of ['adventure', 'orbit-catch', 'blackjack']) assert.match(html, new RegExp('href="/games/' + p + '/"'));
});

test('a card scrolls with a finger: .vpage allows vertical pan and keeps the scroll inside', () => {
  const css = read('void.html');
  assert.match(css, /\.vpage\{touch-action:pan-y;overscroll-behavior:contain/);
  assert.doesNotMatch(css, /\.thing,\.vpage\{touch-action:none\}/);
});

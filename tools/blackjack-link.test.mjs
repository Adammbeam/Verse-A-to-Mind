// The old /games/blackjack/ link opens straight into Blackjack at Verse's Card table. node --test tools/blackjack-link.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GAMES } from '../void-live-deploy/lib/arcade-list.js';
import { gameLink } from '../void-live-deploy/lib/game-links.js';
const html = fs.readFileSync(new URL('../void-live-deploy/games/blackjack/index.html', import.meta.url), 'utf8');
test('the old Blackjack page sends people (and bookmarks) to the Card table with Blackjack picked, and says so', () => {
  assert.match(html, /http-equiv="refresh" content="0; url=\/\?q=play%20blackjack"/);
  assert.match(html, /location\.replace\('\/\?q=play%20blackjack'/);
  assert.match(html, /href="\/arcade\/"/); assert.match(html, /same table and the same chips/);
});
test('the ask it forwards to opens Blackjack, and the arcade has one Card table entry and no Blackjack entry of its own', () => {
  // 'play blackjack' finding the Card table is checked in tools/games-family.test.mjs
  assert.equal(GAMES.filter((g) => /blackjack/i.test(g.id)).length, 0);
  assert.equal(GAMES.filter((g) => g.id === 'poker').length, 1);
});
const rules = fs.readFileSync(new URL('../void-live-deploy/_redirects', import.meta.url), 'utf8');
test('/games/poker/ (a guessable link people try) opens the Card table, the same ask the Arcade entry uses', () => {
  assert.match(rules, /^\/games\/poker \/\?q=play%20poker 302$/m);
  assert.match(rules, /^\/games\/poker\/ \/\?q=play%20poker 302$/m);
  assert.equal(GAMES.find((g) => g.id === 'poker').where, '/?q=play%20poker');
});
test('the site function answers /games/poker/ itself (the live site skipped the _redirects line), keeping any query', () => {
  assert.deepEqual(gameLink('/games/poker/', ''), { to: '/?q=play%20poker', status: 302 });
  assert.deepEqual(gameLink('/games/poker', '?ref=x'), { to: '/?q=play%20poker&ref=x', status: 302 });
  assert.deepEqual(gameLink('/games/', ''), { to: '/arcade/', status: 301 });
  assert.equal(gameLink('/games/baseball/', ''), null);
  assert.match(fs.readFileSync(new URL('../void-live-deploy/functions/_middleware.js', import.meta.url), 'utf8'), /gameLink\(url\.pathname, url\.search\)/);
});

// The old /games/blackjack/ link opens straight into Blackjack at Verse's Card table. node --test tools/blackjack-link.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GAMES } from '../void-live-deploy/lib/arcade-list.js';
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

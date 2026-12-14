// The card table (skills/poker.js + skills/blackjack-table.js): Blackjack is the second game on the Poker card, not a separate page. A blackjack ask opens
// the same card, the card numbers match the Poker card's, the arcade has one "Card table" entry, and a plain "blackjack" question stays a question.
import test from 'node:test';
import assert from 'node:assert/strict';
import poker, { pokerOf } from '../void-live-deploy/skills/poker.js';
import { cardNum } from '../void-live-deploy/skills/blackjack-table.js';
import { cardName } from '../void-live-deploy/skills/poker-rules.js';
import { GAMES } from '../void-live-deploy/lib/arcade-list.js';
import { newDeck } from '../void-live-deploy/lib/table-tools.js';

test('blackjack asks open the card table in blackjack; poker asks still open Hold’em; questions stay questions', () => {
  for (const a of ['play blackjack', "let's play black jack", 'play twenty-one', 'deal a hand of blackjack', 'a game of blackjack', 'play 21 with void']) assert.equal(pokerOf(a)?.game, 'blackjack', a);
  for (const a of ['play poker', 'play card table', 'texas holdem', 'play texas holdem']) { const r = pokerOf(a); assert.ok(a === 'texas holdem' ? !r : r && !r.game, a); }
  for (const a of ['blackjack', 'what is blackjack', 'blackjack rules', 'how to play blackjack', 'play chess', 'play 21 questions']) assert.equal(pokerOf(a), null, a);
  assert.ok(poker.match('play blackjack', 'play blackjack')); assert.ok(poker.examples.includes('play blackjack'));
});
test('blackjack cards are the Poker card numbers: every dealt card shows the same face on the same felt', () => {
  const seen = new Set(); for (const c of newDeck()) { const n = cardNum(c); seen.add(n); assert.equal(cardName(n), (c.startsWith('10') ? 'T' : c[0]) + c.slice(-1), c); }
  assert.equal(seen.size, 52);
});
test('the arcade shows the card table once, with both games in its line, and has no separate Blackjack entry', () => {
  const rows = GAMES.filter((g) => /poker|blackjack|card table/i.test(g.id + ' ' + g.name)); assert.equal(rows.length, 1);
  assert.equal(rows[0].name, 'Card table'); assert.match(rows[0].line, /Hold’em/); assert.match(rows[0].line, /Blackjack/);
});

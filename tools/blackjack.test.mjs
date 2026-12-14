// Blackjack rules (void-live-deploy/lib/blackjack-rules.js): hand totals, every rule option, insurance, split, double, surrender, Verse's explained seat,
// the basic-strategy chart, the drill, a seed replays, and a measured house edge: 400,000 simulated hands at basic strategy cost the player under 1%.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { create, deal, act, legal, advice, basicStrategy, drillSpot, total, isBJ, PRESETS, RULES, cleanRules } from '../void-live-deploy/lib/blackjack-rules.js';

// a stacked shoe: deal() gives you, then the dealer, in order you1 dealer-up you2 dealer-hole (no Verse seat), then the draw pile in order
function stacked(rules, yours, up, hole, draws = []) {
  const s = create({ seed: 1, rules, verse: false }); s.rules.cut = 1; s.shoe = [...draws].reverse(); s.shoe.push(hole, yours[1], up, yours[0]); return s;
}
test('totals: aces count 11 until that would bust, ten-values count 10', () => {
  assert.deepEqual(total(['A♠', '6♥']), { total: 17, soft: true }); assert.deepEqual(total(['A♠', '6♥', '10♦']), { total: 17, soft: false });
  assert.equal(total(['K♠', 'Q♥', '2♦']).total, 22); assert.equal(total(['A♠', 'A♥', '9♦']).total, 21); assert.ok(isBJ({ cards: ['A♠', 'K♥'] }));
  assert.ok(!isBJ({ cards: ['A♠', 'K♥'], split: true }));
});
test('a seed replays the same shoe; the shoe has the right size', () => {
  const a = create({ seed: 7 }), b = create({ seed: 7 }), c = create({ seed: 8 });
  assert.equal(a.shoe.length, 312); assert.deepEqual(a.shoe, b.shoe); assert.notDeepEqual(a.shoe, c.shoe);
  assert.equal(create({ seed: 1, rules: { decks: 2 } }).shoe.length, 104); assert.equal(create({ rules: { decks: 99 } }).rules.decks, 8);
});
test('win, bust, push and dealer bust pay 1 to 1; a blackjack pays 3 to 2 (6 to 5 and 2 to 1 on those tables)', () => {
  let s = stacked(RULES, ['10♠', '9♥'], '10♦', '7♣'); deal(s, 100); assert.equal(s.phase, 'player'); act(s, 'stand'); assert.equal(s.hands[0].result, 'win'); assert.equal(s.bank.you, 1100);
  s = stacked(RULES, ['10♠', '6♥'], '10♦', '7♣', ['K♦']); deal(s, 100); act(s, 'hit'); assert.equal(s.hands[0].result, 'bust'); assert.equal(s.bank.you, 900);
  s = stacked(RULES, ['10♠', '8♥'], '10♦', '8♣'); deal(s, 100); act(s, 'stand'); assert.equal(s.hands[0].result, 'push'); assert.equal(s.bank.you, 1000);
  s = stacked(RULES, ['10♠', '8♥'], '10♦', '6♣', ['K♥']); deal(s, 100); act(s, 'stand'); assert.equal(s.last.dealer, 26); assert.equal(s.bank.you, 1100);
  for (const [bj, pay] of [['3:2', 150], ['6:5', 120], ['2:1', 200]]) { s = stacked({ ...RULES, bj }, ['A♠', 'K♥'], '9♦', '7♣'); deal(s, 100); assert.equal(s.hands[0].result, 'blackjack'); assert.equal(s.bank.you, 1000 + pay, bj); assert.equal(s.phase, 'bet'); }
});
test('the dealer stands on soft 17 or hits it, as the table says', () => {
  for (const [h17, len] of [[false, 2], [true, 3]]) { const s = stacked({ ...RULES, h17 }, ['10♠', '8♥'], 'A♦', '6♣', ['4♦', '9♠']); deal(s, 100); act(s, 'decline'); act(s, 'stand'); assert.equal(s.dealer.length, len, 'h17=' + h17); }
});
test('insurance: only offered on an ace, pays 2 to 1 when the dealer has blackjack, is lost otherwise, and can be switched off', () => {
  let s = stacked(RULES, ['10♠', '8♥'], 'A♦', 'K♣'); deal(s, 100); assert.equal(s.phase, 'insurance'); assert.deepEqual(legal(s), ['insure', 'decline']); act(s, 'insure'); assert.equal(s.phase, 'bet'); assert.equal(s.bank.you, 1000 - 100 - 50 + 150); assert.equal(s.hands[0].result, 'lose');
  s = stacked(RULES, ['10♠', '8♥'], 'A♦', '5♣', ['K♥']); deal(s, 100); act(s, 'insure'); assert.equal(s.phase, 'player'); act(s, 'stand'); assert.equal(s.bank.you, 1000 - 50 - 100);
  s = stacked({ ...RULES, insurance: false }, ['10♠', '8♥'], 'A♦', 'K♣'); deal(s, 100); assert.equal(s.phase, 'bet'); assert.equal(s.hands[0].result, 'lose');
  s = stacked(RULES, ['10♠', '8♥'], 'K♦', 'A♣'); deal(s, 100); assert.equal(s.phase, 'bet', 'a ten up with an ace down is peeked at once');
  s = stacked(RULES, ['A♠', 'K♥'], 'A♦', 'K♣'); deal(s, 100); act(s, 'decline'); assert.equal(s.hands[0].result, 'push');
});
test('double: one card, doubles the bet, only on two cards; double after split follows the DAS rule', () => {
  let s = stacked(RULES, ['6♠', '5♥'], '6♦', '10♣', ['10♥']); deal(s, 100); assert.ok(legal(s).includes('double')); act(s, 'double'); assert.equal(s.hands[0].bet, 200); assert.equal(s.hands[0].result, 'win'); assert.equal(s.bank.you, 1200);
  s = stacked(RULES, ['2♠', '3♥'], '6♦', '10♣', ['2♥']); deal(s, 100); act(s, 'hit'); assert.ok(!legal(s).includes('double'));
  for (const das of [true, false]) { s = stacked({ ...RULES, das }, ['8♠', '8♥'], '6♦', '10♣', ['3♥', '2♥', '9♣']); deal(s, 100); act(s, 'split'); assert.equal(legal(s).includes('double'), das, 'das=' + das); }
});
test('split: two hands with their own bets, split aces take one card each, the hand limit holds, no split on the 1977 table', () => {
  let s = stacked(RULES, ['8♠', '8♥'], '6♦', '10♣', ['3♥', '10♥', '9♣', '8♦', '2♣', '2♦']); deal(s, 100); assert.ok(legal(s).includes('split')); act(s, 'split');
  assert.equal(s.hands.length, 2); assert.equal(s.bank.you, 800); assert.equal(s.hands[0].cards.length, 2);
  s = stacked(RULES, ['A♠', 'A♥'], '6♦', '10♣', ['9♥', '4♥']); deal(s, 100); act(s, 'split'); assert.equal(s.phase, 'bet'); assert.equal(s.hands.length, 2); assert.ok(s.hands.every((h) => h.cards.length === 2));
  s = stacked({ ...RULES, maxHands: 2 }, ['8♠', '8♥'], '6♦', '10♣', ['8♦', '8♣', '3♦', '3♣']); deal(s, 100); act(s, 'split'); assert.ok(!legal(s).includes('split'), 'two hands is the limit here');
  s = stacked(PRESETS['rca-1977'], ['8♠', '8♥'], '6♦', '10♣'); deal(s, 5); assert.ok(!legal(s).includes('split'));
});
test('surrender gives back half, only as the first move; the 1977 table has none and caps a hand at seven cards', () => {
  let s = stacked(RULES, ['10♠', '6♥'], '10♦', '7♣'); deal(s, 100); assert.ok(legal(s).includes('surrender')); act(s, 'surrender'); assert.equal(s.bank.you, 950);
  s = stacked(RULES, ['2♠', '3♥'], '10♦', '7♣', ['2♥']); deal(s, 100); act(s, 'hit'); assert.ok(!legal(s).includes('surrender'));
  s = stacked(PRESETS['rca-1977'], ['10♠', '6♥'], '10♦', '7♣'); deal(s, 5); assert.ok(!legal(s).includes('surrender'));
  s = stacked(PRESETS['rca-1977'], ['A♠', '2♥'], '10♦', '7♣', ['A♦', 'A♣', '2♣', '2♦', '3♦']); deal(s, 5); for (let i = 0; i < 5; i++) act(s, 'hit');
  assert.equal(s.hands[0].cards.length, 7); assert.ok(!legal(s).includes('hit'));
});
test('bets stay inside the table limits and the bankroll; Verse sits beside you and says why it chose each move', () => {
  const s = create({ seed: 3 }); deal(s, 1); assert.equal(s.phase, 'bet'); deal(s, 99999); assert.equal(s.phase, 'bet'); deal(s, 25);
  assert.ok(s.hands.some((h) => h.seat === 'verse'), 'Verse has a seat');
  let n = 0; for (let i = 0; i < 40; i++) { while (s.phase === 'player' || s.phase === 'insurance') act(s, advice(s).move); deal(s, 25); }
  const talk = s.log.filter((l) => l.who === 'verse'); assert.ok(talk.length > 5); assert.match(talk[0].text, /^Verse chooses \w+ on \d+\. .+ against .+: .+/); n++; assert.ok(n);
});
test('basic strategy: the chart cells that matter, with the soft-17 differences', () => {
  const m = (cards, up, r = RULES, f = {}) => basicStrategy(cards, up, r, { canDouble: true, canSplit: cards[0].slice(0, -1) === cards[1].slice(0, -1), canSurrender: false, ...f }).move;
  assert.equal(m(['8♠', '8♥'], 11), 'split'); assert.equal(m(['10♠', '10♥'], 6), 'stand'); assert.equal(m(['5♠', '5♥'], 6), 'double'); assert.equal(m(['9♠', '9♥'], 7), 'stand'); assert.equal(m(['9♠', '9♥'], 6), 'split');
  assert.equal(m(['10♠', '6♥'], 10), 'hit'); assert.equal(m(['10♠', '6♥'], 6), 'stand'); assert.equal(m(['10♠', '2♥'], 3), 'hit'); assert.equal(m(['10♠', '2♥'], 4), 'stand');
  assert.equal(m(['6♠', '5♥'], 6), 'double'); assert.equal(m(['6♠', '5♥'], 11), 'hit'); assert.equal(m(['6♠', '5♥'], 11, { ...RULES, h17: true }), 'double'); assert.equal(m(['6♠', '4♥'], 10), 'hit');
  assert.equal(m(['A♠', '7♥'], 6), 'double'); assert.equal(m(['A♠', '7♥'], 9), 'hit'); assert.equal(m(['A♠', '7♥'], 8), 'stand'); assert.equal(m(['A♠', '7♥'], 6, RULES, { canDouble: false }), 'stand');
  assert.equal(m(['A♠', '7♥'], 2), 'stand'); assert.equal(m(['A♠', '7♥'], 2, { ...RULES, h17: true }), 'double'); assert.equal(m(['A♠', '9♥'], 6), 'stand');
  assert.equal(m(['10♠', '6♥'], 10, RULES, { canSurrender: true }), 'surrender'); assert.equal(m(['10♠', '5♥'], 11, { ...RULES, h17: true }, { canSurrender: true }), 'surrender'); assert.equal(m(['10♠', '5♥'], 11, RULES, { canSurrender: true }), 'hit');
  assert.equal(m(['2♠', '2♥'], 8), 'hit'); assert.equal(m(['4♠', '4♥'], 5), 'split'); assert.equal(m(['4♠', '4♥'], 5, { ...RULES, das: false }), 'hit');
});
test('advice follows the legal moves, and the coach counts mistakes against the chart', () => {
  const s = stacked(RULES, ['10♠', '6♥'], '10♦', '7♣', ['5♦']); deal(s, 100); assert.equal(advice(s).move, 'surrender'); assert.match(advice(s).why, /Hard 16 against 10/);
  act(s, 'hit'); assert.equal(s.stats.decisions, 1); assert.equal(s.stats.mistakes, 1); assert.equal(s.mistakes[0].best, 'surrender');
  const t = stacked(RULES, ['10♠', '8♥'], 'A♦', '5♣'); deal(t, 100); assert.equal(advice(t).move, 'decline');
});
test('the drill hands out real spots with the chart answer, and every split answer is a real pair', () => {
  let n = 0, x = 12345; const rnd = () => { x = (x * 1103515245 + 12345) & 0x7fffffff; return x / 0x80000000; };
  for (let i = 0; i < 300; i++) { const d = drillSpot(rnd); assert.ok(d && d.cards.length === 2 && ['hit', 'stand', 'double', 'split', 'surrender'].includes(d.answer)); if (d.answer === 'split') { n++; assert.equal(total([d.cards[0]]).total, total([d.cards[1]]).total); } }
  assert.ok(n > 5);
});
test('measured house edge: basic strategy on the casino table loses under 1%; 6 to 5 costs more than 3 to 2; the 1977 table with 2 to 1 naturals are measured, not assumed', () => {
  const edge = (rules, hands, seed) => { const unit = rules.minBet, s = create({ seed, rules, bankroll: 1e9, verse: false }); let bet = 0;
    for (let i = 0; i < hands; i++) { bet += unit; deal(s, unit); let g = 0; while ((s.phase === 'player' || s.phase === 'insurance') && g++ < 40) act(s, advice(s).move); } return -s.stats.net / bet; };
  const e32 = edge(cleanRules({}), 200000, 11), e65 = edge(cleanRules({ bj: '6:5' }), 200000, 11), e77 = edge(PRESETS['rca-1977'], 200000, 11);
  assert.ok(e32 < 0.01 && e32 > -0.01, 'casino 3:2 edge ' + e32); assert.ok(e65 > e32 + 0.008, '6:5 edge ' + e65); assert.ok(Math.abs(e77) < 0.03, '1977 edge ' + e77);
  console.log('measured edges: 3:2 ' + (e32 * 100).toFixed(2) + '%, 6:5 ' + (e65 * 100).toFixed(2) + '%, 1977 ' + (e77 * 100).toFixed(2) + '%');
});

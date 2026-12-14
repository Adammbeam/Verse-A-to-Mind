// Blackjack rules for Verse's Blackjack (void-live-deploy/games/blackjack/): pure JS, no DOM, one state object that survives JSON.
// Built on the Game Box deck and fair shuffle (lib/table-tools.js) and the same seeded-state habit as skills/poker-rules.js: the state holds
// its own random number, so a seed replays the same shoe, and Verse's seat says why it chose each move (like the Poker card does).
// Play money only. Every rule is a setting; the 'rca-1977' preset is the old TV Casino I table so a player can feel the difference.
// Started from Beam's cr/beam/blackjack page (rules list, hint idea); split, insurance, the coach and the drill are written here.
//   create({ seed, rules, bankroll }) -> s     deal(s, bet) -> s     legal(s) -> [moves]     act(s, move) -> s (moves: hit stand double split surrender insure decline)
//   advice(s) -> { move, why }     basicStrategy(cards, up, rules, flags) -> { move, why }     drillSpot(rnd, rules) -> { cards, up, answer, why }
// act and deal change s in place (a million simulated hands must stay fast) and return it.
import { newDeck, shuffle } from './table-tools.js';

export const RULES = { decks: 6, h17: false, bj: '3:2', das: true, maxHands: 4, resplitAces: false, surrender: true, insurance: true, maxCards: 0, cut: 0.75, minBet: 5, maxBet: 500 };
export const PRESETS = {
  casino: { ...RULES },
  'rca-1977': { ...RULES, decks: 2, h17: true, bj: '2:1', das: false, maxHands: 1, surrender: false, insurance: false, maxCards: 7, minBet: 1, maxBet: 10, cut: 0.6 },
  'six-to-five': { ...RULES, bj: '6:5' },
};
const PAYS = { '3:2': 1.5, '6:5': 1.2, '2:1': 2, '1:1': 1 };
export const cleanRules = (r = {}) => { const o = { ...RULES, ...r }; o.decks = Math.max(1, Math.min(8, Math.round(+o.decks) || 6)); if (!PAYS[o.bj]) o.bj = '3:2'; o.maxHands = Math.max(1, Math.min(4, Math.round(+o.maxHands) || 1)); return o; };

export const rankOf = (c) => c.slice(0, -1);
export const pip = (c) => { const r = rankOf(c); return r === 'A' ? 11 : 'JQK'.includes(r) || r === '10' ? 10 : +r; };
/** { total, soft } for a hand; soft means an ace is still counted as 11. */
export function total(cards) { let t = 0, a = 0; for (const c of cards) { const v = pip(c); t += v; if (v === 11) a++; } while (t > 21 && a) { t -= 10; a--; } return { total: t, soft: a > 0 }; }
export const isBJ = (h) => h.cards.length === 2 && !h.split && total(h.cards).total === 21;

function next(s) { let t = (s.rng = (s.rng + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const say = (s, text, who = '') => { s.log.push({ who, text }); if (s.log.length > 80) s.log.splice(0, s.log.length - 80); };
function reshuffle(s) { const one = newDeck(), all = []; for (let i = 0; i < s.rules.decks; i++) all.push(...one); s.shoe = shuffle(all, (n) => Math.floor(next(s) * n)); s.shuffles++; say(s, 'New shoe: ' + s.rules.decks + ' deck' + (s.rules.decks > 1 ? 's' : '') + ' shuffled.'); }
const draw = (s) => { if (!s.shoe.length) reshuffle(s); return s.shoe.pop(); };

export function create({ seed = (Math.random() * 4294967296) >>> 0, rules = {}, bankroll = 1000, verse = true } = {}) {
  const s = { rng: seed >>> 0, seed: seed >>> 0, rules: cleanRules(rules), bank: { you: bankroll, verse: verse ? bankroll : 0 }, verse, shoe: [], shuffles: 0, phase: 'bet', dealer: [], hands: [], turn: 0, round: 0, ins: 0, log: [], stats: { hands: 0, wins: 0, losses: 0, pushes: 0, blackjacks: 0, net: 0, decisions: 0, mistakes: 0 }, mistakes: [], last: null };
  reshuffle(s); return s;
}
const hand = (seat, bet, cards, split = false) => ({ seat, bet, cards, split, done: false, doubled: false, surrendered: false, result: null, delta: 0 });
const upCard = (s) => s.dealer[0];

export function deal(s, bet) {
  if (s.phase !== 'bet') return s;
  const r = s.rules; bet = Math.round(+bet);
  if (!(bet >= r.minBet && bet <= r.maxBet) || bet > s.bank.you) return s;
  if (s.shoe.length < r.decks * 52 * (1 - r.cut)) reshuffle(s);
  if (s.verse && s.bank.verse < r.minBet) { s.bank.verse = 1000; say(s, 'Verse reloads its play-money stack.'); }
  s.round++; s.hands = []; s.dealer = []; s.ins = 0; s.turn = 0; s.last = null;
  const vb = s.verse ? Math.min(bet, s.bank.verse) : 0;
  s.bank.you -= bet; s.hands.push(hand('you', bet, []));
  if (vb >= r.minBet) { s.bank.verse -= vb; s.hands.push(hand('verse', vb, [])); }
  for (let k = 0; k < 2; k++) { for (const h of s.hands) h.cards.push(draw(s)); s.dealer.push(draw(s)); }
  say(s, 'Round ' + s.round + ': you bet ' + bet + '. Dealer shows ' + upCard(s) + '.');
  if (r.insurance && rankOf(upCard(s)) === 'A') { s.phase = 'insurance'; return s; }
  return afterInsurance(s);
}
function afterInsurance(s) {
  const dbj = total(s.dealer).total === 21, peek = pip(upCard(s)) >= 10;
  if (peek && dbj) { say(s, 'Dealer has blackjack.'); return finish(s); }
  for (const h of s.hands) if (isBJ(h)) { h.done = true; say(s, (h.seat === 'you' ? 'You have' : 'Verse has') + ' blackjack.', h.seat); }
  s.phase = 'player'; s.turn = 0; return advance(s);
}
/** moves the turn to the next hand that still has a decision; Verse's seat plays by itself; when all are done the dealer plays. */
function advance(s) {
  for (;;) {
    while (s.turn < s.hands.length && s.hands[s.turn].done) s.turn++;
    if (s.turn >= s.hands.length) return dealerPlay(s);
    const h = s.hands[s.turn];
    if (h.seat === 'you') { s.phase = 'player'; return s; }
    voidMove(s, h);
  }
}
export function legal(s) {
  if (s.phase === 'insurance') return ['insure', 'decline'];
  if (s.phase !== 'player') return [];
  const h = s.hands[s.turn], r = s.rules, t = total(h.cards).total, out = ['stand'];
  if (t < 21 && !(r.maxCards && h.cards.length >= r.maxCards)) out.push('hit');
  const two = h.cards.length === 2, bank = s.bank[h.seat];
  if (two && t < 21 && bank >= h.bet && (!h.split || r.das)) out.push('double');
  if (two && pip(h.cards[0]) === pip(h.cards[1]) && s.hands.filter((x) => x.seat === h.seat).length < r.maxHands && bank >= h.bet && (!h.split || rankOf(h.cards[0]) !== 'A' || r.resplitAces)) out.push('split');
  if (two && r.surrender && !h.split && s.hands.filter((x) => x.seat === h.seat).length === 1) out.push('surrender');
  return out;
}
export function act(s, move) {
  if (!legal(s).includes(move)) return s;
  if (s.phase === 'insurance') {
    const h = s.hands[0];
    if (move === 'insure') { s.ins = Math.floor(h.bet / 2) || 1; s.bank.you -= s.ins; say(s, 'You take insurance for ' + s.ins + '.', 'you'); } else say(s, 'You decline insurance: it loses money over time.', 'you');
    return afterInsurance(s);
  }
  const h = s.hands[s.turn];
  if (h.seat === 'you') { const best = advice(s); s.stats.decisions++; if (best.move !== move) { s.stats.mistakes++; s.mistakes.push({ hand: total(h.cards).total + (total(h.cards).soft ? 's' : ''), up: upCard(s), played: move, best: best.move, why: best.why }); if (s.mistakes.length > 30) s.mistakes.shift(); } }
  apply(s, h, move); return advance(s);
}
function apply(s, h, move) {
  if (move === 'hit') { h.cards.push(draw(s)); if (total(h.cards).total >= 21) h.done = true; }
  else if (move === 'stand') h.done = true;
  else if (move === 'double') { s.bank[h.seat] -= h.bet; h.bet *= 2; h.doubled = true; h.cards.push(draw(s)); h.done = true; }
  else if (move === 'surrender') { h.surrendered = true; h.done = true; }
  else if (move === 'split') {
    s.bank[h.seat] -= h.bet; const mate = hand(h.seat, h.bet, [h.cards.pop()], true); h.split = true; h.cards.push(draw(s)); mate.cards.push(draw(s));
    if (rankOf(h.cards[0]) === 'A' && !s.rules.hitSplitAces) { h.done = true; mate.done = true; }
    s.hands.splice(s.turn + 1, 0, mate);
  }
}
function voidMove(s, h) {
  let guard = 0;
  while (!h.done && guard++ < 12) {
    s.turn = s.hands.indexOf(h); const ok = legal(s), b = basicStrategy(h.cards, upCard(s), s.rules, { canDouble: ok.includes('double'), canSplit: ok.includes('split'), canSurrender: ok.includes('surrender') });
    const mv = ok.includes(b.move) ? b.move : ok.includes('stand') ? 'stand' : ok[0];
    say(s, 'Verse chooses ' + mv + ' on ' + total(h.cards).total + '. ' + b.why, 'verse'); apply(s, h, mv);
  }
  h.done = true;
}
function dealerPlay(s) {
  s.phase = 'dealer';
  const live = s.hands.some((h) => !h.surrendered && total(h.cards).total <= 21 && !isBJ(h));
  if (live) for (;;) { const d = total(s.dealer); if (d.total > 17 || (d.total === 17 && !(d.soft && s.rules.h17))) break; s.dealer.push(draw(s)); }
  return finish(s);
}
function finish(s) {
  const r = s.rules, d = total(s.dealer).total, dbj = s.dealer.length === 2 && d === 21;
  for (const h of s.hands) {
    const t = total(h.cards).total; let back = 0, res;
    if (h.surrendered) { back = h.bet / 2; res = 'surrender'; }
    else if (isBJ(h)) { if (dbj) { back = h.bet; res = 'push'; } else { back = h.bet * (1 + PAYS[r.bj]); res = 'blackjack'; } }
    else if (t > 21) res = 'bust';
    else if (dbj || (d <= 21 && d > t)) res = 'lose';
    else if (d > 21 || t > d) { back = h.bet * 2; res = 'win'; }
    else { back = h.bet; res = 'push'; }
    h.result = res; h.delta = back - h.bet; s.bank[h.seat] += back;
    if (h.seat === 'you') { const st = s.stats; st.hands++; st.net += h.delta; if (res === 'win' || res === 'blackjack') st.wins++; else if (res === 'push') st.pushes++; else st.losses++; if (res === 'blackjack') st.blackjacks++; }
  }
  if (s.ins) { s.bank.you += dbj ? s.ins * 3 : 0; s.stats.net += dbj ? s.ins * 2 : -s.ins; }
  const mine = s.hands.filter((h) => h.seat === 'you'), net = mine.reduce((a, h) => a + h.delta, 0) + (s.ins ? (dbj ? s.ins * 2 : -s.ins) : 0);
  s.last = { net, dealer: d, dealerBJ: dbj }; say(s, 'Dealer ' + (d > 21 ? 'busts with ' + d : dbj ? 'has blackjack' : 'has ' + d) + '. You ' + (net > 0 ? 'win ' + net : net < 0 ? 'lose ' + -net : 'push') + '.');
  s.phase = s.bank.you < r.minBet ? 'broke' : 'bet'; return s;
}

const UP = (c) => pip(c);
const word = (n) => (n === 11 ? 'an ace' : String(n));
/** Basic strategy for the rule set (chart shape from <https://wizardofodds.com/games/blackjack/strategy/calculator/>). flags tell it what is allowed; it falls back the way the chart does (double -> hit, or stand for soft 18 and 13-17 doubles). */
export function basicStrategy(cards, upc, r = RULES, f = {}) {
  const canD = f.canDouble ?? cards.length === 2, canP = f.canSplit ?? false, canR = f.canSurrender ?? false;
  const up = typeof upc === 'number' ? upc : UP(upc), t = total(cards), tt = t.total;
  const pair = cards.length === 2 && pip(cards[0]) === pip(cards[1]) ? pip(cards[0]) : 0;
  const out = (move, why) => ({ move, why: (t.soft ? 'Soft ' + tt : pair ? 'Pair of ' + pair + 's' : 'Hard ' + tt) + ' against ' + word(up) + ': ' + why });
  const dbl = (why, alt = 'hit') => (canD ? out('double', why) : out(alt, 'you cannot double here, so ' + alt));
  if (canR && !t.soft && !pair) {
    if (tt === 16 && (up >= 9)) return out('surrender', 'give up half your bet rather than lose more over time');
    if (tt === 15 && (up === 10 || (r.h17 && up === 11))) return out('surrender', 'give up half your bet rather than lose more over time');
    if (r.h17 && tt === 17 && up === 11) return out('surrender', 'give up half your bet rather than lose more over time');
  }
  if (pair && canP) {
    const sp = { 11: () => 1, 8: () => 1, 9: () => [2, 3, 4, 5, 6, 8, 9].includes(up), 7: () => up <= 7, 6: () => (r.das ? up <= 6 : up >= 3 && up <= 6), 4: () => r.das && (up === 5 || up === 6), 3: () => (r.das ? up <= 7 : up >= 4 && up <= 7), 2: () => (r.das ? up <= 7 : up >= 4 && up <= 7) }[pair];
    if (sp && sp()) return out('split', pair === 11 || pair === 8 ? 'always split these: two chances beat one weak hand' : 'splitting turns one weak hand into two playable ones');
  }
  if (t.soft) {
    if (tt >= 19) return out('stand', 'strong enough');
    if (tt === 18) { if (up >= 9) return out('hit', 'the dealer is strong; 18 is not enough'); if ((up >= 3 && up <= 6) || (up === 2 && r.h17)) return dbl('the dealer is weak, so bet more', 'stand'); return out('stand', 'good enough against a weak dealer'); }
    if (tt === 17) return up >= 3 && up <= 6 ? dbl('the dealer is weak and you cannot bust') : out('hit', 'soft 17 is too weak to keep');
    if (tt === 16 || tt === 15) return up >= 4 && up <= 6 ? dbl('the dealer is weak and you cannot bust') : out('hit', 'it cannot bust, so improve it');
    return up >= 5 && up <= 6 ? dbl('the dealer is weak and you cannot bust') : out('hit', 'it cannot bust, so improve it');
  }
  if (tt >= 17) return out('stand', 'too risky to draw');
  if (tt >= 13) return out(up <= 6 ? 'stand' : 'hit', up <= 6 ? 'the dealer is likely to bust, so let them' : 'the dealer is likely to make a hand, so you must try');
  if (tt === 12) return out(up >= 4 && up <= 6 ? 'stand' : 'hit', up >= 4 && up <= 6 ? 'the dealer is likely to bust' : 'a draw is better than standing on 12');
  if (tt === 11) return up === 11 && !r.h17 ? out('hit', 'against an ace on a stand-17 table, hit') : dbl('the best doubling hand');
  if (tt === 10) return up <= 9 ? dbl('you probably reach 20 or 21') : out('hit', 'the dealer shows a ten or ace');
  if (tt === 9) return up >= 3 && up <= 6 ? dbl('the dealer is weak') : out('hit', 'not strong enough to double');
  return out('hit', 'too low to stand');
}
/** the move basic strategy picks for the hand now on the table: { move, why } */
export function advice(s) {
  if (s.phase === 'insurance') return { move: 'decline', why: 'Insurance is a side bet that loses money over time, so basic strategy always declines it.' };
  const ok = legal(s), h = s.hands[s.turn]; if (!h) return { move: 'stand', why: '' };
  const b = basicStrategy(h.cards, upCard(s), s.rules, { canDouble: ok.includes('double'), canSplit: ok.includes('split'), canSurrender: ok.includes('surrender') });
  return ok.includes(b.move) ? b : { move: ok.includes('stand') ? 'stand' : ok[0], why: b.why };
}
/** one practice spot for the drill: a hand and a dealer card with the chart's answer. rnd() is [0,1). */
export function drillSpot(rnd = Math.random, rules = RULES) {
  const deck = newDeck(), pickc = () => deck[Math.floor(rnd() * deck.length)], kind = rnd();
  for (let i = 0; i < 200; i++) {
    const a = pickc(), b = kind < 0.25 ? deck.find((c) => pip(c) === pip(a) && c !== a) : pickc(), up = pickc(), cards = [a, b];
    if (a === b || total(cards).total === 21 || ![a, b, up].every(Boolean)) continue;
    const ans = basicStrategy(cards, up, rules, { canDouble: true, canSplit: pip(a) === pip(b), canSurrender: rules.surrender });
    return { cards, up, answer: ans.move, why: ans.why };
  }
  return null;
}

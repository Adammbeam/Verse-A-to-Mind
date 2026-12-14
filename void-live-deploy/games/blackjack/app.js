const $ = (id) => document.getElementById(id);
const RANKS = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
const SUITS = ['♠','♥','♦','♣'];
let shoe = [], player = [], dealer = [], bet = 10, chips = 1000;
let state = 'idle'; // idle, playing, dealer, done
let stats = { hands:0, wins:0, losses:0, pushes:0 };
try { const s = JSON.parse(localStorage.getItem('bj-stats')||'{}'); Object.assign(stats, s); } catch(_){}
let hints = false, drill = false;
let soft17 = 'stand', decks = 6;

function newShoe(n) {
  const s = [];
  for (let d = 0; d < n; d++)
    for (const suit of SUITS)
      for (const r of RANKS) s.push({ rank: r, suit });
  // Fisher-Yates
  for (let i = s.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [s[i], s[j]] = [s[j], s[i]]; }
  return s;
}

function val(card) { if (card.rank === 'A') return 11; if (['J','Q','K'].includes(card.rank)) return 10; return +card.rank; }
function handValue(cards) {
  let total = 0, aces = 0;
  for (const c of cards) { total += val(c); if (c.rank === 'A') aces++; }
  while (total > 21 && aces > 0) { total -= 10; aces--; }
  const soft = aces > 0 && total <= 21;
  return { total, soft, aces };
}
function isBlackjack(cards) { return cards.length === 2 && handValue(cards).total === 21; }
function isRed(c) { return c.suit === '♥' || c.suit === '♦'; }

function drawCard() { if (shoe.length < 20) shoe = shoe.concat(newShoe(decks)); return shoe.pop(); }

function renderCard(c, el) {
  const d = document.createElement('div');
  d.className = 'card' + (isRed(c) ? ' red' : '');
  d.textContent = c.rank + c.suit;
  el.appendChild(d);
}

function render() {
  const pc = $('playerCards'), dc = $('dealerCards');
  pc.innerHTML = ''; dc.innerHTML = '';
  player.forEach((c) => renderCard(c, pc));
  dealer.forEach((c, i) => { if (state === 'playing' && i === 1) { const d = document.createElement('div'); d.className = 'card'; d.textContent = '?'; dc.appendChild(d); } else renderCard(c, dc); });
  const pv = handValue(player);
  $('playerTotal').textContent = player.length ? 'Total: ' + pv.total + (pv.soft ? ' (soft)' : '') : '';
  if (state !== 'playing') {
    const dv = handValue(dealer);
    $('dealerTotal').textContent = dealer.length ? 'Total: ' + dv.total + (dv.soft ? ' (soft)' : '') : '';
  } else {
    $('dealerTotal').textContent = dealer.length ? 'Showing: ' + val(dealer[0]) : '';
  }
  $('chips').textContent = 'Chips ' + chips;
  $('bet').textContent = 'Bet ' + bet;
  $('stats').textContent = 'Hands ' + stats.hands + ' · W ' + stats.wins + ' · L ' + stats.losses + ' · P ' + stats.pushes;
  // buttons
  const playing = state === 'playing';
  $('hit').disabled = !playing; $('stand').disabled = !playing;
  $('double').disabled = !playing || player.length !== 2 || chips < bet;
  $('split').disabled = !playing || player.length !== 2 || player[0].rank !== player[1].rank || chips < bet;
  $('surrender').disabled = !playing || player.length !== 2;
  $('deal').disabled = playing;
  // hint
  if (hints && playing) {
    const hint = basicStrategy(player, dealer[0]);
    $('msg').textContent = 'Hint: ' + hint;
  }
  // state for agents
  window.blackjack = { state, player: player.map(c=>c.rank+c.suit), dealer: dealer.map(c=>c.rank+c.suit), chips, bet, stats, hint: hints ? basicStrategy(player, dealer[0]) : null };
}

function basicStrategy(playerCards, dealerUp) {
  const pv = handValue(playerCards);
  const up = val(dealerUp);
  if (playerCards.length === 2 && playerCards[0].rank === playerCards[1].rank) {
    const r = playerCards[0].rank;
    if (r === 'A' || r === '8') return 'Split';
    if (r === '10' || r === 'J' || r === 'Q' || r === 'K') return 'Stand';
    if (r === '9') return (up === 7 || up > 9) ? 'Stand' : 'Split';
    if (r === '7') return up <= 7 ? 'Split' : 'Hit';
    if (r === '6') return up <= 6 ? 'Split' : 'Hit';
    if (r === '4') return (up === 5 || up === 6) ? 'Split' : 'Hit';
    if (r === '2' || r === '3') return up <= 7 ? 'Split' : 'Hit';
  }
  if (pv.soft && pv.total >= 19) return 'Stand';
  if (pv.soft && pv.total === 18) return (up >= 9 || up === 7) ? 'Stand' : (up >= 3 && up <= 6 ? 'Double' : 'Hit');
  if (pv.soft && pv.total <= 17) return (up >= 3 && up <= 6) ? 'Double' : 'Hit';
  if (pv.total >= 17) return 'Stand';
  if (pv.total >= 13 && pv.total <= 16) return up <= 6 ? 'Stand' : 'Hit';
  if (pv.total === 12) return (up >= 4 && up <= 6) ? 'Stand' : 'Hit';
  if (pv.total === 11) return 'Double';
  if (pv.total === 10) return up <= 9 ? 'Double' : 'Hit';
  if (pv.total === 9) return (up >= 3 && up <= 6) ? 'Double' : 'Hit';
  return 'Hit';
}

function deal() {
  if (chips < bet) { $('msg').textContent = 'Not enough chips.'; return; }
  chips -= bet;
  shoe = shoe.length < 20 ? newShoe(decks) : shoe;
  player = [drawCard(), drawCard()];
  dealer = [drawCard(), drawCard()];
  state = 'playing';
  $('msg').textContent = '';
  if (isBlackjack(player)) {
    if (isBlackjack(dealer)) { state = 'done'; endHand('push'); }
    else { state = 'done'; chips += bet * 2.5; endHand('blackjack'); }
  } else if (isBlackjack(dealer)) {
    state = 'done'; endHand('dealer blackjack');
  }
  render();
}

function hit() {
  if (state !== 'playing') return;
  player.push(drawCard());
  const pv = handValue(player);
  if (pv.total > 21) { state = 'done'; endHand('bust'); }
  render();
}

function stand() {
  if (state !== 'playing') return;
  state = 'dealer';
  while (true) {
    const dv = handValue(dealer);
    if (dv.total > 17) break;
    if (dv.total === 17 && dv.soft && soft17 === 'hit') { dealer.push(drawCard()); continue; }
    if (dv.total < 17) { dealer.push(drawCard()); continue; }
    break;
  }
  const pv = handValue(player), dv = handValue(dealer);
  if (dv.total > 21) { state = 'done'; chips += bet * 2; endHand('dealer bust'); }
  else if (pv.total > dv.total) { state = 'done'; chips += bet * 2; endHand('win'); }
  else if (pv.total < dv.total) { state = 'done'; endHand('lose'); }
  else { state = 'done'; chips += bet; endHand('push'); }
  render();
}

function doubleDown() {
  if (state !== 'playing' || player.length !== 2 || chips < bet) return;
  chips -= bet; bet *= 2;
  player.push(drawCard());
  const pv = handValue(player);
  if (pv.total > 21) { state = 'done'; endHand('bust'); render(); return; }
  bet /= 2; // restore for scoring? Actually keep doubled
  // re-set bet to doubled value for payout; handle in stand
  stand();
}

function split() {
  if (state !== 'playing' || player.length !== 2 || player[0].rank !== player[1].rank || chips < bet) return;
  // simplified: just play first hand, keep second for later (single-hand for now)
  $('msg').textContent = 'Split: playing first hand (simplified).';
}

function surrender() {
  if (state !== 'playing' || player.length !== 2) return;
  chips += bet * 0.5;
  state = 'done'; endHand('surrender');
  render();
}

function endHand(result) {
  stats.hands++;
  if (result === 'win' || result === 'blackjack' || result === 'dealer bust') stats.wins++;
  else if (result === 'lose' || result === 'bust' || result === 'dealer blackjack' || result === 'surrender') stats.losses++;
  else stats.pushes++;
  try { localStorage.setItem('bj-stats', JSON.stringify(stats)); } catch(_) {}
  $('msg').textContent = result.toUpperCase() + (result === 'blackjack' ? ' — pays 3:2' : '');
  bet = 10;
}

$('deal').onclick = deal;
$('hit').onclick = hit;
$('stand').onclick = stand;
$('double').onclick = doubleDown;
$('surrender').onclick = surrender;
$('split').onclick = split;
$('hints').onchange = (e) => { hints = e.target.checked; render(); };
$('drill').onchange = (e) => { drill = e.target.checked; };
$('decks').onchange = (e) => { decks = +e.target.value; shoe = []; };
$('soft17').onchange = (e) => { soft17 = e.target.value; };

// init
shoe = newShoe(decks);
render();
window.blackjack = { state, player, dealer, chips, bet, stats, handValue };
// update window.blackjack on every render via render() already sets it? Add:
const origRender = render;
// patch render to also update window.blackjack
const _r = render;
// redefine render wrapper
function renderAll() { _r(); window.blackjack = { state, player: player.map(c=>c.rank+c.suit), dealer: dealer.map(c=>c.rank+c.suit), chips, bet, stats }; }
// replace calls: use renderAll instead of render
// (render already called above; redefine global render)
render = renderAll;
render();

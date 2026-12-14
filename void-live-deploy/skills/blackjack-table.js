/**
 * blackjack table — Blackjack as the second game on Verse's card table (skills/poker.js): the same card, the same felt, the same chips, one game
 * picker. Rules are in lib/blackjack-rules.js (every casino rule is a setting; a "1977 TV Casino table" preset plays the old RCA rules).
 * Verse sits at the table and says why it chose each move; the coach shows basic strategy's best move and counts your mistakes; the drill
 * hands out single spots. mountBlackjack gives the card a box to show, a paint(), a 3D snapshot and the chips to carry to the other game.
 * Play money only. Began from Beam's cr/beam/blackjack page; rewritten on the card table's own parts.
 */
import * as B from '../lib/blackjack-rules.js';

const R = '23456789TJQKA', S = '♠♥♦♣';
export const cardNum = (c) => R.indexOf(B.rankOf(c) === '10' ? 'T' : B.rankOf(c)) + 13 * S.indexOf(c.slice(-1));
const PRESETS = [['casino', 'Casino: 3 to 2, dealer stands on soft 17', {}], ['h17', 'Casino: dealer hits soft 17', { h17: true }], ['six-to-five', '6 to 5 table (worse for you)', { bj: '6:5' }], ['rca-1977', '1977 TV Casino table', B.PRESETS['rca-1977']]];
const MOVES = [['hit', 'Hit'], ['stand', 'Stand'], ['double', 'Double'], ['split', 'Split'], ['surrender', 'Surrender'], ['insure', 'Insurance'], ['decline', 'No insurance']];

export function mountBlackjack({ th, cardEl, save, btn, chips }) {
  th.bjp = th.bjp || { preset: 'casino', decks: 6, coach: false, bet: 25 };
  const fresh = (you, verse, keep) => { const p = th.bjp, o = PRESETS.find((x) => x[0] === p.preset)[2]; const s = B.create({ rules: { ...o, decks: o.decks || p.decks }, bankroll: you }); s.bank.verse = verse; if (keep) { s.stats = keep.stats; s.mistakes = keep.mistakes; } return s; };
  if (!th.bj || !th.bj.bank) th.bj = fresh(chips.you, chips.verse);
  const box = document.createElement('div'); box.className = 'bj-box';
  const row = () => { const d = document.createElement('div'); d.style.cssText = 'min-height:52px;margin:3px 0;text-align:center'; return d; };
  const table = document.createElement('div'); table.className = 'pk-table bj-table';
  table.style.cssText = 'background:radial-gradient(ellipse at 50% 40%,#2f8a57,#17563a);border:8px solid #5a3a22;border-radius:120px;padding:12px 10px;text-align:center;color:#eaf6ee;font-size:12px';
  const dRow = row(), vRow = row(), yRow = row(); table.append(dRow, vRow, yRow);
  const status = document.createElement('div'); status.className = 'g-status pk-status'; status.setAttribute('aria-live', 'polite'); status.style.display = 'block';
  const coach = document.createElement('div'); coach.style.cssText = 'font-size:12px;min-height:16px;color:#ffd86b';
  const info = document.createElement('div'); info.style.cssText = 'font-size:12px;margin:4px 0;font-variant-numeric:tabular-nums';
  const bar = document.createElement('div'); bar.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin:6px 0';
  const run = (fn) => () => { fn(); save(); paint(); };
  const moveB = {}; for (const [m, label] of MOVES) { moveB[m] = btn(label, 'bj-' + m, run(() => { B.act(th.bj, m); })); bar.appendChild(moveB[m]); }
  const bet = (d) => run(() => { th.bjp.bet = Math.max(th.bj.rules.minBet, Math.min(th.bj.rules.maxBet, th.bjp.bet + d * th.bj.rules.minBet * (th.bjp.bet >= 100 ? 5 : 1))); });
  const lessB = btn('−', 'bj-less', bet(-1)), moreB = btn('+', 'bj-more', bet(1)), dealB = btn('Deal', 'bj-deal g-primary', run(() => { th.bjp.bet = Math.max(th.bj.rules.minBet, Math.min(th.bjp.bet, th.bj.rules.maxBet, th.bj.bank.you)); B.deal(th.bj, th.bjp.bet); }));
  const betRow = document.createElement('div'); betRow.style.cssText = 'display:flex;gap:6px;align-items:center;margin:6px 0'; const betTxt = document.createElement('span'); betRow.append(lessB, betTxt, moreB, dealB);
  const opts = document.createElement('div'); opts.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;align-items:center;font-size:12px;margin:4px 0';
  const sel = document.createElement('select'); sel.setAttribute('aria-label', 'Table rules'); for (const [id, label] of PRESETS) sel.add(new Option(label, id));
  const dk = document.createElement('select'); dk.setAttribute('aria-label', 'Decks'); for (const n of [1, 2, 4, 6, 8]) dk.add(new Option(n + (n === 1 ? ' deck' : ' decks'), n));
  const cl = document.createElement('label'), cb = document.createElement('input'); cb.type = 'checkbox'; cl.append(cb, ' Show the best move');
  const rebuild = () => { if (th.bj.phase !== 'bet' && th.bj.phase !== 'broke') return; th.bjp.preset = sel.value; th.bjp.decks = +dk.value; th.bj = fresh(th.bj.bank.you, th.bj.bank.verse, th.bj); save(); paint(); };
  sel.onchange = dk.onchange = rebuild; cb.onchange = () => { th.bjp.coach = cb.checked; save(); paint(); };
  const drillB = btn('Practice drill', 'bj-drill', () => { drill.on = !drill.on; drill.spot = drill.on ? B.drillSpot(Math.random, th.bj.rules) : null; drill.say = ''; paint(); });
  const newB = btn('New game', 'bj-new', run(() => { th.bj = fresh(1000, 1000); }));
  opts.append(sel, dk, cl, drillB, newB);
  const dpanel = document.createElement('div'); dpanel.style.cssText = 'border:1px solid rgba(255,255,255,.18);border-radius:8px;padding:6px;margin:6px 0;font-size:12px'; dpanel.hidden = true;
  const drill = { on: false, spot: null, say: '', right: 0, n: 0 };
  const log = document.createElement('div'); log.className = 'pk-log'; log.style.cssText = 'font-size:11.5px;color:var(--muted,#8a8a8a);max-height:120px;overflow:auto;border-top:1px solid rgba(255,255,255,.08);padding-top:4px';
  box.append(table, status, coach, info, betRow, bar, opts, dpanel, log);

  const cards = (el, list, hideSecond) => el.replaceChildren(...list.map((c, i) => cardEl(hideSecond && i === 1 ? null : cardNum(c))));
  const label = (t) => { const d = document.createElement('div'); d.textContent = t; d.style.cssText = 'font-size:11px;opacity:.85'; return d; };
  function paintDrill() {
    dpanel.hidden = !drill.on; if (!drill.on) return;
    const sp = drill.spot, t = B.total(sp.cards); dpanel.replaceChildren(label('Drill: what does basic strategy do? ' + drill.right + ' of ' + drill.n + ' right'));
    const r1 = document.createElement('div'), r2 = document.createElement('div'); cards(r1, sp.cards); r2.append('Dealer shows ', cardEl(cardNum(sp.up))); dpanel.append(r1, r2);
    const bs = document.createElement('div'); bs.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin:4px 0';
    for (const [m, l] of MOVES.slice(0, 5)) bs.appendChild(btn(l, 'bj-pick', () => { drill.n++; if (m === sp.answer) { drill.right++; drill.say = 'Right. ' + sp.why; } else drill.say = 'Not quite: basic strategy says ' + sp.answer + '. ' + sp.why; drill.spot = B.drillSpot(Math.random, th.bj.rules); paint(); }));
    dpanel.append(bs, label(drill.say));
  }
  function paint() {
    const s = th.bj, hole = s.phase === 'player' || s.phase === 'insurance', v = s.hands.filter((h) => h.seat === 'verse'), me = s.hands.filter((h) => h.seat === 'you');
    sel.value = th.bjp.preset; cb.checked = !!th.bjp.coach; dk.value = String(th.bj.rules.decks);
    dRow.replaceChildren(label('Dealer' + (s.dealer.length && !hole ? ' · ' + B.total(s.dealer).total : '')), ...[(() => { const d = document.createElement('div'); cards(d, s.dealer, hole); return d; })()]);
    vRow.replaceChildren(label('Verse' + (v.length ? ' · bet ' + v[0].bet : ' · sitting out')), ...v.map((h) => { const d = document.createElement('div'); cards(d, h.cards); return d; }));
    yRow.replaceChildren(label('You'), ...me.map((h) => { const d = document.createElement('div'), cur = s.hands[s.turn] === h && s.phase === 'player'; cards(d, h.cards); d.style.cssText = 'margin:2px 0;' + (cur ? 'outline:2px solid #ffd86b;border-radius:8px' : ''); d.title = 'bet ' + h.bet + ' · ' + B.total(h.cards).total; const t = document.createElement('div'); t.textContent = B.total(h.cards).total + ' · bet ' + h.bet + (h.result ? ' · ' + h.result : ''); t.style.fontSize = '11px'; d.appendChild(t); return d; }));
    const ok = B.legal(s); for (const [m] of MOVES) moveB[m].hidden = !ok.includes(m);
    const bt = s.phase === 'bet' || s.phase === 'broke'; lessB.hidden = moreB.hidden = dealB.hidden = betRow.hidden = !bt || s.phase === 'broke'; th.bjp.bet = Math.max(s.rules.minBet, Math.min(th.bjp.bet, s.rules.maxBet)); betTxt.textContent = 'Bet ' + th.bjp.bet; sel.disabled = dk.disabled = !bt;
    const ad = th.bjp.coach && ok.length ? B.advice(s) : null; coach.textContent = ad ? 'Best: ' + ad.move + '. ' + ad.why : '';
    status.textContent = s.phase === 'broke' ? 'Out of chips. Press New game for a fresh stack.' : s.phase === 'bet' ? (s.last ? (s.last.net > 0 ? 'You won ' + s.last.net : s.last.net < 0 ? 'You lost ' + -s.last.net : 'Push') + ' · place your bet' : 'Place your bet') : s.phase === 'insurance' ? 'Dealer shows an ace: insurance?' : 'Your move';
    const st = s.stats, acc = st.decisions ? Math.round(100 * (st.decisions - st.mistakes) / st.decisions) + '% by the book' : 'no decisions yet';
    info.textContent = 'You ' + s.bank.you + ' · Verse ' + Math.round(s.bank.verse) + ' · hands ' + st.hands + ', won ' + st.wins + ', net ' + st.net + ' · ' + acc + ' · shoe ' + s.shoe.length;
    log.replaceChildren(...s.log.slice(-10).reverse().map((l) => { const d = document.createElement('div'); d.textContent = (l.who === 'verse' ? '' : l.who ? 'You ' : '') + l.text; return d; }));
    paintDrill();
  }
  const hidden = () => { const s = th.bj, hole = s.phase === 'player' || s.phase === 'insurance'; return { phase: s.phase, rules: s.rules, bank: { ...s.bank }, dealer: s.dealer.map((c, i) => (hole && i === 1 ? null : c)), hands: s.hands.map((h) => ({ seat: h.seat, cards: h.cards.slice(), bet: h.bet, result: h.result })), turn: s.turn, legal: B.legal(s), coach: s.phase === 'player' || s.phase === 'insurance' ? B.advice(s).move : null, stats: { ...s.stats }, shoeLeft: s.shoe.length }; };
  paint();
  return {
    el: box, paint, chips: () => { const s = th.bj, live = s.phase === 'player' || s.phase === 'insurance', put = (seat) => s.hands.filter((h) => h.seat === seat).reduce((a, h) => a + h.bet, 0); return { you: Math.round(s.bank.you + (live ? put('you') + s.ins : 0)), verse: Math.round(s.bank.verse + (live ? put('verse') : 0)) }; },
    snapshot: () => { const s = th.bj, hole = s.phase === 'player' || s.phase === 'insurance', tot = (c) => { const t = B.total(c); return (t.soft && t.total < 21 ? 'soft ' : '') + t.total; }; return { game: 'blackjack', rules: s.rules, dealer: s.dealer.map((c, i) => (hole && i === 1 ? null : cardNum(c))), dealerTotal: s.dealer.length ? (hole ? tot(s.dealer.slice(0, 1)) + ' + ?' : tot(s.dealer)) : '', hands: s.hands.map((h, i) => ({ seat: h.seat, cards: h.cards.map(cardNum), bet: h.bet, total: tot(h.cards), result: h.result || null, active: s.phase === 'player' && i === s.turn })), mine: (s.hands[0] ? s.hands[0].cards : []).map(cardNum), theirs: s.dealer.map((c, i) => (hole && i === 1 ? null : cardNum(c))), board: [], pot: s.hands.reduce((a, h) => a + h.bet, 0), stacks: { you: s.bank.you, void: s.bank.verse }, hand: s.round }; },
    agent: { get state() { return hidden(); }, act: (m) => { B.act(th.bj, m); save(); paint(); return hidden(); }, deal: (b = th.bjp.bet) => { B.deal(th.bj, b); save(); paint(); return hidden(); }, newGame: (seed, preset) => { if (preset) th.bjp.preset = preset; th.bj = B.create({ seed, rules: PRESETS.find((x) => x[0] === th.bjp.preset)[2] }); save(); paint(); return hidden(); } },
  };
}

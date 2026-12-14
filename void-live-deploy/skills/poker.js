/**
 * poker skill — heads-up Texas Hold'em against Verse for play money (skills/poker-rules.js): "play poker", "texas hold'em".
 * The card shows only what you may see (rules view()): your two cards, the board, the pot and both stacks; Verse's cards
 * stay face down until a showdown. Each choice Verse makes shows its estimate of how often it wins and why it chose.
 * The table stands in the void in 3D (mini/poker.js), lifted by skills/lift3d.js with this card beside it.
 */
import { loadLater } from '../lib/load-later.js';
import { howTo } from './howto.js';

// the rules and the 3D lift load with the first game, not with the routing order (lib/load-later.js, owner 2026-10-30)
let P, lift3d, BJ;
const titleOf = (g) => (g === 'blackjack' ? 'Blackjack' : 'Texas Hold’em'); // the handle under the 3D table names the game on it
export const ready = loadLater(() => Promise.all([
  import('./poker-rules.js'),
  import('./lift3d.js'),
  import('./blackjack-table.js'),
]).then(([p, l, b]) => { P = p; ({ lift3d } = l); BJ = b; }));

export function pokerOf(text) {
  const t = String(text || '').trim().toLowerCase().replace(/[?!.]+$/, '').replace(/\s+/g, ' ');
  // Blackjack is the card table's second game (skills/blackjack-table.js): same card, same chips, one game picker
  if (/^(?:(?:let'?s|lets|can we|i want to|wanna)\s+)?(?:play|start|open|deal|new)\s+(?:a\s+(?:game|hand|round)\s+of\s+|some\s+)?(?:blackjack|black jack|twenty[- ]one|21)(?:\s+(?:game|hand))?(?:\s+(?:with|against)\s+(?:me|(?:verse|void)|you))?$|^(?:a\s+)?(?:game|hand)\s+of\s+(?:blackjack|black jack|twenty[- ]one)$/.test(t)) return { kind: 'game', game: 'blackjack' };
  if (/^(?:(?:let'?s|lets|can we|i want to|wanna)\s+)?(?:play|start|open|deal|new)\s+(?:a\s+(?:game|hand|round)\s+of\s+|some\s+)?(?:poker|card table|texas hold ?'?em|hold ?'?em)(?:\s+(?:game|hand))?(?:\s+(?:with|against)\s+(?:me|(?:verse|void)|you))?$/.test(t)) return { kind: 'game' };
  if (/^(?:a\s+)?(?:game|hand)\s+of\s+(?:poker|texas hold ?'?em|hold ?'?em)$|^deal\s+(?:me\s+)?(?:in|a\s+hand)$/.test(t)) return { kind: 'game' };
  return null;
}
const timers = new WeakMap(), switchers = new WeakMap();
const red = (c) => ((c / 13) | 0) === 1 || ((c / 13) | 0) === 2;

function cardEl(c) {
  const d = document.createElement('span'); d.className = 'pk-card';
  d.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;width:34px;height:48px;border-radius:5px;margin:0 2px;font:700 15px Georgia,serif;box-shadow:0 2px 4px rgba(0,0,0,.4);'
    + (c == null ? 'background:repeating-linear-gradient(45deg,#7b6cff 0 4px,#5b4ed6 4px 8px);border:2px solid #f2f0ff' : 'background:#fbfaf5;color:' + (red(c) ? '#c0262b' : '#15161a'));
  if (c != null) d.textContent = P.cardName(c);
  return d;
}

function mount(th, stageApi) {
  if (!th.state || !th.state.stacks) th.state = P.create();
  const el = document.createElement('div');
  el.className = 'thing kept-card game-card poker-card';
  el.dataset.id = th.id;
  el.style.cssText = 'left:' + th.x + 'px;top:' + th.y + 'px;width:min(420px, calc(100vw - 20px))';
  el.innerHTML = '<div class="g-head"><span class="g-title">Card table</span><span class="g-sub">play money</span></div>';
  if (!document.getElementById('pk-side-css')) { const st = document.createElement('style'); st.id = 'pk-side-css'; st.textContent = '.poker-side .bj-table{display:none}'; document.head.appendChild(st); } // the 3D table shows the hand: the side card keeps just the moves
  const head = el.querySelector('.g-head'); // kept by reference: once the table is 3D the heading lives on the side card
  const wrap = document.createElement('div'); wrap.className = 'g-board';
  const table = document.createElement('div'); table.className = 'pk-table';
  table.style.cssText = 'background:radial-gradient(ellipse at 50% 40%,#2f8a57,#17563a);border:8px solid #5a3a22;border-radius:120px;padding:14px 10px;text-align:center;color:#eaf6ee';
  const voidRow = document.createElement('div'), boardRow = document.createElement('div'), potRow = document.createElement('div'), youRow = document.createElement('div');
  for (const r of [voidRow, boardRow, youRow]) r.style.cssText = 'min-height:52px;margin:4px 0';
  potRow.style.cssText = 'font-size:12px;margin:2px 0';
  table.append(voidRow, boardRow, potRow, youRow); wrap.appendChild(table);
  const status = document.createElement('div'); status.className = 'g-status pk-status'; status.setAttribute('aria-live', 'polite'); status.style.display = 'block';
  const stacks = document.createElement('div'); stacks.style.cssText = 'font-size:12px;margin:4px 0;font-variant-numeric:tabular-nums';
  const bar = document.createElement('div'); bar.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin:6px 0';
  const btn = (label, cls, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'g-btn ' + cls; b.textContent = label; b.addEventListener('pointerdown', (e) => e.stopPropagation()); b.addEventListener('click', (e) => { e.stopPropagation(); fn(); }); return b; };
  const moves = {};
  for (const m of ['fold', 'check', 'call', 'bet', 'raise']) { moves[m] = btn(m[0].toUpperCase() + m.slice(1), 'pk-' + m, () => { th.state = P.act(th.state, m); save(); paint(); voidPlays(); }); bar.appendChild(moves[m]); }
  const dealB = btn('Deal the next hand', 'pk-deal g-primary', () => { th.state = P.deal(th.state); save(); paint(); voidPlays(); });
  const newB = btn('New game', 'pk-new', () => { clearTimeout(timers.get(th)); th.state = P.create(); save(); paint(); voidPlays(); });
  bar.append(dealB, newB);
  const log = document.createElement('div'); log.className = 'pk-log'; log.style.cssText = 'font-size:11.5px;color:var(--muted,#8a8a8a);max-height:120px;overflow:auto;border-top:1px solid rgba(255,255,255,.08);padding-top:4px';
  const foot = document.createElement('div'); foot.className = 'g-rules'; foot.textContent = 'Fixed limit, play money. Verse never sees your cards: it estimates its chances from the hands you could hold.';
  const save = () => stageApi.save && stageApi.save();
  function voidPlays() {
    clearTimeout(timers.get(th));
    if (th.game === 'blackjack' || th.state.toAct !== 'void' || th.state.result || th.state.over) return;
    timers.set(th, setTimeout(() => { th.state = P.voidAct(th.state); save(); paint(); voidPlays(); }, 900));
  }
  function paint() {
    const s = th.state, v = P.view(s, 'you');
    voidRow.replaceChildren(...(v.theirs || [null, null]).map(cardEl));
    boardRow.replaceChildren(...v.board.map(cardEl));
    youRow.replaceChildren(...v.mine.map(cardEl));
    potRow.textContent = 'Pot ' + v.pot + (v.bet.void || v.bet.you ? ' · in this round: Verse ' + v.bet.void + ', you ' + v.bet.you : '');
    stacks.textContent = 'You ' + v.stacks.you + ' · Verse ' + v.stacks.void;
    for (const m of Object.keys(moves)) {
      moves[m].hidden = !v.legal.includes(m);
      const owe = v.bet.void - v.bet.you;
      if (m === 'call') moves[m].textContent = 'Call ' + owe;
    }
    dealB.hidden = !(v.result && !v.over);
    status.textContent = v.over ? (v.over === 'you' ? 'You took all of Verse’s chips!' : 'Verse took all your chips.')
      : v.result ? (v.result.winner === 'you' ? 'You win ' + v.result.pot : v.result.winner === 'void' ? 'Verse wins ' + v.result.pot : 'Split pot') + (v.result.hands ? ' · you: ' + v.result.hands.you + ', Verse: ' + v.result.hands.void : '')
        : v.toAct === 'you' ? 'Your move' : 'Verse is thinking…';
    log.textContent = '';
    for (const l of s.log.slice(-12).reverse()) { const line = document.createElement('div'); line.textContent = (l.who ? l.who + ' ' : '') + l.text; if (l.why) { const w = document.createElement('span'); w.style.color = 'var(--ink,#ddd)'; w.textContent = ' · because ' + l.why; line.appendChild(w); } log.appendChild(line); }
  }
  const hold = document.createElement('div'); hold.append(status, bar, stacks, foot, log); // the board stays outside: lift3d hides whatever holds it, and Fold/Call/Raise must never go with it
  // the game picker: Texas Hold’em and Blackjack share this card, this felt and these chips (a hand in play is put back, bets returned)
  const picker = document.createElement('div'); picker.style.cssText = 'display:flex;gap:6px;margin:4px 0'; picker.setAttribute('role', 'group'); picker.setAttribute('aria-label', 'Game');
  const pickB = {}; let bj = null;
  for (const [g, name] of [['holdem', 'Texas Hold’em'], ['blackjack', 'Blackjack']]) { pickB[g] = btn(name, 'pk-pick', () => setGame(g)); pickB[g].dataset.game = g; picker.appendChild(pickB[g]); }
  const chipsNow = () => th.game === 'blackjack' && bj ? bj.chips() : { you: th.state.stacks.you + th.state.bet.you, verse: th.state.stacks.void + th.state.bet.void };
  function setGame(g) {
    if (g === (th.game || 'holdem')) return;
    let c = chipsNow(); if (c.you < 10 || c.verse < 10) c = { you: 500, verse: 500 };
    clearTimeout(timers.get(th));
    if (g === 'blackjack') { const keep = th.bj; th.bj = null; bj = null; if (bjBox) bjBox.remove(); bjBox = null; mountBj(c); if (keep && keep.stats) { th.bj.stats = keep.stats; th.bj.mistakes = keep.mistakes; } } // each game keeps its own record
    else { const prev = th.state, s = P.create({ stack: 1000 }); s.stacks = { you: c.you, void: c.verse }; if (prev) { s.hand = prev.hand || 0; s.log = prev.log || []; } th.state = P.deal(s); }
    th.game = g; const gr = el.querySelector('.board-grip'); if (gr) gr.textContent = '⠿ ' + titleOf(g); if (g !== 'blackjack') delete window.blackjack; save(); show(); how(); voidPlays();
  }
  let bjBox = null;
  function mountBj(c) { bj = BJ.mountBlackjack({ th, cardEl, save, btn, chips: c || { you: 1000, verse: 1000 } }); bjBox = bj.el; (hold.parentNode || el).insertBefore(bjBox, hold.nextSibling); /* beside the Hold'em controls: on the side card once the table is 3D */ window.blackjack = bj.agent; }
  function show() {
    const g = th.game || 'holdem', b = g === 'blackjack';
    if (b && !bj) mountBj(); hold.hidden = b; wrap.hidden = b; if (bjBox) bjBox.hidden = !b; if (b) bj.paint(); else paint();
    for (const k of Object.keys(pickB)) pickB[k].setAttribute('aria-pressed', String(k === g));
    head.querySelector('.g-title').textContent = b ? 'Blackjack' : 'Poker'; head.querySelector('.g-sub').textContent = b ? 'Verse deals · play money' : 'Texas Hold’em · play money';
  }
  // How to play follows the game on the table: Blackjack rules for Blackjack, Hold'em rules for Hold'em. On a phone it waits behind its button.
  let sideEl = null;
  function how() {
    if (!sideEl) return; const k = th.game === 'blackjack' ? 'blackjack' : 'poker';
    if (sideEl.dataset.how === k) return; for (const n of sideEl.querySelectorAll('.howto,.howto-btn')) n.remove();
    sideEl.dataset.how = k; howTo(sideEl, k, { auto: (typeof innerWidth === 'number' ? innerWidth : 1200) >= 700 });
  }
  switchers.set(th, setGame);
  el.append(picker, wrap, hold);
  show();
  stageApi.bindDrag(el, th);
  stageApi.stage.appendChild(el);
  voidPlays();
  lift3d(th, stageApi, el, { kind: 'poker', board: table, watchSide: true, skipHow: true, // the card has its own rules: on a phone the how-to box pushed Fold/Call/Raise under the Ask bar
    title: titleOf(th.game), W: 480, H: 340, onLift: (c) => { sideEl = c; how(); },
    snapshot: () => { if (th.game === 'blackjack' && bj) return bj.snapshot(); const v = P.view(th.state, 'you'); return { game: 'holdem', mine: v.mine, theirs: v.theirs, board: v.board, pot: v.pot, stacks: v.stacks, hand: th.state.hand }; } });
}

async function run(text, api) {
  const want = pokerOf(text); if (!want) return 'none';
  await ready();
  const existing = Object.values(api.stage.things()).find((t) => t.kind === 'poker');
  if (existing && switchers.get(existing)) switchers.get(existing)(want.game || 'holdem');
  if (existing) { if (api.stage.center) api.stage.center(existing.id); else api.stage.render(); return 'poker'; }
  api.summon('poker', { state: P.create(), game: want.game || 'holdem', x: Math.max(10, Math.round(innerWidth / 2 - 400)), y: 50 });
  api.say(want.game === 'blackjack' ? 'Blackjack · the card table, play money · pick Texas Hold’em at the top any time' : 'Poker · Texas Hold’em for play money · Verse can’t see your cards · pick Blackjack at the top any time');
  return 'poker';
}

export default {
  name: 'poker',
  pokerOf,
  examples: ['play blackjack', 'play poker', "let's play poker", 'play texas holdem', 'a game of poker', "play hold'em against void", 'deal me in'],
  nearMisses: ['poker', 'what is poker', 'poker face', 'how to play poker', 'play chess'],
  match(lower, text) { const hit = !!pokerOf(text); if (hit && typeof document !== 'undefined') { ready().catch(() => {}); import('./scene3d.js').then((m) => m.loadThree()).catch(() => {}); } return hit; }, // start the table's code and the 3D engine the moment the ask is known to be ours, not after routing finishes
  run,
  ready,
  stageKinds: { poker: { mount: ready.mount(mount) } },
};

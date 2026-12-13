// Buyer intent: an ask to buy, pay, join, subscribe, tip, hire or get the cheapest is answered from Verse's own catalog
// (lib/store.js STORE_PRODUCTS, the same rows the store page sells), never from Wikipedia or a model that has not been told
// Verse sells things (owner QA, 2026-12-13: "sell me something" got "I cannot sell you physical goods or services").
// Pure: text in, { kind, title, rows, links } out, or null. A row is a real product: its name, its price and its links
// (the item on /store/ and the checkout). Nothing here is a price or a link of its own: they come from the catalog.
//
// The match is closed on purpose: every word of the ask must be a framing word, a buyer word, or a word from a product's
// own name. "buy groceries list", "what is a membership card in Japan", "20% tip on 45" and "join the avengers" each carry a
// word outside that set, so they are never taken. Reached by skills/buy-intent.js (page, first in the routing order) and by
// functions/api/answer.js (so an ask that reaches the model still never hears "I do not sell anything").
import { STORE_PRODUCTS, price, checkoutOptions } from './store.js';

const FRAME = new Set(('i me my mine we us our you your yours u ya can could would will may might should shall do does did doing done is are am be been to the a an some any of for from at on in with and or please pls hey hi hello ok okay verse void v01d atom here there this that these those it its now today right just really actually also so then like want wanna wish need needs let lets let\'s i\'d i\'ll i\'m i\'ve how what what\'s whats which who where when why get got give gimme take much many more most best good great new real one ones too as by if up out over about into off').split(/\s+/));
const GENERIC = new Set('something anything stuff thing things product products item items plan plans tier tiers option options offer offers offering offerings service services deal deals catalog catalogue store shop stores shops sale sales sell selling sold goods available membership memberships member members subscription subscriptions subscriber'.split(/\s+/));
const CHEAP = new Set('cheap cheaper cheapest affordable lowest least inexpensive'.split(/\s+/));
const VERB = new Set(('buy buying bought purchase purchasing order ordering pay paying payment payments paid checkout subscribe subscribing subscribed join joining joined become becoming tip tips tipping donate donating donation donations hire hiring support supporting sponsor upgrade upgrading price prices pricing cost costs costing subscription subscriptions membership memberships member members cheapest cheaper cheap sell selling').split(/\s+/));
const PAYWORD = new Set('card cards stripe gumroad paypal money cash dollar dollars usd checkout link links'.split(/\s+/));
const DEFINING = /^(?:what(?:'s| is| are)|whats|define|explain|meaning of|who (?:is|are))\b/;

const norm = (s) => String(s || '').toLowerCase().replace(/[\u2019\u2018]/g, "'");
const words = (s) => norm(s).replace(/[^a-z0-9$%'+\- ]+/g, ' ').split(/\s+/).filter(Boolean);

// what a person calls each product, besides its name
const ALIASES = {
  'void-monthly': ['multiverse', 'multi verse', 'void monthly', 'verse monthly', 'paid verse', 'verse pro'],
  'code-review-pro': ['code review pro', 'code review', 'verse code review'],
  'one-time-fix': ['automation cleanup', 'one time fix'],
  'first-automation-setup': ['first automation setup', 'first automation', 'automation setup'],
  'full-stack-audit': ['full stack audit', 'stack audit'],
  'keep-it-running': ['keep it running', 'keep-it-running'],
  'big-board': ['big board', 'the big board'],
  'join-the-team': ['join the team', 'team pass', 'tip jar'],
  'chess-set-glb': ['chess set', 'wooden chess'],
  'v01d-forge-printables': ['forge printables', 'printables'],
  'site-tester': ['site tester'],
  'remix-kit': ['remix kit'],
  'voidquest-minis': ['voidquest minis', 'voidquest miniatures'],
};
const phraseWords = (id, p) => (ALIASES[id] || []).concat([norm(p.name).replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()]);


const live = () => STORE_PRODUCTS.filter((p) => !p.soon && p.status !== 'soon' && p.status !== 'unpublished' && p.cents >= 0 && checkoutOptions(p).length);
const rowOf = (p) => { const co = checkoutOptions(p); return { id: p.id, name: p.name, price: price(p), cents: p.cents || 0, every: p.every || '', url: '/store/#' + p.id, buy: co.length ? co[0].url : '' }; };
const byId = (id) => live().find((p) => p.id === id);
const asc = (a, b) => a.cents - b.cents || a.name.localeCompare(b.name);

/** the live product(s) the ask names, by name or alias. */
export function namedProducts(t) {
  const hay = ' ' + words(t).join(' ') + ' ';
  const out = [];
  for (const p of live()) if (phraseWords(p.id, p).some((ph) => ph && hay.includes(' ' + ph + ' '))) out.push(p);
  return out;
}

/** { kind, title, rows, links } for a buyer's ask, else null. Pure. */
export function buyIntentOf(text) {
  const raw = norm(text).trim();
  if (!raw || raw.length > 120 || /\d/.test(raw.replace(/\bv01d\b/g, ''))) return null;
  const W = words(raw);
  if (!W.length || W.length > 14) return null;
  const has = (...ws) => ws.some((w) => W.includes(w));
  const named = namedProducts(raw);
  const allowed = new Set(); for (const p of named) for (const ph of phraseWords(p.id, p)) for (const w of ph.split(/\s+/)) if (w) allowed.add(w);
  const stray = W.filter((w) => !FRAME.has(w) && !GENERIC.has(w) && !CHEAP.has(w) && !VERB.has(w) && !PAYWORD.has(w) && !allowed.has(w) && !['team', 'crew', 'agent', 'agents'].includes(w));
  if (stray.length) return null;
  // "sell" is a buyer's word only said to Verse (sell me, do you sell); "how much could i sell this for" is a valuation, not a purchase
  if (W.some((w) => /^sell/.test(w)) && !has('me', 'you', 'your', 'u')) return null;
  const verbs = W.filter((w) => VERB.has(w) && !(/^sell/.test(w) && !has('me', 'you', 'your', 'u')));
  const cheap = W.some((w) => CHEAP.has(w));
  const priceWord = has('price', 'prices', 'pricing', 'cost', 'costs', 'sell', 'selling', 'buy', 'purchase', 'order', 'pay', 'paying', 'checkout', 'sale', 'sales', 'offer', 'offers', 'catalog', 'catalogue', 'available');
  const buyerVerb = verbs.length > 0 || cheap || (W.includes('how') && has('much')) || (has('take') && has('money', 'cash')) || (named.length > 0 && has('get', 'want', 'need', 'give', 'gimme', 'take', 'much'));
  if (!buyerVerb) return null;
  if (DEFINING.test(raw) && !priceWord) return null;
  // a word of the ask that only names a product ("join the team" has join, team) still needs a real buyer word beside a bare noun
  if (!verbs.length && !cheap && !named.length && !has('much', 'money', 'cash')) return null;
  const rows = (ps) => ps.map(rowOf);
  const recurring = live().filter((p) => p.every);
  const links = [];

  const agent = has('agent', 'agents');
  const hire = has('hire', 'hiring');
  const join = has('join', 'joining', 'joined');
  const memberish = has('member', 'members', 'membership', 'memberships', 'subscribe', 'subscribing', 'subscription', 'subscriptions', 'subscriber', 'upgrade', 'upgrading');

  if (named.length && !(cheap && named.length > 3)) {
    return { kind: 'named', title: named.length === 1 ? named[0].name : 'Verse', rows: rows(named.slice().sort(cheap ? asc : () => 0)), links: [] };
  }
  if (agent) {
    if (!(hire || join || has('become', 'buy', 'get', 'need', 'order', 'purchase', 'subscribe'))) return null;
    if (hire || has('buy', 'get', 'need', 'order')) return { kind: 'hire', title: 'Hire Verse', rows: rows(live().filter((p) => p.kind === 'service').sort(asc)), links: [{ label: 'Agent', href: '/agent/' }] };
    return { kind: 'team', title: 'Join the team', rows: rows([byId('join-the-team')].filter(Boolean)), links: [{ label: 'Team', href: '/team/' }, { label: 'Agent', href: '/agent/' }] };
  }
  if (cheap) {
    const pool = memberish ? recurring : hire ? live().filter((p) => p.kind === 'service') : live();
    return { kind: 'cheapest', title: 'Cheapest first', rows: rows(pool.slice().sort(asc).slice(0, 4)), links: [{ label: 'Store', href: '/store/' }] };
  }
  if (has('tip', 'tips', 'tipping', 'donate', 'donating', 'donation', 'donations', 'sponsor')) return { kind: 'tip', title: 'Tip Verse', rows: rows([byId('join-the-team')].filter(Boolean)), links: [] };
  if (hire) return { kind: 'hire', title: 'Hire Verse', rows: rows(live().filter((p) => p.kind === 'service').sort(asc)), links: [{ label: 'Agent', href: '/agent/' }] };
  if (memberish && !join) {
    const order = recurring.slice().sort((a, b) => (a.id === 'void-monthly' ? -1 : b.id === 'void-monthly' ? 1 : asc(a, b)));
    return { kind: 'member', title: 'Membership', rows: rows(order), links: [] };
  }
  if (memberish && join) return { kind: 'member', title: 'Membership', rows: rows(recurring.slice().sort((a, b) => (a.id === 'void-monthly' ? -1 : b.id === 'void-monthly' ? 1 : asc(a, b)))), links: [] };
  if (join || has('become', 'team', 'crew')) return { kind: 'team', title: 'Join the team', rows: rows([byId('join-the-team')].filter(Boolean)), links: [{ label: 'Team', href: '/team/' }] };
  if (has('support', 'supporting')) return { kind: 'support', title: 'Support Verse', rows: rows([byId('join-the-team'), byId('void-monthly')].filter(Boolean)), links: [] };
  return { kind: 'store', title: 'Verse store', rows: rows(live().slice(0, 5)), links: [{ label: 'All products', href: '/store/' }] };
}

/** the same answer as plain text with markdown links, for the answer API. */
export function buyText(it) {
  if (!it) return '';
  const lines = it.rows.map((r) => '- **' + r.name + '** · ' + r.price + ' · [Item](' + r.url + ')' + (r.buy ? ' · [Buy](' + r.buy + ')' : ''));
  const more = it.links.map((l) => '[' + l.label + '](' + l.href + ')').join(' · ');
  return '**' + it.title + '**\n' + lines.join('\n') + (more ? '\n' + more : '');
}

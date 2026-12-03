/**
 * subscription-scanner skill — "scan my subscriptions", "find unused subscriptions", "subscription scanner": helps a user
 * list recurring charges and spot ones they may not be using, so they can cancel and save money. A typed list
 * ("netflix 15.99, spotify 11.99 and a gym 40 a month but never go to the gym") is added up on this device: each
 * charge, the monthly and yearly total, and any charge the visitor said they never use. Nothing is uploaded.
 * Contract: { name, examples, nearMisses, match(lower, text), run(text, api) }
 */
const HREF = '/budget/?tab=subscriptions';
const MAX = 400;

const MAKE = /^(?:please\s+)?(?:(?:can|could|will|would)\s+you\s+)?(?:scan|check|find|list|audit|review)\s+(?:my\s+)?(?:subscriptions?|recurring\s+(?:charges?|payments?|bills?)|unused\s+(?:subscriptions?|charges?))$/;
const ASK = /^(?:subscription\s+scanner|scan\s+subscriptions?|unused\s+subscriptions?)$/;
const TAIL = /^(?:please\s+)?(?:(?:can|could|will|would)\s+you\s+)?(?:find|show|list|scan|check|audit)\s+(?:my\s+|the\s+)?subscriptions?\s+(?:i'm|im|i am|that i'm|that i am)\s+(?:not using|never use|don't use|dont use)$/;
const CANCEL = /^(?:please\s+)?(?:what|which)\s+subscriptions?\s+(?:should i (?:cancel|drop|cut|stop(?: paying(?: for)?)?)|am i not using)$/;

const MONTH = /\b(?:a|per|each|every)\s+months?\b|\bmonthly\b|\/mo(?:nth)?\b/;
const FINANCE = /\b(?:mortgage|loans?|apr|interest|pay\s*off|paid\s+off|sav(?:e|ing|ings)|invest\w*|compound|credit\s+cards?|gratuity|\btip\b)\b/;
const CUE = /\b(?:subscriptions?|memberships?|recurring|(?:i'm|im|i am|i)\s+pay(?:ing)?\s+for|(?:i'm|im|i am)\s+paying\s+for)\b/;
const STOP = new Set('a an the and or but of to in on at for with my our your i im me we they is are am be it this that as by from per each every month monthly months year yearly years yr yrs mo mos never use used using go goes going dont not unused cancel canceled cancelled subscription subscriptions recurring charge charges payment payments bill bills pay paying paid costs cost about around plus also which should spend spending just really always still off long how much many extra rate card credit percent please can could would will you do'.split(' '));

/** lower-case, straight apostrophes, sentence punctuation dropped, spaces collapsed. Pure. */
export function normSubscription(text) {
  return String(text || '').replace(/[\u2018\u2019]/g, "'").trim().toLowerCase().replace(/[?!.]+(?=\s|$)/g, '').replace(/\s+/g, ' ').trim();
}

function cleanName(raw) {
  const words = String(raw || '').split(/\s+/).filter(Boolean);
  while (words.length && STOP.has(words[0])) words.shift();
  while (words.length && STOP.has(words[words.length - 1])) words.pop();
  if (!words.length || words.length > 4 || words.every((w) => STOP.has(w))) return '';
  return words.join(' ');
}

function moneyParts(num, yearly) {
  const n = Number(num);
  if (!Number.isFinite(n) || n <= 0 || n > 100000) return null;
  const cents = Math.round(n * 100);
  if (yearly) return { monthlyCents: Math.round(cents / 12), yearlyCents: cents };
  return { monthlyCents: cents, yearlyCents: cents * 12 };
}

/** dollars from integer cents, so 15.99 + 11.99 + 40 stays 67.98. Pure. */
export function subscriptionMoney(cents) {
  const n = Math.round(Number(cents) || 0);
  const sign = n < 0 ? '-' : '';
  const a = Math.abs(n);
  return sign + '$' + Math.floor(a / 100) + '.' + String(a % 100).padStart(2, '0');
}

function mentions(hay, name) {
  const safe = String(name || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!safe) return false;
  return new RegExp('\\b' + safe + '\\b', 'i').test(hay);
}

function unusedNames(t) {
  const out = [];
  const re = /\b(?:never|don't|dont|do not|not)\s+(?:really\s+)?(?:go(?:\s+to)?|use|using|watch|open|visit|need|log\s+into)\s+(?:the\s+|a\s+|my\s+)?([a-z][a-z0-9'&+-]*(?:\s+[a-z][a-z0-9'&+-]*){0,3})/g;
  for (let m = re.exec(t); m; m = re.exec(t)) {
    const name = cleanName(m[1].replace(/\b(?:but|and|or|which|that)\b.*$/, '').replace(/\b(?:a|per)\s+months?.*$/, ''));
    if (name) out.push(name);
  }
  return out;
}

function stripAside(t) {
  return t
    .replace(/\s*(?:,|;|\band\b|\bplus\b)?\s*(?:but|which|that)\s+.*$/, '')
    .replace(/\s*(?:,|;|\band\b|\bplus\b)?\s*(?:i\s+)?(?:never|don't|dont|do not|not)\s+(?:really\s+)?(?:go|use|using|watch|open|visit|need)\b.*$/, '')
    .trim();
}

function stripLead(t) {
  return t
    .replace(/^(?:please\s+)?(?:(?:can|could|will|would)\s+you\s+)?(?:scan|check|audit|review|list|find|show)\s+(?:my\s+|the\s+)?subscriptions?\s*[:,]?\s+/, '')
    .replace(/^(?:(?:i'm|im|i am|i)\s+)?(?:pay(?:ing)?|spend(?:ing)?)\s+for\s+/, '')
    .replace(/^(?:my\s+)?subscriptions?\s*(?:are|:)\s+/, '');
}

function periodOf(rest) {
  const r = String(rest || '').replace(/^(?:us\s*)?(?:dollars?|bucks|usd)\b\s*/, '').trim();
  if (!r) return 'month';
  if (/^(?:(?:a|per|each|every)\s+years?|yearly|\/\s*(?:yr|year)s?)$/.test(r)) return 'year';
  if (/^(?:(?:a|per|each|every)\s+months?|monthly|\/\s*mo(?:nth)?s?)$/.test(r)) return 'month';
  return '';
}

function parseItem(seg) {
  const m = /^(?:(?:a|an|the|my)\s+)?([a-z][a-z0-9'&+-]*(?:\s+[a-z][a-z0-9'&+-]*){0,3}?)\s+\$?\s*(\d{1,5}(?:\.\d{1,2})?)\s*(.*)$/.exec(seg.trim());
  if (!m) return null;
  const name = cleanName(m[1]);
  if (!name) return null;
  const period = periodOf(m[3]);
  if (!period) return null;
  const money = moneyParts(m[2], period === 'year');
  if (!money) return null;
  return { name, unused: false, ...money };
}

function tooManySentences(raw) {
  return (String(raw || '').match(/[.!?](?=\s|$)/g) || []).length > 2;
}

/**
 * The charges in a typed list, or null when it is not one. Each item is monthly cents (a yearly price is divided by 12).
 * `unused` is a charge the visitor said they never use or never go to. Pure. Nothing leaves the device.
 */
export function parseSubscriptions(text) {
  const raw = String(text || '');
  const t = normSubscription(raw);
  if (!t || t.length > MAX || tooManySentences(raw)) return null;
  if (!MONTH.test(t) || FINANCE.test(t)) return null;
  const flags = unusedNames(t);
  const body = stripLead(stripAside(t));
  const items = [];
  for (const seg of body.split(/\s*(?:,|;|\band\b|\bplus\b)\s*/)) {
    const item = parseItem(seg);
    if (item) items.push(item);
  }
  if (!items.length) return null;
  if (items.length < 2 && !CUE.test(t)) return null;
  for (const it of items) {
    it.unused = flags.some((f) => mentions(f, it.name) || mentions(it.name, f));
  }
  if (!items.some((it) => it.unused) && items.length === 1 && /\b(?:never|don't|dont|do not|not)\s+(?:really\s+)?(?:go|use|using|watch|open|visit|need)\b/.test(t)) items[0].unused = true;
  const monthlyCents = items.reduce((s, it) => s + it.monthlyCents, 0);
  const yearlyCents = items.reduce((s, it) => s + it.yearlyCents, 0);
  const unused = items.filter((it) => it.unused);
  return {
    items,
    monthlyCents,
    yearlyCents,
    unusedMonthlyCents: unused.reduce((s, it) => s + it.monthlyCents, 0),
    unusedYearlyCents: unused.reduce((s, it) => s + it.yearlyCents, 0)
  };
}

/** the scanner card an ask wants, or null. A list carries its parsed charges; a bare phrasing carries none. Pure. */
export function subscriptionAsk(text) {
  const t = normSubscription(text);
  if (!t || t.length > MAX) return null;
  const parsed = parseSubscriptions(text);
  if (parsed) return { href: HREF, title: 'Subscription scanner', label: 'Open the subscription tracker', parsed };
  if (t.length > 160) return null;
  if (MAKE.test(t) || ASK.test(t) || TAIL.test(t) || CANCEL.test(t)) return { href: HREF, title: 'Subscription scanner', label: 'Open the subscription tracker', parsed: null };
  return null;
}

function labelOf(name) {
  return String(name || '').replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

function scannerCard(esc, to) {
  let body;
  if (to.parsed && to.parsed.items.length) {
    const p = to.parsed;
    const rows = p.items.map((it) => {
      const flag = it.unused
        ? ' — not used (' + esc(subscriptionMoney(it.monthlyCents)) + '/month, ' + esc(subscriptionMoney(it.yearlyCents)) + '/year saved if cancelled)'
        : '';
      return '<li>' + esc(labelOf(it.name)) + ' — ' + esc(subscriptionMoney(it.monthlyCents)) + '/month' + flag + '</li>';
    }).join('');
    const unused = p.items.filter((it) => it.unused);
    const unusedLine = unused.length
      ? '<p>Not used: ' + esc(unused.map((it) => labelOf(it.name)).join(', ')) + '. Cancelling saves ' + esc(subscriptionMoney(p.unusedMonthlyCents)) + '/month (' + esc(subscriptionMoney(p.unusedYearlyCents)) + '/year).</p>'
      : '';
    body = '<ul>' + rows + '</ul><p>Total: ' + esc(subscriptionMoney(p.monthlyCents)) + '/month, ' + esc(subscriptionMoney(p.yearlyCents)) + '/year.</p>' + unusedLine;
  } else {
    body = '<p>Name each charge with its monthly price, and say which you never use. For example: a streaming service 15.99 and a gym 40 a month, but never go to the gym. The total is added up on this device.</p>';
  }
  return '<h2>' + esc(to.title) + '</h2>' + body
    + '<p><a href="' + esc(to.href) + '">' + esc(to.label) + '</a></p>'
    + '<div class="src">Added up on this device from what you typed. <a href="/budget/">Budget, expenses and subscriptions</a> keeps a tracker. Nothing is uploaded.</div>';
}

function run(text, api) {
  const to = subscriptionAsk(text);
  if (!to) return 'none';
  const { showPage, esc } = api;
  showPage((p) => {
    if (p.dataset) p.dataset.page = to.href;
    p.innerHTML = scannerCard(esc, to);
  });
  return 'subscription-scanner';
}

export default {
  name: 'subscription-scanner',
  examples: [
    'scan my subscriptions',
    'find unused subscriptions',
    'subscription scanner',
    'audit my subscriptions',
    'check my recurring charges',
    'find subscriptions im not using',
    'what subscriptions should i cancel',
    'i pay for netflix 15.99, spotify 11.99 and a gym 40 a month but never go to the gym'
  ],
  nearMisses: [
    'budget planner',
    'expense tracker',
    'track my expenses',
    'monthly budget',
    'how much will i have if i save 200 a month for 20 years at 7%',
    'how long to pay off 1000 at 5% paying 200 a month'
  ],
  subscriptionAsk,
  parseSubscriptions,
  match(lower, text) { return !!subscriptionAsk(text || lower); },
  run
};

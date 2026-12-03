// subscription-scanner: a typed list of charges is added up on the device, and the natural phrasings reach the same card.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { readOrder } from './skills-index.mjs';
import { LONG_OK, isLongProse, longOk } from '../void-live-deploy/lib/ask-text.js';
import skill, { parseSubscriptions, subscriptionAsk } from '../void-live-deploy/skills/subscription-scanner.js';

const REPRO = 'i pay for netflix 15.99, spotify 11.99 and a gym 40 a month but never go to the gym';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

test('a typed list parses each charge, the totals, and the unused one', () => {
  const p = parseSubscriptions(REPRO);
  assert.ok(p);
  assert.deepEqual(p.items.map((it) => [it.name, it.monthlyCents, it.unused]), [
    ['netflix', 1599, false],
    ['spotify', 1199, false],
    ['gym', 4000, true]
  ]);
  assert.equal(p.monthlyCents, 6798);
  assert.equal(p.yearlyCents, 81576);
  assert.equal(p.unusedMonthlyCents, 4000);
  assert.equal(p.unusedYearlyCents, 48000);
});

test('amounts accept a dollar sign, per month, monthly, and a yearly price', () => {
  const a = parseSubscriptions('netflix $15.99 per month and spotify $11.99 per month');
  assert.deepEqual(a.items.map((it) => [it.name, it.monthlyCents]), [['netflix', 1599], ['spotify', 1199]]);
  const b = parseSubscriptions('hulu 7.99/month and a gym 40 monthly but i never use hulu');
  assert.equal(b.items.find((it) => it.name === 'hulu').unused, true);
  assert.equal(b.items.find((it) => it.name === 'gym').unused, false);
  const c = parseSubscriptions('domain 14 a year and netflix 15.99 a month');
  assert.equal(c.items.find((it) => it.name === 'domain').yearlyCents, 1400);
  assert.equal(c.items.find((it) => it.name === 'domain').monthlyCents, Math.round(1400 / 12));
  assert.equal(c.items.find((it) => it.name === 'netflix').monthlyCents, 1599);
  const d = parseSubscriptions("i pay for a gym membership 40 dollars a month but i never go");
  assert.equal(d.items.length, 1);
  assert.equal(d.items[0].name, 'gym membership');
  assert.equal(d.items[0].unused, true);
});

test('a charge the visitor never uses is flagged by name', () => {
  const p = parseSubscriptions('i pay for netflix 15.99 a month and spotify 11.99 a month and i never use spotify');
  assert.equal(p.items.find((it) => it.name === 'spotify').unused, true);
  assert.equal(p.items.find((it) => it.name === 'netflix').unused, false);
  assert.equal(p.unusedYearlyCents, 1199 * 12);
});

test('phrases reach the scanner and look-alikes do not', () => {
  for (const a of ["find subscriptions im not using", "find subscriptions i'm not using", 'what subscriptions should i cancel', 'which subscriptions should i drop', 'scan my subscriptions', 'find unused subscriptions']) {
    const hit = subscriptionAsk(a);
    assert.ok(hit, a);
    assert.equal(hit.parsed, null, a);
    assert.equal(hit.href, '/budget/?tab=subscriptions');
  }
  for (const a of skill.nearMisses) assert.equal(subscriptionAsk(a), null, a);
  assert.equal(subscriptionAsk('coffee 4 a month'), null);
  assert.equal(subscriptionAsk('hello world'), null);
  assert.equal(subscriptionAsk(''), null);
});

test('every example matches and no near miss does', () => {
  for (const e of skill.examples) assert.equal(skill.match(e.toLowerCase(), e), true, e);
  for (const n of skill.nearMisses) assert.equal(skill.match(n.toLowerCase(), n), false, n);
});

test('the card shows each charge, the real total, and the unused saving', () => {
  const el = { innerHTML: '', dataset: {} };
  const out = skill.run(REPRO, { esc, showPage: (fn) => { fn(el); return el; } });
  assert.equal(out, 'subscription-scanner');
  assert.equal(el.dataset.page, '/budget/?tab=subscriptions');
  assert.match(el.innerHTML, /<h2>Subscription scanner<\/h2>/);
  assert.match(el.innerHTML, /Netflix — \$15\.99\/month/);
  assert.match(el.innerHTML, /Spotify — \$11\.99\/month/);
  assert.match(el.innerHTML, /Gym — \$40\.00\/month — not used \(\$40\.00\/month, \$480\.00\/year saved if cancelled\)/);
  assert.match(el.innerHTML, /Total: \$67\.98\/month, \$815\.76\/year\./);
  assert.match(el.innerHTML, /Not used: Gym\. Cancelling saves \$40\.00\/month \(\$480\.00\/year\)\./);
  assert.match(el.innerHTML, /<a href="\/budget\/\?tab=subscriptions">Open the subscription tracker<\/a>/);
  assert.match(el.innerHTML, /Nothing is uploaded/);
  assert.doesNotMatch(el.innerHTML, /Peloton|fully utilized/i);
});

test('a phrasing with no amounts still opens the tracker and asks for the list', () => {
  const el = { innerHTML: '', dataset: {} };
  assert.equal(skill.run('find subscriptions im not using', { esc, showPage: (fn) => fn(el) }), 'subscription-scanner');
  assert.match(el.innerHTML, /Name each charge with its monthly price/);
  assert.match(el.innerHTML, /Open the subscription tracker/);
  assert.equal(skill.run('make a budget', { esc, showPage: () => {} }), 'none');
});

test('a long list is still a scanner ask, not long prose the page skips', () => {
  const ask = 'i pay for netflix 15.99, spotify 11.99, hulu 7.99, cloud storage 2.99, a news site 5, music lessons 30, cloud backup 1.99, a drawing app 12.99, a language app 8.99, photo storage 3.99 and a gym 40 a month but never go to the gym';
  assert.ok(ask.length > 220, String(ask.length));
  assert.equal(isLongProse(ask), true);
  assert.ok(LONG_OK.has('subscription-scanner'));
  assert.equal(longOk(skill, ask.toLowerCase(), ask), true);
  assert.equal(skill.match(ask.toLowerCase(), ask), true);
  const p = parseSubscriptions(ask);
  assert.equal(p.items.find((it) => it.name === 'gym').unused, true);
  assert.equal(p.items.find((it) => it.name === 'music lessons').monthlyCents, 3000);
  assert.equal(p.monthlyCents, 1599 + 1199 + 799 + 299 + 500 + 3000 + 199 + 1299 + 899 + 399 + 4000);
});

test('the real routing order gives these asks to the scanner and keeps the near misses', async () => {
  const names = readOrder();
  const mods = [];
  for (const n of names) mods.push((await import(pathToFileURL(resolve('void-live-deploy/skills', n + '.js')).href)).default);
  const first = (a) => mods.find((m) => m && m.match && m.match(a.toLowerCase(), a));
  for (const a of [...skill.examples, REPRO, 'find subscriptions im not using', 'what subscriptions should i cancel']) assert.equal(first(a).name, 'subscription-scanner', a);
  for (const a of skill.nearMisses) assert.notEqual(first(a) && first(a).name, 'subscription-scanner', a);
  assert.equal(first('how much will i have if i save 200 a month for 20 years at 7%').name, 'savings');
  assert.equal(first('how long to pay off 1000 at 5% paying 200 a month').name, 'loan');
  assert.equal(first('budget planner').name, 'budget-planner');
  assert.equal(first('expense tracker').name, 'budget-planner');
});

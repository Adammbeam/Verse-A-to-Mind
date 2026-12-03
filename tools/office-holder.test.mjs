// "who is the president of france" opened the office's encyclopedia page (Place: "head of state") and never
// named the holder. The office ask is routed to Wikidata's current officeholder (P1308), or P169 for a
// company's chief executive, with the fetch mocked. A who-is that is not an office stays an article.
//   node --test tools/office-holder.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { officeAsk, holderOf, holderHtml, currentOf, personDesc } from '../void-live-deploy/lib/office-holder.js';
import { kindOf } from '../void-live-deploy/lib/card-kinds.js';
import { carries } from '../void-live-deploy/lib/follow-ask.js';

const NOW = Date.UTC(2026, 11, 3); // 3 December 2026
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

function claim(id, { rank = 'normal', start = '', end = '' } = {}) {
  const qualifiers = {};
  if (start) qualifiers.P580 = [{ datavalue: { value: { time: start } } }];
  if (end) qualifiers.P582 = [{ datavalue: { value: { time: end } } }];
  return { rank, mainsnak: { datavalue: { value: { id } } }, qualifiers };
}
function ent(label, desc, claims) {
  return { labels: { en: { value: label } }, descriptions: { en: { value: desc } }, claims: claims || {} };
}
function hit(id, label, description) { return { id, label, description }; }

function fake(table) {
  const seen = [];
  const fetchImpl = async (url) => {
    const u = String(url);
    seen.push(u);
    for (const [k, v] of table) if (u.includes(k)) return { ok: true, json: async () => v };
    return { ok: false, status: 404, json: async () => null };
  };
  return { fetchImpl, seen };
}

test('an office ask is "who is" plus a role of somewhere; a person, a what-is, and a who-was are not', () => {
  for (const a of ['who is the president of france', 'Who is the Prime Minister of Canada?', "who's the ceo of tesla", 'who is the president of the usa', 'who is the current president of france']) assert.ok(officeAsk(a), a);
  assert.equal(officeAsk('who is the ceo of tesla').ceo, true);
  assert.equal(officeAsk('who is the president of the usa').phrase, 'president of the usa');
  for (const a of ['who is emmanuel macron', 'who is marie curie', 'who is the joker', 'who is the author of dune', 'what is the president of france', 'who was the president of france', 'tell me about france']) assert.equal(officeAsk(a), null, a);
});

test('a definition that says "state" is a Place; the holder card is a Person', () => {
  assert.equal(kindOf('head of state of France').kind, 'Place');
  assert.equal(kindOf('head of government of Canada').kind, 'Idea');
  assert.equal(kindOf(personDesc('president of France since 2017', false)).kind, 'Person');
  assert.equal(kindOf(personDesc('American businessman (born 1971)', true)).kind, 'Person');
  assert.equal(kindOf(personDesc('head of state of France', false)).kind, 'Person', 'the office wording is not reused as the card type');
});

test('the current holder is the preferred one whose term has not ended, even when the term has a future end', () => {
  const claims = [
    claim('Q100', { start: '+2021-01-20T00:00:00Z', end: '+2025-01-20T00:00:00Z' }),
    claim('Q200', { rank: 'preferred', start: '+2025-01-20T00:00:00Z', end: '+2029-01-20T00:00:00Z' }),
  ];
  assert.equal(currentOf(claims, NOW).id, 'Q200');
  assert.equal(currentOf([claim('Q300', { end: '+2000-01-01T00:00:00Z' })], NOW), null);
});

test('president of france, prime minister of canada, and president of the usa name the holder first', async () => {
  const france = fake([
    ['search=president%20of%20france', { search: [hit('Q191954', 'President of the French Republic', 'head of state of France'), hit('Q67465910', 'a film reel', 'item in the National Archives')] }],
    ['ids=Q191954', { entities: { Q191954: ent('President of the French Republic', 'head of state of France', { P1308: [claim('Q3052772', { start: '+2017-05-14T00:00:00Z' })] }) } }],
    ['ids=Q3052772', { entities: { Q3052772: ent('Emmanuel Macron', 'president of France since 2017') } }],
  ]);
  const fr = await holderOf('who is the president of france', france.fetchImpl, NOW);
  assert.match(fr.line, /^Emmanuel Macron is President of the French Republic, as of 3 December 2026\.$/);
  assert.match(fr.roleLine, /Head of state of France/);
  assert.match(fr.roleLine, /Held since 14 May 2017/);
  assert.equal(fr.url, 'https://www.wikidata.org/wiki/Q191954');
  assert.equal(kindOf(fr.desc).kind, 'Person');
  assert.ok(!france.seen.some((u) => u.includes('wikipedia.org')), 'the office page is not fetched');
  const html = holderHtml(fr, esc);
  assert.match(html, /^<h2>Emmanuel Macron<\/h2><p>Emmanuel Macron is /);
  assert.match(html, /Source: <a href="https:\/\/www\.wikidata\.org\/wiki\/Q191954"/);
  assert.doesNotMatch(html, /officially the president/);

  const canada = fake([
    ['search=prime%20minister%20of%20canada', { search: [hit('Q839078', 'Prime Minister of Canada', 'head of government of Canada')] }],
    ['ids=Q839078', { entities: { Q839078: ent('Prime Minister of Canada', 'head of government of Canada', { P1308: [claim('Q128702', { start: '+1867-07-01T00:00:00Z', end: '+1873-11-07T00:00:00Z' }), claim('Q192533', { rank: 'preferred', start: '+2025-03-14T00:00:00Z' })] }) } }],
    ['ids=Q192533', { entities: { Q192533: ent('Mark Carney', '24th prime minister of Canada since 2025') } }],
  ]);
  const ca = await holderOf('who is the prime minister of canada', canada.fetchImpl, NOW);
  assert.match(ca.line, /^Mark Carney is Prime Minister of Canada, as of 3 December 2026\.$/);
  assert.equal(kindOf(ca.desc).kind, 'Person');

  const usa = fake([
    ['search=president%20of%20the%20usa', { search: [hit('Q11696', 'President of the United States', 'head of state and head of government of the United States of America'), hit('Q107549145', 'President of the United States of America', 'fictional character from a television series')] }],
    ['ids=Q11696', { entities: { Q11696: ent('President of the United States', 'head of state and head of government of the United States of America', { P1308: [claim('Q22686', { rank: 'preferred', start: '+2025-01-20T00:00:00Z', end: '+2029-01-20T00:00:00Z' }), claim('Q6279', { start: '+2021-01-20T00:00:00Z', end: '+2025-01-20T00:00:00Z' })] }) } }],
    ['ids=Q22686', { entities: { Q22686: ent('Donald Trump', 'president of the United States since 2025') } }],
  ]);
  const us = await holderOf('who is the president of the usa', usa.fetchImpl, NOW);
  assert.match(us.line, /^Donald Trump is President of the United States, as of 3 December 2026\.$/);
  assert.equal(kindOf(us.desc).kind, 'Person');
  assert.ok(!usa.seen.some((u) => u.includes('Q107549145')), 'a fictional hit is not fetched');
});

test('ceo of tesla uses the company chief-executive statement when no office item exists', async () => {
  const tesla = fake([
    ['search=ceo%20of%20tesla', { search: [] }],
    ['search=tesla', { search: [hit('Q478214', 'Tesla', 'American automotive and clean energy company'), hit('Q163343', 'tesla', 'SI unit of magnetic flux density')] }],
    ['ids=Q478214', { entities: { Q478214: ent('Tesla', 'American automotive and clean energy company', { P169: [claim('Q317521', { rank: 'preferred', start: '+2008-10-00T00:00:00Z' }), claim('Q8068146', { start: '+2002-12-00T00:00:00Z', end: '+2008-10-00T00:00:00Z' })] }) } }],
    ['ids=Q317521', { entities: { Q317521: ent('Elon Musk', 'American businessman (born 1971)') } }],
  ]);
  const c = await holderOf('who is the ceo of tesla', tesla.fetchImpl, NOW);
  assert.match(c.line, /^Elon Musk is chief executive officer of Tesla, as of 3 December 2026\.$/);
  assert.match(c.roleLine, /Held since October 2008/);
  assert.equal(c.url, 'https://www.wikidata.org/wiki/Q478214');
  assert.equal(kindOf(c.desc).kind, 'Person');
  assert.ok(tesla.seen.some((u) => u.includes('search=tesla')));
});

test('no current holder is null, so the page can ask the answer engine instead of defining the office', async () => {
  const down = fake([['search=president%20of%20france', { search: [] }]]);
  assert.equal(await holderOf('who is the president of france', down.fetchImpl, NOW), null);
  assert.equal(await holderOf('who is the president', fake([]).fetchImpl, NOW), null, 'a role with nowhere attached is not guessed');
  assert.equal(await holderOf('who is marie curie', fake([]).fetchImpl, NOW), null);
});

test('the page looks up an office before the encyclopedia card, and a who-is keeps the full ask', () => {
  const html = readFileSync(new URL('../void.html', import.meta.url), 'utf8');
  const start = html.indexOf('async function showArticle');
  const summary = html.indexOf('page/summary/', start);
  const head = html.slice(start, summary);
  assert.match(head, /office-holder\.js/);
  assert.match(head, /officeAsk\(query\)/);
  assert.match(head, /holderOf\(query, fetch/);
  assert.match(html, /showAnswer\(whoKept \? query : topic\)/);
  assert.match(html, /whoKept = \/\^\(\?:please\\s\+\)\?who/);
  const title = html.slice(html.indexOf('const flat = (x)'), html.indexOf('const longAnswer'));
  assert.match(title, /whoKept/);
  // the misspelled ask was split to "presdent of france" and that fragment followed the full ask
  const full = 'who is the presdent of france', part = 'presdent of france';
  assert.equal(carries(part, { ask: full, at: NOW }, NOW + 1000), true, 'the stripped topic is what claimed an earlier ask');
  assert.equal(officeAsk(full), null, 'a misspelling is not an office hit, so it stays one ask for the answer engine');
});

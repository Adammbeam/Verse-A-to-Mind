// A refusal is not an answer, and a list-page section is found (owner, 2026-10-26, "happy time harry"). Run: node --test tools/no-answer.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isNoAnswer, linked, sourcesMatch, guessOf, closeGuess, suggestedGuess, listRedirect, sectionHit, sectionText, notFound, askWords, isNameAsk, visitorAnswer, disclaimsSources } from '../void-live-deploy/lib/no-answer.js';
import { cardOf } from '../void-live-deploy/lib/card-frame.js';
import { codeOf, parse, cutAtWord, shareText } from '../void-live-deploy/lib/card-share.js';
import { sealPlan } from '../void-live-deploy/lib/void-seal.js';
import { motifsFor } from '../void-live-deploy/lib/card-subject.js';

// the owner's pasted card, word for word
const BODY = 'I do not have information regarding a person or entity specifically named "happy time harry." It is possible you are referring to Happy Harry\'s, an American drugstore chain founded by entrepreneur Harry Levin in 1962 and merged into Walgreens starting in 2006 [1]. If this is a reference to a specific person or a niche phrase, it is not contained within the provided sources.';
const SRC = [{ title: 'Happy Harry\'s', url: '' }];

test('the owner\'s card body is a no-answer; a real answer is not', () => {
  assert.equal(isNoAnswer(BODY), true);
  assert.equal(isNoAnswer('No information is available on this.'), true);
  assert.equal(isNoAnswer('The Information Age had no information limits.'), false);
  assert.equal(isNoAnswer('Happy Time Harry is a bitter action-figure doll voiced by David Cross.'), false);
  assert.equal(isNoAnswer('I couldn\'t find any information about that.'), true);
  assert.equal(isNoAnswer(''), false);
});
test('a source with no link is not listed', () => {
  assert.deepEqual(linked(SRC), []);
  assert.equal(linked([{ title: 'x', url: 'https://en.wikipedia.org/wiki/X' }, { title: 'y', url: 'http://a.b' }]).length, 1);
});
test('a Not found card is not a sourced answer and adds no fact', () => {
  const c = cardOf({ sources: 1, ageDays: 3, notFound: true });
  assert.equal(c.typeLine, 'Not found'); assert.equal(c.adds, ''); assert.equal(c.fetched, false); assert.equal(c.power, null);
  const real = cardOf({ sources: 1, ageDays: 3 });
  assert.equal(real.typeLine, 'Answer \u2014 from a source'); assert.equal(real.adds, '', 'a sourced answer that filed nothing has no Adds to Verse line (2026-11-06: the generic line said nothing true)');
  assert.equal(cardOf({ sources: 1, ageDays: 3, filed: 'The term treasury, in 2 senses from Wikipedia.' }).adds, 'The term treasury, in 2 senses from Wikipedia.');
});
test('fuzzy neighbours are a guess, offered as a question', () => {
  const near = [{ title: 'Happy Harry\'s', text: 'Happy Harry\'s was an American drugstore chain founded in 1962.' }];
  assert.equal(sourcesMatch('happy time harry', near), false);
  assert.equal(guessOf(near), 'Happy Harry\'s');
  const nf = notFound('happy time harry', guessOf(near));
  assert.equal(nf.did, 'Did you mean Happy Harry\'s?'); assert.match(nf.line, /could not find/);
  assert.deepEqual(askWords('what is happy time harry?'), ['happy', 'time', 'harry']);
});
// the real answer: a redirect into a section of a list page. Stubbed in MediaWiki's own reply shapes (no network in the sandbox).
const LIST = 'Intro text.\n\n== Frylock ==\nFrylock is the leader.\n\n== Happy Time Harry ==\nHappy Time Harry is a bitter, nihilistic action-figure doll voiced by David Cross. He debuts in season 1, "Dumber Dolls", when Frylock buys him for Meatwad as a cheap substitute for Jiggle Billy.\n\n== Ignignokt ==\nIgnignokt is a Mooninite.';
test('a redirect into a list page section is read, and only that section', () => {
  const hit = listRedirect({ query: { redirects: [{ from: 'Happy Time Harry', to: 'List of Aqua Teen Hunger Force characters', tofragment: 'Happy Time Harry' }] } });
  assert.deepEqual(hit, { page: 'List of Aqua Teen Hunger Force characters', section: 'Happy Time Harry' });
  const t = sectionText(LIST, hit.section, 'happy time harry');
  assert.match(t, /^Happy Time Harry is a bitter/); assert.match(t, /David Cross/); assert.match(t, /Dumber Dolls/);
  assert.ok(!/Ignignokt|Frylock is the leader/.test(t), 'the next section does not leak in');
  assert.equal(sourcesMatch('happy time harry', [{ title: 'List of Aqua Teen Hunger Force characters § Happy Time Harry', text: t }]), true);
});
test('the full-text search finds a section when there is no redirect', () => {
  const hits = [{ title: 'Happy Harry\'s', snippet: 'a drugstore' }, { title: 'List of Aqua Teen Hunger Force characters', sectiontitle: 'Happy Time Harry', snippet: '<span class="searchmatch">Happy</span> <span class="searchmatch">Time</span> <span class="searchmatch">Harry</span> is a doll' }];
  assert.deepEqual(sectionHit(hits, 'happy time harry'), { page: 'List of Aqua Teen Hunger Force characters', section: 'Happy Time Harry' });
  assert.equal(sectionHit([hits[0]], 'happy time harry'), null);
});
// the general case: three other names that live inside a list page (stubbed shapes; the titles are examples, the sandbox has no network to confirm them live)
const CASES = [
  ['sideshow raheem', 'List of recurring The Simpsons characters', 'Sideshow Raheem', 'Sideshow Raheem is a carnival performer who appears now and then in Springfield.'],
  ['wonderwall', 'Definitely Maybe (album) tracks', 'Wonderwall', 'Wonderwall is the fourth track on the album.'],
  ['orangutan opening', 'List of chess openings', 'Orangutan Opening', 'The Orangutan Opening begins with 1.b4.'],
];
for (const [ask, page, section, para] of CASES) test('any "' + ask + '" that redirects into a section of a list page is read the same way', () => {
  const hit = listRedirect({ query: { redirects: [{ from: ask, to: page, tofragment: section }] } });
  assert.equal(hit.page, page);
  const t = sectionText('Lead.\n\n== Other ==\nUnrelated words.\n\n=== ' + section + ' ===\n' + para + '\n\n== Next ==\nMore.', section, ask);
  assert.equal(t, para);
});
test('a card\'s code line ends at a word, with the real link, and round-trips', () => {
  assert.equal(cutAtWord('founded by entrepreneur Harry Levin in 1962', 30), 'founded by entrepreneur Harry');
  const d = { t: 'Happy Time Harry', k: 'Answer — from a source', b: BODY, src: [{ title: 'Happy Harry\'s', url: '' }, { title: 'List of Aqua Teen Hunger Force characters', url: 'https://en.wikipedia.org/wiki/List_of_Aqua_Teen_Hunger_Force_characters#Happy_Time_Harry' }] };
  const code = codeOf(d), back = parse(code);
  assert.ok(back.b.length <= 200 && BODY.startsWith(back.b) && /\s/.test(BODY[back.b.length]), 'the code line body ends where a word ends: ' + back.b.slice(-12));
  assert.deepEqual(back.src, [{ t: 'List of Aqua Teen Hunger Force characters', u: 'https://en.wikipedia.org/wiki/List_of_Aqua_Teen_Hunger_Force_characters#Happy_Time_Harry' }]);
  const full = parse(shareText(d)); assert.equal(full.b, BODY);
});
test('the word "time" in a title does not pick a clock', () => {
  assert.deepEqual(motifsFor(['happy', 'time', 'harry']), []);
  assert.equal(sealPlan('happy time harry', { nouns: [] }).motif || '', '');
  assert.deepEqual(motifsFor(['clock']), ['clock']);
});

test('a Did you mean guess is only offered when the ask is a short name and the title is close', () => {
  const near = [{ title: "Happy Harry's", text: "Happy Harry's was an American drugstore chain founded in 1962." }];
  const youtube = [{ title: 'YouTube', text: 'YouTube is a video sharing site.' }];
  const charge = 'antigravity is out say yes if you want to be in charge';
  assert.equal(isNameAsk('happy time harry'), true);
  assert.equal(closeGuess('happy time harry', "Happy Harry's"), true);
  assert.equal(suggestedGuess('happy time harry', near), "Happy Harry's");
  assert.equal(isNameAsk(charge), false);
  assert.equal(closeGuess(charge, 'YouTube'), false);
  assert.equal(suggestedGuess(charge, youtube), '');
  const nf = notFound(charge, suggestedGuess(charge, youtube));
  assert.equal(nf.did, '');
  assert.equal(closeGuess('happy time harry', 'YouTube'), false);
});

// owner audit 2026-11-19: "how do I change a flat tire" was badged "from 2 sources" and Sourced while its own last line said the sources do not hold it
const FLAT = "To change a flat tire, follow these steps: Find a safe, flat location away from traffic and engage your parking brake. Retrieve your spare tire, jack, and lug wrench. Loosen the lug nuts. The sources provided do not contain instructions for changing a flat tire; they cover tire-pressure monitoring systems [1], tire maintenance and wear [2], and airless tires.";
test('an answer that says its sources do not hold it is not sourced', async () => {
  const { disclaimsSources, UNSOURCED_LINE } = await import('../void-live-deploy/lib/no-answer.js');
  assert.equal(disclaimsSources(FLAT), true);
  for (const t of ['The sources do not cover that.', 'This is not contained within the provided sources.', 'These articles do not mention a recipe.', 'No relevant sources contain this.']) assert.equal(disclaimsSources(t), true, t);
  for (const t of ['The Eiffel Tower is 330 metres tall [1] and opened in 1889 [2].', 'Steps: loosen the lug nuts, then jack the car up.', '']) assert.equal(disclaimsSources(t), false, t);
  assert.match(UNSOURCED_LINE, /No source covers this/);
  const withSources = cardOf({ kind: 'Answer', sources: 2 }), without = cardOf({ kind: 'Answer', sources: null });
  assert.match(withSources.typeLine, /from 2 sources/); assert.doesNotMatch(without.typeLine, /source/); assert.equal(without.fetched, false);
});

// visitor audit 2026-12-03: "why do cats purr" showed the model's aside, labelled from a source, and correct answers ended with a machine guess line
const CATS = 'The provided sources do not state the reason why cats purr; they only define the sound as a tonal fluttering made by some felids [1]. From my own knowledge, cats purr for various reasons, including when they are content, stressed, or even to facilitate healing through physical vibrations.';
test('source narration is cut down to the answer, and it is not labelled from a source', () => {
  const said = visitorAnswer(CATS);
  assert.equal(said.own, true);
  assert.match(said.text, /^Cats purr for various reasons/);
  assert.match(said.text, /content/);
  assert.match(said.text, /healing/);
  assert.doesNotMatch(said.text, /provided sources|the sources|from my own knowledge/i);
  const again = visitorAnswer(said.text);
  assert.equal(again.own, false);
  assert.equal(again.text, said.text);
  const sky = 'The provided sources discuss Rayleigh scattering. The sky looks blue because air scatters short blue light.';
  const skySaid = visitorAnswer(sky);
  assert.equal(skySaid.own, true);
  assert.match(skySaid.text, /^The sky looks blue because air scatters/);
  assert.doesNotMatch(skySaid.text, /provided sources|the sources|from my own knowledge/i);
  const real = 'The Eiffel Tower is 330 metres tall [1] and opened in 1889 [2].';
  assert.deepEqual(visitorAnswer(real), { text: real, own: false });
  assert.equal(visitorAnswer('From my own knowledge of history, Rome fell in 476.').own, false);
  assert.equal(visitorAnswer('The provided sources do not state why.').text, '');
  assert.equal(disclaimsSources(CATS), true);
  assert.equal(disclaimsSources('The provided sources do not state the reason why cats purr.'), true);
  assert.equal(disclaimsSources(real), false);
  const card = cardOf({ kind: 'Answer', sources: said.own ? null : 1 });
  assert.match(card.typeLine, /from Verse$/);
  assert.doesNotMatch(card.typeLine, /from a source/i);
});
test('the visitor card does not quote the ask back as a guess', () => {
  const page = readFileSync(new URL('../void.html', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /nothing I read names/);
  assert.match(page, /visitorAnswer/);
});
test('a cached answer that narrates its sources is cleaned when it is served', async () => {
  const { onRequestPost } = await import('../void-live-deploy/functions/api/answer.js');
  const row = { answer: CATS, sources: JSON.stringify([{ title: 'Purr', url: 'https://en.wikipedia.org/wiki/Purr' }]), at: new Date().toISOString() };
  const DB = { batch: async () => [], prepare: (sql) => ({ bind: () => ({ first: async () => (/FROM void_answers/.test(sql) ? row : null), all: async () => ({ results: [] }), run: async () => ({}) }), first: async () => null, all: async () => ({ results: [] }), run: async () => ({}) }) };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('{}', { status: 404 });
  try {
    const out = await (await onRequestPost({
      request: new Request('https://a-to-mind.com/api/answer', { method: 'POST', body: JSON.stringify({ ask: 'why do cats purr' }) }),
      env: { AI: { run: async () => ({ response: 'unused' }) }, DB }, waitUntil: () => {},
    })).json();
    assert.equal(out.source, 'cache:d1');
    assert.match(out.answer, /^Cats purr for various reasons/);
    assert.doesNotMatch(out.answer, /provided sources|the sources|from my own knowledge/i);
    assert.deepEqual(out.sources, []);
    assert.equal(row.answer, CATS, 'the stored row is left as it is');
  } finally { globalThis.fetch = realFetch; }
});

// Asks about testing Verse itself (void-live-deploy/lib/meta-ask.js): live on 2026-11-25 "Try a reasoning test" got a Wikipedia lecture,
// "Test its memory next" denied the memory its own card had just used, and "Create a benchmark prompt set" was cited to a Wikipedia page.
// Run: node --test tools/meta-ask.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { metaAnswer, isReasoningTest, isMemoryAsk, isMakeAsk, isAccountAsk, isFixPriceAsk, isReminderSetupAsk, fixPriceHtml, ACCOUNT_ANSWER, FIX_OFFERS, MEMORY_ANSWER, REASONING_ANSWER } from '../void-live-deploy/lib/meta-ask.js';
import { isSelfAsk } from '../void-live-deploy/lib/self-context.js';

test('a request for a reasoning test gets a puzzle, with no source', () => {
  for (const a of ['Try a reasoning test', 'give me a logic puzzle', 'ok, try me with a reasoning question', 'test your reasoning']) assert.equal(isReasoningTest(a), true, a);
  for (const a of ['reasoning test results in children', 'what is a logic gate', 'how do I study for the LSAT logic games section quickly and well']) assert.equal(isReasoningTest(a), false, a);
  const m = metaAnswer('Try a reasoning test');
  assert.deepEqual(m.sources, []); assert.equal(m.answer, REASONING_ANSWER); assert.match(m.answer, /\?/);
});

test('a question about memory gets what is really kept, and never a flat denial', () => {
  for (const a of ['Test its memory next', 'Earlier you said you had no memory. Why did your card mention my earlier question?', 'do you remember me', 'do you have a memory', 'how does your memory work']) assert.equal(isMemoryAsk(a), true, a);
  for (const a of ['how much memory does an iphone have', 'What exact string did I ask you to remember?', 'memory foam mattress']) assert.equal(isMemoryAsk(a), false, a);
  const m = metaAnswer('Test its memory next');
  assert.equal(m.answer, MEMORY_ANSWER); assert.equal(m.self, true); assert.deepEqual(m.sources, []);
  assert.match(m.answer, /on this device/); assert.match(m.answer, /Forget/); assert.match(m.answer, /not cached/);
  assert.doesNotMatch(m.answer, /I (do not|don't) have (a |any )?memory/);
  assert.equal(metaAnswer('who wrote the odyssey'), null);
});

test('a request to make something is written, not looked up; a request for facts is still searched', () => {
  for (const a of ['Create a benchmark prompt set', 'write a python function to reverse a string', 'make a list', 'brainstorm names for a cat']) assert.equal(isMakeAsk(a), true, a);
  for (const a of ['write a poem about the sea', 'write a summary of the French Revolution', 'who wrote the odyssey', 'what is the capital of France']) assert.equal(isMakeAsk(a), false, a);
});

test('the server answers these before any search, skips the search for a make ask, and re-writes a cached one that carried sources', () => {
  const src = readFileSync(new URL('../void-live-deploy/functions/api/answer.js', import.meta.url), 'utf8');
  assert.match(src, /\{ const m = metaAnswer\(ask\); if \(m\) \{ edge\.mark = BYPASS; return Response\.json\(\{ \.\.\.m, at: new Date\(\)\.toISOString\(\) \}\); \} \}/);
  assert.ok(src.indexOf('metaAnswer(ask)') < src.indexOf('askShape(ask)'), 'before the shape, so a test request is never filed as a build job');
  assert.match(src, /let src = self \|\| isPaste\(ask\) \|\| note \|\| isMakeAsk\(ask\) \|\| aboutMe \? \[\]/);
  assert.match(src, /!\(isMakeAsk\(ask\) && hit\.sources !== '\[\]'\)/);
});

test('"describe your architecture" is a question about Verse itself, answered from its own facts', () => {
  assert.equal(isSelfAsk('Describe your architecture. Which parts of your answer are certain knowledge and which parts are guesses?'), true);
  assert.equal(isSelfAsk('what is computer architecture'), false);
});

test('a pasted card code is read field by field, never taken for a passage (live, 2026-11-25)', async () => {
  const { cardCodeAnswer } = await import('../void-live-deploy/lib/meta-ask.js');
  const code = 'VERSE-CARD:' + Buffer.from(JSON.stringify({ v: 1, t: 'who wrote the odyssey', k: 'answer', b: 'Homer wrote the Odyssey.', src: [{ t: 'Odyssey', u: 'https://en.wikipedia.org/wiki/Odyssey' }] })).toString('base64url');
  const a = cardCodeAnswer('Decode this VERSE-CARD and explain every field: ' + code);
  assert.match(a, /base64url-encoded JSON/); assert.match(a, /- t, the title: the ask the card answered: "who wrote the odyssey"/);
  assert.match(a, /- b, the body: the start of the answer: "Homer wrote the Odyssey\."/); assert.match(a, /- src, the sources[^\n]*"Odyssey" \(https:\/\/en\.wikipedia\.org\/wiki\/Odyssey\)/);
  assert.match(cardCodeAnswer('VERSE-CARD:abcdefghij'), /did not decode/);
  assert.equal(cardCodeAnswer('who wrote the odyssey'), null);
  assert.equal(metaAnswer('explain: ' + code).route, 'meta');
});

// live, 2026-12-11: "Do I need an account?" was answered "No, there is nothing to sign up for", and "How much to fix my broken Zapier automation?"
// was answered "I'll fix it as it is. Paste the error": Verse abolishing its own customer, then giving its labour away.
test('"Do I need an account?" says what an account keeps, and never brags that there is nothing to sign up for', () => {
  for (const a of ['Do I need an account?', 'do i need to sign up', 'do I have to log in', 'Can I use this without an account', 'is an account required', 'Do I need an account to use Verse?']) {
    assert.equal(isAccountAsk(a), true, a);
    const m = metaAnswer(a);
    assert.equal(m.answer, ACCOUNT_ANSWER, a);
    assert.deepEqual(m.sources, []);
  }
  for (const a of ['do I need an account for gmail', 'should i make an account on github', 'what is an account manager', 'bank account number format']) assert.equal(isAccountAsk(a), false, a);
  assert.match(ACCOUNT_ANSWER, /^Free to try\./);
  for (const k of ['saved work', 'character memory', 'order status', 'balances', 'paid plans']) assert.ok(ACCOUNT_ANSWER.includes(k), k);
  assert.doesNotMatch(ACCOUNT_ANSWER, /nothing to sign up|no sign-?up|no account|whatever anyone asks/i);
});

test('"How much to fix my broken Zapier automation?" quotes the real prices with a link to start, never free labour', () => {
  for (const a of ['How much to fix my broken Zapier automation?', 'what do you charge to set up an n8n workflow', 'how much does it cost to fix my Make scenario', 'price to build an automation']) {
    assert.equal(isFixPriceAsk(a), true, a);
    const m = metaAnswer(a);
    assert.match(m.answer, /\$25/); assert.match(m.answer, /Automation Cleanup/); assert.match(m.answer, /\$100/); assert.match(m.answer, /\$300/); assert.match(m.answer, /\$49\/month/);
    assert.match(m.answer, /https:\/\/a-to-mind\.com\/fix\/one-time\//);
    assert.doesNotMatch(m.answer, /as it is|paste (?:the|what)|free|for nothing|zapier support|freelanc/i);
  }
  for (const a of ['how much does zapier cost', 'price of gold', 'how much to build a house', 'fix my broken zapier automation']) assert.equal(isFixPriceAsk(a), false, a);
  assert.equal(metaAnswer('fix my broken zapier automation'), null, 'a fix with no price word is still the fix flow');
  const html = fixPriceHtml((x) => String(x));
  for (const o of FIX_OFFERS) { assert.ok(html.includes(o.name) && html.includes(o.price) && html.includes(o.url), o.name); }
});

test('the page prices a fix ask before it offers a free walk-through, and the three page copies stay identical', () => {
  const page = readFileSync(new URL('../void.html', import.meta.url), 'utf8');
  assert.ok(page.indexOf('fx.isFixPriceAsk(full)') > 0 && page.indexOf('fx.isFixPriceAsk(full)') < page.indexOf('if (!fx.isFixAsk(full)) return false;'));
  assert.doesNotMatch(page, /[Nn]othing to sign up for/);
  for (const p of ['../void-live-deploy/void.html', '../void-live-deploy/index.html']) assert.equal(readFileSync(new URL(p, import.meta.url), 'utf8'), page, p);
  for (const f of ['llms.txt', 'agents.txt', 'self.json']) assert.doesNotMatch(readFileSync(new URL('../void-live-deploy/' + f, import.meta.url), 'utf8'), /nothing to sign up/i, f);
});

// live, 2026-12-11: "can you set up booking reminders" got "nothing on the web": a salon owner ready to pay, answered with nothing.
test('"can you set up booking reminders" is a buyer: $100 First Automation Setup with the way to buy, never homework', () => {
  for (const a of ['can you set up booking reminders', 'set up appointment reminders', 'automate booking reminders', 'can you automate appointment reminders for my salon', 'I need booking reminders sent to my clients, can you build that']) {
    assert.equal(isReminderSetupAsk(a), true, a);
    const m = metaAnswer(a);
    assert.match(m.answer, /\$100/, a); assert.match(m.answer, /First Automation Setup/, a);
    assert.match(m.answer, /https:\/\/a-to-mind\.com\/first-automation-setup\//, a); assert.match(m.answer, /https:\/\/a-to-mind\.com\/store\//, a);
    assert.doesNotMatch(m.answer, /digital calendar|use a |free|yourself/i, a);
  }
  for (const a of ['how do I set up appointment reminders in google calendar', 'set a reminder for my appointment', 'how to set up booking reminders with calendly', 'what is a reminder', 'remind me about my booking tomorrow']) assert.equal(isReminderSetupAsk(a), false, a);
});

test('the page answers a booking-reminder request with the offer and its buy link, before the free fix walk-through, in all three copies', () => {
  const page = readFileSync(new URL('../void.html', import.meta.url), 'utf8');
  assert.ok(page.indexOf('fx.isReminderSetupAsk(full)') > 0 && page.indexOf('fx.isReminderSetupAsk(full)') < page.indexOf('if (!fx.isFixAsk(full)) return false;'));
  for (const p of ['../void-live-deploy/void.html', '../void-live-deploy/index.html']) assert.equal(readFileSync(new URL(p, import.meta.url), 'utf8'), page, p);
});

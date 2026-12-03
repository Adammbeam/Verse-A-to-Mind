// open-tool: a tool page asked for by its name opens as a card linking to that page; a one-word name is left to topics and other skills.
import test from 'node:test';
import assert from 'node:assert/strict';
import skill, { toolAsk } from '../void-live-deploy/skills/open-tool.js';

test('a tool name of two words, an alias, or open + any tool name', () => {
  assert.deepEqual(toolAsk('word counter'), { href: '/word-count/', label: 'Word counter' });
  assert.deepEqual(toolAsk('Base converter?'), { href: '/base64/bases/', label: 'Base converter' });
  assert.equal(toolAsk('character counter').href, '/word-count/'); assert.equal(toolAsk('online timer').href, '/stopwatch/');
  assert.equal(toolAsk('open the piano').href, '/piano/'); assert.equal(toolAsk('go to the metronome').href, '/metronome/'); assert.equal(toolAsk('open my calendar').href, '/calendar/');
  assert.deepEqual(toolAsk('kanban board tool'), { href: '/kanban/', label: 'Kanban board' });
  assert.equal(toolAsk('kanban tool').href, '/kanban/');
});
test('the names people type for a tool page Verse has (these fell to an article)', () => {
  for (const [a, href] of [['time zone converter', '/time/'], ['Timezone converter', '/time/'], ['online stopwatch', '/stopwatch/'], ['character count', '/word-count/'],
    ['random number generator', '/random/'], ['binary to decimal', '/base64/bases/'], ['decimal to hex', '/base64/bases/'], ['hex to rgb', '/color/'], ['open the time zone converter', '/time/'],
    ['qr code generator', '/qr/'], ['wifi qr code', '/qr/'], ['vcard qr code', '/qr/'], ['contact qr code', '/qr/']]) assert.equal((toolAsk(a) || {}).href, href, a);
  for (const a of ['binary to decimal 1010', 'hex to rgb #ff0000', 'time zone converter for tokyo and paris']) assert.equal(toolAsk(a), null, 'an ask with a value stays with the skill that answers it: ' + a);
});
test('not a tool: one word alone, the stage keeps, other asks', () => {
  for (const s of ['gradient', 'piano', 'calculator', 'timer', 'open a bank account', 'show me the news', 'word counter for my essay hello world', 'open a calculator', 'wheel of names', 'open the team chat', '']) assert.equal(toolAsk(s), null, s);
});
test('the card links to the tool page', () => {
  const el = { innerHTML: '', dataset: {} };
  const out = skill.run('word counter', { esc: (s) => String(s), showPage: (fn) => { fn(el); return el; } });
  assert.equal(out, 'open-tool'); assert.equal(el.dataset.page, '/word-count/'); assert.match(el.innerHTML, /<a href="\/word-count\/">Open the Word counter page<\/a>/);
  const board = { innerHTML: '', dataset: {} };
  assert.equal(skill.run('kanban board tool', { esc: (s) => String(s), showPage: (fn) => { fn(board); return board; } }), 'open-tool');
  assert.equal(board.dataset.page, '/kanban/'); assert.match(board.innerHTML, /<a href="\/kanban\/">Open the Kanban board page<\/a>/);
});
test('the currency converter opens the markets page that converts at the live rate; a pair with an amount stays with its skill', () => {
  for (const a of ['currency converter', 'Currency converter?', 'exchange rates', 'open the currency converter', 'currency exchange']) assert.equal((toolAsk(a) || {}).href, '/markets/currency-converter/', a);
  for (const a of ['currency converter 100 usd to eur', 'exchange rate usd to eur']) assert.equal(toolAsk(a), null, a);
});

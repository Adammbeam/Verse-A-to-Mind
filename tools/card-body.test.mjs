// A card never shows an empty answer box, a plan's section titles stay headings, and a wedding plan is not drawn as a market chart.
// Run: node --test tools/card-body.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { replyText, visibleText, answerCardBody, fallbackFor } from '../void-live-deploy/lib/card-body.js';
import { mdBlock } from '../void-live-deploy/lib/md.js';
import { motifsFor, subjectOf } from '../void-live-deploy/lib/card-subject.js';
import { artInner } from '../void-live-deploy/lib/card-art.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const WEDDING = [
  '1. Budget Allocation',
  '   - Set one total you can spend',
  '   - Give venue, food and clothes each a share',
  '2. Guest List Management',
  '   - Write every name before you book',
  '   - Note who has replied',
  '3. Timeline',
  '   - Twelve months out, book the place',
  '   - Six months out, send the invitations',
].join('\n');

test('a thinking turn with an empty content field still has an answer, and a blank box does not', () => {
  assert.equal(replyText({ choices: [{ message: { content: '', reasoning_content: 'I am a blank stage.' } }] }), 'I am a blank stage.');
  assert.equal(replyText({ choices: [{ message: { content: '<think>hidden</think>' } }] }), 'hidden');
  assert.equal(replyText({ response: '<think>hidden</think> Paris is the capital.' }), 'Paris is the capital.');
  const blank = answerCardBody('**', 'What I think of myself', esc, (t) => mdBlock(t, esc));
  assert.ok(visibleText(blank).length > 20, visibleText(blank));
  assert.match(visibleText(blank), /blank stage/);
  assert.equal(visibleText(answerCardBody('', 'how tall is the door', esc, () => '<p></p>')), fallbackFor('how tall is the door'));
  assert.equal(visibleText('<p></p><hr>'), '');
});

test('a wedding plan numbers the steps, not the section headings, and keeps the sub-items nested', () => {
  const html = mdBlock(WEDDING, esc);
  for (const title of ['Budget Allocation', 'Guest List Management', 'Timeline']) {
    assert.match(html, new RegExp('<h4>' + title + '</h4>'));
    assert.doesNotMatch(html, new RegExp('<li>' + title + '</li>'));
  }
  assert.match(html, /<ul><li>Set one total you can spend<\/li><li>Give venue, food and clothes each a share<\/li><\/ul>/);
  assert.match(html, /<ul><li>Write every name before you book<\/li>/);
  const nested = mdBlock('1. Set one total you can spend\n   - Venue\n   - Food\n2. Write every name before you book', esc);
  assert.match(nested, /<ol><li>Set one total you can spend<ul><li>Venue<\/li><li>Food<\/li><\/ul><\/li><li>Write every name before you book<\/li><\/ol>/);
});

test('a wedding plan is not drawn as a green bar chart just because it says budget', () => {
  const ask = 'Help me plan a wedding with a guest list, budget, and timeline';
  const answer = 'Budget Allocation sets one total. Guest List Management writes every name. Timeline books the place a year before the wedding.';
  const nouns = subjectOf(ask, answer).nouns;
  assert.ok(!motifsFor(nouns).includes('chart'), motifsFor(nouns).join(','));
  assert.deepEqual(motifsFor(['wedding']), ['heart']);
  assert.deepEqual(motifsFor(['budget']), []);
  assert.deepEqual(motifsFor(['stock']), ['chart']);
  const drawn = artInner({ key: ask, kind: 'Answer', nouns, hue: 142 });
  assert.ok(!drawn.includes('M14 90V62H28V90'), 'the chart bars');
});

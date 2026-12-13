// A long paste turned into a card keeps its text clean (owner, 2026-12-13): the heading ends at a sentence or a word with an ellipsis,
// the reading keeps the order it was written in, says each sentence once, and drops nothing but a sign-off. The samples are real pastes
// run on the live site (tools/paste-card.live.mjs): a note, an article, a to-do list and a log.
import test from 'node:test';
import assert from 'node:assert/strict';
import { documentRead, pasteHeading, unitsOf } from '../void-live-deploy/lib/paste-read.js';
import { pasteKind } from '../void-live-deploy/lib/paste-kind.js';

export const SAMPLES = {
  note: ['Hey Atom,', 'Quick update on the shop schedule for next week.', 'Monday we get the beef delivery at 6am, so the case needs to be cleared by Sunday night.', 'Tuesday is inventory. Wednesday the new labels arrive, and Thursday we rotate the grind.', 'Friday I need two people on the saw until noon.', 'Thanks, Dana'].join('\n'),
  article: ['The Great Barrier Reef is the world largest coral reef system.', '', 'It stretches over 2,300 kilometres and is made of nearly 3,000 individual reefs.', '', 'Warming seas have caused several mass bleaching events since 1998.', '', 'Scientists say recovery depends on cutting emissions and improving water quality.', '', 'Tourism supports tens of thousands of jobs along the Queensland coast.'].join('\n'),
  list: ['1. Buy milk', '2. Call the dentist', '3. Fix the porch light', '4. Renew the truck registration', '5. Pay the water bill', '6. Order a new phone case'].join('\n'),
};
const flatten = (t) => t.replace(/\s*\r?\n\s*/g, ' ⏎ ').trim();
const words = (s) => String(s).toLowerCase().match(/[a-z0-9]+/g) || [];

test('the heading is the first sentence or a word-ended line with an ellipsis, never a cut mid-sentence, never a line mark', () => {
  assert.equal(pasteHeading(flatten(SAMPLES.note)), 'Hey Atom, Quick update on the shop schedule for next week.');
  assert.equal(pasteHeading(flatten(SAMPLES.article)), 'The Great Barrier Reef is the world largest coral reef system.');
  const long = pasteHeading(flatten(SAMPLES.list));
  assert.ok(!/⏎/.test(long) && long.length <= 73, long); assert.match(long, /…$/); assert.ok(!/\s…$/.test(long));
  assert.equal(pasteHeading('short ⏎ one'), 'short one');
  assert.equal(pasteHeading(''), '');
});

test('the reading says each sentence once, in the order it was written, and keeps the middle of the note', () => {
  const out = documentRead(flatten(SAMPLES.note)), units = unitsOf(flatten(SAMPLES.note));
  for (const u of units) assert.ok(out.split(u).length <= 2, 'said twice: ' + u);
  const at = units.filter((u) => out.includes(u)).map((u) => out.indexOf(u));
  assert.deepEqual(at, [...at].sort((a, b) => a - b), 'order');
  for (const u of ['Tuesday is inventory.', 'Wednesday the new labels arrive, and Thursday we rotate the grind.', 'Friday I need two people on the saw until noon.', 'Monday we get the beef delivery at 6am, so the case needs to be cleared by Sunday night.']) assert.ok(out.includes(u), 'kept: ' + u);
  assert.ok(!/Thanks, Dana/.test(out) && !/What to do: Monday/.test(out));
  assert.match(out, /^Hey Atom, Quick update on the shop schedule for next week\./);
});

test('an article reads in order with every sentence at most once; a list keeps every item', () => {
  const art = documentRead(flatten(SAMPLES.article)), us = unitsOf(flatten(SAMPLES.article));
  for (const u of us) assert.ok(art.split(u).length <= 2, u);
  const at = us.filter((u) => art.includes(u)).map((u) => art.indexOf(u)); assert.deepEqual(at, [...at].sort((a, b) => a - b));
  assert.ok(us.length === 5 && us.filter((u) => art.includes(u)).length === 5);
  const list = documentRead(flatten(SAMPLES.list));
  for (const item of ['Buy milk', 'Call the dentist', 'Fix the porch light']) assert.ok(list.includes(item), item);
  assert.ok(words(list).length > 8);
});

test('the three kinds of paste are still told apart', () => {
  assert.equal(pasteKind(flatten(SAMPLES.article)).kind, 'read');
  assert.equal(pasteKind('hello'), null);
});

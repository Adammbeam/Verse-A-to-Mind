// The weekly recap is rule-based and stays under 280 characters. It does not post anywhere.
// Run: node --test tools/whats-new.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { recap, summaryOf, plain, MAX_LINES } from '../void-live-deploy/lib/layer/whats-new.js';

const now = Date.parse('2026-12-09T00:00:00Z');
const entries = [
  { at: '2026-12-08T12:00:00Z', what: 'Keep the screen awake while a game is open; the choice is remembered.' },
  { at: '2026-12-02T12:00:00Z', what: 'Add a services intake before checkout. abcdef1234567 is the commit.' },
  { at: '2026-11-01T12:00:00Z', what: 'This landed last month and must not appear.' },
];

test('a week keeps recent lines, drops the old one, and the summary fits a post', () => {
  const out = recap(entries, { now, days: 7 });
  assert.equal(out.days, 7);
  assert.equal(out.lines.length, 2);
  assert.match(out.lines[0], /screen awake/);
  assert.doesNotMatch(out.lines.join(' '), /abcdef1234567/);
  assert.ok(out.summary.length <= 280, out.summary.length);
  assert.match(out.summary, /^What's new on Verse: /);
  const long = summaryOf(Array.from({ length: 8 }, (_, i) => 'A landed change number ' + i + ' with enough words to push the summary past the limit of a short post'));
  assert.ok(long.length <= 280);
  assert.equal(plain(''), '');
  assert.equal(recap([], { now, days: 7 }).summary, "What's new on Verse: a quiet week.");
  assert.equal(recap(entries, { now, days: 0 }).days, 1);
});

test('a busy week keeps each landed line up to the page cap', () => {
  const many = Array.from({ length: MAX_LINES + 2 }, (_, i) => ({ at: '2026-12-09T12:' + String(i).padStart(2, '0') + ':00Z', what: 'Landed change ' + i }));
  const out = recap(many, { now, days: 7 });
  assert.equal(out.lines.length, MAX_LINES);
  const ledger = JSON.parse(readFileSync(new URL('../void-live-deploy/void.growth.json', import.meta.url), 'utf8'));
  const week = recap(ledger, { now: Date.parse('2026-12-10T12:00:00Z'), days: 7 });
  assert.ok(week.lines.some((l) => /Start button/.test(l)));
  assert.ok(week.lines.some((l) => /switched off/.test(l)));
  assert.ok(week.lines.some((l) => /automations clock/.test(l)));
  assert.notEqual(week.summary, "What's new on Verse: a quiet week.");
});

test('the page offers the summary and does not post it', () => {
  const page = readFileSync(new URL('../void-live-deploy/whats-new/index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../void-live-deploy/whats-new/app.js', import.meta.url), 'utf8');
  assert.match(page, /What's new/);
  assert.match(app, /\/api\/whats-new/);
  assert.doesNotMatch(page + app, /api\.x\.com|twitter\.com|create_posts/i);
});

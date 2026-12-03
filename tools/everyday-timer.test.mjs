// /api/answer answers "set a timer for 5 minutes" with the link that starts that timer on the page and the time it would end, in the
// request's zone (lib/everyday-answer.js timerOf), instead of a cached "I cannot set a timer"; alarms and timer changes stay with the page
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { everydayAnswer, timerOf, lengthWords } from '../void-live-deploy/lib/everyday-answer.js';
import { onRequestPost } from '../void-live-deploy/functions/api/answer.js';

const NOW = new Date('2026-12-02T18:20:00Z'); // 1:20 PM in New York

test('the timer asks it takes, read the way the page reads the length', () => {
  for (const [a, ms] of [['set a timer for 5 minutes', 300e3], ['timer 10 minutes', 600e3], ['set a timer for 5 minutes please', 300e3], ['5 minute timer', 300e3],
    ['start a 90 second timer', 90e3], ['timer for 1 hour 30 minutes', 5400e3], ['Hey Verse, set a 25 minute timer', 1500e3], ['countdown for 30 seconds', 30e3]]) assert.equal(timerOf(a), ms, a);
  for (const a of ['set an alarm for 7am', 'timer', 'what is a timer', 'pause the timer', 'add 5 minutes to the timer', 'timer for 3 days', 'remind me in 10 minutes', 'how many days until christmas']) assert.equal(timerOf(a), 0, a);
  assert.equal(lengthWords(90e3), '1 minute 30 seconds'); assert.equal(lengthWords(5400e3), '1 hour 30 minutes'); assert.equal(lengthWords(300e3), '5 minutes');
});

test('the answer is the link that starts it and the time it ends, in the request zone', () => {
  const a = everydayAnswer('set a timer for 5 minutes', { now: NOW, tz: 'America/New_York' });
  assert.equal(a.answer, 'Timer for 5 minutes: https://a-to-mind.com/?q=set%20a%20timer%20for%205%20minutes starts it counting down on the page. Started now, it ends at 1:25 PM (America/New_York).');
  assert.equal(a.skill, 'timer'); assert.equal(a.page, '/?q=set%20a%20timer%20for%205%20minutes'); assert.equal(a.ms, 300e3); assert.equal(a.tz, 'America/New_York');
  assert.match(everydayAnswer('set a timer for 23 hours', { now: NOW, tz: 'America/New_York' }).answer, /ends at 12:20 PM on Thursday, December 3, 2026 \(America\/New_York\)\.$/);
  assert.match(everydayAnswer('timer 10 minutes', { now: NOW, tz: 'Asia/Tokyo' }).answer, /ends at 3:30 AM \(Asia\/Tokyo\)\.$/);
});

test('/api/answer takes a timer ask before the cache and the model', async () => {
  const r = await (await onRequestPost({ request: new Request('https://a-to-mind.com/api/answer', { method: 'POST', body: JSON.stringify({ ask: 'set a timer for 5 minutes' }) }), env: {}, waitUntil: () => {} })).json();
  assert.equal(r.skill, 'timer'); assert.match(r.answer, /^Timer for 5 minutes: https:\/\/a-to-mind\.com\/\?q=set%20a%20timer%20for%205%20minutes /);
  assert.notEqual(r.cached, true);
});

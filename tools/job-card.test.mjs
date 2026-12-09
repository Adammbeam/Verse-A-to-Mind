// Tests for turning blank/not-helpful answers, misses, and failed site checks into A1 job cards from lib/learn.js (ask-19477).
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMissCard, buildSiteCheckCard, isBlankOrWeak, suggestFiles } from '../void-live-deploy/lib/job-card.js';
import { jobOf, score, siteCheckCards, siteCheckJob } from '../void-live-deploy/lib/learn.js';
import { wantsOf } from './visitor-pass.mjs';

test('job-card: blank and not-helpful answers build structured A1 cards with Goal, Files, and Acceptance', () => {
  assert.equal(isBlankOrWeak('blank'), true);
  assert.equal(isBlankOrWeak('not-helpful'), true);
  assert.equal(isBlankOrWeak('unreached'), true);
  assert.equal(isBlankOrWeak('none:wikipedia'), false);

  const blankCard = buildMissCard({
    ask: 'what is the late fee policy',
    count: 5,
    fallback: 'not-helpful',
    route: null,
  });
  assert.match(blankCard.title, /^A1: Fix blank or unhelpful answer/);
  assert.match(blankCard.body, /- Goal: /);
  assert.match(blankCard.body, /- Files: void-live-deploy\/functions\/api\/answer\.js/);
  assert.match(blankCard.body, /- Acceptance: /);
  assert.match(blankCard.body, /codestore\.mjs push/);

  const skillCard = buildMissCard({
    ask: 'play sudoku',
    count: 3,
    fallback: 'blank\n',
    route: { route: 'skill', skill: 'sudoku', score: 0.9 },
  });
  assert.match(skillCard.title, /^A1: Fix sudoku skill match/);
  assert.deepEqual(skillCard.files, ['void-live-deploy/skills/sudoku.js', 'tools/sudoku.test.mjs']);
});

test('lib/learn: blank fallback boosts score and attaches A1 cards on misses and siteCheckCards', () => {
  const now = Date.parse('2026-12-09T00:00:00Z');
  const base = { ask: 'custom calendar widget', count: 3, agent: 0, last: '2026-12-08T12:00:00Z', fallback: 'model', variants: [] };
  const blank = { ...base, fallback: 'blank' };
  assert.equal(score(blank, now), score(base, now) + 2);

  const job = jobOf({ ...blank, route: { route: 'simple', skill: '', score: 0.4 } });
  assert.ok(job.card);
  assert.match(job.card.title, /^A1:/);
  assert.match(job.card.body, /- Goal: /);
  assert.match(job.card.body, /- Files: /);
  assert.match(job.card.body, /- Acceptance: /);

  const siteJob = siteCheckJob({ ask: 'clock in tokyo', ok: false, why: ['nothing useful'], skill: 'clock' });
  assert.equal(siteJob.target, 'visit:clock-in-tokyo');
  assert.match(siteJob.card.title, /^A1: Fix failed site check for "clock in tokyo"/);
  assert.deepEqual(siteJob.card.files, ['void-live-deploy/skills/clock.js', 'tools/clock.test.mjs']);

  const batch = siteCheckCards([
    { ask: 'ok ask', ok: true, why: [] },
    { ask: 'clock in tokyo', ok: false, why: ['nothing useful'], skill: 'clock' },
    { ask: 'already open', ok: false, why: ['refused'], skill: '' },
  ], ['visit:already-open']);
  assert.equal(batch.length, 1);
  assert.equal(batch[0].target, 'visit:clock-in-tokyo');
});

test('visitor-pass wantsOf delegates to lib/learn siteCheckCards with deduplication and clean file mapping', () => {
  assert.deepEqual(suggestFiles({ ask: 'weather in lisbon', why: ['layout: page scrolls sideways'] }), ['void.html', 'tools/visitor-pass.mjs']);
  const siteCard = buildSiteCheckCard({ ask: 'weather in lisbon', why: ['layout: page scrolls sideways'] });
  assert.match(siteCard.title, /^A1: Fix failed site check/);

  const wants = wantsOf([
    { ask: 'good ask', ok: true, why: [] },
    { ask: 'weather in lisbon', ok: false, why: ['refused'], skill: 'weather' },
    { ask: 'weather in lisbon', ok: false, why: ['refused'], skill: 'weather' },
  ], ['visit:already-open']);
  assert.equal(wants.length, 1);
  assert.equal(wants[0].target, 'visit:weather-in-lisbon');
  assert.equal(wants[0].priority, 'visible');
  assert.ok(wants[0].card);
  assert.match(wants[0].card.body, /void-live-deploy\/skills\/weather\.js/);
  assert.match(wants[0].card.body, /- Acceptance: /);
});

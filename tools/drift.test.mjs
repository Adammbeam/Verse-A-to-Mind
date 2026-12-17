// tools/drift.mjs pure scoring: meaning match, drift, drift map, job lines.
// Run: node --test tools/drift.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { meaningMatch, scoreDrift, driftMap, jobLines } from './drift.mjs';

test('meaning match: identical ask scores 10', () => {
  assert.equal(meaningMatch('build me a budget tracker', 'build me a budget tracker'), 10);
});

test('meaning match: unrelated ask scores 0', () => {
  assert.equal(meaningMatch('build me a budget tracker', 'help me move house'), 0);
});

test('meaning match: keeps key nouns scores high', () => {
  assert.ok(meaningMatch('pay my electricity bill', 'electricity bill payment') >= 7);
  assert.ok(meaningMatch('pay my electricity bill', 'buy a guitar') < 5);
});

test('meaning match: empty strings score 0', () => {
  assert.equal(meaningMatch('', 'anything'), 0);
  assert.equal(meaningMatch('ask', ''), 0);
});

test('scoreDrift: perfect match is drift 0', () => {
  const s = scoreDrift('build a budget tracker', 'build a budget tracker', { skillAsk: 'budget', skillGuess: 'budget' });
  assert.equal(s.drift, 0);
  assert.equal(s.meaning, 10);
  assert.equal(s.skillMatch, true);
  assert.equal(s.textLeak, false);
  assert.equal(s.phoneReadable, true);
});

test('scoreDrift: wrong skill adds drift', () => {
  const good = scoreDrift('build a budget tracker', 'build a budget tracker', { skillAsk: 'budget', skillGuess: 'budget' });
  const bad = scoreDrift('build a budget tracker', 'build a budget tracker', { skillAsk: 'budget', skillGuess: 'chess' });
  assert.ok(bad.drift > good.drift);
});

test('scoreDrift: text leak adds drift', () => {
  const clean = scoreDrift('build a budget tracker', 'build a budget tracker', { skillAsk: 'budget', skillGuess: 'budget', textLeak: false });
  const leaky = scoreDrift('build a budget tracker', 'build a budget tracker', { skillAsk: 'budget', skillGuess: 'budget', textLeak: true });
  assert.ok(leaky.drift > clean.drift);
});

test('scoreDrift: clamps drift to 0..10', () => {
  const s = scoreDrift('x', 'completely unrelated different thing', { skillAsk: 'a', skillGuess: 'b', textLeak: true, phoneReadable: false });
  assert.ok(s.drift <= 10 && s.drift >= 0);
});

test('drift map: empty returns a message', () => {
  assert.equal(driftMap([]), 'No skills recorded yet.');
});

test('drift map: builds a heat grid', () => {
  const out = driftMap([
    { skillAsk: 'budget', skillGuess: 'budget', score: { drift: 0 } },
    { skillAsk: 'budget', skillGuess: 'chess', score: { drift: 6 } },
    { skillAsk: 'chess', skillGuess: 'chess', score: { drift: 0 } },
  ]);
  assert.ok(out.includes('budget'));
  assert.ok(out.includes('chess'));
  assert.ok(out.includes('|'));
});

test('jobLines: lists each ask with screenshots and guesses', () => {
  const out = jobLines([
    { ask: 'build a budget', guess1: 'make a budget', guess2: 'budget tracker', shots: ['s1.png', 's2.png', 's3.png'], score: { drift: 2, meaning: 8 } },
  ]);
  assert.ok(out.includes('build a budget'));
  assert.ok(out.includes('s1.png'));
  assert.ok(out.includes('drift 2/10'));
});

test('drift polarity: higher meaning = lower drift (green survived)', () => {
  const perfect = scoreDrift('build a budget tracker', 'build a budget tracker', { skillAsk: 'budget', skillGuess: 'budget' });
  assert.equal(perfect.meaning, 10);
  assert.equal(perfect.drift, 0, 'perfect meaning -> drift 0 (green/survived)');

  const none = scoreDrift('build a budget tracker', 'completely unrelated thing', { skillAsk: 'budget', skillGuess: 'chess' });
  assert.equal(none.meaning, 0);
  assert.ok(none.drift >= 8, 'zero meaning -> high drift (red/mutated): ' + none.drift);

  // monotonic: better meaning never yields higher drift
  const mid = scoreDrift('build a budget tracker', 'make a budget', { skillAsk: 'budget', skillGuess: 'budget' });
  assert.ok(mid.meaning > 0 && mid.meaning < 10);
  assert.ok(mid.drift > perfect.drift && mid.drift < none.drift, 'mid meaning -> mid drift: ' + mid.drift);
});

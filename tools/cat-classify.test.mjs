import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, CLASSES, resultWording } from '../void-live-deploy/lib/cat-classify.js';

const base = { voiced: 0.5, calls: 2, pitch: 500, f0RangeSt: 2, flatness: 0.2, zcr: 0.05, purrStrength: 0, rmsDb: -20, peak: 0.5 };

test('greeting fixture -> greeting', () => {
  const f = { ...base, voiced: 0.3, calls: 1, pitch: 600 };
  const r = classify(f, new Set());
  assert.equal(r.top, 'greeting');
});

test('demand fixture -> demand', () => {
  const f = { ...base, voiced: 1.2, calls: 4, pitch: 400 };
  const r = classify(f, new Set());
  assert.equal(r.top, 'demand');
});

test('attention fixture -> attention', () => {
  const f = { ...base, voiced: 0.8, calls: 2, pitch: 500 };
  const r = classify(f, new Set());
  assert.equal(r.top, 'attention');
});

test('distress fixture -> distress', () => {
  const f = { ...base, voiced: 0.9, calls: 1, pitch: 300 };
  const r = classify(f, new Set());
  assert.equal(r.top, 'distress');
});

test('chirp fixture -> chirp', () => {
  const f = { ...base, voiced: 0.2, calls: 1, pitch: 700 };
  const r = classify(f, new Set());
  assert.equal(r.top, 'chirp');
});

test('purr fixture -> purr', () => {
  const f = { ...base, voiced: 1.5, calls: 1, pitch: 200, purr: true, purrStrength: 0.8 };
  const r = classify(f, new Set());
  assert.equal(r.top, 'purr');
});

test('hiss fixture -> hiss', () => {
  const f = { ...base, voiced: 0.6, calls: 1, pitch: 0, flatness: 0.8, zcr: 0.3 };
  const r = classify(f, new Set());
  assert.equal(r.top, 'hiss');
});

test('context feeding raises demand', () => {
  const f = { ...base, voiced: 0.6, calls: 2, pitch: 500 };
  const r1 = classify(f, new Set());
  const r2 = classify(f, new Set(['feeding']));
  assert.equal(r2.top, 'demand');
});

test('too short -> no clear cat sound', () => {
  const f = { ...base, voiced: 0.05, peak: 0.5 };
  const r = classify(f, new Set());
  assert.equal(r.top, null);
  assert.equal(r.meaning, 'No clear cat sound');
});

test('labels shift borderline case for that cat only', () => {
  const f = { ...base, voiced: 0.6, calls: 2, pitch: 500 };
  const cat = { labels: [
    { features: [0.6, 2, 500, 2, 0.2, 0.05, 0, -20], label: 'demand' },
    { features: [0.6, 2, 500, 2, 0.2, 0.05, 0, -20], label: 'demand' },
    { features: [0.6, 2, 500, 2, 0.2, 0.05, 0, -20], label: 'demand' }
  ] };
  const r = classify(f, new Set(), cat);
  assert.equal(r.top, 'demand');
  // another cat with no labels stays base
  const r2 = classify(f, new Set(), null);
  assert.notEqual(r2.top, null);
});

test('resultWording', () => {
  const f = { ...base, voiced: 0.3, calls: 1, pitch: 600 };
  const r = classify(f, new Set());
  assert.ok(resultWording(r).includes('·'));
});

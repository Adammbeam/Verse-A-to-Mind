import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { classify, CLASSES, resultWording, isMeow, isHiss } from '../void-live-deploy/lib/cat-classify.js';

// features measured by cat-audio.js on real recordings (Wikimedia Commons; see cat-eval-set.json for source and licence)
const FX = JSON.parse(readFileSync(new URL('./cat-fixtures.json', import.meta.url), 'utf8'));
const by = (id) => FX.find((x) => x.id === id).f;

test('real purr, hiss and food-meow recordings get their meaning', () => {
  assert.equal(classify(by('purr-3')).top, 'purr');
  assert.equal(classify(by('hiss-14')).top, 'hiss');
  assert.equal(classify(by('demand-21')).top, 'demand');
});

test('real speech, music, TV and household noise never become a cat result', () => {
  for (const x of FX.filter((v) => ['speech', 'music', 'tv', 'household'].includes(v.label))) {
    const r = classify(x.f);
    assert.equal(r.top, null, x.id);
    assert.equal(resultWording(r), 'No clear cat sound');
  }
});

test('a long drawn-out single meow reads as alone/unsettled, a short repeated one as food', () => {
  const long = { ...by('demand-21'), calls: 1, maxCallS: 1.6, voiced: 1.6, gapS: 0, rmsCv: 0.45 };
  const rep = { ...by('demand-21'), calls: 3, maxCallS: 0.35, voiced: 1.0, gapS: 0.4, rmsCv: 0.6 };
  assert.equal(classify(long).top, 'distress');
  assert.equal(classify(rep).top, 'demand');
});

test('context chips and per-cat labels move the food call, only for that cat', () => {
  const f = { ...by('demand-21'), calls: 1, maxCallS: 0.8, voiced: 0.8, gapS: 0, rmsCv: 0.5 };
  const plain = classify(f).probs.demand, fed = classify(f, new Set(['feeding'])).probs.demand;
  assert.ok(fed > plain, 'feeding context raises food');
  const cat = { labels: Array.from({ length: 6 }, () => ({ label: 'distress', features: f })) };
  assert.ok(classify(f, new Set(), cat).probs.demand < plain, 'a cat whose similar meows were labelled alone reads lower');
  assert.equal(classify(f).probs.demand, plain, 'another cat is unaffected');
});

test('confidence is a whole percent and results are deterministic', () => {
  const runs = Array.from({ length: 5 }, () => JSON.stringify(['purr-3', 'hiss-14', 'demand-21'].map((id) => classify(by(id)))));
  assert.equal(new Set(runs).size, 1);
  for (const id of ['purr-3', 'hiss-14', 'demand-21']) { const c = classify(by(id)).conf; assert.ok(Number.isInteger(c) && c >= 50 && c <= 95); }
});

test('only the four real classes exist and quiet or empty input gives no result', () => {
  assert.deepEqual(CLASSES, ['demand', 'distress', 'purr', 'hiss']);
  assert.equal(classify(null).top, null);
  assert.equal(classify({ ...by('demand-21'), peak: 0.005 }).top, null);
  assert.equal(isMeow(by('speech-33')), false);
  assert.equal(isHiss(by('purr-3')), false);
});

test('no Math.random anywhere in the cat code or page', () => {
  const root = new URL('../void-live-deploy/', import.meta.url);
  const files = [...readdirSync(new URL('lib/', root)).filter((f) => f.startsWith('cat-')).map((f) => 'lib/' + f), 'cat/app.js'];
  for (const f of files.filter((x) => existsSync(new URL(x, root)))) assert.ok(!/Math\.random\s*\(/.test(readFileSync(new URL(f, root), 'utf8')), f);
});

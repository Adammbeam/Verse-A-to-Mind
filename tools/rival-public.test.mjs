import test from 'node:test';
import assert from 'node:assert/strict';
import { namesRival, publicRivalHits, rivalLabels, addedRivalHits, allRivalLabels } from './rival-public.mjs';

test('a floor page that names or links its rival is refused, and the Tower is not', () => {
  assert.deepEqual(namesRival('<p class="original">The original: <a href="https://open.spotify.com/">spotify.com</a></p>', ['spotify.com']), ['spotify.com']);
  assert.deepEqual(namesRival('<p>A song preview.</p>', ['spotify.com']), []);
  assert.ok(rivalLabels({ rival: 'spotify.com', url: 'https://open.spotify.com/' }).includes('open.spotify.com'));
  assert.deepEqual(publicRivalHits(), []);
});

test('added lines on a new page or tower data that name another product are refused; generic wording is kept', () => {
  const labels = ['acme-translate.example'];
  const diff = [
    '+++ b/void-live-deploy/tower/checklist.html',
    '+<p>Better than acme-translate.example</p>',
    '+++ b/void-live-deploy/internet-history/index.html',
    '+studied acme-translate.example in 2004',
    '+++ b/void-live-deploy/lib/foo.js',
    '+const label = "the leading translation site";',
  ].join('\n');
  assert.deepEqual(addedRivalHits(diff, labels), ['void-live-deploy/tower/checklist.html names acme-translate.example']);
  assert.deepEqual(addedRivalHits('+++ b/x.js\n+no names here\n', labels), []);
  assert.ok(Array.isArray(allRivalLabels()) && allRivalLabels().length > 0);
});

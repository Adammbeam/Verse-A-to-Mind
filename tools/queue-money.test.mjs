// Money order for the open build queue. Run: node --test tools/queue-money.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { moneyBand, compareJobs, rankOpen, isFlakeJob } from '../void-live-deploy/lib/queue-money.js';

const j = (id, target, ask = '', extra = {}) => ({ id, target, ask, state: 'queued', note: '', at: '2026-12-01T00:00:00Z', updated: '2026-12-01T00:00:00Z', ...extra });

test('a paid-pack failure outranks a visitor feature, a review, and housekeeping', () => {
  const pack = j('h', 'heal:we-own-it', 'FAIL we-own-it-pack');
  const store = j('s', 'store-gap:mugs', 'the store checkout is down');
  const feature = j('f', 'feature:tides', 'add a tide table');
  const review = j('r', 'review:hand', 'review the hand-in');
  const mirror = j('m', 'auto:codestore mirror', 'mirror the codestore');
  const flake = j('k', 'flake:base64-page', 'base64 page');
  assert.equal(moneyBand(pack), 1);
  assert.equal(moneyBand(store), 1);
  assert.equal(moneyBand(j('i', 'feature:x', 'income: the paid membership page')), 2);
  assert.equal(moneyBand(feature), 3);
  assert.equal(moneyBand(j('w', 'will:paint')), 3);
  assert.equal(moneyBand(j('p', 'shopper:bag')), 3);
  assert.equal(moneyBand(review), 4);
  assert.equal(moneyBand(mirror), 5);
  assert.equal(moneyBand(flake), 5);
  assert.equal(moneyBand(j('g', 'heal:verify.yml', 'fix the red check')), 5);
  assert.deepEqual(rankOpen([flake, mirror, review, feature, pack]).map((x) => x.id), ['h', 'f', 'r', 'm']);
  assert.equal(isFlakeJob(flake), true);
  assert.equal(rankOpen([flake, store]).some((x) => x.id === 'k'), false);
});

test('recency breaks a tie and nothing else does', () => {
  const older = j('a', 'feature:a', 'one', { updated: '2026-12-01T00:00:00Z' });
  const newer = j('b', 'feature:b', 'two', { updated: '2026-12-09T00:00:00Z', at: '2026-11-01T00:00:00Z' });
  assert.deepEqual([older, newer].sort(compareJobs).map((x) => x.id), ['b', 'a']);
  const payOld = j('p', 'heal:pack', 'FAIL store-pack', { updated: '2026-01-01T00:00:00Z' });
  assert.ok(compareJobs(payOld, newer) < 0, 'an old payment block still beats a new feature');
});

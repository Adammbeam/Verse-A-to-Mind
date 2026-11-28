import test from 'node:test';
import assert from 'node:assert/strict';
import { fileReviewJob, canReview, recordReview } from '../void-live-deploy/lib/team-auto-review.js';

test('files a review job for a fixture hand-in to a second seat, refuses the author as reviewer, and on a recorded pass the change is ready to land', () => {
  const handIn = {
    id: 'job-42',
    target: 'feature:x',
    note: 'review by team:Alice � PR: https://github.com/Adammbeam/Verse-A-to-Mind/pull/99',
  };
  const seats = [{ name: 'Alice' }, { name: 'Bob' }, { name: 'Cara' }];

  const filed = fileReviewJob(handIn, seats, 1700000000000);
  assert.equal(filed.ok, true);
  assert.equal(filed.reviewJob.reviewer, 'Bob');
  assert.equal(filed.reviewJob.author, 'Alice');
  assert.match(filed.reviewJob.target, /^review:job-42/);

  assert.equal(canReview(handIn, 'Alice'), false);
  assert.equal(canReview(handIn, 'Bob'), true);

  const passed = recordReview(filed.reviewJob, { pass: true, by: 'Bob', note: 'tests pass' });
  assert.equal(passed.readyToLand, true);
  assert.equal(passed.state, 'ready-to-land');
});

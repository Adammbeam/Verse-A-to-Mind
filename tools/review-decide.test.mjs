import test from 'node:test';
import assert from 'node:assert/strict';
import { decide } from './review-decide.mjs';
import { fixJob, verdictComment, prCheck } from './review-fix-job.mjs';

test('a clean review merges itself', () => {
  const d = decide({ review: true, gate: true, exam: true });
  assert.equal(d.action, 'merge');
  assert.match(d.why, /outcome exam/);
});

test('a failed review or gate or a regressed exam files a fix, and names why', () => {
  assert.equal(decide({ review: false }).action, 'fix');
  assert.match(decide({ gate: false }).why, /merge gate/);
  assert.match(decide({ exam: false, why: 'time in Tokyo no longer routes' }).why, /time in Tokyo/);
});

test('a failed review becomes one fix job and a verdict line', () => {
  const j = fixJob(12, 'the merge gate failed');
  assert.equal(j.target, 'review:12');
  assert.match(j.ask, /#12/);
  assert.match(j.ask, /merge gate/);
  assert.match(verdictComment('merge', 'clean'), /Verdict: merge\. clean/);
});

test('a change a person would not find useful is sent back, even when the checks passed', () => {
  const d = decide({ review: true, gate: true, exam: true, useful: false, usefulWhy: 'it is a tally with nothing to use' });
  assert.equal(d.action, 'fix');
  assert.match(d.why, /tally with nothing to use/);
});

test('only spending money or a message to someone outside waits on a person', () => {
  assert.equal(decide({ spend: true }).action, 'hold');
  assert.match(decide({ spend: true }).why, /confirm line/);
  assert.equal(decide({ outbound: true, review: true }).action, 'hold');
  assert.match(decide({ outbound: true }).why, /outside/);
});

test('a fix job is not filed for a pull request the repo does not have', () => {
  // the real case: reviews ran in the old atomeam/void-loop and filed into a queue worked in Verse-A-to-Mind,
  // so seats got "Fix the review on pull request #2216" with no verdict, no file and no line, and gave it back
  const c = prCheck('Adammbeam/Verse-A-to-Mind', 2216, 'missing');
  assert.equal(c.ok, false);
  assert.match(c.why, /#2216 does not exist in Adammbeam\/Verse-A-to-Mind/);
  assert.equal(prCheck('Adammbeam/Verse-A-to-Mind', 104, 'ok').ok, true);
  assert.equal(prCheck('Adammbeam/Verse-A-to-Mind', 104, 'unknown').ok, false, 'an unchecked pull request is not filed');
  assert.equal(prCheck('Adammbeam/Verse-A-to-Mind', '', 'ok').ok, false);
  assert.equal(prCheck('Adammbeam/Verse-A-to-Mind', 'abc', 'ok').ok, false);
});

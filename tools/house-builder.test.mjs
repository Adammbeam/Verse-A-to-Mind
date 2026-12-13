// House builder decisions. Run: node --test tools/house-builder.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as H from '../void-live-deploy/lib/house-builder.js';

const T0 = Date.UTC(2026, 11, 11);
const row = (over) => ({ id: 'job-1', state: 'building', note: H.withLease('claimed by team:HouseBuilder · tries 1', T0) });
const seat = (over) => ({ id: H.SEAT.id, name: 'HouseBuilder', off: 0, job: 'job-1', seen: T0 });

test('a claim note keeps the seat and carries a 45 minute lease', () => {
  const note = H.withLease('claimed by team:Ada · tries 2 · flaky', T0);
  assert.match(note, /^claimed by team:Ada · lease:/);
  assert.match(note, /tries 2/);
  assert.equal(H.leaseUntil(note), T0 + H.LEASE_MS);
  assert.equal(H.branchName('unclog-self-builder-runner'), 'verse-job/unclog-self-builder-runner');
  assert.equal(H.branchName(''), '');
});

test('leases release when they expire, the seat is gone, or it goes quiet, and a house seat that just spoke resumes', () => {
  assert.equal(H.claimRelease(row(), seat(), T0 + 1000), null);
  assert.equal(H.claimRelease(row(), { ...seat(), seen: T0 - 2 * 60 * 60e3 }, T0 + 1000), null, 'an old check-in does not end a claim that was just leased');
  assert.equal(H.claimRelease(row(), seat(), T0 + H.LEASE_MS + 1).why, 'lease expired');
  assert.equal(H.claimRelease(row(), null, T0 + 1000), null, 'a claim still being attached is kept');
  assert.equal(H.claimRelease(row(), null, T0 + 60e3).why, 'orphaned claim');
  assert.equal(H.claimRelease(row(), { ...seat(), off: 1 }, T0 + 60e3).why, 'orphaned claim');
  assert.equal(H.claimRelease(row(), { ...seat(), job: 'other' }, T0 + 60e3).why, 'orphaned claim');
  assert.equal(H.claimRelease(row(), { ...seat(), seen: T0 + H.LEASE_MS }, T0 + H.LEASE_MS + 1000), null, 'the seat just checked in, so the stale claim resumes');
  assert.equal(H.claimRelease({ id: 'x', state: 'building', note: 'claimed by team:Bea ·' }, seat(), T0), null, 'a note with no lease stays on the short watchdog');
});

test('transient failures retry three times with backoff; a test failure retries once and is then set aside', () => {
  assert.equal(H.classifyFailure('upstream 502'), 'transient');
  assert.equal(H.classifyFailure('timeout talking to the model'), 'transient');
  assert.equal(H.classifyFailure('rate limit'), 'transient');
  assert.equal(H.classifyFailure('tools/review-pr.mjs --gate failed'), 'permanent');
  assert.deepEqual(H.afterFailure(0, 'transient'), { tries: 1, aside: false, waitMs: 60e3, state: 'queued' });
  assert.equal(H.afterFailure(1, 'transient').waitMs, 5 * 60e3);
  assert.equal(H.afterFailure(2, 'transient').state, 'set aside');
  assert.equal(H.afterFailure(0, 'permanent').state, 'queued');
  assert.equal(H.afterFailure(1, 'permanent').state, 'set aside');
});

test('an existing verse-job branch updates its pull request instead of opening another', () => {
  const branch = 'verse-job/job-1';
  assert.deepEqual(H.prChoice(branch, []), { action: 'open', number: null });
  assert.deepEqual(H.prChoice(branch, [{ head: branch, number: 9, state: 'OPEN' }]), { action: 'update', number: 9 });
  assert.deepEqual(H.prChoice(branch, [{ branch, number: 4, state: 'CLOSED' }]), { action: 'update', number: 4 });
});

test('the house seat yields, pauses, and stops at the daily cap', () => {
  assert.equal(H.houseDecision({ hold: false, paused: false, capped: false, outside: false }), 'claim');
  assert.equal(H.houseDecision({ hold: true, paused: false, capped: true, outside: true }), 'resume');
  assert.equal(H.houseDecision({ hold: false, paused: false, capped: false, outside: true }), 'idle');
  assert.equal(H.houseDecision({ hold: true, paused: true, capped: false, outside: false }), 'release');
  assert.equal(H.outsideActive([{ id: 'a', crew: 0, off: 0, job: 'j' }], H.SEAT.id), true);
  assert.equal(H.outsideActive([{ id: 'c', crew: 1, off: 0, job: 'j' }], H.SEAT.id), false);
  assert.equal(H.paused('off') && H.paused('paused') && !H.paused('') && !H.paused('on'), true);
  assert.equal(H.overCap(20) && !H.overCap(19), true);
  assert.equal(H.quiet(0, T0), false);
  assert.equal(H.quiet(T0, T0 + H.QUIET_MS), true);
  assert.equal(H.nextModel(['github-models']).name, 'github-models-azure');
  assert.equal(H.nextModel(['github-models', 'github-models-azure']), null);
  assert.match(H.reportLine({ id: 'job-1', result: 'opened', link: 'https://github.com/Adammbeam/Verse-A-to-Mind/pull/1' }), /^house job-1 opened /);
});

test('only this repo\'s verse-job workflow on main is the house seat', () => {
  const ok = { iss: 'https://token.actions.githubusercontent.com', repository: 'Adammbeam/Verse-A-to-Mind', workflow_ref: 'Adammbeam/Verse-A-to-Mind/.github/workflows/verse-job.yml@refs/heads/main', aud: H.AUD, exp: (T0 + 60000) / 1000, event_name: 'schedule' };
  assert.equal(H.actorOk(ok, T0), true);
  assert.equal(H.actorOk({ ...ok, repository: 'other/repo' }, T0), false);
  assert.equal(H.actorOk({ ...ok, workflow_ref: ok.workflow_ref.replace('@refs/heads/main', '@refs/heads/topic') }, T0), false);
  assert.equal(H.actorOk({ ...ok, exp: (T0 - 1000) / 1000 }, T0), false);
});

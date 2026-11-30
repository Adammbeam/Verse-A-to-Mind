// The automerge race: a green Verse check but a pending Devin Review. node --test tools/merge-rearm.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rearmDecision, rearmMerge, escalateNote, main, cliDeps, MARK, MAX_ATTEMPTS } from './merge-rearm.mjs';

const policy = 'GraphQL: Pull request merge blocked by base branch policy';
const devin = [{ name: 'Devin Review', status: 'in_progress', conclusion: null }];
const mergedDevin = [{ name: 'Devin Review', status: 'completed', conclusion: 'success' }];

test('rearmDecision: only the policy race with Devin pending re-arms', () => {
  assert.deepEqual(rearmDecision({ error: policy, checks: devin, attempt: 1 }), { action: 'retry', waitMs: 30000, why: 'Devin Review is pending; automerge re-armed' });
  assert.equal(rearmDecision({ error: policy, checks: devin, attempt: 2 }).waitMs, 60000);
  assert.equal(rearmDecision({ error: policy, checks: devin, attempt: 3 }).action, 'escalate');
  assert.equal(rearmDecision({ error: 'some other merge error', checks: devin }).action, 'stop');
  assert.equal(rearmDecision({ error: policy, checks: mergedDevin }).action, 'stop');
  assert.equal(rearmDecision({ error: policy, checks: [{ name: 'Verse check', status: 'in_progress' }] }).action, 'stop');
});

test('rearmMerge: waits, re-arms the label, then escalates once', async () => {
  const calls = [], sleeps = [], comments = [];
  const run = (args, input) => {
    calls.push(args.join(' '));
    if (args[0] === 'pr') throw new Error(policy);
    if (args.some((a) => a.includes('/comments')) && input) comments.push(JSON.parse(input).body);
    return '{}';
  };
  const gh = (path) => {
    if (path.includes('check-runs')) return { check_runs: devin };
    if (path.includes('comments')) return comments.map((body) => ({ body }));
    return {};
  };
  const r = await rearmMerge({ pr: 42, sha: 'abc123', repo: 'org/repo', run, gh, sleep: async (ms) => sleeps.push(ms), log: () => {} });
  assert.deepEqual(r, { merged: false, attempts: MAX_ATTEMPTS, escalated: true, why: 'Devin Review is still pending after 3 merge attempts' });
  assert.deepEqual(sleeps, [30000, 60000]);
  assert.equal(calls.filter((c) => c.startsWith('pr merge')).length, MAX_ATTEMPTS);
  assert.equal(calls.filter((c) => c.includes('issues/42/labels')).length, MAX_ATTEMPTS);
  assert.equal(comments.length, 1);
  assert.ok(comments[0].startsWith(MARK));
  assert.ok(escalateNote('why', 3).includes('why'));
});

test('CLI: flags reach rearmMerge with its gh helpers', async () => {
  const calls = [];
  const run = (args) => { calls.push(args.join(' ')); return ''; };
  const gh = () => ({});
  const r = await main(['--pr', '42', '--sha', 'abc123', '--repo', 'org/repo', '--attempt', '2'], { run, gh, log: () => {} });
  assert.deepEqual(r, { merged: true, attempts: 2 });
  assert.deepEqual(calls, ['pr merge 42 -R org/repo --squash --match-head-commit abc123']);
  const deps = cliDeps();
  assert.equal(typeof deps.run, 'function');
  assert.equal(typeof deps.gh, 'function');
});

test('rearmMerge: a successful retry stops early; a non-policy failure stops at once', async () => {
  const attempts = [];
  const run = (args) => { attempts.push(args[0]); if (attempts.length === 1) throw new Error(policy); return ''; };
  const gh = () => ({ check_runs: devin });
  const ok = await rearmMerge({ pr: 7, sha: 'abc', run, gh, sleep: async () => {}, log: () => {} });
  assert.deepEqual(ok, { merged: true, attempts: 2 });
  const calls = [];
  const bad = await rearmMerge({ pr: 7, sha: 'abc', run: (args) => { calls.push(args[0]); throw new Error('no permission'); }, gh, sleep: async () => {}, log: () => {} });
  assert.equal(bad.why, 'not a base-branch-policy failure');
  assert.equal(calls.length, 1);
});

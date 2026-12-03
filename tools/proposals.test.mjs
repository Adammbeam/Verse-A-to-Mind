import test from 'node:test';
import assert from 'node:assert/strict';
import { diffStat, idOf, newProposal, canDecide, nextState, describe, sameSecret, MAX_DIFF } from '../void-live-deploy/lib/proposals.js';
import { readFileSync } from 'node:fs';
import { prove, runnerEnv, collectProposals, deployCommand, checkAction } from './local-ship.mjs';
import { proposalList } from '../void-live-deploy/functions/api/proposals.js';

const DIFF = `diff --git a/tools/a.mjs b/tools/a.mjs
index 1111111..2222222 100644
--- a/tools/a.mjs
+++ b/tools/a.mjs
@@ -1,3 +1,4 @@
 keep
-old line
+new line
+another line
 tail
`;

test('a diff says how many files it touches and how much it changes', () => {
  assert.deepEqual(diffStat(DIFF), { files: 1, added: 2, removed: 1 });
  assert.deepEqual(diffStat(''), { files: 0, added: 0, removed: 0 });
  // the --- / +++ headers are not changes, and a two-file diff counts both
  const two = DIFF + DIFF.replace(/tools\/a\.mjs/g, 'tools/b.mjs');
  assert.deepEqual(diffStat(two), { files: 2, added: 4, removed: 2 });
});

test('an id is stable for a title and a moment, and two titles never share one', () => {
  const now = '2026-11-24T17:00:00.000Z';
  assert.equal(idOf(now, 'Forge: a patch'), '20261124170000-forge-a-patch');
  assert.notEqual(idOf(now, 'Forge: a patch'), idOf(now, 'Forge: another patch'));
  assert.equal(idOf(now, '!!!'), '20261124170000-change');
});

test('a proposal needs a branch, a title and a real unified diff', () => {
  const base = { branch: 'helper/x', title: 't', diff: DIFF };
  const p = newProposal(base, { now: '2026-11-24T17:00:00.000Z' });
  assert.equal(p.state, 'open');
  assert.deepEqual([p.files, p.added, p.removed], [1, 2, 1]);
  assert.equal(p.tests, '', 'nobody said what they ran, and the record says so');
  assert.throws(() => newProposal({ ...base, diff: '' }), /needs a diff/);
  assert.throws(() => newProposal({ ...base, diff: 'just some words' }), /not a unified diff/);
  assert.throws(() => newProposal({ ...base, branch: '' }), /branch/);
  assert.throws(() => newProposal({ ...base, title: '' }), /title/);
  assert.throws(() => newProposal({ ...base, diff: DIFF + 'x'.repeat(MAX_DIFF) }), /too large/);
});

test('a proposal moves only along legal edges', () => {
  assert.equal(canDecide('open', 'check'), true);
  assert.equal(canDecide('checking', 'ship'), true);
  assert.equal(canDecide('open', 'revert'), false, 'nothing to revert before it ships');
  assert.equal(canDecide('shipped', 'ship'), false, 'shipping twice is not a transition');
  assert.equal(canDecide('shipped', 'revert'), true);
  assert.equal(canDecide('reverted', 'ship'), false);
  assert.equal(nextState('open', 'ship'), 'shipped');
  assert.equal(nextState('shipped', 'ship'), 'shipped', 'an illegal decision leaves the state alone');
  assert.equal(nextState('checking', 'refuse'), 'refused');
});

test('a proposal reads as one line', () => {
  const line = describe({ id: '1', title: 'Forge', author: 'agent', branch: 'helper/x', files: 2, added: 3, removed: 1, state: 'open', verdict: '' });
  assert.match(line, /#1 Forge by agent → helper\/x · 2 files, \+3 −1 · open/);
  assert.equal(describe(null), '');
});

/** A fake git that answers from a script, so prove() is tested without touching a real repository. */
function fakeRun(answers) {
  const calls = [];
  const run = (cmd, args, opts = {}) => {
    const key = cmd + ' ' + args.join(' ');
    calls.push({ key, input: opts.input, args, env: opts.env });
    for (const [match, answer] of Object.entries(answers)) if (key.includes(match)) return typeof answer === 'function' ? answer({ cmd, args, opts, key }) : answer;
    return { ok: true, out: '' };
  };
  run.calls = calls;
  return run;
}

const P = { id: '1', branch: 'helper/x', diff: DIFF };

test('prove() applies the patch, runs both gates, and hands back the commit it proved', async () => {
  const run = fakeRun({ 'git worktree add': { ok: true, out: '' }, 'git apply': { ok: true, out: '' }, 'git rev-parse HEAD': { ok: true, out: 'abc1234\n' } });
  const r = await prove(P, { root: '/repo', run });
  assert.equal(r.ok, true);
  assert.deepEqual(r.gates.map((g) => g.name), ['review', 'merge-gate']);
  const apply = run.calls.find((c) => c.key.startsWith('git apply'));
  assert.equal(apply.input, DIFF, 'the patch goes in on stdin, not through a shell');
  // the bug this pins: the worktree is deleted, so the only thing worth carrying out is a commit sha
  assert.equal(r.sha, 'abc1234', 'the proven tree is a commit, not a branch name');
  assert.ok(run.calls.some((c) => c.key.includes('commit -m proposal')), 'the applied index is committed before the worktree goes');
  assert.ok(run.calls.some((c) => c.key.includes('worktree remove')), 'the throwaway worktree is cleaned up');
});

test('prove() refuses when the patch would not commit, and carries no sha', async () => {
  const run = fakeRun({
    'git worktree add': { ok: true }, 'git rev-parse HEAD': { ok: true, out: 'abc1234\n' }, 'git apply': { ok: true },
    'commit -m proposal': { ok: false, out: 'nothing to commit' },
  });
  const r = await prove(P, { root: '/repo', run });
  assert.equal(r.ok, false);
  assert.equal(r.sha, undefined, 'nothing mergeable comes back from a failed commit');
  assert.match(r.why, /would not commit/);
});

test('two secrets compare without an early exit', () => {
  assert.equal(sameSecret('abc', 'abc'), true);
  assert.equal(sameSecret('abc', 'abd'), false);
  assert.equal(sameSecret('abc', 'ab'), false, 'a shorter guess is not a match');
  assert.equal(sameSecret('', ''), false, 'an unset token never matches an unset token');
  assert.equal(sameSecret('abc', ''), false);
});

test('prove() refuses a branch that is not here, a patch that does not apply, and a red gate', async () => {
  const missing = await prove(P, { root: '/repo', run: fakeRun({ 'git worktree add': { ok: false, out: 'fatal: not a valid object name' } }) });
  assert.equal(missing.ok, false);
  assert.match(missing.why, /no such branch/);

  const bad = await prove(P, { root: '/repo', run: fakeRun({ 'git worktree add': { ok: true }, 'git rev-parse HEAD': { ok: true, out: 'abc1234\n' }, 'git apply': { ok: false, out: 'error: patch failed' } }) });
  assert.equal(bad.ok, false);
  assert.match(bad.why, /does not apply/);

  const red = await prove(P, { root: '/repo', run: fakeRun({
    'git worktree add': { ok: true }, 'git rev-parse HEAD': { ok: true, out: 'abc1234\n' }, 'git apply': { ok: true },
    'tools/review-pr.mjs': { ok: false, out: 'blocking: empty catch\nsecond line' },
  }) });
  assert.equal(red.ok, false);
  assert.match(red.why, /review: blocking: empty catch/);
});

test('prove() falls back to main for a seat patch when its team branch is not here', async () => {
  const seat = { id: '2', branch: 'team/job-1', author: 'team:nopush', diff: DIFF };
  const run = fakeRun({
    'git worktree add': ({ args }) => args.includes('team/job-1') ? { ok: false, out: 'fatal: not a valid object name' } : { ok: true, out: '' },
    'git apply': { ok: true, out: '' },
    'git rev-parse HEAD': { ok: true, out: 'def5678\n' },
  });
  const r = await prove(seat, { root: '/repo', run });
  assert.equal(r.ok, true);
  assert.equal(r.sha, 'def5678');
  const adds = run.calls.filter((c) => c.key.includes('git worktree add'));
  assert.ok(adds.some((c) => c.args.includes('origin/main') || c.args.includes('main') || c.args.includes('HEAD')), 'falls back to a main base');
});

test('a child of a patched seat does not inherit owner credentials, even through opts.env', () => {
  const env = {
    PATH: '/bin', ComSpec: 'C:\\Windows\\System32\\cmd.exe', CI: 'true',
    VOID_OWNER_TOKEN: 'not-a-real-token', CLOUDFLARE_API_TOKEN: 'not-a-real-token',
    VERSE_KEY: 'not-a-real-key', DB_PASSWORD: 'not-a-real-password',
  }; // secret-scan: ok (these are placeholder words, not credentials)
  const safe = runnerEnv(env);
  assert.equal(safe.PATH, '/bin', 'the machine basics still reach the child');
  assert.equal(safe.CI, 'true', 'a harmless flag is not a credential');
  for (const k of ['VOID_OWNER_TOKEN', 'CLOUDFLARE_API_TOKEN', 'VERSE_KEY', 'DB_PASSWORD']) assert.ok(!(k in safe), k + ' must not reach a patched child');

  const extra = { CLOUDFLARE_API_TOKEN: 'not-a-real-token', CUSTOM: 'ok' };
  assert.ok(!('CLOUDFLARE_API_TOKEN' in runnerEnv(env, extra)), 'opts.env cannot smuggle one back');
  const trusted = runnerEnv(env, extra, ['CLOUDFLARE_API_TOKEN']);
  assert.equal(trusted.CLOUDFLARE_API_TOKEN, 'not-a-real-token', 'the trusted deploy opts in by name');
  assert.equal(trusted.CUSTOM, 'ok');
  assert.ok(!('VOID_OWNER_TOKEN' in trusted), 'opting in one key does not open the door to the rest');
});

test('collectProposals reads both queues, once each, and an id filter still finds a checked patch', async () => {
  const calls = [];
  const api = async (path) => {
    calls.push(path);
    if (path === '?state=open') return { proposals: [{ id: '1', state: 'open' }, { id: '2', state: 'open' }] };
    if (path === '?state=checking') return { proposals: [{ id: '2', state: 'checking' }, { id: '3', state: 'checking' }] };
    return { proposals: [] };
  };
  assert.deepEqual((await collectProposals(api)).map((p) => p.id), ['1', '2', '3'], 'a checked patch is not lost between --check and --ship');
  assert.deepEqual(calls, ['?state=open', '?state=checking']);
  assert.deepEqual((await collectProposals(api, '2')).map((p) => p.id), ['2'], 'a second queue cannot duplicate a proposal');
});

test('a checked proposal moves on to ship, never back to check', () => {
  assert.equal(checkAction({ state: 'open' }, false), 'check');
  assert.equal(checkAction({ state: 'checking' }, false), 'already-checked');
  assert.equal(checkAction({ state: 'checking' }, true), 'ship');
  const src = readFileSync(new URL('./local-ship.mjs', import.meta.url), 'utf8');
  assert.match(src, /const next = checkAction\(p, has\('--ship'\)\)/, 'the runner uses the same rule');
});

test('prove() pins both gates to the patched commit, not to a moving main', async () => {
  let parses = 0;
  const run = fakeRun({
    'git worktree add': { ok: true, out: '' },
    'git rev-parse HEAD': () => ({ ok: true, out: (++parses === 1 ? 'parentsha' : 'patchedsha') + '\n' }),
    'git apply': { ok: true, out: '' },
    'commit -m proposal': { ok: true, out: '' },
  });
  const r = await prove(P, { root: '/repo', run });
  assert.equal(r.ok, true);
  assert.equal(r.sha, 'patchedsha');
  const review = run.calls.find((c) => c.key.includes('tools/review-pr.mjs'));
  assert.deepEqual(review.args.slice(-4), ['--base', 'parentsha', '--head', 'patchedsha']);
  const gate = run.calls.find((c) => c.key.includes('tools/merge-gate.mjs'));
  assert.equal(gate.env.MERGE_GATE_BASE, 'parentsha');
  assert.ok(!('VOID_OWNER_TOKEN' in gate.env));
});

test('the deploy goes through cmd.exe on Windows so npx is never spawned as a bare file', () => {
  assert.deepEqual(deployCommand('win32'), {
    cmd: 'cmd.exe', args: ['/c', 'npx', 'wrangler', 'pages', 'deploy', 'void-live-deploy', '--project-name', 'a-to-mind'],
  });
  assert.equal(deployCommand('linux').cmd, 'npx');
});

test('the proposals list accepts several states as bound values, never as SQL text', () => {
  const seen = [];
  const DB = {
    prepare(sql) {
      const rec = { sql, args: [] };
      seen.push(rec);
      return { bind(...args) { rec.args = args; return this; } };
    },
  };
  proposalList(DB, ' open, checking ');
  assert.match(seen[0].sql, /where state in \(\?, \?\)/);
  assert.deepEqual(seen[0].args, ['open', 'checking']);
  assert.match(seen[0].sql, /order by created_at asc/);
  proposalList(DB, 'checking');
  assert.match(seen[1].sql, /where state = \?/);
  assert.deepEqual(seen[1].args, ['checking']);
  proposalList(DB, '');
  assert.match(seen[2].sql, /order by created_at desc/);
  assert.deepEqual(seen[2].args, [], 'no state means no bind, and no pasted SQL');
});

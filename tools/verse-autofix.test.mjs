// tools/verse-autofix.mjs: Verse brings its own stale change requests up to date and never pushes a red (owner, 2026-12-13: "set it up so they are auto fixed").
// Run: node --test tools/verse-autofix.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as AF from './verse-autofix.mjs';

const sha = (c) => c.repeat(40);
const g = (cwd, ...args) => execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { cwd, encoding: 'utf8' }).trim();
const run = async (cmd, args, opts = {}) => { const r = spawnSync(cmd, cmd === 'git' ? ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args] : args, { encoding: 'utf8', ...opts }); return { ok: r.status === 0, out: String(r.stdout || '') + String(r.stderr || '') }; };
// a plain git merge of main, standing in for tools/merge-main.mjs (which needs the whole Verse tree): the same contract, ok or the conflicted files, aborted
const plainMerge = async (dir) => {
  const m = await run('git', ['merge', '--no-edit', '-q', 'origin/main'], { cwd: dir });
  if (m.ok) return { ok: true };
  const u = await run('git', ['diff', '--name-only', '--diff-filter=U'], { cwd: dir }); await run('git', ['merge', '--abort'], { cwd: dir });
  return { ok: false, files: u.out.split('\n').map((s) => s.trim()).filter(Boolean), why: 'conflict' };
};
function repo() {
  const d = mkdtempSync(join(tmpdir(), 'autofix-'));
  g(d, 'init', '-q', '-b', 'main'); writeFileSync(join(d, 'a.txt'), 'one\n'); writeFileSync(join(d, 'b.txt'), 'base\n'); g(d, 'add', '.'); g(d, 'commit', '-qm', 'base');
  return d;
}
const tipOf = (d, ref) => g(d, 'rev-parse', ref);

test('targets: conflict reds and needs_rebase at the current commit, oldest name first, capped, skipping commits already tried', () => {
  const st = {
    changes: ['a', 'b', 'c', 'd', 'e', 'f'].map((x) => ({ name: 'refs/heads/cr/s/' + x, sha: sha(x) })),
    latest_checks: [
      { ref: 'refs/heads/cr/s/a', sha: sha('a'), state: 'red', at: 1, summary: 'it does not merge onto main: rebase it on the newest main and push again' },
      { ref: 'refs/heads/cr/s/b', sha: sha('b'), state: 'red', at: 1, summary: 'review: **Blocking:** 1 bug' },
      { ref: 'refs/heads/cr/s/c', sha: sha('c'), state: 'green', at: 1 },
      { ref: 'refs/heads/cr/s/e', sha: sha('e'), state: 'red', at: 1, summary: 'it does not merge onto the newest main (another change landed first): conflicts with main in x' },
      { ref: 'refs/heads/cr/s/f', sha: sha('9'), state: 'red', at: 1, summary: 'it does not merge onto main' }, // an older commit: f's new push is the builder's own fix
    ],
    crs: [{ ref: 'refs/heads/cr/s/d', head_sha: sha('d'), state: 'needs_rebase' }],
  };
  assert.deepEqual(AF.autofixTargets(st).map((c) => c.name), ['refs/heads/cr/s/a', 'refs/heads/cr/s/d', 'refs/heads/cr/s/e'], 'a review red is the builder\'s to fix, not a rebase');
  assert.deepEqual(AF.autofixTargets(st, { limit: 2 }).map((c) => c.name), ['refs/heads/cr/s/a', 'refs/heads/cr/s/d']);
  const tried = { ['refs/heads/cr/s/a ' + sha('a')]: { outcome: 'conflict' } };
  assert.deepEqual(AF.autofixTargets(st, { tried }).map((c) => c.name), ['refs/heads/cr/s/d', 'refs/heads/cr/s/e'], 'a commit tried once is not tried every pass');
  assert.deepEqual(AF.autofixTargets(st, { tried, retry: true }).map((c) => c.name)[0], 'refs/heads/cr/s/a');
  assert.deepEqual(AF.autofixTargets(st, { tried, only: ['cr/s/a', 'cr/s/b'] }).map((c) => c.name), ['refs/heads/cr/s/a', 'refs/heads/cr/s/b'], 'named ones are taken whatever their state');
  assert.deepEqual(AF.autofixTargets({}), []);
});

test('the conflicted files tools/merge-main.mjs names, and the verdict a builder reads', () => {
  assert.deepEqual(AF.conflictFilesOf('x\nconflicts need a person: docs/payments.md, lib/a.js (merge left in progress)\nrule: ...'), ['docs/payments.md', 'lib/a.js']);
  assert.deepEqual(AF.conflictFilesOf('conflict markers left in: a.js (merge left in progress, nothing committed)'), ['a.js']);
  assert.deepEqual(AF.conflictFilesOf('ok'), []);
  assert.match(AF.verdictOf({ outcome: 'conflict', files: ['docs/payments.md'] }), /hand-written conflict with main in docs\/payments\.md/);
  assert.match(AF.verdictOf({ outcome: 'pushed', sha: sha('a') }), /both gates green; pushed aaaaaaaaa/);
  assert.match(AF.verdictOf({ outcome: 'superseded' }), /superseded/);
});

test('a change request that only went stale is merged with main, gated, and pushed to its own ref (never to main)', async () => {
  const d = repo(), tmp = mkdtempSync(join(tmpdir(), 'autofix-tmp-'));
  try {
    g(d, 'checkout', '-qb', 'cr'); writeFileSync(join(d, 'b.txt'), 'mine\n'); g(d, 'commit', '-qam', 'mine');
    g(d, 'checkout', '-q', 'main'); writeFileSync(join(d, 'a.txt'), 'two\n'); g(d, 'commit', '-qam', 'main moved'); g(d, 'update-ref', 'refs/remotes/origin/main', 'main');
    const cr = { name: 'refs/heads/cr/seat/stale', sha: tipOf(d, 'cr') }, pushes = [], gateDirs = [];
    const gates = [['review', process.execPath, ['-e', 'process.exit(0)']]];
    const r = await AF.fixOne(d, cr, { key: 'k', tmp, run, merge: plainMerge, gates, push: async (o) => { pushes.push(o); return { ok: true, sha: o.ref }; } });
    assert.equal(r.outcome, 'pushed');
    assert.equal(pushes.length, 1); assert.equal(pushes[0].to, 'cr/seat/stale', 'pushed to the change request, not main');
    assert.equal(g(d, 'merge-base', '--is-ancestor', cr.sha, r.sha) === '', true, 'the builder\'s commit stays in the history (a merge, not a rewrite)');
    assert.equal(g(d, 'merge-base', '--is-ancestor', 'main', r.sha) === '', true, 'main is in it');
    assert.equal(tipOf(d, 'main'), tipOf(d, 'origin/main'), 'main never moved');
    assert.equal(existsSync(join(tmp, 'fix-' + cr.sha.slice(0, 12))), false, 'the worktree is gone');
  } finally { rmSync(d, { recursive: true, force: true }); rmSync(tmp, { recursive: true, force: true }); }
});

test('a hand-written conflict is aborted cleanly and named; a red gate after a clean merge pushes nothing', async () => {
  const d = repo(), tmp = mkdtempSync(join(tmpdir(), 'autofix-tmp-'));
  try {
    g(d, 'checkout', '-qb', 'clash'); writeFileSync(join(d, 'a.txt'), 'mine\n'); g(d, 'commit', '-qam', 'clash');
    g(d, 'checkout', '-qb', 'stale', 'main'); writeFileSync(join(d, 'b.txt'), 'other\n'); g(d, 'commit', '-qam', 'stale');
    g(d, 'checkout', '-q', 'main'); writeFileSync(join(d, 'a.txt'), 'two\n'); g(d, 'commit', '-qam', 'main moved'); g(d, 'update-ref', 'refs/remotes/origin/main', 'main');
    let pushed = 0; const push = async () => { pushed++; return { ok: true }; };
    const c = await AF.fixOne(d, { name: 'refs/heads/cr/seat/clash', sha: tipOf(d, 'clash') }, { key: 'k', tmp, run, merge: plainMerge, gates: [], push });
    assert.equal(c.outcome, 'conflict'); assert.deepEqual(c.files, ['a.txt']);
    const red = await AF.fixOne(d, { name: 'refs/heads/cr/seat/stale', sha: tipOf(d, 'stale') }, { key: 'k', tmp, run, merge: plainMerge, gates: [['review', process.execPath, ['-e', 'console.log("Blocking: 1 bug"); process.exit(1)']]], push });
    assert.equal(red.outcome, 'red'); assert.match(red.why, /^review: Blocking: 1 bug/);
    assert.equal(pushed, 0, 'nothing red leaves this machine');
    assert.equal(g(d, 'worktree', 'list').split('\n').length, 1, 'every worktree is removed');
    assert.equal(g(d, 'status', '--porcelain'), '', 'the checkout is untouched');
  } finally { rmSync(d, { recursive: true, force: true }); rmSync(tmp, { recursive: true, force: true }); }
});

test('a change request main already carries is reported superseded and not pushed', async () => {
  const d = repo(), tmp = mkdtempSync(join(tmpdir(), 'autofix-tmp-'));
  try {
    g(d, 'checkout', '-qb', 'old'); writeFileSync(join(d, 'b.txt'), 'same\n'); g(d, 'commit', '-qam', 'old');
    g(d, 'checkout', '-q', 'main'); writeFileSync(join(d, 'b.txt'), 'same\n'); g(d, 'commit', '-qam', 'main has it'); writeFileSync(join(d, 'a.txt'), 'two\n'); g(d, 'commit', '-qam', 'more'); g(d, 'update-ref', 'refs/remotes/origin/main', 'main');
    let pushed = 0;
    const r = await AF.fixOne(d, { name: 'refs/heads/cr/seat/old', sha: tipOf(d, 'old') }, { key: 'k', tmp, run, merge: plainMerge, gates: [], push: async () => { pushed++; return {}; } });
    assert.equal(r.outcome, 'superseded'); assert.equal(pushed, 0);
  } finally { rmSync(d, { recursive: true, force: true }); rmSync(tmp, { recursive: true, force: true }); }
});

test('the tried record keeps the newest attempts beside the warm checkout', () => {
  const d = repo();
  try {
    assert.deepEqual(AF.loadTried(d), {});
    AF.saveTried(d, { ['refs/heads/cr/a ' + sha('a')]: { outcome: 'conflict', at: 2 } });
    assert.equal(AF.loadTried(d)['refs/heads/cr/a ' + sha('a')].outcome, 'conflict');
  } finally { rmSync(d, { recursive: true, force: true }); }
});

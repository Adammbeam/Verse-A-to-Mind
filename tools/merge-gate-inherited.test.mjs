// The merge gate's red-check comparison: a check that is just as red on main alone does not hold the pull request;
// only one the pull request turned red does (the same rule tools/suite-diff.mjs applies to a batch).
// Run: node --test tools/merge-gate-inherited.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { failedChecks, freshFailures } from './merge-gate.mjs';

test('the failed checks a gate run names are read once each, and nothing else is', () => {
  const report = ['ok   walker   # duration_ms 4', 'FAIL files    does not parse: archive/workers/landing-worker.js', 'FAILED-CHECK files', 'FAILED-CHECK openapi', 'FAILED-CHECK files', ''].join('\n');
  assert.deepEqual(failedChecks(report), ['files', 'openapi']);
  assert.deepEqual(failedChecks('FAIL files x'), [], 'a plain FAIL line is not the machine-readable name');
  assert.deepEqual(failedChecks(''), []);
});

test('a check red on main alone is inherited; one green on main alone is fresh', () => {
  assert.deepEqual(freshFailures(['files', 'openapi', 'doc-drift'], ['openapi', 'doc-drift', 'preload-pages']), ['files']);
  assert.deepEqual(freshFailures(['openapi'], ['openapi']), [], 'red on both is inherited');
  assert.deepEqual(freshFailures([], ['openapi']), []);
  assert.deepEqual(freshFailures(['files'], null), ['files'], 'no main result at all fails closed');
});

test('a red gate run compares with main alone before it decides', () => {
  const src = readFileSync(new URL('./merge-gate.mjs', import.meta.url), 'utf8');
  assert.match(src, /freshFailures\(failed, onMain\.failed\)/);
  assert.match(src, /VOID_GATE_FAILED: '1'/);
  assert.match(src, /'--only', \.\.\.failed/);
  assert.match(src, /copyFileSync\(pullRunner, mainRunner\)/, 'an older main gets the runner that prints the names');
  assert.match(src, /rmdirSync\(linked\)/, 'the node_modules junction is removed before the worktree, never followed');
  const runner = readFileSync(new URL('./checks.mjs', import.meta.url), 'utf8');
  assert.match(runner, /FAILED-CHECK /);
});

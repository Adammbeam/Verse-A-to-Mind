// Tests for lib/code-runner.js (sandboxed JS snippet execution + 5-field cron planner + Verse automation rule).
// Run: node --test tools/code-runner.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runSnippet, parseCron, nextRuns, toAutomationRule } from '../void-live-deploy/lib/code-runner.js';

test('runSnippet runs pure JS, captures console logs, enforces timeouts, and blocks host escapes', () => {
  const ok = runSnippet('const a = [1, 2, 3].map(x => x * 2); console.log("sum", a.reduce((s, n) => s + n, 0)); a;');
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.result, [2, 4, 6]);
  assert.deepEqual(ok.logs, ['sum 12']);

  const blocked = runSnippet('process.exit(1)');
  assert.equal(blocked.ok, false);
  assert.match(blocked.error, /Blocked/);

  const timeout = runSnippet('while (true) {}', { timeoutMs: 60 });
  assert.equal(timeout.ok, false);
  assert.match(timeout.error, /timed out/i);
});

test('parseCron and nextRuns compute upcoming UTC runs for standard crons and plain intervals', () => {
  const r = nextRuns('every 15 minutes', 3, new Date('2026-12-06T12:02:00Z'));
  assert.equal(r.ok, true);
  assert.deepEqual(r.runs, ['2026-12-06T12:15:00.000Z', '2026-12-06T12:30:00.000Z', '2026-12-06T12:45:00.000Z']);

  const daily = nextRuns('30 9 * * 1-5', 2, new Date('2026-12-06T00:00:00Z')); // Sunday -> Mon & Tue
  assert.equal(daily.ok, true);
  assert.deepEqual(daily.runs, ['2026-12-07T09:30:00.000Z', '2026-12-08T09:30:00.000Z']);

  assert.equal(parseCron('bad cron').ok, false);
});

test('toAutomationRule clamps interval to Verse schedule bounds and outputs void.automation.v1 shape', () => {
  const built = toAutomationRule({ name: 'Health ping', everyMinutes: 5, noteText: 'Check site status' });
  assert.equal(built.ok, true);
  assert.equal(built.rule.schema, 'void.automation.v1');
  assert.equal(built.rule.when.on, 'schedule');
  assert.equal(built.rule.when.every, 15);
  assert.deepEqual(built.rule.do, [{ action: 'note', text: 'Check site status' }]);
});

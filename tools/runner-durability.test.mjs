// A safe automation step waits and retries a 503. A pull request does not: a second try could open two.
// Run: node --test tools/runner-durability.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canRetry, retryWait } from '../void-live-deploy/lib/runner-durability.js';
import { run } from '../void-live-deploy/lib/automations-run.js';

function db() {
  const runs = [];
  const stmt = (sql, a = []) => ({
    bind: (...b) => stmt(sql, b),
    run: async () => {
      if (/^CREATE|^ALTER/.test(sql)) return {};
      if (/INSERT INTO void_automation_runs/.test(sql)) { runs.push({ ok: a[4], log: a[5] }); return {}; }
      if (/DELETE FROM void_automation_runs/.test(sql)) return {};
      throw new Error('unexpected ' + sql);
    },
    first: async () => { throw new Error('unexpected first ' + sql); },
    all: async () => ({ results: [] }),
  });
  return { runs, env: { DB: { prepare: (sql) => stmt(sql) } } };
}

test('backoff doubles and a side effect is not retried', () => {
  assert.deepEqual([0, 1, 2, 6].map(retryWait), [250, 500, 1000, 8000]);
  assert.equal(canRetry('note', new Error('503 upstream'), 0), true);
  assert.equal(canRetry('note', new Error('503 upstream'), 2), false);
  assert.equal(canRetry('github.pr', new Error('503 upstream'), 0), false);
  assert.equal(canRetry('http.post', new Error('timeout'), 0), false);
  assert.equal(canRetry('note', new Error('GITHUB_TOKEN is not set'), 0), false);
});

test('a note waits through two 503s and then lands; a pull request fails on the first', async () => {
  const { env, runs } = db();
  const waits = [];
  let n = 0;
  const rule = { id: 'r', enabled: true, when: { on: 'manual' }, do: [{ action: 'note', text: 'hi' }] };
  const out = await run(env, rule, {}, 'manual', {
    sleep: async (ms) => { waits.push(ms); },
    act: async () => { n += 1; if (n < 3) throw new Error('503 upstream'); return 'noted'; },
  });
  assert.equal(out.ok, true);
  assert.deepEqual(waits, [250, 500]);
  assert.equal(out.log[0].said, 'noted');
  assert.equal(runs[0].ok, 1);
  const pr = await run(env, { id: 'p', enabled: true, when: { on: 'manual' }, do: [{ action: 'github.pr', repo: 'adammbeam/verse-a-to-mind', base: 'main', branch: 'void/x', title: 't', files: [{ path: 'domains/a.md', content: 'a' }] }] }, {}, 'manual', {
    sleep: async () => { throw new Error('a pull request must not wait'); },
    act: async () => { throw new Error('503 upstream'); },
  });
  assert.equal(pr.ok, false);
  assert.match(pr.log[0].said, /503/);
});

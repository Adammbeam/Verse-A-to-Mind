// The routine inbox lists scheduled results and drops the log text.
// Run: node --test tools/routine-inbox.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inboxOf } from '../void-live-deploy/lib/routine-inbox.js';
import { onRequestGet } from '../void-live-deploy/functions/api/routine-inbox.js';

test('a result keeps the name and drops the log', () => {
  const rows = inboxOf(
    [{ rule_id: 'a', at: '2026-12-09T12:00:00Z', trigger: 'schedule', ok: 1, log: 'token vat_example_secret and a long trace' },
      { rule_id: 'b', at: '2026-12-09T11:00:00Z', trigger: 'schedule', ok: 0 }],
    { a: 'Morning notes' },
  );
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], { at: '2026-12-09T12:00:00Z', name: 'Morning notes', ok: true, trigger: 'schedule' });
  assert.equal(JSON.stringify(rows).includes('vat_'), false);
  assert.equal(rows[1].name, 'routine');
  assert.equal(rows[1].ok, false);
});

test('no database is an empty inbox, and the page says so', async () => {
  const res = await onRequestGet({ env: {} });
  assert.deepEqual(await res.json(), { results: [] });
  const html = readFileSync(new URL('../void-live-deploy/routines/inbox/index.html', import.meta.url), 'utf8');
  assert.match(html, /No routine has reported yet/);
  assert.match(html, /Scheduled work leaves a line here/);
  const app = readFileSync(new URL('../void-live-deploy/routines/inbox/app.js', import.meta.url), 'utf8');
  assert.equal(app.includes('innerHTML'), false);
});

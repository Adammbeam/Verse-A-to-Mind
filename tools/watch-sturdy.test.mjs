// Tests for ask-19539 (Sturdier watches): 1/5/30 min backoff on 429/5xx, 5-page pagination, cooldown change queueing, 3-day blocked pause.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  BLOCKED_PAUSE_MS, MAX_FETCH_PAGES, RETRY_STEPS_MS,
  blockedProgress, flushCooldownChange, isBlockedStatus, isRetryableStatus, nextPageUrl, parseWatchAsk, queueCooldownChange, retryBackoffMs, retryWaitAfter,
} from '../void-live-deploy/lib/watch.js';
import { watchNoticeOf } from '../void-live-deploy/lib/agent-watch.js';
import { watchRule } from '../void-live-deploy/lib/automations.js';
import * as A from '../void-live-deploy/lib/automations-run.js';

function d1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({
    bind: (...b) => stmt(sql, b),
    run: async () => { const r = db.prepare(sql).run(...a); return { meta: { changes: Number(r.changes) } }; },
    all: async () => ({ results: db.prepare(sql).all(...a) }),
    first: async (col) => { const r = db.prepare(sql).get(...a) || null; return col ? (r ? r[col] : null) : r; },
  });
  return { prepare: (sql) => stmt(sql), raw: db };
}

test('pure retry, blocked, pagination, cooldown, and owner notice helpers', () => {
  assert.deepEqual([1, 2, 3, 4].map(retryBackoffMs), [60e3, 300e3, 1800e3, 1800e3]);
  assert.equal(RETRY_STEPS_MS.length, 3);
  assert.equal(isRetryableStatus(429), true);
  assert.equal(isRetryableStatus(503), true);
  assert.equal(isRetryableStatus(403), false);
  assert.equal(isBlockedStatus(403), true);
  assert.equal(isBlockedStatus(401), true);
  assert.equal(isBlockedStatus(429), false);

  const t0 = Date.parse('2026-12-09T00:00:00Z');
  const w1 = retryWaitAfter(502, '', null, t0);
  assert.equal(w1.until, new Date(t0 + 60e3).toISOString());
  assert.match(w1.why, /backing off 1 min/);
  const w2 = retryWaitAfter(429, '120', w1, t0);
  assert.equal(w2.until, new Date(t0 + 120e3).toISOString());
  assert.equal(w2.n, 2);

  assert.equal(nextPageUrl('', { link: '<https://shop.example/p?page=2>; rel="next"' }, 'https://shop.example/p'), 'https://shop.example/p?page=2');
  assert.equal(nextPageUrl('<a rel="next" href="/p?page=3">Next</a>', null, 'https://shop.example/p?page=2'), 'https://shop.example/p?page=3');
  assert.equal(nextPageUrl('<a rel="next" href="https://evil.example/x">Next</a>', null, 'https://shop.example/p'), '');

  const blk1 = blockedProgress(403, null, t0, 'https://shop.example/p');
  assert.equal(blk1.shouldPause, false);
  const blk2 = blockedProgress(403, blk1, t0 + BLOCKED_PAUSE_MS + 1000, 'https://shop.example/p');
  assert.equal(blk2.shouldPause, true);
  assert.match(blk2.pauseNote, /^Paused: https:\/\/shop\.example\/p stayed blocked \(HTTP 403\) for 3 days/);

  const q = queueCooldownChange({ cooldownUntil: new Date(t0 + 600e3).toISOString() }, { matched: true, seen: 'the page changed' }, t0 + 60e3);
  assert.ok(q && q.seen === 'the page changed');
  assert.equal(flushCooldownChange({ cooldownUntil: new Date(t0 + 600e3).toISOString(), pendingChange: q }, t0 + 120e3), null);
  assert.deepEqual(flushCooldownChange({ cooldownUntil: new Date(t0 + 600e3).toISOString(), pendingChange: q }, t0 + 600e3), q);

  const notice = watchNoticeOf({ pausedNote: blk2.pauseNote }, 'Shop');
  assert.equal(notice.status, 'paused');
  assert.match(notice.body, /stayed blocked/);
});

test('watchCheck retries on 429/5xx without pausing, paginates up to 5 pages, and queues cooldown changes', async () => {
  const env = { DB: d1() };
  const rule = (await A.save(env, watchRule(parseWatchAsk('let me know if https://shop.example/list?p=1 says restocked')))).rule;
  let calls = 0;
  const t0 = Date.parse('2026-12-09T01:00:00Z');

  // 429 first -> deferred retry after 1 min, rule remains enabled
  const fetcher429ThenOk = async (url) => {
    calls++;
    if (calls === 1) return new Response('slow down', { status: 429 });
    if (url.endsWith('p=1')) return new Response('<p>Page 1</p><a rel="next" href="/list?p=2">Next</a>');
    if (url.endsWith('p=2')) return new Response('<p>Page 2</p><a rel="next" href="/list?p=3">Next</a>');
    return new Response('<p>Item is now restocked</p>');
  };
  const r1 = await A.run(env, rule, { tick: true }, 'schedule', { fetcher: fetcher429ThenOk, now: t0 });
  assert.equal(r1.ok, true);
  assert.equal((await A.get(env, rule.id)).rule.enabled, true);

  // Inside 1 min wait -> skipped, then after 1 min -> paginates 3 pages and matches restocked
  await A.run(env, rule, { tick: true }, 'schedule', { fetcher: fetcher429ThenOk, now: t0 + 30e3 });
  assert.equal(calls, 1);
  const r2 = await A.run(env, rule, { tick: true }, 'schedule', { fetcher: fetcher429ThenOk, now: t0 + 65e3 });
  assert.equal(r2.ok, true);
  assert.equal(calls, 4);
  assert.match(r2.log[0].said, /MATCH · found "restocked"/);

  // Cooldown change queueing via watchCheck directly
  const env2 = { DB: d1() };
  const chRule = (await A.save(env2, watchRule(parseWatchAsk('watch https://shop.example/c for changes')))).rule;
  const step = { action: 'watch', watch: chRule.do[0].watch, tell: 'note', cooldownMs: 600e3 };
  let body = 'v1';
  const fetchC = async () => new Response(body);
  await A.watchCheck(env2, chRule, step, { fetcher: fetchC, now: t0 });
  body = 'v2';
  const match1 = await A.watchCheck(env2, chRule, step, { fetcher: fetchC, now: t0 + 10e3 }); // triggers cooldown
  assert.match(match1, /^MATCH/);
  body = 'v3';
  const duringCooldown = await A.watchCheck(env2, chRule, step, { fetcher: fetchC, now: t0 + 100e3 });
  assert.match(duringCooldown, /change queued until cooldown ends/);
  const afterCooldown = await A.watchCheck(env2, chRule, step, { fetcher: fetchC, now: t0 + 700e3 });
  assert.match(afterCooldown, /^MATCH · .*after cooldown/);
});

test('watchCheck pauses rule with plain owner note after 3 days of 403 blocked responses', async () => {
  const env = { DB: d1() };
  const saved = await A.save(env, watchRule(parseWatchAsk('watch https://blocked.example/item for changes')));
  const rule = saved.rule;
  const t0 = Date.parse('2026-12-01T00:00:00Z');
  const blockedFetch = async () => new Response('Forbidden', { status: 403 });

  const first = await A.run(env, rule, { tick: true }, 'schedule', { fetcher: blockedFetch, now: t0 });
  assert.equal(first.ok, true);
  assert.equal((await A.get(env, rule.id)).rule.enabled, true);

  const after3Days = await A.run(env, rule, { tick: true }, 'schedule', { fetcher: blockedFetch, now: t0 + BLOCKED_PAUSE_MS + 60e3 });
  assert.equal(after3Days.ok, true);
  assert.match(after3Days.log[0].said, /^Paused: https:\/\/blocked\.example\/item stayed blocked \(HTTP 403\) for 3 days/);
  assert.equal((await A.get(env, rule.id)).rule.enabled, false);
  const st = JSON.parse(env.DB.raw.prepare('SELECT state FROM void_watch_state WHERE rule_id = ?').get(rule.id).state);
  assert.match(st.pausedNote, /stayed blocked/);
  assert.ok(MAX_FETCH_PAGES === 5);
});

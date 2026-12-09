// Subscriptions: trials, cancel, retry days, and a renewal that stays off.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { savePlan, openSub, cancelSub, nextRetry, scheduleRetry, renewSub, queueWinback, RETRY_DAYS } from '../void-live-deploy/lib/layer/commerce-subs.js';
import { receiptToken } from '../void-live-deploy/lib/layer/commerce-receipt.js';
import { onRequest } from '../void-live-deploy/functions/store/subscription/[id].js';

function mem() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), run: async () => db.prepare(sql).run(...a), all: async () => ({ results: db.prepare(sql).all(...a) }), first: async () => db.prepare(sql).get(...a) || null });
  return { prepare: (sql) => stmt(sql), raw: db };
}

test('a plan can trial, cancel, and retry on day 1, 3 and 7 without charging', async () => {
  const db = mem();
  assert.deepEqual(RETRY_DAYS, [1, 3, 7]);
  assert.equal(nextRetry(1), 1);
  assert.equal(nextRetry(4), null);
  assert.equal((await openSub(db, {}, { planId: 'verse-monthly' })).status, 'not enabled');
  await savePlan(db, { id: 'verse-monthly', name: 'Verse monthly', cents: 4900, every: 'month', trial_days: 14 });
  const opened = await openSub(db, { COMMERCE_SUBS: 'on' }, { planId: 'verse-monthly', account: 'buyer-hash', now: '2026-12-01T00:00:00.000Z' });
  assert.equal(opened.status, 'trialing');
  assert.equal(opened.trial_end, '2026-12-15T00:00:00.000Z');
  assert.equal(opened.renew_at, opened.trial_end);
  const retry = await scheduleRetry(db, opened.id, '2026-12-15T00:00:00.000Z');
  assert.equal(retry.days, 1);
  assert.equal((await scheduleRetry(db, opened.id, retry.renew_at)).days, 3);
  assert.equal((await scheduleRetry(db, opened.id, '2026-12-19T00:00:00.000Z')).days, 7);
  assert.equal((await scheduleRetry(db, opened.id, '2026-12-26T00:00:00.000Z')).status, 'stopped');
  let fetched = 0;
  const env = { COMMERCE_SUBS_RENEW: 'off', STRIPE_FETCH: async () => { fetched += 1; return Response.json({ id: 'pi_x' }); }, STRIPE_SECRET_KEY: 'stripe-key' };
  assert.equal((await renewSub(db, env, opened.id, '2026-12-15T00:00:00.000Z')).status, 'not enabled');
  assert.equal(fetched, 0);
  assert.equal((await queueWinback(db, {}, opened.id)).reason, 'off');
  const held = await queueWinback(db, { COMMERCE_WINBACK: 'on' }, opened.id);
  assert.equal(held.sent, false);
  assert.equal(db.raw.prepare('SELECT status FROM commerce_outbox').get().status, 'held');
  assert.equal((await cancelSub(db, opened.id, '2026-12-20T00:00:00.000Z')).ok, true);
  assert.equal(db.raw.prepare('SELECT status FROM commerce_subs').get().status, 'cancelled');
});

test('renewal uses a saved method only when the flag is on', async () => {
  const db = mem();
  await savePlan(db, { id: 'verse-monthly', name: 'Verse monthly', cents: 4900, every: 'month', trial_days: 0 });
  const opened = await openSub(db, { COMMERCE_SUBS: 'on' }, { planId: 'verse-monthly', account: 'buyer-hash', now: '2026-12-01T00:00:00.000Z', customer: 'cus_test', paymentMethod: 'pm_test' });
  assert.equal(opened.status, 'active');
  let body = '';
  const env = { COMMERCE_SUBS_RENEW: 'on', STRIPE_SECRET_KEY: 'stripe-key', STRIPE_FETCH: async (_u, init) => { body = String(init.body); return Response.json({ id: 'pi_ok' }); } };
  const paid = await renewSub(db, env, opened.id, '2026-12-01T00:00:00.000Z');
  assert.equal(paid.status, 'paid');
  assert.match(body, /off_session=true/);
  assert.match(body, /pm_test/);
  assert.equal(db.raw.prepare('SELECT status FROM commerce_subs').get().status, 'active');
});

test('the cancel page needs the token', async () => {
  const db = mem();
  await savePlan(db, { id: 'verse-monthly', name: 'Verse monthly', cents: 1000, every: 'month', trial_days: 0 });
  const opened = await openSub(db, { COMMERCE_SUBS: 'on' }, { planId: 'verse-monthly', account: 'buyer-hash', now: '2026-12-01T00:00:00.000Z' });
  const env = { SALT: 'k', DB: db };
  const token = await receiptToken('k', opened.id);
  const open = (t, method) => onRequest({ request: new Request('https://a-to-mind.com/store/subscription/' + opened.id + '?t=' + t, { method }), env, params: { id: opened.id } });
  assert.equal((await open('nope', 'GET')).status, 404);
  assert.match(await (await open(token, 'GET')).text(), /active/);
  assert.match(await (await open(token, 'POST')).text(), /cancelled/);
});

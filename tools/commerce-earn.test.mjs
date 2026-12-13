// Earned credits are promo, capped, and off by default. A browser claim does not grant.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { adReward, earnStub, refundPromo, grantPromo, arcadeGrant, DAILY_CAP, AD_NETWORKS } from '../void-live-deploy/lib/layer/commerce-earn.js';
import { reportOf } from '../void-live-deploy/lib/layer/commerce-report.js';

function mem() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), run: async () => db.prepare(sql).run(...a), all: async () => ({ results: db.prepare(sql).all(...a) }), first: async () => db.prepare(sql).get(...a) || null });
  return { prepare: (sql) => stmt(sql), raw: db };
}

test('ads are stubs, claims do not grant, and promo does not become cash', async () => {
  assert.ok(AD_NETWORKS.every((n) => n.status === 'stub'));
  assert.equal(adReward({}, { network: 'gam', watched: true }).error, 'a browser claim is not a reward');
  assert.equal(adReward({}, { network: 'gam' }).status, 'not enabled');
  assert.equal(earnStub('survey').status, 'not enabled');
  assert.equal(refundPromo().error, 'promo credits are not cash');
  const db = mem();
  assert.equal((await grantPromo(db, {}, { account: 'credits:buyer:h', cents: 100 })).status, 'not enabled');
  const env = { COMMERCE_EARN: 'on' };
  const granted = await grantPromo(db, env, { account: 'credits:buyer:h', cents: 100, ref: 'ad1', ipHash: 'ip1' });
  assert.equal(granted.ok, true);
  assert.equal(granted.block, false);
  assert.equal(db.raw.prepare("SELECT tag FROM commerce_ledger WHERE ref='ad1'").get().tag, 'promo');
  assert.equal((await grantPromo(db, env, { account: 'credits:buyer:h', cents: DAILY_CAP, ref: 'ad2' })).error, 'daily cap');
});

test('arcade grants are skill-only, once a day, and a shared address is only a signal', async () => {
  const db = mem();
  const env = { COMMERCE_EARN: 'on' };
  assert.equal((await arcadeGrant(db, env, { paidEntry: true, score: 1, maxScore: 10, account: 'a', cents: 10 })).error, 'paid entry is not allowed');
  assert.equal((await arcadeGrant(db, env, { cashOut: true, score: 1, maxScore: 10, account: 'a', cents: 10 })).error, 'no cash prize');
  assert.equal((await arcadeGrant(db, env, { score: 11, maxScore: 10, account: 'a', cents: 10 })).error, 'score rejected');
  const ok = await arcadeGrant(db, env, { score: 8, maxScore: 10, account: 'credits:buyer:a', cents: 20, dayKey: '2026-12-09', ipHash: 'ip-shared' });
  assert.equal(ok.ok, true);
  assert.equal((await arcadeGrant(db, env, { score: 8, maxScore: 10, account: 'credits:buyer:a', cents: 20, dayKey: '2026-12-09' })).error, 'already granted');
  for (let i = 0; i < 9; i++) await grantPromo(db, env, { account: 'credits:buyer:n' + i, cents: 10, ref: 'p' + i, ipHash: 'ip-shared' });
  const flagged = await grantPromo(db, env, { account: 'credits:buyer:late', cents: 10, ref: 'late', ipHash: 'ip-shared' });
  assert.equal(flagged.block, false);
  assert.ok(flagged.risk > 0);
  const entries = db.raw.prepare('SELECT * FROM commerce_ledger').all();
  const report = reportOf([], entries);
  assert.ok(report.promo >= 20);
  assert.ok(report.promo_signals.some((s) => s.block === false && s.risk > 0));
});

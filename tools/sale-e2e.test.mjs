// Checkout is Stripe only, so the old sale ping refuses every POST and writes nothing.
// Earnings still refuse a read without the owner token.
// Run: node --test tools/sale-e2e.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { onRequestPost as ping } from '../void-live-deploy/functions/api/gumroad.js';
import { onRequestGet as earnings } from '../void-live-deploy/functions/api/earnings.js';

const READ = 'owner-read-token-for-tests-0123456789';
function d1() {
  const db = new DatabaseSync(':memory:');
  db.prepare('CREATE TABLE IF NOT EXISTS void_queue (id TEXT PRIMARY KEY, ask TEXT, target TEXT, state TEXT, note TEXT, at TEXT, updated TEXT)').run();
  const stmt = (sql, a = []) => ({ sql, a, bind: (...b) => stmt(sql, b),
    run: async () => { const r = db.prepare(sql).run(...a); return { meta: { changes: Number(r.changes) } }; },
    all: async () => ({ results: db.prepare(sql).all(...a) }),
    first: async (col) => { const r = db.prepare(sql).get(...a) || null; return col ? (r ? r[col] : null) : r; } });
  return { prepare: (sql) => stmt(sql), batch: async (list) => { const out = []; for (const s of list) out.push(await s.run()); return out; }, exec: async (sql) => db.exec(sql), raw: db };
}
const send = (env, body = 'sale_id=sale-1') => ping({ env, request: new Request('https://a-to-mind.com/api/gumroad?k=anything', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body }) });
const read = async (env, token = READ) => { const r = await earnings({ env, request: new Request('https://a-to-mind.com/api/earnings', { headers: token ? { authorization: 'Bearer ' + token } : {} }) }); return { status: r.status }; };

test('the old sale ping is closed and earnings still need the owner token', async () => {
  const DB = d1();
  const r = await send({ DB });
  assert.equal(r.status, 410);
  assert.equal((await r.json()).error, 'checkout unavailable');
  assert.equal((await send({ DB, GUMROAD_PING_KEY: 'ping-key-for-tests' }, 'sale_id=sale-2&price=14900')).status, 410);
  assert.equal(DB.raw.prepare("SELECT name FROM sqlite_master WHERE name = 'void_sales'").get(), undefined, 'a refused ping writes no sale');
  assert.equal((await read({ DB, READ_TOKEN: READ }, null)).status, 401);
  assert.equal((await read({ DB, READ_TOKEN: READ }, 'not-the-token')).status, 401);
});

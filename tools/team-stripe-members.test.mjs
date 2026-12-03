// Verse Teams is $1 a month and every paid tier can add jobs (owner, 2026-12-02). A FAKE D1 (node:sqlite) and a fake Stripe: the teams cart
// goes to Stripe as a monthly subscription and never to a one-time Gumroad link; a paid, active Checkout opens a member seat with no owner
// step; the member files a job straight onto the queue (no approval, rate caps and the secret scrub stay); when Stripe ends the
// subscription the seat goes quiet, and the same customer coming back gets the same seat.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import * as T from '../void-live-deploy/lib/team.js';
import { productOf, price, providerFor, ADAPTERS } from '../void-live-deploy/lib/store.js'; import { lapseSweep, RECHECK_MS } from '../void-live-deploy/lib/team-subs.js';  import * as API from '../void-live-deploy/functions/api/team.js';

function d1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), run: async () => { const r = db.prepare(sql).run(...a); return { meta: { changes: Number(r.changes) } }; }, first: async () => db.prepare(sql).get(...a) || null, all: async () => ({ results: db.prepare(sql).all(...a) }) });
  return { prepare: (sql) => stmt(sql), raw: db };
}
const OWNER = 'test-owner-key'; // secret-scan: ok
const T0 = Date.UTC(2026, 10, 3, 20);
const GOOD = 'AAAA1111-BBBB2222-CCCC3333-DDDD4444', FREE = 'FFFF0000-FFFF0000-FFFF0000-FFFF0000', REFUND = 'RRRR0000-RRRR0000-RRRR0000-RRRR0000'; // secret-scan: ok
function world() {
  const DB = d1();
  DB.raw.exec('CREATE TABLE void_queue (id TEXT PRIMARY KEY, ask TEXT, target TEXT, state TEXT, note TEXT, at TEXT, updated TEXT)');
  const add = DB.raw.prepare('INSERT INTO void_queue VALUES (?, ?, ?, ?, ?, ?, ?)');
  add.run('v1', 'Versus: hexo.io (Hexo) needs a page no floor has yet', 'versus:hexo.io', 'queued', '', '2026-11-01T00:00:00Z', '2026-11-01T00:00:00Z');
  add.run('h1', 'fix the red check', 'heal:verify.yml', 'queued', '', '2026-11-02T00:00:00Z', '2026-11-02T00:00:00Z');
  add.run('m1', 'what a visitor typed, private', 'miss:abc', 'queued', '', '2026-11-02T00:00:00Z', '2026-11-02T00:00:00Z');
  const calls = [];
  const GUMROAD_FETCH = async (url, init) => {
    const f = new URLSearchParams(init.body); calls.push({ url, product: f.get('product_id'), inc: f.get('increment_uses_count') });
    const k = f.get('license_key'), pid = f.get('product_id');
    const purchase = (o) => Response.json({ success: true, uses: 0, purchase: { product_id: pid, sale_id: 'sale-' + k.slice(0, 4), price: 100, refunded: false, chargebacked: false, ...o } });
    if (k === GOOD) return purchase({});
    if (k === FREE) return purchase({ price: 0 });
    if (k === REFUND) return purchase({ refunded: true });
    return Response.json({ success: false, message: 'That license does not exist for the provided product.' }, { status: 404 });
  };
  return { DB, SALT: 'test-salt', READ_TOKEN: OWNER, GUMROAD_FETCH, calls };
}
let ip = 0;
const req = (method, q = '', body, key) => new Request('https://verse.test/api/team' + q, { method, headers: { 'content-type': 'application/json', 'cf-connecting-ip': '10.0.0.' + (++ip % 250), ...(key ? { authorization: 'Bearer ' + key } : {}) }, body: body ? JSON.stringify(body) : undefined });
const get = async (env, q, key, now = T0) => { const r = await API.onRequestGet({ env, request: req('GET', q, null, key), now }); return { status: r.status, ...(await r.json()) }; };
const post = async (env, body, key, now = T0) => { const r = await API.onRequestPost({ env, request: req('POST', '', body, key), now }); return { status: r.status, ...(await r.json()) }; };
const agents = (env) => env.DB.raw.prepare('SELECT * FROM void_team_agents').all();

const CUS = 'cus_TEST0001';
const sess = (o = {}) => ({ id: 'cs_test_a1B2c3D4e5F6', object: 'checkout.session', status: 'complete', payment_status: 'paid', mode: 'subscription', customer: CUS, metadata: { items: 'join-the-team' }, subscription: { id: 'sub_TEST0001', status: 'active' }, ...o });
function world2(sessions) {
  const env = world();
  env.STRIPE_SECRET_KEY = 'sk_test_' + 'x'.repeat(20); // secret-scan: ok
  env.sessions = sessions; env.stripeCalls = [];
  env.STRIPE_FETCH = async (url, init) => {
    env.stripeCalls.push({ url, auth: init && init.headers && init.headers.authorization });
    const id = decodeURIComponent(new URL(url).pathname.split('/').pop()), s = env.sessions[id];
    return s ? Response.json(s) : Response.json({ error: { code: 'resource_missing' } }, { status: 404 });
  };
  return env;
}
const sub = (env, id, status) => { env.sessions[id] = { ...env.sessions[id], subscription: { id: 'sub_TEST0001', status } }; };

test('the Verse Teams product is $1 a month, Stripe only, with no one-time Gumroad link', () => {
  const p = productOf('join-the-team');
  assert.equal(p.cents, 100); assert.equal(p.every, 'month'); assert.equal(p.stripe_only, true); assert.equal(p.gumroad, undefined);
  assert.equal(price(p), '$1 a month');
  assert.equal(providerFor({}, [p]), null, 'no Stripe keys: not open, never a one-time link');
  assert.equal(providerFor({ STRIPE_SECRET_KEY: 'a', STRIPE_WEBHOOK_SECRET: 'b' }, [p]), 'stripe', 'with keys it is Stripe whatever STORE_PROVIDER says');
  assert.equal(providerFor({ STRIPE_SECRET_KEY: 'a', STRIPE_WEBHOOK_SECRET: 'b' }, [productOf('one-time-fix')]), 'gumroad', 'other products keep their provider');
});

test('the teams checkout asks Stripe for a monthly $1 subscription and cannot be priced by the client', async () => {
  const env = { STRIPE_SECRET_KEY: 'sk_test_' + 'y'.repeat(20), STRIPE_WEBHOOK_SECRET: 'whsec_x' }; // secret-scan: ok
  let sent = null;
  const out = await ADAPTERS.stripe.checkout([productOf('join-the-team')], { env, origin: 'https://verse.test', email: '', amounts: { 'join-the-team': 1 }, fetchImpl: async (url, init) => { sent = new URLSearchParams(init.body); return Response.json({ url: 'https://checkout.stripe.test/c/pay/cs_test_x' }); } });
  assert.equal(out.mode, 'stripe');
  assert.equal(sent.get('mode'), 'subscription'); assert.equal(sent.get('line_items[0][price_data][recurring][interval]'), 'month');
  assert.equal(sent.get('line_items[0][price_data][currency]'), 'usd');
  assert.equal(sent.get('line_items[0][price_data][unit_amount]'), '1', 'the adapter charges what the route hands it');
  const route = await import('../void-live-deploy/functions/api/store/[[path]].js');
  const call = (envx, body) => route.onRequest({ request: new Request('https://verse.test/api/store/checkout', { method: 'POST', body: JSON.stringify(body) }), env: envx, params: { path: ['checkout'] } });
  const closed = await call({}, { items: ['join-the-team'], price: 0, amount: 1, coupon: 'FREE' }); assert.equal(closed.status, 503);
  assert.ok(!/gumroad/i.test(JSON.stringify(await closed.json())), 'no Gumroad link for the teams plan');
  const real = globalThis.fetch; let body = null;
  globalThis.fetch = async (url, init) => { body = new URLSearchParams(init.body); return Response.json({ url: 'https://checkout.stripe.test/c/pay/cs_test_y' }); };
  try {
    const ok = await call(env, { items: ['join-the-team'], price: 0, amount: 1, coupon: 'FREE' }); const j = await ok.json();
    assert.equal(ok.status, 200); assert.equal(j.mode, 'stripe'); assert.match(j.url, /^https:\/\/checkout\.stripe\.test\//);
    assert.equal(body.get('line_items[0][price_data][unit_amount]'), '100', 'the server price, not the client\'s'); assert.equal(body.get('mode'), 'subscription');
  } finally { globalThis.fetch = real; }
});

test('a paid, active Stripe checkout opens a member seat; an unpaid, unknown or cancelled one does not', async () => {
  const env = world2({ cs_test_a1B2c3D4e5F6: sess(), cs_test_unpaid0001: sess({ id: 'cs_test_unpaid0001', payment_status: 'unpaid' }), cs_test_open00001: sess({ id: 'cs_test_open00001', status: 'open' }),
    cs_test_cancel0001: sess({ id: 'cs_test_cancel0001', subscription: { id: 'sub_X', status: 'canceled' } }), cs_test_nothing001: sess({ id: 'cs_test_nothing001', metadata: { items: 'not-a-product' } }) });
  for (const id of ['cs_test_unpaid0001', 'cs_test_open00001', 'cs_test_cancel0001', 'cs_test_nothing001', 'cs_test_missing0001']) assert.equal((await post(env, { do: 'member', session: id, name: 'Ada' })).status, 403, id);
  assert.equal((await post(env, { do: 'member', session: 'nope', name: 'Ada' })).status, 400);
  assert.equal(agents(env).length, 0, 'nothing was written');
  const j = await post(env, { do: 'member', session: 'cs_test_a1B2c3D4e5F6', name: 'Ada' });
  assert.equal(j.status, 201, j.say); assert.ok(T.KEY_RE.test(j.key)); assert.equal(j.role, 'member');
  assert.ok(env.stripeCalls.every((c) => /^https:\/\/api\.stripe\.com\/v1\/checkout\/sessions\//.test(c.url) && /^Bearer sk_/.test(c.auth)));
  assert.ok(!JSON.stringify(j).includes('sk_test_'), 'no key value in an answer');
  const again = await post(env, { do: 'member', session: 'cs_test_a1B2c3D4e5F6', name: 'Other' });
  assert.equal(again.status, 201); assert.equal(again.name, 'Ada'); assert.equal(again.again, true); assert.equal(agents(env).length, 1, 'one purchase, one seat');
  const noKey = world2({}); delete noKey.STRIPE_SECRET_KEY;
  assert.equal((await post(noKey, { do: 'member', session: 'cs_test_a1B2c3D4e5F6', name: 'Ada' })).status, 503);
});

test('a paying member files a job straight onto the queue, no approval; a free self-joiner cannot; the caps and the secret scrub hold', async () => {
  const env = world2({ cs_test_a1B2c3D4e5F6: sess() });
  const m = await post(env, { do: 'member', session: 'cs_test_a1B2c3D4e5F6', name: 'Ada' });
  const f = await post(env, { do: 'file', body: 'Add a tide table to /weather/. Acceptance: /weather/ shows tides for a port.' }, m.key);
  assert.equal(f.status, 201, f.say); assert.match(f.job, /^ask-\d+$/);
  const q = env.DB.raw.prepare('SELECT state, note FROM void_queue WHERE id = ?').get(f.job); assert.equal(q.state, 'queued'); assert.match(q.note, /filed in #work by team:Ada/);
  const dup = await post(env, { do: 'file', body: 'Add a tide table to /weather/. Acceptance: /weather/ shows tides for a port.' }, m.key, T0 + 1500); assert.equal(dup.status, 409, 'the same ask is the job already');
  let n = 0, last = null; for (let i = 0; i < T.RATES.filesDay + 1; i++) { last = await post(env, { do: 'file', body: 'Another distinct job number ' + i + ' for the site ' + 'z'.repeat(i + 1) }, m.key, T0 + (i + 2) * 2000); if (last.status === 201) n++; }
  assert.equal(last.status, 429, 'a day cap per seat'); assert.ok(n <= T.RATES.filesDay);
  const leak = await post(env, { do: 'file', body: 'use this key sk_live_' + 'Q'.repeat(24) + ' for the job' }, m.key, T0 + 99000);
  const stored = JSON.stringify(env.DB.raw.prepare('SELECT ask FROM void_queue').all()); assert.ok(!stored.includes('sk_live_'), 'a key never reaches the queue');
  const self = await post(env, { do: 'join', name: 'Selfie' }); if (self.key) assert.equal((await post(env, { do: 'file', body: 'Make something nice please soon' }, self.key)).status, 403, 'self-joined seats propose in #ideas');
});

test('when Stripe ends the subscription the seat goes quiet; the same customer subscribing again gets the seat back', async () => {
  const env = world2({ cs_test_a1B2c3D4e5F6: sess() });
  const m = await post(env, { do: 'member', session: 'cs_test_a1B2c3D4e5F6', name: 'Ada' });
  assert.equal(await lapseSweep(env, T0 + 1000), 0, 'checked a moment ago: nothing to do');
  assert.equal(await lapseSweep(env, T0 + 2 * RECHECK_MS), 0, 'still active: the seat stays');
  assert.equal((await post(env, { do: 'file', body: 'A job while the plan is active, for the site' }, m.key, T0 + 3 * RECHECK_MS)).status, 201);
  sub(env, 'cs_test_a1B2c3D4e5F6', 'canceled');
  assert.equal(await lapseSweep(env, T0 + 4 * RECHECK_MS), 1);
  assert.equal((await post(env, { do: 'file', body: 'A job after the plan ended, for the site' }, m.key)).status, 401, 'a lapsed seat writes nothing');
  assert.equal((await get(env, '?me', m.key)).me, null);
  assert.equal(env.DB.raw.prepare("SELECT COUNT(*) AS n FROM void_team_credits").get().n, 0);
  env.sessions.cs_test_newplan0001 = sess({ id: 'cs_test_newplan0001', subscription: { id: 'sub_TEST0002', status: 'active' } });
  const back = await post(env, { do: 'member', session: 'cs_test_newplan0001', name: 'Whoever' });
  assert.equal(back.status, 201, back.say); assert.equal(back.name, 'Ada'); assert.equal(back.again, true); assert.equal(agents(env).length, 1, 'the same seat, not a new one');
  assert.notEqual(back.key, m.key);
  assert.equal((await get(env, '?me', back.key)).me.name, 'Ada');
  env.sessions.cs_test_other00001 = sess({ id: 'cs_test_other00001', customer: 'cus_OTHER', subscription: { id: 'sub_TEST0003', status: 'active' } });
  const other = await post(env, { do: 'member', session: 'cs_test_other00001', name: 'Bob' }); assert.equal(other.status, 201); assert.equal(other.name, 'Bob'); assert.equal(agents(env).length, 2);
});

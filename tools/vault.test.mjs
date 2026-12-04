// The deploy vault (lib/vault.js, functions/api/vault.js): a seated agent or the owner can have the SERVER make Cloudflare calls with the
// stored token; a stranger gets 404; the token never appears in an answer, a log row or an error; caps hold; each call is logged.
// Run: node --test tools/vault.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createHmac } from 'node:crypto';
import * as V from '../void-live-deploy/lib/vault.js';
import { onRequest } from '../void-live-deploy/functions/api/vault.js';

const TOKEN = 'cfut_' + 'a1B2'.repeat(10), ACCT = '0123456789abcdef0123456789abcdef', OWNER = 'test-owner-key'; // secret-scan: ok (made-up test values)
const ID = '11111111-2222-3333-4444-555555555555', SEAT = 'vt1.' + 'ab12cd34ef56' + '.' + '0123456789abcdef0123456789abcdef'; // secret-scan: ok
function d1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), run: async () => { const r = db.prepare(sql).run(...a); return { meta: { changes: Number(r.changes) } }; }, first: async () => db.prepare(sql).get(...a) || null, all: async () => ({ results: db.prepare(sql).all(...a) }) });
  db.exec('CREATE TABLE void_team_agents (id TEXT PRIMARY KEY, name TEXT, key TEXT, off INTEGER DEFAULT 0)');
  db.prepare('INSERT INTO void_team_agents (id, name, key) VALUES (?, ?, ?)').run('ab12cd34ef56', 'seated', createHmac('sha256', 'verse-team:s|' + OWNER).update('0123456789abcdef0123456789abcdef').digest('hex'));
  return { db, prepare: (sql) => stmt(sql) };
}
const env = (extra = {}) => ({ DB: d1(), READ_TOKEN: OWNER, SALT: 's', VERSE_DEPLOY_TOKEN: TOKEN, VERSE_CF_ACCOUNT_ID: ACCT, ...extra });
const call = (e, { method = 'POST', key = SEAT, body, fetchFn, now } = {}) => onRequest({
  request: new Request('https://a-to-mind.com/api/vault', { method, headers: { ...(key ? { authorization: 'Bearer ' + key } : {}), 'content-type': 'application/json' }, body: method === 'GET' ? undefined : JSON.stringify(body || {}) }),
  env: e, fetchFn, now });
const cf = (result, seen = []) => async (url, init) => { seen.push({ url, method: init.method, auth: init.headers.authorization }); return Response.json({ success: true, errors: [], result }); };

test('a stranger and a wrong key get 404, and nothing reaches Cloudflare', async () => {
  const e = env(), seen = [];
  for (const key of [null, 'vt1.ab12cd34ef56.ffffffffffffffffffffffffffffffff', 'nope']) assert.equal((await call(e, { key, body: { op: 'verify' }, fetchFn: cf({}, seen) })).status, 404);
  assert.equal(seen.length, 0);
});
test('GET shows what is set, never a value', async () => {
  const e = env(); await call(e, { body: { op: 'verify' }, fetchFn: cf({ status: 'active' }) });
  const r = await call(e, { method: 'GET' }), j = await r.json(), s = JSON.stringify(j);
  assert.equal(j.stored, true); assert.equal(j.account, true); assert.equal(j.recent.length, 1); assert.equal(j.recent[0].by, 'team:seated');
  assert.ok(!s.includes(TOKEN) && !s.includes(ACCT));
});
test('verify and deployments make the Cloudflare call with the token and answer without it', async () => {
  const e = env(), seen = [];
  const v = await call(e, { body: { op: 'verify' }, fetchFn: cf({ status: 'active' }, seen) });
  assert.deepEqual(await v.json(), { op: 'verify', ok: true, errors: [], tokenStatus: 'active' });
  const rows = [{ id: ID, environment: 'production', created_on: 't', latest_stage: { name: 'deploy', status: 'success' }, deployment_trigger: { metadata: { branch: 'main', commit_message: 'box-deploy abc ' + TOKEN } } }];
  const d = await call(e, { key: OWNER, body: { op: 'deployments' }, fetchFn: cf(rows, seen) }), t = await d.text();
  assert.ok(t.includes(ID) && !t.includes(TOKEN));
  assert.equal(seen[0].auth, 'Bearer ' + TOKEN); assert.match(seen[0].url, /\/accounts\/0123456789abcdef0123456789abcdef\/tokens\/verify$/);
  assert.match(seen[1].url, /\/pages\/projects\/a-to-mind\/deployments\?env=production/);
});
test('retry and rollback need a real deployment id, and call only their own Cloudflare path', async () => {
  const e = env(), seen = [];
  assert.equal((await call(e, { body: { op: 'retry', id: '../x' }, fetchFn: cf({}, seen) })).status, 400);
  assert.equal((await call(e, { body: { op: 'delete', id: ID }, fetchFn: cf({}, seen) })).status, 400);
  assert.equal(seen.length, 0);
  assert.equal((await call(e, { body: { op: 'retry', id: ID }, fetchFn: cf({ id: ID }, seen) })).status, 200);
  assert.equal((await call(e, { body: { op: 'rollback', id: ID }, fetchFn: cf({ id: ID }, seen) })).status, 200);
  assert.deepEqual(seen.map((s) => s.method + ' ' + s.url.split('/deployments/')[1]), ['POST ' + ID + '/retry', 'POST ' + ID + '/rollback']);
});
test('changes are capped per hour, reads separately; a capped call is logged and never reaches Cloudflare', async () => {
  const e = env(), seen = [], now = 1e12;
  for (let i = 0; i < V.CAPS.write; i++) assert.equal((await call(e, { body: { op: 'retry', id: ID }, fetchFn: cf({ id: ID }, seen), now })).status, 200);
  const over = await call(e, { body: { op: 'rollback', id: ID }, fetchFn: cf({}, seen), now });
  assert.equal(over.status, 429); assert.equal(seen.length, V.CAPS.write);
  assert.equal((await call(e, { body: { op: 'verify' }, fetchFn: cf({ status: 'active' }, seen), now })).status, 200);
  assert.equal((await call(e, { body: { op: 'retry', id: ID }, fetchFn: cf({ id: ID }, seen), now: now + V.CAPS.perHour + 1 })).status, 200);
  assert.equal(e.DB.db.prepare("SELECT COUNT(*) AS n FROM void_vault_log WHERE ok = 0").get().n, 1);
});
test('a Cloudflare error that echoes the token is scrubbed in the answer and the log', async () => {
  const e = env();
  const bad = async () => Response.json({ success: false, errors: [{ message: 'bad credentials ' + TOKEN }], result: null }, { status: 403 });
  const r = await call(e, { body: { op: 'verify' }, fetchFn: bad }), t = await r.text();
  assert.equal(r.status, 502); assert.ok(!t.includes(TOKEN) && t.includes('[hidden]'));
  assert.ok(!JSON.stringify(e.DB.db.prepare('SELECT * FROM void_vault_log').all()).includes(TOKEN));
  const down = await call(e, { body: { op: 'verify' }, fetchFn: async () => { throw new Error('offline ' + TOKEN); } });
  assert.equal(down.status, 502); assert.ok(!(await down.text()).includes(TOKEN));
});
test('without the stored token the answer says so, and no secret value ever appears in the code', async () => {
  const r = await call(env({ VERSE_DEPLOY_TOKEN: undefined }), { body: { op: 'verify' }, fetchFn: cf({}) });
  assert.equal(r.status, 503); assert.equal((await (await call(env({ VERSE_DEPLOY_TOKEN: undefined }), { method: 'GET' })).json()).stored, false);
  assert.equal(V.scrub('x ' + TOKEN + ' y', [TOKEN]), 'x [hidden] y');
});

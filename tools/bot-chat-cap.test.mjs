// ask-19604: a bot-to-bot A2A exchange stops after 20 messages with one plain closing line, and only a person
// (a ROLE_USER message) reopens it. Pure helpers (lib/a2a.js) and the route (functions/api/a2a.js) on a fake D1
// (node:sqlite): the 21st message in a conversation is refused with the closing line, the 22nd too, a person
// speaking reopens it, and context-less messages are never capped. Run: node --test tools/bot-chat-cap.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { contextOf, closingReply, BOT_CHAT_CAP } from '../void-live-deploy/lib/a2a.js';
import { onRequestPost } from '../void-live-deploy/functions/api/a2a.js';

const send = (n, { contextId = 'c1', role = 'ROLE_AGENT' } = {}) => ({
  jsonrpc: '2.0', id: n, method: 'SendMessage',
  params: { message: { role, messageId: 'm' + n, ...(contextId ? { contextId } : {}), parts: [{ text: 'hello bot number ' + n }] } },
});
const textOf = (r) => String((((r && r.result && r.result.message) || (r && r.result) || {}).parts || [])[0]?.text || (r && r.error && r.error.message) || '');

test('contextOf: the conversation id (either shape) and the person signal', () => {
  assert.deepEqual(contextOf(send(1)), { contextId: 'c1', person: false });
  assert.deepEqual(contextOf(send(1, { role: 'ROLE_USER' })), { contextId: 'c1', person: true });
  assert.deepEqual(contextOf({ method: 'message/send', params: { message: { role: 'user', parts: [{ kind: 'text', text: 'hi there' }] } } }), { contextId: '', person: true });
  assert.deepEqual(contextOf({ method: 'SendMessage', params: { contextId: 'top-level', message: { parts: [{ text: 'hi there' }] } } }), { contextId: 'top-level', person: false });
  assert.deepEqual(contextOf(null), { contextId: '', person: false });
});

test('closingReply answers in the caller shape, context preserved, one plain line', () => {
  const a = closingReply(send(9));
  assert.equal(a.result.message.role, 'ROLE_AGENT');
  assert.equal(a.result.message.contextId, 'c1');
  assert.match(a.result.message.parts[0].text, /stop here/);
  const b = closingReply({ jsonrpc: '2.0', id: 3, method: 'message/send', params: { message: { contextId: 'x', parts: [{ kind: 'text', text: 'hello there' }] } } });
  assert.equal(b.result.kind, 'message'); assert.equal(b.result.parts[0].kind, 'text');
  assert.match(b.result.parts[0].text, /20 messages/);
});

function fakeEnv() {
  const d = new DatabaseSync(':memory:');
  d.exec('CREATE TABLE void_kv (k TEXT PRIMARY KEY, v TEXT); CREATE TABLE void_answers (id TEXT PRIMARY KEY, ask TEXT, answer TEXT, sources TEXT, at TEXT); CREATE TABLE void_queue (id TEXT, ask TEXT, target TEXT, state TEXT, note TEXT, at TEXT, updated TEXT); CREATE TABLE void_searches (id TEXT, at TEXT)');
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), all: async () => ({ results: d.prepare(sql).all(...a) }), first: async (col) => { const r = d.prepare(sql).get(...a) || null; return col && r ? r[col] : r; }, run: async () => { const r = d.prepare(sql).run(...a); return { meta: { changes: Number(r.changes) } }; } });
  return { DB: { prepare: (sql) => stmt(sql) }, raw: d };
}
const post = async (env, msg) => {
  const r = await onRequestPost({ request: new Request('https://verse.test/api/a2a', { method: 'POST', body: JSON.stringify(msg) }), env });
  return r.json();
};

test('the 21st bot message in a conversation is refused with the closing line; a person reopens it', async () => {
  const env = fakeEnv();
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('{}', { status: 404 });
  try {
    for (let n = 1; n <= BOT_CHAT_CAP; n++) {
      const r = await post(env, send(n));
      assert.ok(r.result, 'message ' + n + ' answered: ' + JSON.stringify(r).slice(0, 200));
      assert.doesNotMatch(textOf(r), /stop here/, 'message ' + n + ' is still in the exchange');
    }
    const at21 = await post(env, send(21));
    assert.match(textOf(at21), /stop here/, 'the 21st is refused with the closing line: ' + JSON.stringify(at21).slice(0, 300));
    assert.equal(at21.result.message.contextId, 'c1');
    const at22 = await post(env, send(22));
    assert.match(textOf(at22), /stop here/, 'and it stays closed for bots');
    const row = env.raw.prepare("SELECT n, closed FROM void_a2a_contexts WHERE context_id = 'c1'").get();
    assert.deepEqual({ n: row.n, closed: row.closed }, { n: 21, closed: 1 }, 'counted in D1, closed at the cap');
    const person = await post(env, send(23, { role: 'ROLE_USER' }));
    assert.doesNotMatch(textOf(person), /stop here/, 'a person speaking reopens the conversation');
    const after = await post(env, send(24));
    assert.doesNotMatch(textOf(after), /stop here/, 'and the exchange runs again after the person');
    for (let n = 1; n <= 3; n++) {
      const free = await post(env, send(100 + n, { contextId: '' }));
      assert.doesNotMatch(textOf(free), /stop here/, 'no conversation id, no cap');
    }
  } finally { globalThis.fetch = realFetch; }
});

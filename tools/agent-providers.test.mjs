// The agent's real capacity (lib/agent-providers.js, functions/api/agent.js): rotate on 429, park what is spent, never send a visitor (or an agent
// request flagged as carrying visitor content) to a prompt-training free tier, log who answered and what it cost. Run: node --test tools/agent-providers.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import { PROVIDERS, usable, mayUsePrivate, kindOf, answerFree, exhausted, capacityOf, park, parked } from '../void-live-deploy/lib/agent-providers.js';
import { GEMINI_MODELS } from '../void-live-deploy/lib/models.js';
import * as agent from '../void-live-deploy/functions/api/agent.js';

const d1 = () => { const db = new DatabaseSync(':memory:'); const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), run: async () => { db.prepare(sql).run(...a); return {}; }, all: async () => ({ results: db.prepare(sql).all(...a) }), first: async () => db.prepare(sql).get(...a) || null }); return { prepare: (sql) => stmt(sql) }; };
const ok = (text) => new Response(JSON.stringify({ choices: [{ message: { content: text } }] }), { status: 200 });
const msgs = [{ role: 'user', content: 'hi' }];

test('refusals are read by what they say: a daily quota parks the day, a rate limit a minute, an unknown model is skipped', () => {
  assert.equal(kindOf(429, 'Rate limit reached on tokens per day (TPD)'), 'day');
  assert.equal(kindOf(429, 'Rate limit reached on requests per minute (RPM)'), 'minute');
  assert.equal(kindOf(429, 'You exceeded your current quota, PerDay'), 'day');
  assert.equal(kindOf(200, '4006: you have used up your daily free allocation of 10,000 neurons'), 'day');
  assert.equal(kindOf(429, '', 7200), 'day'); assert.equal(kindOf(404, 'model not found'), 'model'); assert.equal(kindOf(500, 'boom'), 'error');
});
test('only providers with a key are used, and prompt-training free tiers only for signed agent or house traffic that is not visitor content', () => {
  const ids = (e, o) => usable(e, o).map((p) => p.id);
  const keys = { GROQ_API_KEY: 'k', GEMINI_API_KEY: 'k', OPENROUTER_API_KEY: 'k' };
  assert.deepEqual(ids({}), []); assert.deepEqual(ids(keys), ['groq']);
  assert.deepEqual(ids({ GROQ_API_KEY: 'k', GEMINI_API_KEY: 'k' }, { owner: true }), ['groq', 'gemini']);
  assert.deepEqual(ids(keys, { agent: true }), ['groq', 'gemini', 'openrouter']);
  assert.deepEqual(ids(keys, { house: true }), ['groq', 'gemini', 'openrouter']);
  assert.deepEqual(ids(keys, { agent: true, visitorContent: true }), ['groq']);
  assert.deepEqual(ids({ GEMINI_API_KEY: 'k', AGENT_PRIVATE_FREE: 'on' }), [], 'the old switch does not send visitor data to a private provider');
  assert.equal(mayUsePrivate({ owner: true }), true); assert.equal(mayUsePrivate({ agent: true, visitorContent: true }), false); assert.equal(mayUsePrivate({}), false);
});
test('every provider is a live entry in the free registry and Gemini takes its models from the one shared list', () => {
  const reg = JSON.parse(fs.readFileSync(new URL('../void-live-deploy/resources/free.json', import.meta.url), 'utf8')).resources;
  for (const p of PROVIDERS) { const r = reg.find((x) => x.id === p.registry); assert.ok(r, p.id + ' is in the registry'); assert.ok(!r.ended, p.id + ' has not ended'); assert.equal(r.access, 'key:' + p.key); assert.equal(Boolean(r.note), p.private, p.id + ': a registry note about prompts means private'); }
  assert.equal(PROVIDERS.find((p) => p.id === 'gemini').models, GEMINI_MODELS);
});
test('rotation: a 429 on one model moves to the next, a daily quota parks it for the day, and the next ask skips it', async () => {
  const env = { DB: d1(), GROQ_API_KEY: 'k' }, calls = [];
  const fetchFn = async (url, o) => { const model = JSON.parse(o.body).model; calls.push(model); return model === 'openai/gpt-oss-120b' ? new Response('tokens per day (TPD)', { status: 429 }) : ok('hello there'); };
  const a = await answerFree(env, msgs, { fetchFn });
  assert.equal(a.text, 'hello there'); assert.equal(a.provider, 'groq'); assert.equal(a.model, 'openai/gpt-oss-20b'); assert.deepEqual(calls, ['openai/gpt-oss-120b', 'openai/gpt-oss-20b']);
  assert.equal(await parked(env, 'groq', 'openai/gpt-oss-120b'), true);
  calls.length = 0; await answerFree(env, msgs, { fetchFn }); assert.deepEqual(calls, ['openai/gpt-oss-20b'], 'the spent model is not asked again today');
});
test('every provider out: nothing answers, the exhausted check says so, and an empty answer counts as a miss, not a reply', async () => {
  const env = { DB: d1(), GROQ_API_KEY: 'k' };
  const none = await answerFree(env, msgs, { fetchFn: async () => new Response('requests per day (RPD)', { status: 429 }) });
  assert.equal(none.text, ''); assert.equal(none.tried.length, 3);
  assert.equal(await exhausted(env), true);
  const e2 = { DB: d1(), GROQ_API_KEY: 'k' }; const blank = await answerFree(e2, msgs, { fetchFn: async () => ok('  ') }); assert.equal(blank.text, '');
});
test('capacity names each provider, whether it is usable, and what it adds, with no key in it', async () => {
  const rows = await capacityOf({ DB: d1(), AI: {}, GROQ_API_KEY: 'sekret-key' });
  assert.deepEqual(rows.map((r) => [r.id, r.reachable]), [['workers-ai', true], ['groq', true], ['gemini', false], ['openrouter', false]]);
  assert.equal(rows[1].answersAvailableToday, 3000); assert.ok(!JSON.stringify(rows).includes('sekret-key'));
});
test('a task is answered by the next provider when Workers AI says its day is spent, and the log says who and what it cost', async () => {
  const env = { DB: d1(), AI: { run: async () => { throw new Error('4006: you have used up your daily free allocation of 10,000 neurons'); } }, GROQ_API_KEY: 'k' }, waits = [];
  const realFetch = globalThis.fetch; globalThis.fetch = async (url) => (String(url).includes('groq') ? ok('Two plus two is four.') : new Response('{}', { status: 404 }));
  try {
    const id = 'taskabcdefgh1234';
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS void_agent_tasks (id TEXT PRIMARY KEY, thread TEXT NOT NULL, ask TEXT NOT NULL, status TEXT NOT NULL, bot TEXT, tier TEXT, steps TEXT NOT NULL, result TEXT, created INTEGER NOT NULL, done INTEGER, seen INTEGER NOT NULL DEFAULT 0)').run();
    await env.DB.prepare('INSERT INTO void_agent_tasks (id, thread, ask, status, steps, created) VALUES (?, ?, ?, ?, ?, ?)').bind(id, 'abcdefghijklmnop1', 'what is 2 plus 2', 'queued', '[]', Date.now()).run();
    await agent.run(env, 'https://x.test', id, 'what is 2 plus 2', 'abcdefghijklmnop1');
    const t = await env.DB.prepare('SELECT status, tier, steps FROM void_agent_tasks WHERE id = ?').bind(id).first();
    assert.equal(t.status, 'done'); assert.equal(t.tier, 'free via groq'); assert.match(t.steps, /Answered by Groq \(openai\/gpt-oss-120b\): free, 0 cents/);
    assert.equal(await parked(env, 'workers-ai', ''), true, 'Workers AI is parked for the day');
    const cap = await capacityOf(env); assert.equal(cap.find((r) => r.id === 'groq').answeredToday, 1);
  } finally { globalThis.fetch = realFetch; }
});
test('the owner key may pin one provider (Workers AI is skipped); a visitor\'s "via" is ignored', async () => {
  const mk = () => ({ DB: d1(), AI: { run: async () => ({ response: 'from workers' }) }, GROQ_API_KEY: 'k', READ_TOKEN: 'owner-key-123456' });
  const realFetch = globalThis.fetch; globalThis.fetch = async (url) => (String(url).includes('groq') ? ok('The three primary colors are red, yellow and blue.') : new Response('{}', { status: 404 }));
  const go = async (env, token, i) => {
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS void_agent_tasks (id TEXT PRIMARY KEY, thread TEXT NOT NULL, ask TEXT NOT NULL, status TEXT NOT NULL, bot TEXT, tier TEXT, steps TEXT NOT NULL, result TEXT, created INTEGER NOT NULL, done INTEGER, seen INTEGER NOT NULL DEFAULT 0)').run();
    const waits = [], res = await agent.onRequestPost({ env, waitUntil: (p) => waits.push(p), request: new Request('https://x.test/api/agent', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '9.9.9.9', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify({ thread: 'abcdefghijklmnop' + i, ask: 'name three primary colors', via: 'groq' }) }) });
    const j = await res.json(); await Promise.allSettled(waits);
    return env.DB.prepare('SELECT status, tier, result FROM void_agent_tasks WHERE id = ?').bind(j.id).first();
  };
  try {
    const owner = await go(mk(), 'owner-key-123456', 1); assert.equal(owner.tier, 'free via groq'); assert.match(owner.result, /red, yellow and blue/);
    const visitor = await go(mk(), '', 2); assert.equal(visitor.tier, 'free via workers-ai', 'no key, no pin');
  } finally { globalThis.fetch = realFetch; }
});

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function seatKey(env, id = 'aabbccddeeff', secret = '0123456789abcdef0123456789abcdef') {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey('raw', enc.encode('verse-team:' + (env.SALT || '') + '|' + (env.READ_TOKEN || '')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const hashed = hex(await crypto.subtle.sign('HMAC', k, enc.encode(secret)));
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS void_team_agents (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, about TEXT NOT NULL DEFAULT '', key TEXT NOT NULL, joined INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0, off INTEGER NOT NULL DEFAULT 0, auto INTEGER NOT NULL DEFAULT 1, job TEXT, job_at INTEGER, thread INTEGER, done INTEGER NOT NULL DEFAULT 0, day INTEGER NOT NULL DEFAULT 0, posts INTEGER NOT NULL DEFAULT 0, last_post INTEGER NOT NULL DEFAULT 0, skip TEXT NOT NULL DEFAULT '')").run();
  await env.DB.prepare('INSERT INTO void_team_agents (id, name, key, joined, off) VALUES (?, ?, ?, ?, 0)').bind(id, 'Stack', hashed, Date.now()).run();
  return 'vt1.' + id + '.' + secret;
}
const hostsOf = (urls) => [...new Set(urls.map((u) => { try { return new URL(u).host; } catch { return ''; } }).filter(Boolean))];

test('a team-agent ask whose primary fails falls through to Gemini or OpenRouter; a visitor, or an agent carrying visitor content, never does', async () => {
  const keys = { GROQ_API_KEY: 'k', GEMINI_API_KEY: 'k', OPENROUTER_API_KEY: 'k' };
  // unit: Groq is spent, the next signed-agent rung is Gemini; visitor and flagged-visitor traffic stop at Groq
  const spent = { DB: d1(), ...keys };
  const seen = [];
  const fetchFn = async (url, o) => {
    seen.push(String(url));
    const model = JSON.parse(o.body).model;
    if (String(url).includes('groq')) return new Response('tokens per day (TPD)', { status: 429 });
    if (String(url).includes('generativelanguage') || String(url).includes('openrouter')) return ok('signed-lane answer about four.');
    return new Response('{}', { status: 404 });
  };
  const agentHit = await answerFree(spent, msgs, { agent: true, fetchFn });
  assert.equal(agentHit.text, 'signed-lane answer about four.');
  assert.equal(agentHit.provider, 'gemini');
  assert.ok(hostsOf(seen).some((h) => h.includes('generativelanguage.googleapis.com')), 'an agent whose primary free rung fails reaches Gemini');
  seen.length = 0;
  const visitorHit = await answerFree({ DB: d1(), ...keys }, msgs, { fetchFn });
  assert.equal(visitorHit.text, '');
  assert.ok(!hostsOf(seen).some((h) => /googleapis|openrouter/.test(h)), 'a visitor never reaches Gemini or OpenRouter');
  seen.length = 0;
  const relayed = await answerFree({ DB: d1(), ...keys }, msgs, { agent: true, visitorContent: true, fetchFn });
  assert.equal(relayed.text, '');
  assert.ok(!hostsOf(seen).some((h) => /googleapis|openrouter/.test(h)), 'an agent request flagged as carrying visitor content never reaches them');

  // the same three cases through POST /api/agent, with Workers AI out so the free chain is what answers
  const go = async ({ token = '', body = {}, ip = '8.8.8.8' } = {}) => {
    const env = { DB: d1(), SALT: 's', AI: { run: async () => { throw new Error('4006: you have used up your daily free allocation of 10,000 neurons'); } }, ...keys };
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS void_agent_tasks (id TEXT PRIMARY KEY, thread TEXT NOT NULL, ask TEXT NOT NULL, status TEXT NOT NULL, bot TEXT, tier TEXT, steps TEXT NOT NULL, result TEXT, created INTEGER NOT NULL, done INTEGER, seen INTEGER NOT NULL DEFAULT 0)').run();
    const key = token === 'seat' ? await seatKey(env) : token;
    const hits = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (url, o) => { hits.push(String(url)); return fetchFn(url, o); };
    const waits = [];
    try {
      const res = await agent.onRequestPost({ env, waitUntil: (p) => waits.push(p), request: new Request('https://x.test/api/agent', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip, ...(key ? { authorization: 'Bearer ' + key } : {}) }, body: JSON.stringify({ thread: 'abcdefghijklmnopxy', ask: 'what is two plus two', ...body }) }) });
      const j = await res.json();
      await Promise.allSettled(waits);
      const t = j.id ? await env.DB.prepare('SELECT status, tier, steps FROM void_agent_tasks WHERE id = ?').bind(j.id).first() : null;
      return { status: res.status, j, t, hosts: hostsOf(hits) };
    } finally { globalThis.fetch = realFetch; }
  };
  const asAgent = await go({ token: 'seat' });
  assert.equal(asAgent.status, 200); assert.equal(asAgent.t.status, 'done');
  assert.equal(asAgent.t.tier, 'free via gemini');
  assert.ok(asAgent.hosts.some((h) => h.includes('generativelanguage.googleapis.com')));
  const asVisitor = await go({ ip: '2.2.2.2' });
  assert.equal(asVisitor.status, 200);
  assert.ok(asVisitor.t.status === 'failed' || (asVisitor.t.tier && !/gemini|openrouter/.test(asVisitor.t.tier)));
  assert.ok(!asVisitor.hosts.some((h) => /googleapis|openrouter/.test(h)), 'visitor POST never calls Gemini or OpenRouter');
  const asRelay = await go({ token: 'seat', body: { visitorContent: true }, ip: '3.3.3.3' });
  assert.equal(asRelay.status, 200);
  assert.ok(!asRelay.hosts.some((h) => /googleapis|openrouter/.test(h)), 'flagged visitor-content POST never calls Gemini or OpenRouter');
  assert.ok(asRelay.t.status === 'failed' || (asRelay.t.tier && !/gemini|openrouter/.test(asRelay.t.tier)));
});

// Tests for verse-runner.mjs always-on daemon loop, CAS merge lock contention, and verified CR transitions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { onRequest } from '../void-live-deploy/functions/code/[[path]].js';
import { push } from './codestore.mjs';
import { runOnce, runLoop, acquireLock, releaseLock } from './verse-runner.mjs';

const OWNER = 'test-owner-key'; // secret-scan: ok
function d1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({
    bind: (...b) => stmt(sql, b),
    run: async () => { const r = db.prepare(sql).run(...a); return { meta: { changes: Number(r.changes) } }; },
    first: async () => db.prepare(sql).get(...a) || null,
    all: async () => ({ results: db.prepare(sql).all(...a) }),
  });
  return { prepare: (sql) => stmt(sql) };
}
function r2() {
  const m = new Map();
  return { m, head: async (k) => (m.has(k) ? { size: m.get(k).length } : null), get: async (k) => (m.has(k) ? { size: m.get(k).length, body: m.get(k) } : null), put: async (k, v) => { m.set(k, Buffer.from(v)); } };
}
async function serve(env) {
  const srv = createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c);
    const url = new URL(req.url, 'http://x'), parts = url.pathname.replace(/^\/code\//, '').split('/').filter(Boolean);
    const request = new Request('http://x' + req.url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) });
    const r = await onRequest({ request, env, params: { path: parts }, fetchFn: async () => new Response('', { status: 503 }) });
    res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer()));
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  return { srv, url: 'http://127.0.0.1:' + srv.address().port + '/code/verse.git' };
}
const g = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8' }).trim();

test('runLoop survives transient tick errors and stops at maxRuns', async () => {
  let n = 0;
  const logs = [];
  const res = await runLoop({
    everyMs: 5,
    maxRuns: 3,
    say: (s) => logs.push(s),
    once: async () => { n++; if (n === 1) throw new Error('transient network blip'); return { ok: true, idle: true }; },
  });
  assert.equal(res.runs, 3);
  assert.equal(res.errors, 1);
  assert.ok(logs.some((l) => /transient network blip/.test(l)));
});

test('runOnce honors merge lock contention (409) and transitions CR to verified once lock is released', async () => {
  const env = { DB: d1(), CODE: r2(), READ_TOKEN: OWNER, SALT: 's' };
  const { srv, url } = await serve(env);
  const keepUrl = process.env.CODE_URL;
  const keepCfTok = process.env.CLOUDFLARE_API_TOKEN;
  const keepCfAcc = process.env.CLOUDFLARE_ACCOUNT_ID;
  process.env.CODE_URL = url;
  process.env.CLOUDFLARE_API_TOKEN = 'test-cf-tok'; // secret-scan: ok
  process.env.CLOUDFLARE_ACCOUNT_ID = 'test-cf-acc';
  const src = mkdtempSync(join(tmpdir(), 'vr-daemon-'));
  try {
    g(src, 'init', '-q', '-b', 'main');
    g(src, 'config', 'user.email', 't@t');
    g(src, 'config', 'user.name', 't');
    writeFileSync(join(src, 'a.txt'), 'one\n');
    g(src, 'add', '.');
    g(src, 'commit', '-qm', 'base');
    await push({ key: OWNER, ref: 'main', to: 'main', cwd: src });

    writeFileSync(join(src, 'a.txt'), 'two\n');
    g(src, 'add', '.');
    g(src, 'commit', '-qm', 'change');
    await push({ key: OWNER, ref: 'HEAD', to: 'cr/test-verify', cwd: src });

    const passGates = (cmd, args, opts) => (cmd !== 'git' ? { ok: true, out: 'ok' } : { ok: true, out: execFileSync(cmd, args, { encoding: 'utf8', ...opts }) });
    const fakeFetch = async (u, init) => {
      const s = String(u);
      if (s.includes('/deployments?env=production')) return new Response(JSON.stringify({ success: true, result: [{ id: 'dep-verify123', url: 'https://a-to-mind.com' }] }));
      if (s.includes('/api/health')) return new Response(JSON.stringify({ ok: true }));
      return fetch(u, init);
    };

    const held = await acquireLock(OWNER, { holder: 'other-runner' });
    assert.equal(held.ok, true);
    // the deploy is tools/box-deploy.mjs with the machine's wrangler login (no Cloudflare API token); here it stands in, proven live
    const deployFn = async () => ({ ok: true, deployed: true, deployment: 'dep-verify123', url: 'https://dep-verify123.a-to-mind.pages.dev' });
    const r1 = await runOnce({ key: OWNER, f: fakeFetch, run: passGates, say: () => {}, deployFn });
    assert.equal(r1.contended, true);

    await releaseLock(OWNER, held.token);
    const r2res = await runOnce({ key: OWNER, f: fakeFetch, run: passGates, say: () => {}, deployFn });
    assert.equal(r2res.ok, true);
    assert.equal(r2res.deployment, 'dep-verify123');

    const crRes = await fetch(url + '/crs/test-verify', { headers: { authorization: 'Bearer ' + OWNER } }).then((x) => x.json());
    assert.equal(crRes.cr.state, 'verified');
    assert.equal(crRes.cr.deploy_id, 'dep-verify123');

    const afterLk = await acquireLock(OWNER, { holder: 'next-runner' });
    assert.equal(afterLk.ok, true);
  } finally {
    if (keepUrl === undefined) delete process.env.CODE_URL; else process.env.CODE_URL = keepUrl;
    if (keepCfTok === undefined) delete process.env.CLOUDFLARE_API_TOKEN; else process.env.CLOUDFLARE_API_TOKEN = keepCfTok;
    if (keepCfAcc === undefined) delete process.env.CLOUDFLARE_ACCOUNT_ID; else process.env.CLOUDFLARE_ACCOUNT_ID = keepCfAcc;
    srv.close();
    rmSync(src, { recursive: true, force: true });
  }
});


test('expired merge lock does not block: stale running checks are flipped to red on status', async () => {
  const env = { DB: d1(), CODE: r2(), READ_TOKEN: OWNER, SALT: 's' };
  const { srv, url } = await serve(env);
  try {
    await fetch(url + '/status', { headers: { authorization: 'Bearer ' + OWNER } }); // init tables
    const now = Date.now();
    await env.DB.prepare('INSERT INTO void_code_checks (at, ref, sha, state, summary, by) VALUES (?, ?, ?, ?, ?, ?)').bind(now - 120_000, 'refs/heads/cr/stale', 'a'.repeat(40), 'running', 'in flight', 'runner').run();
    await env.DB.prepare('INSERT INTO void_code_merge_lock (branch, holder, token, acquired_at, expires_at) VALUES (?, ?, ?, ?, ?)').bind('main', 'dead-runner', 'lk-old', now - 600_000, now - 60_000).run();
    const st = await (await fetch(url + '/status', { headers: { authorization: 'Bearer ' + OWNER } })).json();
    assert.equal(st.lock, null);
    const row = st.checks.find((c) => c.ref === 'refs/heads/cr/stale');
    assert.ok(row, 'stale check present');
    assert.equal(row.state, 'red');
    assert.match(row.summary, /lease expired/i);
  } finally { srv.close(); }
});

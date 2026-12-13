// Tests for canonical Change Request model (void_code_cr), CR status API, CR ownership guard, check invalidation on new push, and CAS merge lock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as C from '../void-live-deploy/lib/codestore.js';
import { onRequest } from '../void-live-deploy/functions/code/[[path]].js';
import { push } from './codestore.mjs';

const OWNER = 'test-owner-key'; // secret-scan: ok
const ALICE_KEY = 'vt1.alice-test-key-0000000000000000'; // secret-scan: ok
const BOB_KEY = 'vt1.bob-test-key-000000000000000000'; // secret-scan: ok

function d1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({
    bind: (...b) => stmt(sql, b),
    run: async () => { const r = db.prepare(sql).run(...a); return { meta: { changes: Number(r.changes) } }; },
    first: async () => db.prepare(sql).get(...a) || null,
    all: async () => ({ results: db.prepare(sql).all(...a) }),
  });
  return { raw: db, prepare: (sql) => stmt(sql) };
}
function r2() {
  const m = new Map();
  return { m, head: async (k) => (m.has(k) ? { size: m.get(k).length } : null), get: async (k) => (m.has(k) ? { size: m.get(k).length, body: m.get(k) } : null), put: async (k, v) => { m.set(k, Buffer.from(v)); } };
}

async function seedAgent(env, name) {
  const { onRequestPost: teamPost } = await import('../void-live-deploy/functions/api/team.js');
  const r = await teamPost({ request: new Request('https://a-to-mind.com/api/team', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ do: 'join', name }) }), env });
  const j = await r.json();
  if (!j.ok || !j.key) throw new Error('seedAgent failed: ' + JSON.stringify(j));
  return j.key;
}

async function serve(env, getNow = () => Date.now()) {
  const srv = createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c);
    const url = new URL(req.url, 'http://x'), parts = url.pathname.replace(/^\/code\//, '').split('/').filter(Boolean);
    const request = new Request('http://x' + req.url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) });
    const r = await onRequest({ request, env, params: { path: parts }, fetchFn: async () => new Response('', { status: 503 }), now: getNow() });
    res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer()));
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  return { srv, url: 'http://127.0.0.1:' + srv.address().port + '/code/verse.git' };
}
const g = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8' }).trim();

test('pure CR and merge-lock validators', () => {
  assert.equal(C.crIdOf('refs/heads/cr/alice/fix-1'), 'alice/fix-1');
  assert.equal(C.crRefFrom('alice/fix-1'), 'refs/heads/cr/alice/fix-1');
  assert.equal(C.crOf({ ref: 'cr/alice/fix-1', title: 'Fix x', job_id: 'j1', proposal_id: 'p1' }).ok, true);
  assert.equal(C.crOf({ ref: 'main' }).ok, false);
  assert.equal(C.crPatchOf({ state: 'verified', verdict: 'smoke ok' }).ok, true);
  assert.equal(C.crPatchOf({ state: 'bogus' }).ok, false);
  assert.equal(C.lockReqOf({ action: 'acquire', holder: 'r1' }).ok, true);
  assert.equal(C.lockReqOf({ action: 'release' }).ok, false);
});

test('CR lifecycle, cross-seat ownership protection, check invalidation on new push, and CAS merge lock', async () => {
  let now = 1_700_000_000_000;
  const env = { DB: d1(), CODE: r2(), READ_TOKEN: OWNER, SALT: 'test-salt' };
  const ALICE_KEY = await seedAgent(env, 'Alice');
  const BOB_KEY = await seedAgent(env, 'Bob');
  const { srv, url } = await serve(env, () => now);
  const keepUrl = process.env.CODE_URL;
  process.env.CODE_URL = url;
  const repoDir = mkdtempSync(join(tmpdir(), 'cr-test-'));
  const api = (p, key, init = {}) => fetch(url + p, { ...init, headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json', ...(init.headers || {}) } });
  try {
    g(repoDir, 'init', '-q', '-b', 'main');
    g(repoDir, 'config', 'user.email', 'a@t');
    g(repoDir, 'config', 'user.name', 'Alice');
    writeFileSync(join(repoDir, 'f.txt'), 'v1\n');
    g(repoDir, 'add', '.');
    g(repoDir, 'commit', '-qm', 'base');
    await push({ key: OWNER, ref: 'main', to: 'main', cwd: repoDir });

    // Alice pushes cr/alice/fix-1 -> auto-creates void_code_cr
    writeFileSync(join(repoDir, 'f.txt'), 'v2\n');
    g(repoDir, 'add', '.');
    g(repoDir, 'commit', '-qm', 'alice fix');
    const p1 = await push({ key: ALICE_KEY, ref: 'HEAD', to: 'cr/alice/fix-1', cwd: repoDir });

    // Alice registers title/job/proposal metadata on the CR
    const reg = await api('/crs', ALICE_KEY, { method: 'POST', body: JSON.stringify({ ref: 'cr/alice/fix-1', title: 'Fix f.txt', job_id: 'job-1', proposal_id: 'prop-1' }) });
    assert.equal(reg.status, 200);

    // Any agent can read CR status by id or proposal_id
    const got = await (await api('/crs/prop-1', BOB_KEY)).json();
    assert.equal(got.ok, true);
    assert.equal(got.cr.id, 'alice/fix-1');
    assert.equal(got.cr.author, 'team:Alice');
    assert.equal(got.cr.head_sha, p1.sha);
    assert.equal(got.cr.state, 'submitted');

    // Cross-seat overwrite protection: Bob cannot push to Alice's CR ref
    writeFileSync(join(repoDir, 'f.txt'), 'v3-bob\n');
    g(repoDir, 'add', '.');
    g(repoDir, 'commit', '-qm', 'bob hijack');
    await assert.rejects(() => push({ key: BOB_KEY, ref: 'HEAD', to: 'cr/alice/fix-1', cwd: repoDir }), /403/);

    // Runner marks check green on p1.sha -> CR transitions to green
    const ck = await api('/checks', OWNER, { method: 'POST', body: JSON.stringify({ ref: 'refs/heads/cr/alice/fix-1', sha: p1.sha, state: 'green', summary: 'all gates passed' }) });
    assert.equal(ck.status, 201);
    const afterGreen = await (await api('/crs/' + encodeURIComponent('alice/fix-1'), ALICE_KEY)).json();
    assert.equal(afterGreen.cr.state, 'green');
    assert.equal(afterGreen.cr.check_state, 'green');

    // Alice pushes a new commit -> stale green check is invalidated back to submitted
    const p2 = await push({ key: ALICE_KEY, ref: 'HEAD', to: 'cr/alice/fix-1', cwd: repoDir });
    const afterPush2 = await (await api('/crs/' + encodeURIComponent('alice/fix-1'), ALICE_KEY)).json();
    assert.equal(afterPush2.cr.head_sha, p2.sha);
    assert.equal(afterPush2.cr.state, 'submitted');
    assert.equal(afterPush2.cr.check_state, '');

    // Merge lock CAS: acquire, contend 409, renew, release, and TTL expiry takeover
    const lk1 = await (await api('/lock', OWNER, { method: 'POST', body: JSON.stringify({ action: 'acquire', branch: 'main', holder: 'runner-1', ttlMs: 60000 }) })).json();
    assert.equal(lk1.ok, true);
    assert.ok(lk1.token);

    const lk2 = await api('/lock', OWNER, { method: 'POST', body: JSON.stringify({ action: 'acquire', branch: 'main', holder: 'runner-2', ttlMs: 60000 }) });
    assert.equal(lk2.status, 409);

    const rn = await (await api('/lock', OWNER, { method: 'POST', body: JSON.stringify({ action: 'renew', branch: 'main', token: lk1.token, ttlMs: 120000 }) })).json();
    assert.equal(rn.ok, true);

    // Runner records merge + deploy + verified state on CR
    const mPatch = await (await api('/crs/' + encodeURIComponent('alice/fix-1'), OWNER, { method: 'PATCH', body: JSON.stringify({ state: 'merging', merge_sha: p2.sha }) })).json();
    assert.equal(mPatch.cr.state, 'merging');
    const dep = await api('/deploys', OWNER, { method: 'POST', body: JSON.stringify({ sha: p2.sha, deployment: 'dep-abc1234', state: 'live', url: 'https://a-to-mind.com/' }) });
    assert.equal(dep.status, 201);
    const afterDep = await (await api('/crs/' + encodeURIComponent('alice/fix-1'), ALICE_KEY)).json();
    assert.equal(afterDep.cr.state, 'deployed');
    assert.equal(afterDep.cr.deploy_id, 'dep-abc1234');

    // Release lock -> runner-2 can acquire immediately
    const rel = await (await api('/lock', OWNER, { method: 'POST', body: JSON.stringify({ action: 'release', branch: 'main', token: lk1.token }) })).json();
    assert.equal(rel.released, true);
    const lk3 = await api('/lock', OWNER, { method: 'POST', body: JSON.stringify({ action: 'acquire', branch: 'main', holder: 'runner-2', ttlMs: 30000 }) });
    assert.equal(lk3.status, 201);

    // Expire lock -> runner-3 takes over cleanly
    now += 31000;
    const lk4 = await api('/lock', OWNER, { method: 'POST', body: JSON.stringify({ action: 'acquire', branch: 'main', holder: 'runner-3', ttlMs: 30000 }) });
    assert.equal(lk4.status, 201);

    // Runner registration rejects raw vr1 keys, accepts sha-256, authenticates vr1 runner key, and expires stale leases
    const runnerKey = 'vr1.box-runner.' + 'a'.repeat(64); // secret-scan: ok
    const badKey = 'vr1.box-runner.' + 'b'.repeat(64); // secret-scan: ok
    assert.equal((await api('/runners', ALICE_KEY, { method: 'POST', body: JSON.stringify({ name: 'box-runner', hash: 'c'.repeat(64) }) })).status, 403);
    assert.equal((await api('/runners', OWNER, { method: 'POST', body: JSON.stringify({ name: 'box-runner', hash: runnerKey }) })).status, 400);
    const runnerHash = await C.sha256Hex(runnerKey);
    assert.equal((await api('/runners', OWNER, { method: 'POST', body: JSON.stringify({ name: 'box-runner', hash: runnerHash }) })).status, 201);
    assert.equal((await api('/status', badKey)).status, 404);
    assert.equal((await api('/status', runnerKey)).status, 200);

    // Release runner-3 lock, mark CR checking/running, advance past 3 min -> /status clears zombie checking CR and running check
    const lk4j = await lk4.json();
    await api('/lock', runnerKey, { method: 'POST', body: JSON.stringify({ action: 'release', branch: 'main', token: lk4j.token }) });
    await api('/checks', runnerKey, { method: 'POST', body: JSON.stringify({ ref: 'refs/heads/cr/alice/fix-1', sha: p2.sha, state: 'running', summary: 'clone starting' }) });
    const mid = await (await api('/crs/' + encodeURIComponent('alice/fix-1'), runnerKey)).json();
    assert.equal(mid.cr.state, 'checking');
    now += 3 * 60 * 1000 + 1000;
    const stAfter = await (await api('/status', runnerKey)).json();
    assert.equal(stAfter.ok, true);
    const expiredCr = await (await api('/crs/' + encodeURIComponent('alice/fix-1'), runnerKey)).json();
    assert.equal(expiredCr.cr.state, 'submitted');
    assert.equal(expiredCr.cr.check_summary, 'runner lease expired; retrying');
    assert.equal(stAfter.latest_checks.find((c) => c.ref === 'refs/heads/cr/alice/fix-1').state, 'red');
  } finally {
    if (keepUrl === undefined) delete process.env.CODE_URL; else process.env.CODE_URL = keepUrl;
    srv.close();
    rmSync(repoDir, { recursive: true, force: true });
  }
});

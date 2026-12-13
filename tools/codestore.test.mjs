// Verse's code store (lib/codestore.js, functions/code/[[path]].js, tools/codestore.mjs): with a FAKE R2 and D1, a real git repository is
// pushed into the store, cloned back over git's own HTTP client, pushed again with only the new commits, and the clone fetches them.
// A stranger gets 404 for everything; a bad pack and a stale ref update are refused; a team agent may only mirror GitHub's main.
// Run: node --test tools/codestore.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:http';
import { execFileSync, execFile, spawnSync } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as C from '../void-live-deploy/lib/codestore.js';
import { onRequest } from '../void-live-deploy/functions/code/[[path]].js';
import { push, clone } from './codestore.mjs';

const OWNER = 'test-owner-key'; // secret-scan: ok
function d1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), run: async () => { const r = db.prepare(sql).run(...a); return { meta: { changes: Number(r.changes) } }; }, first: async () => db.prepare(sql).get(...a) || null, all: async () => ({ results: db.prepare(sql).all(...a) }) });
  return { prepare: (sql) => stmt(sql) };
}
function r2() {
  const m = new Map();
  return { m, head: async (k) => (m.has(k) ? { size: m.get(k).length } : null), get: async (k) => (m.has(k) ? { size: m.get(k).length, body: m.get(k) } : null), put: async (k, v) => { m.set(k, Buffer.from(v)); } };
}
const env = () => ({ DB: d1(), CODE: r2(), READ_TOKEN: OWNER, SALT: 's' });
const offline = async () => new Response('', { status: 503 });

// a local server that hands every request to the Pages function, as Cloudflare would
async function serve(e, fetchFn = offline) {
  const srv = createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c);
    const url = new URL(req.url, 'http://x'), parts = url.pathname.replace(/^\/code\//, '').split('/').filter(Boolean);
    const request = new Request('http://x' + req.url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) });
    const r = await onRequest({ request, env: e, params: { path: parts }, fetchFn });
    res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer()));
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  return { srv, url: 'http://127.0.0.1:' + srv.address().port + '/code/verse.git' };
}
const g = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8' }).trim();
function repo() {
  const d = mkdtempSync(join(tmpdir(), 'cs-src-'));
  g(d, 'init', '-q', '-b', 'main'); g(d, 'config', 'user.email', 't@t'); g(d, 'config', 'user.name', 't');
  writeFileSync(join(d, 'a.txt'), 'one\n'); g(d, 'add', '.'); g(d, 'commit', '-qm', 'one');
  return d;
}

test('pure rules: pack names, headers, ref updates, the files git reads', () => {
  assert.deepEqual(C.packFile('pack-' + 'a'.repeat(40) + '.idx'), { name: 'pack-' + 'a'.repeat(40), kind: 'idx' });
  assert.equal(C.packFile('../pack-x.pack'), null);
  assert.ok(C.headOk('pack', Buffer.from('PACK\0\0\0\x02rest'))); assert.ok(!C.headOk('pack', Buffer.from('# v2 git bundle')));
  assert.ok(C.headOk('idx', Buffer.from([0xff, 0x74, 0x4f, 0x63, 0, 0, 0, 2, 9])));
  assert.equal(C.refUpdate({ new: 'zz' }).ok, false);
  assert.equal(C.refUpdate({ new: 'b'.repeat(40), packs: ['pack-' + 'c'.repeat(40)] }).old, C.ZERO);
  assert.equal(C.infoRefs([{ name: 'refs/heads/main', sha: 'b'.repeat(40) }]), 'b'.repeat(40) + '\trefs/heads/main\n');
  assert.equal(C.mainOf('001e# service=git-upload-pack\n0000' + '0155' + 'd'.repeat(40) + ' HEAD\0caps\n003f' + 'e'.repeat(40) + ' refs/heads/main\n'), 'e'.repeat(40));
  assert.equal(C.syncOf(null, 'x'), 'empty'); assert.equal(C.syncOf('x', 'x'), 'same'); assert.equal(C.syncOf('x', null), 'unknown');
});

test('a stranger gets 404 for status and every write', async () => {
  const e = env();
  for (const [m, p] of [['GET', 'verse.git/status'], ['GET', 'verse.git/crs'], ['POST', 'verse.git/refs'], ['PUT', 'verse.git/objects/pack/pack-' + 'a'.repeat(40) + '.pack']]) {
    const r = await onRequest({ request: new Request('http://x/code/' + p, { method: m, body: m === 'GET' ? undefined : 'x' }), env: e, params: { path: p.split('/') }, fetchFn: offline });
    assert.equal(r.status, 404, m + ' ' + p);
  }
});

test('a stranger can clone main with no key and sees main only; status, every write and every other ref still need a key', async () => {
  const e = env(), { srv, url } = await serve(e), src = repo(), out = mkdtempSync(join(tmpdir(), 'cs-pub-'));
  const prev = process.env.CODE_URL; process.env.CODE_URL = url;
  try {
    const first = await push({ key: OWNER, cwd: src });
    writeFileSync(join(src, 'cr.txt'), 'a change request\n'); g(src, 'add', '.'); g(src, 'commit', '-qm', 'cr');
    const cr = await push({ key: OWNER, cwd: src, to: 'cr/x/y' });
    const anon = { ...process.env, GIT_TERMINAL_PROMPT: '0' };
    await promisify(execFile)('git', ['clone', '-q', url, join(out, 'anon')], { env: anon });
    assert.equal(g(join(out, 'anon'), 'rev-parse', 'HEAD'), first.sha, 'an anonymous clone is main');
    g(join(out, 'anon'), 'fsck', '--full');
    const refs = await (await fetch(url + '/info/refs')).text();
    assert.equal(refs, first.sha + '\trefs/heads/main\n', 'a stranger is told about main and no other ref');
    const keyed = await (await fetch(url + '/info/refs', { headers: { authorization: 'Bearer ' + OWNER } })).text();
    assert.match(keyed, new RegExp(cr.sha + '\\trefs/heads/cr/x/y'), 'a keyed caller still sees the change request');
    const pack = 'pack-' + 'c'.repeat(40);
    const anonCases = [
      ['GET', '/info/refs', 200], ['GET', '/HEAD', 200], ['GET', '/objects/info/packs', 200],
      ['GET', '/status', 404], ['GET', '/crs', 404], ['GET', '/objects/pack/' + pack + '.pack', 404 /* not stored, not a leak */],
      ['GET', '/objects/pack/../status', 404], ['POST', '/refs', 404], ['POST', '/checks', 404], ['POST', '/deploys', 404],
      ['PUT', '/objects/pack/' + pack + '.pack', 404], ['DELETE', '/info/refs', 404],
    ];
    for (const [m, p, want] of anonCases) {
      const r = await fetch(url + p, { method: m, body: ['GET', 'HEAD'].includes(m) ? undefined : 'x' });
      assert.equal(r.status, want, 'anonymous ' + m + ' ' + p);
    }
    assert.equal((await fetch(url.replace('verse.git', 'other.git') + '/info/refs')).status, 404, 'no other repository');
    const stored = e.CODE.m.keys().next().value.split('/').pop();
    const one = await fetch(url + '/objects/pack/' + stored);
    assert.equal(one.status, 200); assert.match(one.headers.get('cache-control'), /immutable/, 'a pack is named by its hash: cached for good');
    const authed = await fetch(url + '/objects/pack/' + stored, { headers: { authorization: 'Bearer ' + OWNER } });
    assert.equal(authed.headers.get('cache-control'), 'no-store', 'a keyed read is not cached');
    const wrong = await fetch(url + '/status', { headers: { authorization: 'Bearer not-a-key' } });
    assert.equal(wrong.status, 404, 'a wrong key reads no more than a stranger');
    assert.equal(C.publicRead('GET', 'verse.git/info/refs'), true); assert.equal(C.publicRead('POST', 'verse.git/info/refs'), false);
    assert.equal(C.publicRead('GET', 'verse.git/status'), false); assert.equal(C.publicRead('GET', 'verse.git/objects/pack/../status'), false);
  } finally { process.env.CODE_URL = prev; srv.close(); rmSync(src, { recursive: true, force: true }); rmSync(out, { recursive: true, force: true }); }
});

test('push, clone over git\'s own HTTP client, push only the new commits, fetch them; a stale or bad push is refused', async () => {
  const e = env(), { srv, url } = await serve(e), src = repo(), out = mkdtempSync(join(tmpdir(), 'cs-out-'));
  const prev = process.env.CODE_URL; process.env.CODE_URL = url;
  try {
    const first = await push({ key: OWNER, cwd: src });
    assert.equal(first.ok, true); assert.equal(first.packs.length, 1);
    assert.equal((await push({ key: OWNER, cwd: src })).already, true, 'the same tip twice stores nothing');
    const sha = await clone(OWNER, join(out, 'c'));
    assert.equal(sha, g(src, 'rev-parse', 'HEAD'), 'the clone is the same commit, every object hash-checked by git');
    g(join(out, 'c'), 'fsck', '--full');
    writeFileSync(join(src, 'b.txt'), 'two\n'); g(src, 'add', '.'); g(src, 'commit', '-qm', 'two');
    const second = await push({ key: OWNER, cwd: src });
    assert.equal(second.packs.length, 1); assert.equal(e.CODE.m.size, 4, 'two packs, each with its index');
    await promisify(execFile)('git', ['pull', '-q'], { cwd: join(out, 'c'), env: { ...process.env, GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'http.extraHeader', GIT_CONFIG_VALUE_0: 'Authorization: Bearer ' + OWNER } });
    assert.equal(g(join(out, 'c'), 'rev-parse', 'HEAD'), second.sha, 'a pull brings the new commit');
    const auth = { authorization: 'Bearer ' + OWNER };
    const stale = await fetch(url + '/refs', { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ old: first.sha, new: first.sha, packs: [] }) });
    assert.equal(stale.status, 409, 'a ref update from an old value loses nothing');
    const bad = Buffer.from('# v2 git bundle\nnot a pack');
    const put = await fetch(url + '/objects/pack/pack-' + 'f'.repeat(40) + '.pack', { method: 'PUT', headers: { ...auth, 'content-length': String(bad.length) }, body: bad });
    assert.equal(put.status, 400, 'only a real pack is stored');
    const st = await (await fetch(url + '/status', { headers: auth })).json();
    assert.equal(st.main, second.sha); assert.equal(st.packs, 2); assert.equal(st.sync, 'unknown'); assert.ok(st.log.length >= 3, 'every write is logged');
  } finally { process.env.CODE_URL = prev; srv.close(); rmSync(src, { recursive: true, force: true }); rmSync(out, { recursive: true, force: true }); }
});

test('the clock files one mirror job when the store is behind GitHub main, and nothing when GitHub is unreadable or there is no store', async () => {
  const { codestoreTick } = await import('../void-live-deploy/lib/codestore-tick.js');
  const e = env(), gh = 'a'.repeat(40);
  e.DB.prepare('CREATE TABLE void_queue (id TEXT PRIMARY KEY, ask TEXT, target TEXT, state TEXT, note TEXT, at TEXT, updated TEXT)').run();
  const refs = async () => new Response('003f' + gh + ' refs/heads/main\n');
  assert.equal(await codestoreTick(e, 1, refs), 'job filed');
  assert.equal(await codestoreTick(e, 2, refs), 'job open', 'one mirror job at a time');
  assert.equal(await codestoreTick(e, 3, offline), 'unknown', 'GitHub unreadable: nothing filed');
  assert.equal(await codestoreTick({ DB: e.DB }, 4, refs), 'no store');
});

test('with no CODE bucket bound, the packs live in FILMS under verse-code/ (no new bucket needed to start)', async () => {
  const films = r2(), e = { DB: d1(), FILMS: films, READ_TOKEN: OWNER, SALT: 's' }, { srv, url } = await serve(e), src = repo();
  const prev = process.env.CODE_URL; process.env.CODE_URL = url;
  try {
    const p = await push({ key: OWNER, cwd: src });
    assert.equal(p.ok, true); assert.ok([...films.m.keys()].every((k) => k.startsWith('verse-code/verse.git/objects/pack/')), 'every key under verse-code/');
  } finally { process.env.CODE_URL = prev; srv.close(); rmSync(src, { recursive: true, force: true }); }
});

test('GitHub-free landing: a change request is merged onto main, checked, lands by compare and swap, deploys, and a failed health check rolls back', async () => {
  const R = await import('./verse-runner.mjs');
  const e = env(), { srv, url } = await serve(e), src = repo(), prev = { ...process.env };
  process.env.CODE_URL = url;
  const realGit = (cmd, args, opts) => { const r = spawnSync(cmd, args, { encoding: 'utf8', ...opts }); return { ok: r.status === 0, out: String(r.stdout || '') + String(r.stderr || '') }; };
  const calls = [], reports = [], run = (cmd, args, opts) => { calls.push(cmd + ' ' + args.slice(0, 3).join(' ')); return cmd === 'git' ? realGit(cmd, args, opts) : { ok: true, out: '' }; }; // the gates and wrangler stand in
  const recordF = async (u, o = {}) => { if (String(u).endsWith('/checks')) reports.push(JSON.parse(o.body)); return fetch(u, o); };
  try {
    await push({ key: OWNER, cwd: src });
    g(src, 'checkout', '-qb', 'feat'); writeFileSync(join(src, 'c.txt'), 'three\n'); g(src, 'add', '.'); g(src, 'commit', '-qm', 'three');
    assert.equal((await push({ key: OWNER, cwd: src, ref: 'HEAD', to: 'cr/seat/three' })).ok, true, 'a change request is a branch in the store');
    let st = await (await fetch(url + '/status', { headers: { authorization: 'Bearer ' + OWNER } })).json();
    assert.deepEqual(st.changes.map((c) => c.name), ['refs/heads/cr/seat/three']);
    assert.equal(R.nextChange(st).name, 'refs/heads/cr/seat/three');
    // no Cloudflare token: it lands and says it did not deploy
    delete process.env.CLOUDFLARE_API_TOKEN; delete process.env.CLOUDFLARE_ACCOUNT_ID;
    const a = await R.runOnce({ key: OWNER, run, f: recordF, say: () => {} });
    assert.equal(a.ok, true); assert.equal(a.deployed, false);
    assert.deepEqual(reports.map((r) => r.state), ['running', 'green'], 'green is reported only after main moves');
    st = await (await fetch(url + '/status', { headers: { authorization: 'Bearer ' + OWNER } })).json();
    assert.equal(st.main, a.landed, 'main is the checked merge'); assert.equal(st.checks[0].state, 'green');
    assert.ok(calls.some((c) => c.startsWith('node tools/review-pr.mjs')) && calls.some((c) => c.startsWith('node tools/merge-gate.mjs')), 'the gates ran');
    assert.equal(R.nextChange(st), null, 'a checked commit is not run twice');
    // a second change: it deploys; health fails; the last good deploy comes back
    await fetch(url + '/deploys', { method: 'POST', headers: { authorization: 'Bearer ' + OWNER, 'content-type': 'application/json' }, body: JSON.stringify({ sha: a.landed, deployment: 'good-deploy-1', state: 'live', url: 'https://good.a-to-mind.pages.dev' }) });
    g(src, 'checkout', '-q', 'main'); g(src, 'checkout', '-qb', 'feat2'); writeFileSync(join(src, 'd.txt'), 'four\n'); g(src, 'add', '.'); g(src, 'commit', '-qm', 'four');
    await push({ key: OWNER, cwd: src, ref: 'HEAD', to: 'cr/seat/four' });
    process.env.CLOUDFLARE_API_TOKEN = 'cf-test'; process.env.CLOUDFLARE_ACCOUNT_ID = 'acct'; // secret-scan: ok
    const cfCalls = [];
    const f = async (u, o = {}) => {
      const s = String(u);
      if (s.startsWith('https://api.cloudflare.com/')) { cfCalls.push((o.method || 'GET') + ' ' + s.replace(/^.*\/projects\/[^/]+/, '')); return Response.json({ success: true, result: s.includes('/deployments?') ? [{ id: 'new-deploy-2', url: 'https://new.a-to-mind.pages.dev' }] : {} }); }
      if (s.startsWith('https://a-to-mind.com/api/health')) return Response.json({ ok: false }, { status: 503 });
      return fetch(u, o);
    };
    const b = await R.runOnce({ key: OWNER, run, f, say: () => {}, waitMs: 1 }); // no real waits between health tries
    assert.equal(b.rolledBack, 'good-deploy-1');
    assert.ok(calls.some((c) => c === (process.platform === 'win32' ? 'cmd.exe /c npx --yes' : 'npx --yes wrangler pages')), 'deployed with wrangler pages deploy (Direct Upload)');
    assert.deepEqual(cfCalls, ['GET /deployments?env=production&per_page=1', 'POST /deployments/good-deploy-1/rollback']);
    st = await (await fetch(url + '/status', { headers: { authorization: 'Bearer ' + OWNER } })).json();
    assert.equal(st.deploys[0].state, 'rolled back'); assert.equal(st.deploys[0].deployment, 'new-deploy-2');
    // a change request that no longer merges is red and never lands
    g(src, 'checkout', '-q', 'main'); g(src, 'checkout', '-qb', 'clash'); writeFileSync(join(src, 'd.txt'), 'other\n'); g(src, 'add', '.'); g(src, 'commit', '-qm', 'clash');
    await push({ key: OWNER, cwd: src, ref: 'HEAD', to: 'cr/seat/zclash' });
    const main0 = st.main, c = await R.runOnce({ key: OWNER, run, f, say: () => {}, waitMs: 1 });
    assert.equal(c.ok, false); assert.match(c.check.why, /does not merge onto main/);
    st = await (await fetch(url + '/status', { headers: { authorization: 'Bearer ' + OWNER } })).json();
    assert.equal(st.main, main0, 'main did not move'); assert.equal(st.checks[0].state, 'red');
    assert.equal(R.nextChange(st), null, 'a red commit waits for a new push instead of holding a batch slot');
    assert.equal(R.nextChange(st, 'cr/seat/zclash').name, 'refs/heads/cr/seat/zclash', 'an explicit --cr still runs it');
  } finally { for (const k of ['CODE_URL', 'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID']) { if (prev[k] === undefined) delete process.env[k]; else process.env[k] = prev[k]; } srv.close(); rmSync(src, { recursive: true, force: true }); }
});

test('a failed main move records running then red and leaves the change request retryable', async () => {
  const R = await import('./verse-runner.mjs');
  const e = env(), { srv, url } = await serve(e), src = repo(), prev = { ...process.env };
  process.env.CODE_URL = url; delete process.env.CLOUDFLARE_API_TOKEN; delete process.env.CLOUDFLARE_ACCOUNT_ID;
  const realGit = (cmd, args, opts) => { const r = spawnSync(cmd, args, { encoding: 'utf8', ...opts }); return { ok: r.status === 0, out: String(r.stdout || '') + String(r.stderr || '') }; };
  const run = (cmd, args, opts) => cmd === 'git' ? realGit(cmd, args, opts) : { ok: true, out: '' };
  const reports = []; let refuse = false;
  const f = async (u, o = {}) => {
    if (String(u).endsWith('/checks')) reports.push(JSON.parse(o.body));
    if (refuse && String(u).endsWith('/refs') && o.method === 'POST') return Response.json({ say: 'main moved' }, { status: 409 });
    return fetch(u, { ...o, headers: { ...(o.headers || {}), connection: 'close' } });
  };
  try {
    await push({ key: OWNER, cwd: src });
    g(src, 'checkout', '-qb', 'feat'); writeFileSync(join(src, 'c.txt'), 'three\n'); g(src, 'add', '.'); g(src, 'commit', '-qm', 'three');
    await push({ key: OWNER, cwd: src, ref: 'HEAD', to: 'cr/seat/stale' });
    const before = (await (await fetch(url + '/status', { headers: { authorization: 'Bearer ' + OWNER, connection: 'close' } })).json()).main;
    refuse = true;
    const out = await R.runOnce({ key: OWNER, run, f, say: () => {} });
    assert.equal(out.ok, false); assert.match(out.why, /main move failed/);
    assert.deepEqual(reports.map((r) => r.state), ['running', 'red'], 'a refused main move never reports green');
    const st = await (await fetch(url + '/status', { headers: { authorization: 'Bearer ' + OWNER, connection: 'close' } })).json();
    assert.equal(st.main, before, 'main did not move'); assert.equal(st.checks[0].state, 'red');
    assert.equal(R.nextChange(st).name, 'refs/heads/cr/seat/stale', 'the next pass checks it again');
  } finally { for (const k of ['CODE_URL', 'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID']) { if (prev[k] === undefined) delete process.env[k]; else process.env[k] = prev[k]; } srv.close(); rmSync(src, { recursive: true, force: true }); }
});

test('reports are the owner\'s only and checked; afterDeploy keeps a healthy deploy', async () => {
  const R = await import('./verse-runner.mjs');
  assert.equal(C.checkOf({ ref: 'refs/heads/cr/a', sha: 'a'.repeat(40), state: 'green' }).ok, true);
  assert.equal(C.checkOf({ ref: 'x', sha: 'a'.repeat(40), state: 'green' }).ok, false);
  assert.equal(C.deployOf({ sha: 'a'.repeat(40), deployment: 'abc123', state: 'live', url: 'https://evil.example' }).ok, false);
  assert.equal(R.afterDeploy({ ok: true }, null), 'keep'); assert.equal(R.afterDeploy({ ok: false }, null), 'nothing to roll back to');
  assert.ok(C.isCr('refs/heads/cr/beam/fix-1')); assert.ok(!C.isCr('refs/heads/main'));
});

test('runner review fixes: one 220 KB proposals limit, health documented, and Windows npx uses cmd.exe', async () => {
  const { LIMITS } = await import('../void-live-deploy/lib/guard.js');
  const guard = readFileSync(new URL('../void-live-deploy/lib/guard.js', import.meta.url), 'utf8');
  assert.equal([...guard.matchAll(/^\s*proposals:/gm)].length, 1, 'one proposals limit, not a duplicate key');
  assert.equal(LIMITS.proposals.body, 220000);
  const spec = JSON.parse(readFileSync(new URL('../void-live-deploy/openapi.json', import.meta.url), 'utf8'));
  assert.equal(spec.paths['/api/health'].get.operationId, 'getHealth');
  const R = await import('./verse-runner.mjs'), sha = 'a'.repeat(40);
  const win = R.deployCommand(sha, 'win32'), unix = R.deployCommand(sha, 'linux');
  assert.equal(win.cmd, 'cmd.exe'); assert.deepEqual(win.args.slice(0, 3), ['/c', 'npx', '--yes']);
  assert.equal(unix.cmd, 'npx'); assert.deepEqual(unix.args.slice(0, 3), ['--yes', 'wrangler', 'pages']);
  const { keyOf } = await import('./codestore.mjs');
  const rk = 'vr1.box-runner.' + 'd'.repeat(64); // secret-scan: ok
  assert.equal(keyOf({ VERSE_RUNNER_KEY: rk, HOME: tmpdir() }), rk);
  assert.equal(C.runnerRegOf({ name: 'box-runner', hash: rk }).ok, false);
  assert.equal(C.runnerRegOf({ name: 'box-runner', hash: 'e'.repeat(64) }).ok, true);
});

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

test('the clock reads no GitHub: it reports the store\'s state from D1 only (the runner syncs main)', async () => {
  const { codestoreTick } = await import('../void-live-deploy/lib/codestore-tick.js');
  const e = env();
  assert.equal(await codestoreTick(e, 1), 'empty');
  assert.equal(await codestoreTick({ DB: e.DB }, 4), 'no store');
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
    // deploys off: it lands and says it did not deploy
    const a = await R.runOnce({ key: OWNER, run, f: recordF, say: () => {}, deployFn: null });
    assert.equal(a.ok, true); assert.equal(a.deployed, false);
    assert.deepEqual(reports.map((r) => r.state), ['running', 'green'], 'green is reported only after main moves');
    st = await (await fetch(url + '/status', { headers: { authorization: 'Bearer ' + OWNER } })).json();
    assert.equal(st.main, a.landed, 'main is the checked merge'); assert.equal(st.checks[0].state, 'green');
    assert.equal(st.lock, null, 'the merge lock is released after the pass');
    assert.ok(calls.some((c) => c.startsWith('node tools/review-pr.mjs')) && calls.some((c) => c.startsWith('node tools/merge-gate.mjs')), 'the gates ran');
    assert.equal(R.nextChange(st), null, 'a checked commit is not run twice');
    // a second change: it deploys before main moves; the live proof fails; the store's main (the tree that was live) is deployed again
    g(src, 'checkout', '-q', 'main'); g(src, 'checkout', '-qb', 'feat2'); writeFileSync(join(src, 'd.txt'), 'four\n'); g(src, 'add', '.'); g(src, 'commit', '-qm', 'four');
    await push({ key: OWNER, cwd: src, ref: 'HEAD', to: 'cr/seat/four' });
    const deployed = [];
    const failing = async ({ dir }) => { const sha = g(dir, 'rev-parse', 'HEAD'); deployed.push(sha); return deployed.length === 1 ? { ok: false, deployed: true, deployment: 'new-deploy-2', url: 'https://new.a-to-mind.pages.dev', why: 'a-to-mind.com does not serve its build' } : { ok: true, deployed: true, deployment: 'good-deploy-3', url: 'https://good3.a-to-mind.pages.dev' }; };
    const main1 = st.main, b = await R.runOnce({ key: OWNER, run, f: recordF, say: () => {}, deployFn: failing });
    assert.equal(b.ok, false); assert.equal(b.rolledBack, 'good-deploy-3');
    assert.equal(deployed.length, 2); assert.notEqual(deployed[0], main1, 'the merge went up first'); assert.equal(deployed[1], main1, 'the rollback is the store main that was live');
    st = await (await fetch(url + '/status', { headers: { authorization: 'Bearer ' + OWNER } })).json();
    assert.equal(st.main, main1, 'a deploy that is not proven never moves main');
    assert.equal(st.deploys[0].state, 'live'); assert.equal(st.deploys[0].deployment, 'good-deploy-3');
    assert.equal(st.deploys[1].state, 'rolled back'); assert.equal(st.deploys[1].deployment, 'new-deploy-2');
    assert.equal(st.checks[0].state, 'red'); assert.match(st.checks[0].summary, /rolled back to main/);
    assert.equal(st.crs.find((c) => c.id === 'seat/four').state, 'rolled_back');
    // the drill: a proven deploy treated as failed rolls back the same way
    const ok = async ({ dir }) => ({ ok: true, deployed: true, deployment: 'd-' + g(dir, 'rev-parse', 'HEAD').slice(0, 8), url: 'https://x.a-to-mind.pages.dev' });
    const dr = await R.runOnce({ key: OWNER, run, f: recordF, say: () => {}, deployFn: ok, drill: true });
    assert.equal(dr.ok, false); assert.equal(dr.rolledBack, 'd-' + main1.slice(0, 8));
    // the same change, proven: it deploys, then main moves, and the change request is deployed
    const c5 = await R.runOnce({ key: OWNER, run, f: recordF, say: () => {}, deployFn: ok });
    assert.equal(c5.ok, true); assert.equal(c5.deployed, true);
    st = await (await fetch(url + '/status', { headers: { authorization: 'Bearer ' + OWNER } })).json();
    assert.equal(st.main, c5.landed); assert.equal(st.deploys[0].state, 'live'); assert.equal(st.deploys[0].sha, c5.landed);
    const cr4 = st.crs.find((c) => c.id === 'seat/four'); assert.equal(cr4.state, 'verified', 'proven live'); assert.equal(cr4.merge_sha, c5.landed);
    // a change request that no longer merges is red and never lands
    g(src, 'checkout', '-q', 'main'); g(src, 'checkout', '-qb', 'clash'); writeFileSync(join(src, 'd.txt'), 'other\n'); g(src, 'add', '.'); g(src, 'commit', '-qm', 'clash');
    await push({ key: OWNER, cwd: src, ref: 'HEAD', to: 'cr/seat/zclash' });
    const main0 = st.main, c = await R.runOnce({ key: OWNER, run, f: recordF, say: () => {}, deployFn: ok });
    assert.equal(c.ok, false); assert.match(c.check.why, /does not merge onto main/);
    st = await (await fetch(url + '/status', { headers: { authorization: 'Bearer ' + OWNER } })).json();
    assert.equal(st.main, main0, 'main did not move'); assert.equal(st.checks[0].state, 'red');
    assert.equal(R.nextChange(st).name, 'refs/heads/cr/seat/zclash', 'a red check is retried, not skipped');
  } finally { for (const k of ['CODE_URL']) { if (prev[k] === undefined) delete process.env[k]; else process.env[k] = prev[k]; } srv.close(); rmSync(src, { recursive: true, force: true }); }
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
    const out = await R.runOnce({ key: OWNER, run, f, say: () => {}, deployFn: null });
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
  assert.equal(unix.cmd, 'npx'); assert.deepEqual(unix.args.slice(0, 3), ['--yes', 'wrangler@4', 'pages']);
});

test('a runner key acts as the owner on the code store only; a second lock claimant gets 409 and the runner waits', async () => {
  const R = await import('./verse-runner.mjs');
  const e = env(), { srv, url } = await serve(e), src = repo(), prev = process.env.CODE_URL;
  process.env.CODE_URL = url;
  const key = 'vr1.box.' + 'ab'.repeat(32), wrong = 'vr1.box.' + 'cd'.repeat(32); // secret-scan: ok (test keys)
  try {
    assert.equal((await fetch(url + '/status', { headers: { authorization: 'Bearer ' + key } })).status, 404, 'an unknown runner is a stranger');
    await e.DB.prepare(C.RUNNERS_TABLE).run();
    await e.DB.prepare('INSERT INTO void_code_runners (name, hash, at) VALUES (?, ?, ?)').bind('box', await C.sha256Hex(key), 1).run();
    assert.equal((await fetch(url + '/status', { headers: { authorization: 'Bearer ' + wrong } })).status, 404, 'the same name with another key is refused');
    const p = await push({ key, cwd: src });
    assert.equal(p.ok, true, 'a runner moves main');
    const st = await (await fetch(url + '/status', { headers: { authorization: 'Bearer ' + key } })).json();
    assert.equal(st.github, null, 'status does not read GitHub unless asked'); assert.equal(st.log[0].by, 'runner:box');
    const first = await R.lock(key, fetch, 'other-runner');
    assert.equal(first.ok, true);
    const second = await R.lock(key, fetch, 'runner');
    assert.equal(second.ok, false); assert.equal(second.status, 409); assert.equal(second.holder, 'other-runner');
    g(src, 'checkout', '-qb', 'x'); writeFileSync(join(src, 'x.txt'), 'x\n'); g(src, 'add', '.'); g(src, 'commit', '-qm', 'x');
    await push({ key, cwd: src, ref: 'HEAD', to: 'cr/box/x' });
    const out = await R.runOnce({ key, say: () => {}, deployFn: null });
    assert.equal(out.locked, true, 'a held lock means the pass waits'); assert.equal(out.contended, true); assert.equal(out.holder, 'other-runner');
    await R.unlock(key, first.token);
    assert.equal((await R.lock(key, fetch, 'runner')).ok, true, 'released, the lock is free again');
  } finally { process.env.CODE_URL = prev; srv.close(); rmSync(src, { recursive: true, force: true }); }
});

test('syncPlan: the store follows GitHub, GitHub follows the store, and a split is called diverged', async () => {
  const R = await import('./verse-runner.mjs');
  const chain = { a: [], b: ['a'], c: ['a', 'b'], x: ['a'] }, anc = (p, q) => chain[q].includes(p);
  assert.equal(R.syncPlan('b', 'b', anc), 'same'); assert.equal(R.syncPlan('a', 'c', anc), 'store behind'); assert.equal(R.syncPlan(null, 'c', anc), 'store behind');
  assert.equal(R.syncPlan('c', 'b', anc), 'github behind'); assert.equal(R.syncPlan('c', 'x', anc), 'diverged'); assert.equal(R.syncPlan('c', null, anc), 'same');
});

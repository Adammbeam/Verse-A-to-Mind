// Several change requests in one runner pass, and several runners side by side (owner, 2026-12-12: "build multiple"), against the real code store
// (a fake R2 and D1) and real git: claims, a warm checkout with isolated worktrees, the batch landing under one compare and swap, ONE deploy,
// the gates run on the combined tree, a conflict inside a batch, a red batch falling back to one, and two runners never doing the same change request.
// Run: node --test tools/runner-batch.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { onRequest } from '../void-live-deploy/functions/code/[[path]].js';
import { push } from './codestore.mjs';
import * as RM from './runner-multi.mjs';
import { runBatch, runOnce, nextChange } from './verse-runner.mjs';

const OWNER = 'test-owner-key'; // secret-scan: ok
const d1 = () => {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), run: async () => { const r = db.prepare(sql).run(...a); return { meta: { changes: Number(r.changes) } }; }, first: async () => db.prepare(sql).get(...a) || null, all: async () => ({ results: db.prepare(sql).all(...a) }) });
  return { prepare: (sql) => stmt(sql) };
};
const r2 = () => { const m = new Map(); return { m, head: async (k) => (m.has(k) ? { size: m.get(k).length } : null), get: async (k) => (m.has(k) ? { size: m.get(k).length, body: m.get(k) } : null), put: async (k, v) => { m.set(k, Buffer.from(v)); } }; };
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
const stat = (url) => fetch(url + '/status', { headers: { authorization: 'Bearer ' + OWNER } }).then((r) => r.json());
const crState = (url, id) => fetch(url + '/crs/' + id, { headers: { authorization: 'Bearer ' + OWNER } }).then((r) => r.json()).then((j) => j.cr && j.cr.state);

// a store with a main (a.txt) and the change requests given as { id: { file, text } }; one world per test
async function world(crs, { cloudflare = true } = {}) {
  const e = { DB: d1(), CODE: r2(), READ_TOKEN: OWNER, SALT: 's' }, { srv, url } = await serve(e), src = mkdtempSync(join(tmpdir(), 'rb-src-')), home = mkdtempSync(join(tmpdir(), 'rb-home-'));
  const prev = { ...process.env }; process.env.CODE_URL = url;
  if (cloudflare) { process.env.CLOUDFLARE_API_TOKEN = 'cf-test'; process.env.CLOUDFLARE_ACCOUNT_ID = 'acct'; } else { delete process.env.CLOUDFLARE_API_TOKEN; delete process.env.CLOUDFLARE_ACCOUNT_ID; } // secret-scan: ok
  g(src, 'init', '-q', '-b', 'main'); g(src, 'config', 'user.email', 't@t'); g(src, 'config', 'user.name', 't');
  writeFileSync(join(src, 'a.txt'), 'one\n'); g(src, 'add', '.'); g(src, 'commit', '-qm', 'base'); await push({ key: OWNER, cwd: src });
  for (const [id, c] of Object.entries(crs)) {
    g(src, 'checkout', '-q', 'main'); g(src, 'checkout', '-qb', 'f-' + id.replace('/', '-')); writeFileSync(join(src, c.file), c.text); g(src, 'add', '.'); g(src, 'commit', '-qm', id);
    await push({ key: OWNER, cwd: src, ref: 'HEAD', to: 'cr/' + id });
  }
  const calls = [], realGit = RM.shAsync; // git may talk to the in-process store: it must not block the event loop
  const base = async (cmd, args, opts = {}) => { calls.push({ cmd, args, cwd: opts.cwd }); return cmd === 'git' ? realGit(cmd, args, opts) : { ok: true, out: '' }; };
  const cf = []; const f = async (u, o = {}) => {
    const s = String(u);
    if (s.startsWith('https://api.cloudflare.com/')) { cf.push((o.method || 'GET') + ' ' + s.replace(/^.*\/projects\/[^/]+/, '')); return Response.json({ success: true, result: [{ id: 'deploy-' + cf.length, url: 'https://x.pages.dev' }] }); }
    if (s.startsWith('https://a-to-mind.com/api/health')) return Response.json({ ok: true });
    return fetch(u, o);
  };
  const close = () => { srv.close(); for (const k of ['CODE_URL', 'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID']) { if (prev[k] === undefined) delete process.env[k]; else process.env[k] = prev[k]; } rmSync(src, { recursive: true, force: true }); rmSync(home, { recursive: true, force: true }); };
  return { url, src, home, cache: join(home, 'cache'), calls, base, f, cf, close };
}
const wrangler = (w) => w.calls.filter((c) => c.cmd === 'npx' && c.args.includes('wrangler'));
const gatesRun = (w, name) => w.calls.filter((c) => c.cmd === 'node' && c.args[0] === name);

test('three change requests are checked side by side in worktrees of one warm checkout and land together with ONE main move and ONE deploy', async () => {
  const w = await world({ 'seat/one': { file: 'b.txt', text: 'b\n' }, 'seat/two': { file: 'c.txt', text: 'c\n' }, 'seat/three': { file: 'd.txt', text: 'd\n' } });
  try {
    let live = 0, peak = 0; const said = [];
    const run = async (cmd, args, opts) => { const gate = cmd === 'node'; if (gate) { live++; peak = Math.max(peak, live); await new Promise((r) => setTimeout(r, 40)); } try { return await w.base(cmd, args, opts); } finally { if (gate) live--; } };
    const out = await runBatch({ key: OWNER, f: w.f, run, say: (s) => said.push(s), cacheDir: w.cache, concurrency: 3, maxBatch: 4, waitMs: 1, cores: 8, load: () => 0 });
    assert.equal(out.ok, true, said.join('\n')); assert.equal(out.results.length, 3);
    assert.ok(peak >= 2, 'the change requests were checked at the same time: ' + peak);
    assert.ok(existsSync(join(w.cache, '.git')), 'the warm checkout was made once and reused');
    assert.equal(wrangler(w).length, 1, 'one deploy for the batch');
    assert.equal(gatesRun(w, 'tools/review-pr.mjs').length, 4, 'the review gate ran for each of the three and once more on the combined tree');
    assert.equal(gatesRun(w, 'tools/merge-gate.mjs').length, 4);
    const st = await stat(w.url);
    assert.equal(st.main, out.landed, 'one main move'); assert.equal(g(w.cache, 'merge-base', st.main, out.landed), out.landed);
    const files = g(w.cache, 'ls-tree', '-r', '--name-only', out.landed).split('\n'); assert.deepEqual(files, ['a.txt', 'b.txt', 'c.txt', 'd.txt']);
    for (const id of ['seat/one', 'seat/two', 'seat/three']) assert.equal(await crState(w.url, id), 'verified');
    assert.equal(nextChange(st), null, 'nothing is left waiting'); assert.equal(st.lock, null, 'the merge lock is released');
    assert.match(said.join('\n'), /3 change requests landed together/); assert.match(said.join('\n'), /where the time went/);
    assert.equal(g(w.cache, 'worktree', 'list').split('\n').length, 1, 'no worktree is left behind');
    for (const c of ['seat/one', 'seat/two', 'seat/three']) { const cl = await RM.claimChange(OWNER, { name: 'refs/heads/cr/' + c, sha: g(w.cache, 'rev-parse', 'origin/cr/' + c) }, { holder: 'x' }); assert.equal(cl.ok, true, 'claims were released'); }
  } finally { w.close(); }
});

test('two runners side by side never check the same change request, and everything still lands', async () => {
  const crs = {}; for (const n of ['a', 'b', 'c', 'd']) crs['seat/' + n] = { file: n + '.txt', text: n + '\n' };
  const w = await world(crs);
  try {
    const mk = (name) => { const names = []; const run = async (cmd, args, opts) => { if (cmd === 'git' && args.includes('merge') && args.includes('--no-ff')) names.push(args[args.indexOf('-m') + 1]); await new Promise((r) => setTimeout(r, 5)); return w.base(cmd, args, opts); }; return { names, p: () => runBatch({ key: OWNER, f: w.f, run, say: () => {}, cacheDir: w.cache, concurrency: 2, maxBatch: 2, lockWaitMs: 60000, lockPollMs: 25, waitMs: 1, holder: name, cores: 8, load: () => 0 }) }; };
    const r1 = mk('runner-1'), r2_ = mk('runner-2');
    const [o1, o2] = await Promise.all([r1.p(), r2_.p()]);
    const a = o1.results.map((x) => x.cr.name), b = o2.results.map((x) => x.cr.name);
    assert.equal(a.length + b.length, 4, 'every change request was taken once'); assert.deepEqual(a.filter((n) => b.includes(n)), [], 'no change request was checked by both');
    assert.ok(a.length > 0 && b.length > 0, 'both runners had work');
    assert.equal(o1.ok && o2.ok, true);
    const st = await stat(w.url);
    assert.deepEqual(g(w.cache, 'ls-tree', '-r', '--name-only', st.main).split('\n'), ['a.txt', 'a.txt'.replace('a', 'b'), 'c.txt', 'd.txt'], 'all four landed on main');
    assert.equal(nextChange(st), null);
    assert.equal(wrangler(w).length, 2, 'one deploy per runner pass, not one per change request');
  } finally { w.close(); }
});

test('a change request inside a batch that conflicts with another in it goes red for a rebase; the rest land', async () => {
  const w = await world({ 'seat/x': { file: 'a.txt', text: 'x\n' }, 'seat/y': { file: 'a.txt', text: 'y\n' }, 'seat/z': { file: 'z.txt', text: 'z\n' } });
  try {
    const said = [];
    const out = await runBatch({ key: OWNER, f: w.f, run: w.base, say: (s) => said.push(s), cacheDir: w.cache, concurrency: 2, maxBatch: 4, waitMs: 1, cores: 8, load: () => 0 });
    const st = await stat(w.url);
    assert.deepEqual(g(w.cache, 'ls-tree', '-r', '--name-only', st.main).split('\n'), ['a.txt', 'z.txt']);
    assert.equal(g(w.cache, 'show', st.main + ':a.txt'), 'x', 'the older name landed');
    assert.equal(await crState(w.url, 'seat/y'), 'needs_rebase'); assert.equal(await crState(w.url, 'seat/x'), 'verified'); assert.equal(await crState(w.url, 'seat/z'), 'verified');
    assert.match(said.join('\n'), /does not merge onto the newest main/);
    assert.equal(out.landed, st.main); assert.equal(wrangler(w).length, 1);
  } finally { w.close(); }
});

test('a red combined tree lands the first change request alone and leaves the others waiting, unreported', async () => {
  const w = await world({ 'seat/a': { file: 'a2.txt', text: '1\n' }, 'seat/b': { file: 'b2.txt', text: '2\n' } });
  try {
    const said = [];
    // the gates are fine on each change request alone and red only when both are in the tree
    const run = async (cmd, args, opts) => { if (cmd === 'node' && existsSync(join(opts.cwd, 'a2.txt')) && existsSync(join(opts.cwd, 'b2.txt'))) return { ok: false, out: 'merge-gate: the two do not work together' }; return w.base(cmd, args, opts); };
    const out = await runBatch({ key: OWNER, f: w.f, run, say: (s) => said.push(s), cacheDir: w.cache, concurrency: 2, maxBatch: 4, waitMs: 1, cores: 8, load: () => 0 });
    assert.equal(out.ok, true, said.join('\n')); assert.match(said.join('\n'), /the batch is red/);
    const st = await stat(w.url);
    assert.deepEqual(g(w.cache, 'ls-tree', '-r', '--name-only', st.main).split('\n'), ['a.txt', 'a2.txt']);
    assert.equal(await crState(w.url, 'seat/a'), 'verified');
    assert.equal(nextChange(st).name, 'refs/heads/cr/seat/b', 'the other one is still waiting and is checked again on the new main');
  } finally { w.close(); }
});

test('main moved while a change request was checked: it is merged onto the newest main and the gates run again on that tree', async () => {
  const w = await world({ 'seat/a': { file: 'a2.txt', text: '1\n' } }, { cloudflare: false });
  try {
    const said = []; let moved = false;
    const run = async (cmd, args, opts) => { const r = await w.base(cmd, args, opts); if (!moved && cmd === 'node' && args[0].includes('merge-gate')) { moved = true; g(w.src, 'checkout', '-q', 'main'); writeFileSync(join(w.src, 'other.txt'), 'x\n'); g(w.src, 'add', '.'); g(w.src, 'commit', '-qm', 'someone else landed'); await push({ key: OWNER, cwd: w.src }); } return r; };
    const out = await runBatch({ key: OWNER, f: w.f, run, say: (s) => said.push(s), cacheDir: w.cache, waitMs: 1, cores: 8, load: () => 0 });
    assert.equal(out.ok, true, said.join('\n'));
    assert.equal(gatesRun(w, 'tools/review-pr.mjs').length, 2, 'checked once on the old main, once on the new');
    assert.deepEqual(g(w.cache, 'ls-tree', '-r', '--name-only', (await stat(w.url)).main).split('\n'), ['a.txt', 'a2.txt', 'other.txt']);
  } finally { w.close(); }
});

test('a change request another runner has claimed is skipped; --check-only moves nothing and deploys nothing', async () => {
  const w = await world({ 'seat/a': { file: 'a2.txt', text: '1\n' }, 'seat/b': { file: 'b2.txt', text: '2\n' } });
  try {
    const st0 = await stat(w.url), a = st0.changes.find((c) => c.name.endsWith('seat/a'));
    const held = await RM.claimChange(OWNER, a, { holder: 'other-runner' }); assert.equal(held.ok, true);
    const said = [], out = await runBatch({ key: OWNER, f: w.f, run: w.base, say: (s) => said.push(s), cacheDir: w.cache, checkOnly: true, maxBatch: 4, waitMs: 1, cores: 8, load: () => 0 });
    assert.deepEqual(out.results.map((x) => x.cr.name), ['refs/heads/cr/seat/b']); assert.match(said.join('\n'), /another runner has it: cr\/seat\/a/);
    assert.equal((await stat(w.url)).main, st0.main, 'check-only did not move main'); assert.equal(wrangler(w).length, 0);
    await RM.releaseClaim(OWNER, held);
    const busy = await RM.claimChange(OWNER, st0.changes.find((c) => c.name.endsWith('seat/b')), { holder: 'other' }); await RM.claimChange(OWNER, a, { holder: 'other' });
    const all = await runBatch({ key: OWNER, f: w.f, run: w.base, say: () => {}, cacheDir: w.cache, checkOnly: true, waitMs: 1, cores: 8, load: () => 0 });
    assert.equal(busy.ok, true); assert.equal(all.idle, true); assert.equal(all.busy, true, 'every change request is claimed by someone else: this pass has nothing to do');
  } finally { w.close(); }
});

test('runOnce is still one change request per pass, and a busy merge lock defers without losing the claim', async () => {
  const w = await world({ 'seat/a': { file: 'a2.txt', text: '1\n' }, 'seat/b': { file: 'b2.txt', text: '2\n' } }, { cloudflare: false });
  try {
    const { acquireLock, releaseLock } = await import('./verse-runner.mjs');
    const held = await acquireLock(OWNER, { holder: 'someone' });
    const r1 = await runOnce({ key: OWNER, f: w.f, run: w.base, say: () => {} });
    assert.equal(r1.contended, true); assert.equal(nextChange(await stat(w.url)).name, 'refs/heads/cr/seat/a', 'nothing was reported: it is still waiting');
    await releaseLock(OWNER, held.token);
    const r2 = await runOnce({ key: OWNER, f: w.f, run: w.base, say: () => {} });
    assert.equal(r2.ok, true); assert.equal(r2.results.length, 1, 'one change request');
    assert.equal(nextChange(await stat(w.url)).name, 'refs/heads/cr/seat/b');
  } finally { w.close(); }
});

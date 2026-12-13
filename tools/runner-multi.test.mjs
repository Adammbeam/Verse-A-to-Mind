// Several runners and a faster gate (owner, 2026-12-12: "can you build it to be better and faster?" / "build multiple"):
// claims, the shared warm checkout, isolated worktrees, the gate cache, the load-aware pool, the phase timer.
// Run: node --test tools/runner-multi.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { onRequest } from '../void-live-deploy/functions/code/[[path]].js';
import * as RM from './runner-multi.mjs';
import { phaseTimer, fmtPhases, safeWorkers, runnerConcurrency } from './gate-timing.mjs';
import { poolSize, livePool } from './pool.mjs';
import * as GC from './gate-cache.mjs';
import { nextChange } from './verse-runner.mjs';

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
const tmp = (p) => mkdtempSync(join(tmpdir(), p));

test('pendingChanges lists every unchecked change request oldest name first, skipping green, running and red ones; nextChange is its first', () => {
  const sha = (c) => c.repeat(40);
  const status = {
    changes: [{ name: 'refs/heads/cr/b/two', sha: sha('b') }, { name: 'refs/heads/cr/a/one', sha: sha('a') }, { name: 'refs/heads/cr/c/three', sha: sha('c') }, { name: 'refs/heads/cr/d/four', sha: sha('d') }],
    latest_checks: [{ ref: 'refs/heads/cr/c/three', sha: sha('c'), state: 'green', at: 1 }, { ref: 'refs/heads/cr/d/four', sha: sha('d'), state: 'running', at: 1 }, { ref: 'refs/heads/cr/a/one', sha: sha('a'), state: 'red', at: 1 }],
  };
  assert.deepEqual(RM.pendingChanges(status).map((c) => c.name), ['refs/heads/cr/b/two']); // a red commit waits for a new push
  assert.equal(nextChange(status).name, 'refs/heads/cr/b/two');
  assert.deepEqual(RM.pendingChanges(status, null, { includeRed: true }).map((c) => c.name), ['refs/heads/cr/a/one', 'refs/heads/cr/b/two']);
  assert.deepEqual(RM.pendingChanges(status, 'cr/b/two').map((c) => c.name), ['refs/heads/cr/b/two']);
  assert.deepEqual(RM.pendingChanges({}), []);
});

test('four already-red change requests that sort first do not fill the batch while unchecked ones wait behind them', () => {
  const sha = (c) => c.repeat(40);
  const reds = ['a', 'b', 'c', 'd'].map((x) => ({ name: 'refs/heads/cr/' + x + '/old', sha: sha(x) }));
  const fresh = ['e', 'f'].map((x) => ({ name: 'refs/heads/cr/' + x + '/new', sha: sha(x) }));
  const status = { changes: [...reds, ...fresh], latest_checks: reds.map((r) => ({ ref: r.name, sha: r.sha, state: 'red', at: 5, summary: 'it does not merge onto main' })) };
  const batch = RM.pendingChanges(status).slice(0, 4);
  assert.deepEqual(batch.map((c) => c.name), ['refs/heads/cr/e/new', 'refs/heads/cr/f/new']);
});

test('a new commit on a change request that was red is unchecked again, so the next pass picks it up', () => {
  const sha = (c) => c.repeat(40), name = 'refs/heads/cr/a/fixme';
  const red = { ref: name, sha: sha('1'), state: 'red', at: 1 };
  assert.deepEqual(RM.pendingChanges({ changes: [{ name, sha: sha('1') }], latest_checks: [red] }), []);
  assert.deepEqual(RM.pendingChanges({ changes: [{ name, sha: sha('2') }], latest_checks: [red] }).map((c) => c.sha), [sha('2')]);
  // a later check on the same commit wins: red after an older green stays out, green after red stays out too
  assert.deepEqual(RM.pendingChanges({ changes: [{ name, sha: sha('1') }], latest_checks: [{ ...red, state: 'green', at: 0 }, red] }), []);
});

test('a red that was the runner own trouble (a refused main move) stays in the queue', () => {
  const sha = (c) => c.repeat(40), name = 'refs/heads/cr/a/stale';
  const st = (summary) => ({ changes: [{ name, sha: sha('a') }], latest_checks: [{ ref: name, sha: sha('a'), state: 'red', at: 1, summary }] });
  assert.equal(RM.pendingChanges(st('main move failed: moving main: 409 main moved')).length, 1);
  assert.equal(RM.pendingChanges(st('runner error: boom')).length, 1);
  assert.equal(RM.pendingChanges(st('it does not merge onto main: rebase it on the newest main and push again')).length, 0);
  assert.equal(RM.pendingChanges(st('review: **Blocking:** 1 bug')).length, 0);
});

test('an explicit --cr still runs a change request whose commit is already red', () => {
  const sha = (c) => c.repeat(40), name = 'refs/heads/cr/a/red-one';
  const status = { changes: [{ name, sha: sha('a') }, { name: 'refs/heads/cr/b/other', sha: sha('b') }], latest_checks: [{ ref: name, sha: sha('a'), state: 'red', at: 1 }] };
  assert.deepEqual(RM.pendingChanges(status, 'cr/a/red-one').map((c) => c.name), [name]);
  assert.equal(nextChange(status, 'cr/a/red-one').name, name);
  assert.deepEqual(RM.pendingChanges(status).map((c) => c.name), ['refs/heads/cr/b/other']);
});

test('a claim is a store lock row per change request and commit: of two runners asking at once exactly one gets it', async () => {
  const { srv, url } = await serve({ DB: d1(), CODE: r2(), READ_TOKEN: OWNER, SALT: 's' }), prev = process.env.CODE_URL;
  process.env.CODE_URL = url;
  try {
    const cr = { name: 'refs/heads/cr/seat/one', sha: 'a'.repeat(40) };
    assert.match(RM.claimBranch(cr.name, cr.sha), /^claim\.[0-9a-f]{24}$/);
    assert.notEqual(RM.claimBranch(cr.name, cr.sha), RM.claimBranch(cr.name, 'b'.repeat(40)), 'a new push of the same change request is a new claim');
    const [x, y] = await Promise.all([RM.claimChange(OWNER, cr, { holder: 'runner-1' }), RM.claimChange(OWNER, cr, { holder: 'runner-2' })]);
    assert.equal([x, y].filter((c) => c.ok).length, 1, 'exactly one runner holds it');
    const loser = [x, y].find((c) => !c.ok); assert.equal(loser.contended, true);
    const winner = [x, y].find((c) => c.ok); assert.ok(winner.token);
    await RM.releaseClaim(OWNER, winner);
    const again = await RM.claimChange(OWNER, cr, { holder: 'runner-3' });
    assert.equal(again.ok, true, 'released, so the next runner can take it');
    const other = await RM.claimChange(OWNER, { name: 'refs/heads/cr/seat/two', sha: 'c'.repeat(40) }, { holder: 'runner-4' });
    assert.equal(other.ok, true, 'a different change request is claimed independently');
    assert.equal((await fetch(url + '/status', { headers: { authorization: 'Bearer ' + OWNER } }).then((r) => r.json())).lock, null, 'claims never look like the merge lock on main');
  } finally { srv.close(); if (prev === undefined) delete process.env.CODE_URL; else process.env.CODE_URL = prev; }
});

test('a store with no lock route, or a key that may not lock, runs unclaimed instead of failing', async () => {
  const cr = { name: 'refs/heads/cr/seat/one', sha: 'a'.repeat(40) };
  for (const status of [404, 403]) {
    const c = await RM.claimChange('k', cr, { f: async () => new Response('{}', { status }) });
    assert.equal(c.ok, true); assert.equal(c.unclaimed, true); assert.equal(c.token, '');
  }
  const bad = await RM.claimChange('k', cr, { f: async () => new Response('{"say":"boom"}', { status: 500 }) });
  assert.equal(bad.ok, false);
});

test('keepAlive renews a lock until stopped and does nothing for an unclaimed run', async () => {
  const calls = [];
  const f = async (u, o) => { calls.push(JSON.parse(o.body).action); return new Response('{"ok":true}'); };
  const stop = RM.keepAlive('k', { branch: 'main', token: 't', ttlMs: 30 }, { f, every: 10 });
  await new Promise((r) => setTimeout(r, 80)); stop();
  const n = calls.length; assert.ok(n >= 2 && calls.every((a) => a === 'renew'), 'renewed more than once: ' + n);
  await new Promise((r) => setTimeout(r, 40)); assert.equal(calls.length, n, 'stopped');
  const none = RM.keepAlive('k', { branch: 'x', token: '', ttlMs: 30 }, { f, every: 5 }); none();
});

test('withDirLock: one holder at a time, a dead holder or an old lock is taken over, the lock is always released', async () => {
  const dir = join(tmp('rm-lock-'), 'l');
  let inside = 0, max = 0;
  const work = () => RM.withDirLock(dir, async () => { inside++; max = Math.max(max, inside); await new Promise((r) => setTimeout(r, 15)); inside--; }, { pollMs: 5 });
  await Promise.all([work(), work(), work()]);
  assert.equal(max, 1); assert.equal(existsSync(dir), false);
  mkdirSync(dir); writeFileSync(join(dir, 'owner'), '999999999'); // no such process
  assert.equal(await RM.withDirLock(dir, async () => 'took over', { pollMs: 5 }), 'took over');
  mkdirSync(dir); writeFileSync(join(dir, 'owner'), String(process.pid)); const old = new Date(Date.now() - 3600000); utimesSync(dir, old, old);
  assert.equal(await RM.withDirLock(dir, async () => 'old', { pollMs: 5, staleMs: 1000 }), 'old');
  mkdirSync(dir); writeFileSync(join(dir, 'owner'), String(process.pid));
  await assert.rejects(RM.withDirLock(dir, async () => 1, { pollMs: 5, waitMs: 30 }), /waited/);
  rmSync(dir, { recursive: true, force: true });
  await assert.rejects(RM.withDirLock(dir, async () => { throw new Error('boom'); }), /boom/); assert.equal(existsSync(dir), false, 'released even when the work throws');
});

test('mapLimit runs at most limit() tasks at once, keeps item order and turns a throw into an error at its place', async () => {
  let live = 0, peak = 0;
  const out = await RM.mapLimit([1, 2, 3, 4, 5, 6], () => 2, async (n) => { live++; peak = Math.max(peak, live); await new Promise((r) => setTimeout(r, 10)); live--; if (n === 4) throw new Error('four'); return n * 10; });
  assert.equal(peak, 2); assert.deepEqual(out.map((x) => x.error ? 'err' : x), [10, 20, 30, 'err', 50, 60]);
  let want = 1; peak = 0; live = 0; // the limit is read again each time a slot frees
  await RM.mapLimit([1, 2, 3, 4], () => want, async () => { live++; peak = Math.max(peak, live); want = 3; await new Promise((r) => setTimeout(r, 10)); live--; });
  assert.ok(peak >= 2 && peak <= 3);
});

test('planLanding takes change requests in name order, at most max, and never none', () => {
  const x = (n) => ({ cr: { name: 'refs/heads/cr/' + n } });
  const { land, later } = RM.planLanding([x('c'), x('a'), x('b')], 2);
  assert.deepEqual(land.map((y) => y.cr.name), ['refs/heads/cr/a', 'refs/heads/cr/b']); assert.equal(later.length, 1);
  assert.equal(RM.planLanding([x('a'), x('b')], 0).land.length, 1);
  assert.deepEqual(RM.planLanding([]).land, []);
});

test('the warm checkout is cloned once, then only fetched; worktrees share its objects and are isolated from each other', async () => {
  const { srv, url } = await serve({ DB: d1(), CODE: r2(), READ_TOKEN: OWNER, SALT: 's' }), prev = process.env.CODE_URL;
  process.env.CODE_URL = url;
  const { push } = await import('./codestore.mjs'), CS = await import('./codestore.mjs');
  const src = tmp('rm-src-'), home = tmp('rm-home-'), cache = join(home, 'cache', 'repo');
  try {
    g(src, 'init', '-q', '-b', 'main'); g(src, 'config', 'user.email', 't@t'); g(src, 'config', 'user.name', 't');
    writeFileSync(join(src, 'a.txt'), 'one\n'); g(src, 'add', '.'); g(src, 'commit', '-qm', 'one');
    await push({ key: OWNER, cwd: src });
    const env = CS.gitEnv(OWNER), said = [];
    await RM.refreshCache(cache, { env, say: (s) => said.push(s) });
    assert.ok(existsSync(join(cache, '.git'))); assert.match(said.join(' '), /cloned the code store once/);
    const first = g(cache, 'rev-parse', 'origin/main');
    writeFileSync(join(src, 'a.txt'), 'two\n'); g(src, 'commit', '-qam', 'two'); await push({ key: OWNER, cwd: src });
    said.length = 0; await RM.refreshCache(cache, { env, say: (s) => said.push(s) });
    assert.equal(said.length, 0, 'a second pass does not clone'); assert.notEqual(g(cache, 'rev-parse', 'origin/main'), first, 'the fetch brought the new main');
    const a = join(home, 'wt-a'), b = join(home, 'wt-b');
    const [ra, rb] = await Promise.all([RM.addWorktree(cache, a, 'origin/main'), RM.addWorktree(cache, b, 'origin/main')]);
    assert.ok(ra.ok && rb.ok, ra.out + rb.out);
    writeFileSync(join(a, 'a.txt'), 'edited in a\n'); g(a, 'checkout', '-q', '-b', 'only-a');
    assert.equal(g(b, 'show', 'HEAD:a.txt'), 'two'); assert.equal(execFileSync('cat', [join(b, 'a.txt')], { encoding: 'utf8' }), 'two\n', 'an edit in one worktree is not in the other');
    assert.equal(g(a, 'rev-parse', '--git-common-dir'), g(b, 'rev-parse', '--git-common-dir'), 'one object store');
    await RM.removeWorktree(cache, a); await RM.removeWorktree(cache, b);
    assert.equal(existsSync(a), false); assert.equal(g(cache, 'worktree', 'list').split('\n').length, 1);
    assert.equal(RM.defaultCacheDir({ VERSE_RUNNER_CACHE: '/x/y' }, '/h'), '/x/y'); assert.equal(RM.defaultCacheDir({}, '/h'), join('/h', '.cache', 'verse-runner', 'repo'));
  } finally { srv.close(); if (prev === undefined) delete process.env.CODE_URL; else process.env.CODE_URL = prev; rmSync(src, { recursive: true, force: true }); rmSync(home, { recursive: true, force: true }); }
});

test('safeWorkers and the pool: a quiet machine gets a full pool, a busy one gets what is left (never below one), runners share the cores', () => {
  assert.equal(safeWorkers({ cores: 8, load1: 0.5 }), 4);
  assert.equal(safeWorkers({ cores: 8, load1: 6 }), 2);
  assert.equal(safeWorkers({ cores: 8, load1: 40 }), 1);
  assert.equal(safeWorkers({ cores: 8, load1: null }), 4);
  assert.equal(safeWorkers({ cores: 8, load1: 0, share: 2 }), 4);
  assert.equal(safeWorkers({ cores: 8, load1: 0, share: 4 }), 2);
  assert.equal(safeWorkers({ cores: 2, load1: 0, share: 4 }), 1);
  assert.equal(safeWorkers({ cores: 0 }), 1);
  assert.equal(poolSize(false, 8), 4, 'without live inputs the pool is the old one');
  assert.equal(poolSize(true, 8), 3);
  assert.equal(poolSize(false, 8, { load1: 40 }), 1); assert.equal(poolSize(true, 8, { load1: 40 }), 1);
  assert.equal(poolSize(false, 8, { load1: 0, share: 4 }), 2);
  assert.deepEqual(livePool({ VOID_POOL_SHARE: '3', VOID_POOL_MAX: '2' }, () => 1.5), { load1: 1.5, share: 3, cap: 2 });
  assert.deepEqual(livePool({}, () => { throw new Error('no load'); }), { load1: null, share: 1, cap: 4 });
});

test('runnerConcurrency: asked for n, capped at max, a share of the cores, one at a time while the machine is busy', () => {
  assert.equal(runnerConcurrency({ want: 3, cores: 8, load1: 0 }), 3);
  assert.equal(runnerConcurrency({ want: 9, cores: 8, load1: 0 }), 4);
  assert.equal(runnerConcurrency({ want: 'auto', cores: 8, load1: 0 }), 2);
  assert.equal(runnerConcurrency({ want: 'auto', cores: 2, load1: 0 }), 1);
  assert.equal(runnerConcurrency({ want: 3, cores: 8, load1: 20 }), 1);
  assert.equal(runnerConcurrency({ want: 3, cores: 8, load1: 4 }), 2);
  assert.equal(runnerConcurrency({ want: 'x', cores: 8, load1: null }), 1);
});

test('phaseTimer records every phase even when it throws; fmtPhases prints slowest first with shares', async () => {
  let t = 0; const T = phaseTimer(() => t);
  T.timeSync('a', () => { t += 1000; }); await T.time('b', async () => { t += 9000; });
  assert.throws(() => T.timeSync('c', () => { t += 500; throw new Error('x'); }));
  T.add('d', 250);
  assert.deepEqual(T.list.map((p) => p.name), ['a', 'b', 'c', 'd']); assert.equal(T.total(), 10750);
  const lines = fmtPhases(T.list);
  assert.match(lines[0], /9\.0s\s+84%\s+b/); assert.match(lines[1], /a$/); assert.equal(lines.length, 4);
  assert.equal(fmtPhases(T.list, { top: 2 }).length, 2); assert.deepEqual(fmtPhases([]), []);
});

test('the gate cache remembers only a green for the same merged tree and the same main, and MERGE_GATE_FULL ignores it', () => {
  const dir = join(tmp('gc-'), 'cache'), tree = 't'.repeat(40), base = 'b'.repeat(40);
  const k = GC.gateKey({ tree, base, node: '22.1.0' });
  assert.equal(k, GC.gateKey({ tree, base, node: '22.9.9' }), 'the node major, not the patch'); assert.notEqual(k, GC.gateKey({ tree, base, node: '20.1.0' }));
  assert.notEqual(k, GC.gateKey({ tree: 'u'.repeat(40), base })); assert.notEqual(k, GC.gateKey({ tree, base: 'c'.repeat(40) }), 'a moved main is a new question');
  assert.equal(GC.recall(dir, 'green', k), null);
  assert.equal(GC.remember(dir, 'green', k, { tree, base }), true);
  assert.equal(GC.recall(dir, 'green', k).tree, tree); assert.equal(GC.recall(dir, 'green', k).version, GC.VERSION);
  assert.equal(GC.recall(dir, 'green', GC.gateKey({ tree, base: 'c'.repeat(40) })), null);
  assert.equal(GC.fullRun({ MERGE_GATE_FULL: '1' }, []), true); assert.equal(GC.fullRun({}, ['--full']), true); assert.equal(GC.fullRun({}, []), false);
  assert.equal(GC.recall('', 'green', k), null); assert.equal(GC.remember('', 'green', k, {}), false);
  const rk = GC.mainRedKey({ baseTree: tree, failed: ['b', 'a', 'a'] }); assert.equal(rk, GC.mainRedKey({ baseTree: tree, failed: ['a', 'b'] }), 'the names, once each, in any order');
  GC.remember(dir, 'main-red', rk, { failed: ['a', 'b'] }); assert.deepEqual(GC.recall(dir, 'main-red', rk).failed, ['a', 'b']);
  for (let i = 0; i < 6; i++) GC.remember(dir, 'green', GC.gateKey({ tree: String(i).repeat(40), base }), {});
  GC.prune(dir, 3); assert.equal(readdirSync(dir).filter((n) => n.endsWith('.json')).length, 3);
  assert.equal(GC.cacheDirOf('/nope', { VERSE_GATE_CACHE: dir }), dir);
});

test('the gate cache lives in the repository git directory, shared by every worktree of it, never in a working tree', () => {
  const repo = tmp('gc-repo-'); g(repo, 'init', '-q', '-b', 'main'); g(repo, 'config', 'user.email', 't@t'); g(repo, 'config', 'user.name', 't');
  writeFileSync(join(repo, 'a'), '1'); g(repo, 'add', '.'); g(repo, 'commit', '-qm', 'x');
  const wt = join(tmp('gc-wt-'), 'w'); g(repo, 'worktree', 'add', '-q', '--detach', wt, 'HEAD');
  const a = GC.cacheDirOf(repo, {}), b = GC.cacheDirOf(wt, {});
  assert.equal(a, b); assert.ok(a.includes('.git') && a.endsWith('verse-gate-cache'));
  const lock = 'lock-text', home = GC.sharedModulesHome(a, lock);
  assert.equal(GC.sharedModules(a, lock), null); mkdirSync(join(home, 'node_modules'), { recursive: true });
  assert.equal(GC.sharedModules(a, lock).path, join(home, 'node_modules')); assert.equal(GC.sharedModules(a, 'other lock'), null, 'another lockfile is another install');
  rmSync(repo, { recursive: true, force: true });
});

test('the review gate is always in the runner gates, first, and the merge gate keeps its checks: a cache never replaces either', async () => {
  const R = await import('./verse-runner.mjs');
  assert.deepEqual(R.GATES.map((x) => x[0]), ['review', 'merge-gate']);
  assert.deepEqual(R.GATES[0][2], ['tools/review-pr.mjs', '--gate']);
  const seen = [];
  const run = async (cmd, args) => { seen.push(args[0]); return { ok: true, out: '' }; };
  const ok = await R.runGates('.', { run }); assert.equal(ok.ok, true); assert.deepEqual(seen, ['tools/review-pr.mjs', 'tools/merge-gate.mjs']);
  seen.length = 0; const red = await R.runGates('.', { run: async (c, a) => { seen.push(a[0]); return a[0].includes('review') ? { ok: false, out: 'Blocking: bug' } : { ok: true, out: '' }; } });
  assert.equal(red.ok, false); assert.match(red.why, /^review: /); assert.deepEqual(seen, ['tools/review-pr.mjs'], 'a red review stops before the merge gate');
});

test('the gate phases a merge gate printed are carried into the runner output', async () => {
  const { phasesOf } = await import('./verse-runner.mjs');
  const out = ["ok x", "merge-gate: where the time went (slowest first; 52s timed):", "   43.0s   83%  checks.mjs --changed", "    5.0s   10%  vision-judge (browser)", ""].join(String.fromCharCode(10));
  assert.deepEqual(phasesOf(out), ['   43.0s   83%  checks.mjs --changed', '    5.0s   10%  vision-judge (browser)']);
  assert.deepEqual(phasesOf('nothing here'), []); assert.deepEqual(phasesOf(''), []);
});

// Several runners, or one runner checking several change requests side by side (owner, 2026-12-12: "build multiple"). The pieces tools/verse-runner.mjs
// puts together, each small enough to test on its own:
//   pendingChanges   every change request whose commit has not been checked yet, oldest name first (nextChange is its first; a red commit waits for a new push)
//   claimChange      an atomic claim on one change request at one commit, so two runners never check the same one (the store's lock row, one per claim)
//   keepAlive        renews a lock while its holder is still working (a claim or the merge lock must not lapse mid-run)
//   withDirLock      a lock folder for the machine-local steps (the shared checkout's fetch), with stale-lock takeover
//   refreshCache     a warm code-store checkout, brought up to date with a fetch (never a re-clone), shared by every worktree
//   addWorktree / removeWorktree   an isolated checkout of one commit that shares the cache's objects: no second download, no `.git` lock fights
//   planLanding      which checked change requests land together in one batch
//   mapLimit         run tasks side by side, as many at once as a live limit allows
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import * as CS from './codestore.mjs';
import { makeGate } from './pool.mjs';

/** the store's latest check on each (ref, sha), keyed "ref sha". status: the store's /status. Pure. */
export function latestChecks(status) {
  const latest = new Map();
  const rows = Array.isArray(status && status.latest_checks) ? status.latest_checks : ((status && status.checks) || []);
  for (const c of rows) {
    const key = c.ref + ' ' + c.sha, old = latest.get(key);
    if (!old || c.at >= old.at) latest.set(key, c);
  }
  return latest;
}
/** a red that was the runner's own trouble (main moved under its landing, a worktree or runner error), not the change request's: it is retried as it is. Pure. */
export function runnerSideRed(summary) { return /^(main move failed|runner error|worktree)/.test(String(summary || '')); }
/**
 * the change requests to run next, oldest name first: those whose latest check on that exact commit is not green or running, and (by default) not red either:
 * a red commit was already checked and only a new push can change its answer, so it must not hold a batch slot while unchecked ones wait behind it
 * (2026-12-13: four old reds sorted first filled every --batch 4 pass). A builder or tools/verse-autofix.mjs pushing a new commit makes it unchecked again.
 * only: one change request by name ('cr/<name>'), which is run even when red (an explicit --cr asks for it). includeRed: list reds too. Pure.
 */
export function pendingChanges(status, only = null, { includeRed = false } = {}) {
  const latest = latestChecks(status), withRed = includeRed || !!only;
  const done = new Set([...latest].filter(([, c]) => c.state === 'green' || c.state === 'running' || (!withRed && c.state === 'red' && !runnerSideRed(c.summary))).map(([key]) => key));
  return ((status && status.changes) || []).filter((r) => !only || r.name === 'refs/heads/' + only).filter((r) => !done.has(r.name + ' ' + r.sha)).sort((a, b) => (a.name < b.name ? -1 : 1));
}

/** the store lock branch that claims one change request at one commit (a new push is a new claim). Fits the store's branch-name rule. Pure. */
export function claimBranch(name, sha) { return 'claim.' + createHash('sha1').update(String(name) + ' ' + String(sha)).digest('hex').slice(0, 24); }

const lockCall = async (key, body, f) => {
  const r = await f(CS.URL_() + '/lock', { method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, ok: r.ok, j };
};
/**
 * Claim a change request. The store's lock insert is atomic, so of two runners asking at once exactly one gets it; the other is told 409 and moves on.
 * -> { ok: true, token, branch } | { ok: false, contended: true, holder } ; a store with no lock route (404), or a key that may not lock
 * (403, a seat's check-only run), gives { ok: true, token: '', unclaimed: true }: nothing to dedupe against, the run goes ahead as before.
 */
export async function claimChange(key, cr, { holder = 'verse-runner', ttlMs = 20 * 60 * 1000, f = fetch } = {}) {
  const branch = claimBranch(cr.name, cr.sha), r = await lockCall(key, { action: 'acquire', branch, holder, ttlMs }, f);
  if (r.status === 404 || r.status === 403) return { ok: true, token: '', branch, unclaimed: true };
  if (r.status === 409) return { ok: false, contended: true, holder: r.j.holder || '', say: r.j.say || 'claimed' };
  if (!r.ok) return { ok: false, say: r.j.say || ('claim ' + r.status) };
  return { ok: true, token: r.j.token || '', branch, ttlMs };
}
export async function releaseClaim(key, claim, { f = fetch } = {}) {
  if (!claim || !claim.token) return;
  try { await lockCall(key, { action: 'release', branch: claim.branch, token: claim.token }, f); } catch (_) {}
}
/** renew a lock every third of its lifetime until stop() is called; a failed renew is ignored (the lock lapses on its own and the next pass re-checks). */
export function keepAlive(key, { branch, token, ttlMs }, { f = fetch, every = Math.max(1000, Math.floor((ttlMs || 600000) / 3)) } = {}) {
  if (!token) return () => {};
  const t = setInterval(() => { lockCall(key, { action: 'renew', branch, token, ttlMs }, f).catch(() => {}); }, every);
  if (t.unref) t.unref();
  return () => clearInterval(t);
}

/** the default shared checkout: VERSE_RUNNER_CACHE, else ~/.cache/verse-runner/repo. Pure. */
export function defaultCacheDir(env = process.env, home = homedir()) { return String(env.VERSE_RUNNER_CACHE || '').trim() || join(home, '.cache', 'verse-runner', 'repo'); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
/** run fn while holding a lock folder (mkdir is atomic). A lock whose process is gone, or older than staleMs, is taken over. Throws after waitMs. */
export async function withDirLock(dir, fn, { waitMs = 120000, staleMs = 600000, pollMs = 200 } = {}) {
  const t0 = Date.now();
  for (;;) {
    try { mkdirSync(dir); writeFileSync(join(dir, 'owner'), String(process.pid)); break; }
    catch (e) {
      if (e.code !== 'EEXIST') throw e;
      let pid = 0, age = 0;
      try { pid = Number(readFileSync(join(dir, 'owner'), 'utf8')) || 0; } catch (_) {}
      try { age = Date.now() - statSync(dir).mtimeMs; } catch (_) {}
      if ((pid && !alive(pid)) || age > staleMs) { rmSync(dir, { recursive: true, force: true }); continue; }
      if (Date.now() - t0 > waitMs) throw new Error('waited ' + waitMs + 'ms for ' + dir);
      await sleep(pollMs);
    }
  }
  try { return await fn(); } finally { rmSync(dir, { recursive: true, force: true }); }
}

/** a command that does not block the event loop: { ok, out } like the runner's sync one. */
export function shAsync(cmd, args, opts = {}) {
  return new Promise((done) => {
    let out = '';
    const c = spawn(cmd, args, { ...opts, stdio: ['ignore', 'pipe', 'pipe'] });
    c.stdout.on('data', (d) => { out += d; if (out.length > (1 << 26)) out = out.slice(-(1 << 25)); });
    c.stderr.on('data', (d) => { out += d; if (out.length > (1 << 26)) out = out.slice(-(1 << 25)); });
    c.on('error', (e) => { out += String(e); done({ ok: false, out }); });
    c.on('close', (code) => done({ ok: code === 0, out }));
  });
}

/** the git directory of a checkout (absolute). */
export async function gitDirOf(repo, run = shAsync) {
  const r = await run('git', ['rev-parse', '--git-common-dir'], { cwd: repo });
  const g = String(r.out || '').trim().split('\n')[0];
  return r.ok && g ? (isAbsolute(g) ? g : resolve(repo, g)) : join(repo, '.git');
}
/**
 * Make sure the shared checkout exists and is current: clone it once if it is missing, otherwise fetch (a second or two, only what is new).
 * Two runners on one machine take turns on the fetch. Returns the repository's path. env: git's environment with the key (CS.gitEnv).
 */
export async function refreshCache(repo, { env, run = shAsync, say = () => {}, waitMs = 300000 } = {}) {
  const have = existsSync(join(repo, '.git'));
  if (!have) {
    mkdirSync(resolve(repo, '..'), { recursive: true });
    const lock = repo + '.clone.lock';
    await withDirLock(lock, async () => {
      if (existsSync(join(repo, '.git'))) return;
      let r;
      for (let i = 0; i < 3; i++) { // plain HTTP: a push landing while the clone reads can list a commit before its pack, so a failed clone starts over
        rmSync(repo, { recursive: true, force: true });
        r = await run('git', ['clone', '--quiet', CS.URL_(), repo], { env });
        if (r.ok) break;
        await sleep(300 * (i + 1));
      }
      if (!r.ok) throw new Error('cloning the code store: ' + String(r.out).trim().split('\n').slice(-2).join(' ').slice(0, 300));
      say('cloned the code store once into ' + repo + ' (every pass after this fetches only what is new)');
    }, { waitMs: 1800000 });
    return repo;
  }
  const lock = join(await gitDirOf(repo, run), 'verse-runner-fetch.lock');
  await withDirLock(lock, async () => {
    // the store is plain HTTP: a push that lands while this fetch reads can list a commit before its pack is listed, so a failed fetch is tried again
    let r;
    for (let i = 0; i < 4; i++) {
      r = await run('git', ['fetch', '--quiet', '--prune', '--force', 'origin', '+refs/heads/*:refs/remotes/origin/*'], { cwd: repo, env });
      if (r.ok) return;
      await sleep(300 * (i + 1));
    }
    throw new Error('fetching the code store: ' + String(r.out).trim().split('\n').slice(-2).join(' ').slice(0, 300));
  }, { waitMs });
  return repo;
}

/** an isolated checkout of `ref` at `dir` that shares the repository's objects. Adds are taken one at a time within this process (git writes the shared worktree list). */
let addChain = Promise.resolve();
export function addWorktree(repo, dir, ref, run = shAsync) {
  const go = async () => {
    for (let i = 0; i < 4; i++) { // git's own lock on the shared list: another runner added at the same moment, try again
      const r = await run('git', ['worktree', 'add', '--detach', '--quiet', dir, ref], { cwd: repo });
      if (r.ok) return r;
      if (!/lock|File exists|index\.lock/i.test(String(r.out))) return r;
      await sleep(200 * (i + 1));
    }
    return run('git', ['worktree', 'add', '--detach', '--quiet', dir, ref], { cwd: repo });
  };
  const p = addChain.then(go, go);
  addChain = p.catch(() => {});
  return p;
}
export async function removeWorktree(repo, dir, run = shAsync) {
  await run('git', ['worktree', 'remove', '--force', dir], { cwd: repo });
  rmSync(dir, { recursive: true, force: true });
  await run('git', ['worktree', 'prune'], { cwd: repo });
}

/** which checked change requests land together: name order, at most max, the change requests that did not merge cleanly onto the batch dropped by the caller. Pure. */
export function planLanding(greens, max = 4) {
  const list = [...(greens || [])].sort((a, b) => (a.cr.name < b.cr.name ? -1 : 1));
  const take = Math.max(1, Math.floor(Number(max) || 1));
  return { land: list.slice(0, take), later: list.slice(take) };
}

/** run fn(item) for every item, as many at once as limit() allows (read each time a slot frees), results in item order; a throw becomes { error } at its place. */
export async function mapLimit(items, limit, fn) {
  const gate = makeGate(typeof limit === 'function' ? limit : () => limit);
  return Promise.all(items.map((item, i) => gate(() => fn(item, i)).catch((error) => ({ error }))));
}

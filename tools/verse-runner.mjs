// Verse's runner without GitHub (2026-11-26: GitHub is not needed to update the site; 2026-12-02: the runner deploys and rolls back with the
// machine's own wrangler login, no Cloudflare API token, and keeps GitHub's main and the store's main as one).
// One pass, oldest change request first:
//   1. take the store's merge lock on main (POST /code/verse.git/lock; a second runner gets 409 and waits for the next pass)
//   2. clone Verse's code store (a-to-mind.com/code/verse.git, tools/codestore.mjs) and merge the change request (refs/heads/cr/<name>) onto main
//   3. run the gates on the merge (the same as tools/local-ship.mjs: the wipe guard, tools/review-pr.mjs --gate, tools/merge-gate.mjs)
//   4. red: report it (POST /code/verse.git/checks); the seat rebases or fixes
//   5. green: deploy the merge to Cloudflare Pages production (tools/box-deploy.mjs: wrangler pages deploy, then the live proof: the
//      deployment list, a-to-mind.com/api/health serving its build, and the everyday checks)
//   6. the proof fails: roll back by deploying the store's main again (the last tree that was live), report red, main never moved
//   7. the proof holds: move the store's main to the merge (compare and swap), report green, mark the change request deployed
//   8. GitHub's main is a copy: with VERSE_MIRROR_PUSH=1 the runner pushes main there, fast-forward only, once per landing
// Usage: node tools/verse-runner.mjs [--check-only] [--cr cr/<name>] [--sync] [--watch [--every <s>] [--sync-every <s>] [--max-runs <n>]]
//   --check-only  steps 2-3 only (any seat with a team key can run it; no main move, no deploy)
//   --sync        bring the store's main and GitHub's main together first (one `git ls-remote` when nothing moved)
//   --watch       run forever: a pass every --every seconds (5), a GitHub sync every --sync-every seconds (600); tools/verse-runner.sh supervises it
// Key (never printed): VERSE_RUNNER_KEY or ~/.verse-runner-key (a runner's key, its hash in void_code_runners), else VOID_OWNER_TOKEN.
// Env: VERSE_RUNNER_CACHE=<dir> keeps one clone there between passes (default ~/verse-runner-cache; empty or 0 = a fresh clone every pass), reset to the store's main each pass;
//   VERSE_RUNNER_DEPLOY=0 lands without deploying; VERSE_RUNNER_DRILL_BAD=1 treats the next deploy's proof as failed (the rollback drill);
//   PAGES_PROJECT (a-to-mind), SITE_URL (https://a-to-mind.com), GITHUB_REPO_URL (https://github.com/Adammbeam/Verse-A-to-Mind.git).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync, mkdirSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as CS from './codestore.mjs';
import { startLeaseBeat } from './verse-lease-beat.mjs';
import { wipeRefusal, deletedNames, allowWipe } from './wipe-guard.mjs';
import * as BD from './box-deploy.mjs';
import * as CSL from '../void-live-deploy/lib/codestore.js';

export const PROJECT = () => process.env.PAGES_PROJECT || 'a-to-mind';
export const HEALTH = () => process.env.HEALTH_URL || 'https://a-to-mind.com/api/health';
export const GATES = [['secret-scan', 'node', ['tools/secret-scan.mjs', '--base', 'origin/main']], ['review', 'node', ['tools/review-pr.mjs', '--gate']], ['merge-gate', 'node', ['tools/merge-gate.mjs']]];
const sh = (cmd, args, opts = {}) => { const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 26, ...opts }); return { ok: r.status === 0, out: String(r.stdout || '') + String(r.stderr || '') }; };
const tail = (s, n = 3) => String(s || '').trim().split('\n').slice(-n).join(' ').slice(0, 400);

/** the change request to run next: the oldest-named one whose latest check is not green or running. status: the store's /status. Pure. */
export function nextChange(status, only = null) {
  const latest = new Map();
  const rows = Array.isArray(status.latest_checks) ? status.latest_checks : (status.checks || []);
  for (const c of rows) {
    const key = c.ref + ' ' + c.sha, old = latest.get(key);
    if (!old || c.at >= old.at) latest.set(key, c);
  }
  // a red check at the same sha is a rejection: skip it until the CR is re-pushed (new sha) or re-queued (a newer check that says "retrying").
  // reds the store or a runner writes to ask for another try ("runner lease expired; retrying", "runner died mid-clone; retrying") still wait.
  const settled = (c) => c.state === 'green' || c.state === 'running' || (c.state === 'red' && !/retrying/i.test(String(c.summary || '')));
  const done = new Set([...latest].filter(([, c]) => settled(c)).map(([key]) => key));
  const want = only ? 'refs/heads/' + String(only).replace(/^refs\/heads\//, '') : null;
  return (status.changes || []).filter((r) => !want || r.name === want).filter((r) => !done.has(r.name + ' ' + r.sha)).sort((a, b) => (a.name < b.name ? -1 : 1))[0] || null;
}
/** what to do after a deploy, from the health answer: 'keep' | 'rollback' | 'nothing to roll back to'. Pure. */
export function afterDeploy(health, good) { if (health && health.ok) return 'keep'; return good ? 'rollback' : 'nothing to roll back to'; }

/** merge a change request onto main in `dir` and run the gates. -> { ok, why, sha, gates } */
export function check(dir, cr, { run = sh } = {}) {
  const gates = [], g = (args) => run('git', ['-c', 'user.email=runner@verse', '-c', 'user.name=verse-runner', ...args], { cwd: dir });
  const co = g(['checkout', '-q', '-B', 'land', 'origin/main']); if (!co.ok) return { ok: false, why: 'no main in the store: ' + tail(co.out, 1), gates };
  const m = g(['merge', '--no-ff', '-q', '-m', 'change request ' + cr.name.replace('refs/heads/', '') + ' (' + cr.sha.slice(0, 9) + ')', cr.sha]);
  if (!m.ok) { g(['merge', '--abort']); return { ok: false, conflict: true, why: 'it does not merge onto main: rebase it on the newest main and push again', gates }; }
  const del = g(['diff', '--name-only', '--diff-filter=D', 'origin/main', 'HEAD']), tree = g(['ls-tree', '-r', '--name-only', 'HEAD']);
  const wipe = wipeRefusal({ deleted: deletedNames(del.ok ? del.out : '').length, treeSize: tree.ok ? tree.out.split('\n').filter(Boolean).length : 0, allow: allowWipe() });
  if (wipe) return { ok: false, why: wipe, gates };
  for (const [name, cmd, args] of GATES) {
    const r = run(cmd, args, { cwd: dir }); gates.push({ name, ok: r.ok, why: r.ok ? '' : (name === 'review' && reviewWhy(r.out)) || tail(r.out) });
    if (!r.ok) return { ok: false, why: name + ': ' + gates[gates.length - 1].why, gates };
  }
  const sha = g(['rev-parse', 'HEAD']); return { ok: true, why: 'green', sha: sha.out.trim(), gates };
}

/** why Verse's review refused a change, from its report: the blocking bugs and risks by file:line, not the footer's line count. '' when none is named. Pure. */
export function reviewWhy(out) {
  const found = String(out || '').split('\n').map((l) => /^- \*\*(bug|risk)\*\* `([^`]+)`: (.*)$/.exec(l.trim())).filter(Boolean);
  if (!found.length) return '';
  const one = (m) => m[1] + ' ' + m[2] + ': ' + m[3].replace(/\s+/g, ' ').trim();
  return ('Verse\'s review found ' + found.length + ' blocking ' + (found.length > 1 ? 'bugs and risks' : 'bug or risk') + ': ' + one(found[0]) + (found.length > 1 ? ' (+' + (found.length - 1) + ' more)' : '')).slice(0, 400);
}

export const GITHUB_URL = () => process.env.GITHUB_REPO_URL || 'https://github.com/Adammbeam/Verse-A-to-Mind.git';
/** kept for callers that print the command: the upload tools/box-deploy.mjs runs. Pure. */
export function deployCommand(sha, platform = process.platform) { return BD.deployCommand(sha, { platform }); }
const jsonReq = async (f, key, path, method, body) => {
  const r = await f(CS.URL_() + '/' + path, { method, headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, ok: r.ok, json: await r.json().catch(() => ({})) };
};
const report = async (key, what, body, f = fetch) => { const r = await jsonReq(f, key, what, 'POST', body); if (!r.ok) throw new Error('reporting ' + what + ': ' + r.status); };
/** the store's merge lock on main. -> { ok, token } | { ok: false, holder } (409: another runner holds it) */
// a short lease kept alive while the runner works: a runner that dies (killed, machine gone) frees main within LOCK_TTL_MS, never 25 minutes
export const LOCK_TTL_MS = 3 * 60e3, LOCK_BEAT_MS = 45e3;
export async function lock(key, f = fetch, holder = 'verse-runner', ttlMs = LOCK_TTL_MS) {
  const r = await jsonReq(f, key, 'lock', 'POST', { action: 'acquire', branch: 'main', holder, ttlMs });
  return r.ok ? { ok: true, token: r.json.token, expires_at: r.json.expires_at } : { ok: false, status: r.status, contended: r.status === 409, holder: r.json.holder || '', expires_at: r.json.expires_at, say: r.json.say || '' };
}
export const unlock = (key, token, f = fetch) => (token ? jsonReq(f, key, 'lock', 'POST', { action: 'release', branch: 'main', token }).catch(() => null) : null);
// the names #326 gave them
export const acquireLock = (key, { holder = 'verse-runner', ttlMs = 600000, f = fetch } = {}) => lock(key, f, holder, ttlMs);
export const releaseLock = (key, token, { f = fetch } = {}) => unlock(key, token, f);
const crPatch = (key, ref, body, f) => jsonReq(f, key, 'crs/' + encodeURIComponent(ref.replace('refs/heads/cr/', '')), 'PATCH', body).catch(() => null);
const defaultDeploy = () => (process.env.VERSE_RUNNER_DEPLOY === '0' ? null : BD.deploy);

/** deploy commit `sha` from the clone `r` (a detached worktree of it). -> what tools/box-deploy.mjs answers */
async function deployAt(r, sha, deployFn, run) {
  const wt = mkdtempSync(join(tmpdir(), 'verse-runner-wt-')), dir = join(wt, 't');
  try {
    const w = run('git', ['worktree', 'add', '--detach', '-q', dir, sha], { cwd: r });
    if (!w.ok) return { ok: false, deployed: false, why: 'no checkout of ' + sha.slice(0, 9) + ': ' + tail(w.out, 1) };
    return await deployFn({ dir, branch: 'main' });
  } finally { run('git', ['worktree', 'remove', '--force', dir], { cwd: r }); rmSync(wt, { recursive: true, force: true }); }
}

/** where the runner keeps its one working clone between passes: VERSE_RUNNER_CACHE (empty or 0 = off), else ~/verse-runner-cache. The command line uses it; the library default is a fresh clone. */
export const cacheDirFromEnv = (env = process.env) => (env.VERSE_RUNNER_CACHE === undefined ? join(env.HOME || homedir(), 'verse-runner-cache') : /^(0|off)?$/.test(env.VERSE_RUNNER_CACHE) ? null : env.VERSE_RUNNER_CACHE);
/** the clone one pass works in -> its path. With `cacheDir`: the kept clone brought to the store's main (fetch, reset --hard, clean -fdx), seconds instead of the
 *  minutes a fresh 2.5 GB clone takes; a missing, corrupt or stale clone is thrown away and cloned fresh. Without it: a fresh clone at `tmp`. The merge lock keeps two passes out of it. */
export async function workingClone(key, { cacheDir = null, tmp, main = null, clone = CS.clone, git = sh } = {}) {
  if (!cacheDir) { await clone(key, tmp); return tmp; }
  if (existsSync(join(cacheDir, '.git'))) {
    const g = (...args) => git('git', args, { cwd: cacheDir, env: CS.gitEnv(key) });
    const steps = [['worktree', 'prune'], ['fetch', '--quiet', '--prune', 'origin', '+refs/heads/*:refs/remotes/origin/*'], ['checkout', '-q', '-f', '--detach', 'origin/main'], ['reset', '-q', '--hard', 'origin/main'], ['clean', '-fdxq']];
    try {
      if (steps.every((a) => g(...a).ok)) { const head = g('rev-parse', 'HEAD'); if (head.ok && (!main || head.out.trim() === main)) return cacheDir; }
    } catch (_) { /* a broken clone: fall through to a fresh one */ }
  }
  rmSync(cacheDir, { recursive: true, force: true }); mkdirSync(dirname(cacheDir), { recursive: true });
  await clone(key, cacheDir); return cacheDir;
}

export async function runOnce({ checkOnly = false, cacheDir = null, only = null, key = CS.keyOf(), f = fetch, run = sh, say = console.log, deployFn = defaultDeploy(), drill = process.env.VERSE_RUNNER_DRILL_BAD === '1' } = {}) {
  const st = await CS.status(key, f), cr = nextChange(st, only);
  if (!cr) { say('No change request waits for a check.'); return { ok: true, idle: true }; }
  let held = null, beat = null, onSig = null;
  if (!checkOnly) {
    held = await lock(key, f);
    if (!held.ok) { say('main is locked by ' + (held.holder || 'another runner') + ' (' + held.status + '): next pass'); return { ok: true, locked: true, contended: held.contended, holder: held.holder }; }
    // Renew on another thread. setInterval on this thread never fires during spawnSync, so a clone or a gate longer than the lease drops it.
    beat = startLeaseBeat({ url: CS.URL_() + '/lock', key, token: held.token, ttlMs: LOCK_TTL_MS, everyMs: LOCK_BEAT_MS });
    // killed mid-run: give main back before exiting, so the next runner (any machine) takes it at once
    onSig = () => { Promise.resolve(unlock(key, held.token, f)).finally(() => process.exit(130)); };
    process.once('SIGTERM', onSig); process.once('SIGINT', onSig);
  }
  const dir = mkdtempSync(join(tmpdir(), 'verse-runner-'));
  try {
    if (!checkOnly) await report(key, 'checks', { ref: cr.name, sha: cr.sha, state: 'running', summary: 'clone starting' }, f);
    const r = await workingClone(key, { cacheDir: checkOnly ? null : cacheDir, tmp: join(dir, 'r'), main: st.main }); // --check-only runs without the lock, so it never shares the kept clone
    const c = check(r, cr, { run });
    say((c.ok ? 'checked: ' : 'red: ') + cr.name + ' ' + cr.sha.slice(0, 9) + (c.ok ? '' : ' (' + c.why + ')'));
    if (checkOnly) return { ok: c.ok, check: c };
    if (!c.ok) { await report(key, 'checks', { ref: cr.name, sha: cr.sha, state: 'red', summary: c.why }, f); await crPatch(key, cr.name, { state: c.conflict ? 'needs_rebase' : 'red', verdict: c.why }, f); return { ok: false, check: c }; }
    await crPatch(key, cr.name, { state: 'merging', merge_sha: c.sha }, f);
    let d = null;
    if (deployFn) {
      d = await deployAt(r, c.sha, deployFn, run);
      if (d.ok && drill) d = { ...d, ok: false, why: 'rollback drill (VERSE_RUNNER_DRILL_BAD=1): the proof is treated as failed' };
      if (!d.ok) {
        let back = null;
        if (d.deployed && st.main) back = await deployAt(r, st.main, deployFn, run); // the store's main is the tree that was live
        const why = (d.deployed ? 'deployed, not proven: ' : 'not deployed: ') + (d.why || '') + (back ? (back.ok ? ' · rolled back to main ' + st.main.slice(0, 9) + ' (' + back.deployment + ')' : ' · ROLLBACK NOT PROVEN: ' + back.why) : '');
        if (d.deployed) await report(key, 'deploys', { sha: c.sha, deployment: String(d.deployment || 'unknown-0').slice(0, 64), state: back ? 'rolled back' : 'failed', url: d.url || '' }, f).catch(() => null);
        if (back && back.ok) await report(key, 'deploys', { sha: st.main, deployment: back.deployment, state: 'live', url: back.url || '' }, f).catch(() => null);
        // the deploy or its proof failed, not the change: say "retrying" so the next pass tries it again
        await report(key, 'checks', { ref: cr.name, sha: cr.sha, state: 'red', summary: (why.slice(0, 460) + '; retrying') }, f);
        await crPatch(key, cr.name, { state: back ? 'rolled_back' : 'red', verdict: why.slice(0, 480) }, f);
        say('red: ' + why);
        return { ok: false, check: c, deployed: !!d.deployed, rolledBack: back && back.ok ? back.deployment : null, why };
      }
    }
    let moved;
    try { moved = await CS.push({ key, ref: c.sha, to: 'main', cwd: r, f }); } // compare and swap: a main that moved meanwhile refuses
    catch (e) {
      const why = 'main move failed: ' + String(e && e.message || e);
      if (d && d.deployed && st.main) await deployAt(r, st.main, deployFn, run).catch(() => null); // the live site goes back to what main holds
      await report(key, 'checks', { ref: cr.name, sha: cr.sha, state: 'red', summary: why + '; retrying' }, f); // main moved under it: the next pass tries again
      say('red: ' + why);
      return { ok: false, check: c, why };
    }
    await report(key, 'checks', { ref: cr.name, sha: cr.sha, state: 'green', summary: c.why }, f);
    if (d) { await report(key, 'deploys', { sha: c.sha, deployment: d.deployment, state: 'live', url: d.url || '' }, f); say('live: ' + d.url + ' build ' + String(d.build || '').slice(0, 12)); }
    else say('Not deployed (VERSE_RUNNER_DEPLOY=0).');
    // after the deploy report (which marks it deployed): verified when the deploy was proven live, green when deploys are off
    await crPatch(key, cr.name, d ? { state: 'verified', merge_sha: c.sha, deploy_id: String(d.deployment || '').slice(0, 80), verdict: 'live and proven: ' + (d.url || '') } : { state: 'green', merge_sha: c.sha }, f);
    say('green: ' + cr.name + ' ' + cr.sha.slice(0, 9) + ' · main is ' + moved.sha.slice(0, 9));

    if (process.env.VERSE_MIRROR_PUSH === '1') { const p = run('git', ['push', '-q', GITHUB_URL(), c.sha + ':refs/heads/main'], { cwd: r }); say(p.ok ? 'GitHub main mirrored' : 'GitHub mirror refused (fast-forward only): ' + tail(p.out, 1)); }
    return { ok: true, landed: c.sha, deployed: !!d, deployment: d && d.deployment };
  } finally {
    if (beat && beat.stop) await beat.stop();
    if (onSig) { process.removeListener('SIGTERM', onSig); process.removeListener('SIGINT', onSig); }
    rmSync(dir, { recursive: true, force: true });
    if (held && held.ok) await unlock(key, held.token, f);
  }
}

/** what to do with the store's main and GitHub's main. Pure. -> 'same' | 'store behind' | 'github behind' | 'diverged' */
export function syncPlan(storeMain, ghMain, isAncestor) {
  if (!ghMain || storeMain === ghMain) return 'same';
  if (!storeMain || isAncestor(storeMain, ghMain)) return 'store behind';
  if (isAncestor(ghMain, storeMain)) return 'github behind';
  return 'diverged';
}
/** bring the two mains together: one ls-remote when nothing moved; a fetch, a store push and a deploy when GitHub's main is ahead. */
export async function syncGithub({ key = CS.keyOf(), f = fetch, run = sh, say = console.log, deployFn = defaultDeploy() } = {}) {
  const ls = run('git', ['ls-remote', GITHUB_URL(), 'refs/heads/main']), gh = (/^([0-9a-f]{40})\s/.exec(ls.out) || [])[1] || null;
  if (!gh) { say('GitHub main unreadable: ' + tail(ls.out, 1)); return { ok: false, plan: 'unknown' }; }
  const st = await CS.status(key, f);
  if (st.main === gh) return { ok: true, plan: 'same', main: gh };
  const dir = mkdtempSync(join(tmpdir(), 'verse-sync-'));
  try {
    const r = join(dir, 'r');
    if (st.main) await CS.clone(key, r); else run('git', ['init', '-q', r]);
    const fe = run('git', ['fetch', '-q', GITHUB_URL(), 'refs/heads/main:refs/remotes/github/main'], { cwd: r });
    if (!fe.ok) return { ok: false, plan: 'unknown', why: 'fetch from GitHub failed: ' + tail(fe.out, 1) };
    const anc = (a, b) => run('git', ['merge-base', '--is-ancestor', a, b], { cwd: r }).ok;
    const plan = syncPlan(st.main, gh, anc);
    let tip = gh;
    if (plan === 'diverged') {
      run('git', ['checkout', '-q', '-B', 'sync', 'origin/main'], { cwd: r });
      const m = run('git', ['-c', 'user.email=runner@verse', '-c', 'user.name=verse-runner', 'merge', '--no-edit', '-q', '-m', 'sync GitHub main ' + gh.slice(0, 9) + ' into the store', gh], { cwd: r });
      if (!m.ok) { say('the store and GitHub diverged and do not merge: a seat resolves it'); return { ok: false, plan }; }
      tip = run('git', ['rev-parse', 'HEAD'], { cwd: r }).out.trim();
    }
    if (plan === 'github behind') tip = st.main;
    else { const p = await CS.push({ key, ref: tip, to: 'main', cwd: r, f }); say('store main ' + String(st.main || 'empty').slice(0, 9) + ' -> ' + p.sha.slice(0, 9) + ' (' + plan + ')'); }
    if (plan !== 'github behind') { // the pull requests that reached main, so their hand-ins settle without a GitHub read (POST /code/verse.git/merged)
      const lg = run('git', ['log', '--format=%H %s', ...(st.main ? [st.main + '..' + gh] : ['-200', gh])], { cwd: r });
      const prs = CSL.mergedFromLog(lg.out).slice(0, 200);
      if (prs.length) await jsonReq(f, key, 'merged', 'POST', { prs }).catch(() => null);
    }
    if (plan !== 'store behind' && process.env.VERSE_MIRROR_PUSH === '1') { const p = run('git', ['push', '-q', GITHUB_URL(), tip + ':refs/heads/main'], { cwd: r }); say(p.ok ? 'GitHub main mirrored to ' + tip.slice(0, 9) : 'GitHub mirror refused: ' + tail(p.out, 1)); }
    let d = null;
    if (plan !== 'github behind' && deployFn) {
      d = await deployAt(r, tip, deployFn, run);
      if (d.deployed) await report(key, 'deploys', { sha: tip, deployment: String(d.deployment || 'unknown-0').slice(0, 64), state: d.ok ? 'live' : 'failed', url: d.url || '' }, f).catch(() => null);
      say(d.ok ? 'live: main ' + tip.slice(0, 9) + ' ' + d.url : 'deploy of main not proven: ' + d.why);
    }
    return { ok: !d || d.ok, plan, main: tip, deployed: !!(d && d.deployed) };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

/** the always-on loop (#326): a pass, a short wait, again; a pass that throws is counted and the loop goes on. */
export async function runLoop({ everyMs = 5000, maxRuns = Infinity, once = runOnce, say = console.log, opts = {}, signal = null } = {}) {
  let runs = 0, errors = 0;
  while (runs < maxRuns && !(signal && signal.aborted)) {
    runs++;
    try { await once(opts); } catch (e) { errors++; say('runner tick error: ' + String(e && e.message || e)); }
    if (runs >= maxRuns || (signal && signal.aborted)) break;
    await new Promise((res) => setTimeout(res, everyMs));
  }
  return { ok: true, runs, errors };
}
/** run forever: a pass every `every` seconds (a change request is picked up within that), a GitHub sync every `syncEvery` seconds. */
export function watch({ every = 5, syncEvery = 600, say = console.log, signal = null, maxRuns = Infinity } = {}) {
  let lastSync = 0;
  const stamp = (m) => say(new Date().toISOString() + ' ' + m);
  const once = async () => {
    if (syncEvery > 0 && Date.now() - lastSync >= syncEvery * 1000) {
      lastSync = Date.now();
      try { const s = await syncGithub({ say: stamp }); if (s.plan !== 'same') stamp('sync: ' + s.plan); } catch (e) { stamp('sync error: ' + (e && e.message || e)); }
    }
    return runOnce({ cacheDir: cacheDirFromEnv(), say: (m) => { if (!/^No change request/.test(m)) stamp(m); } });
  };
  return runLoop({ everyMs: Math.max(1000, every * 1000), maxRuns, once, say: stamp, signal });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2), val = (k, d) => { const i = a.indexOf(k); return i >= 0 && a[i + 1] && !a[i + 1].startsWith('--') ? a[i + 1] : d; };
  if (a.includes('--watch')) {
    const ac = new AbortController(); process.on('SIGINT', () => ac.abort()); process.on('SIGTERM', () => ac.abort());
    watch({ every: Number(val('--every', 5)), syncEvery: Number(val('--sync-every', 600)), maxRuns: val('--max-runs', null) ? Number(val('--max-runs')) : Infinity, signal: ac.signal }).then(() => process.exit(0), (e) => { console.error(e.message); process.exit(1); });
  } else (async () => { if (a.includes('--sync')) await syncGithub(); return runOnce({ checkOnly: a.includes('--check-only'), only: val('--cr', null), cacheDir: cacheDirFromEnv() }); })().then((r) => process.exit(r.ok ? 0 : 1), (e) => { console.error(e.message); process.exit(1); });
}

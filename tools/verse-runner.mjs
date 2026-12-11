// Verse's runner without GitHub (owner, 2026-11-26: "make it so that github is not needed to update the site directly").
// One pass, oldest change request first:
//   1. clone Verse's code store (a-to-mind.com/code/verse.git, tools/codestore.mjs) and merge the change request (refs/heads/cr/<name>) onto main
//   2. run the gates on the merge (the same as tools/local-ship.mjs: the wipe guard, tools/review-pr.mjs --gate, tools/merge-gate.mjs)
//   3. report the check to the store (POST /code/verse.git/checks); red stops here and the seat rebases or fixes
//   4. green: move the store's main to the merge (compare and swap: two landings never pass each other), then deploy that tree straight to
//      Cloudflare Pages (wrangler pages deploy, Direct Upload: it works for a Git-connected project too, docs: pages/get-started/direct-upload)
//   5. ask the live site's /api/health; not ok -> roll back to the last good deploy (Pages API .../deployments/<id>/rollback) and say so
//   6. mirror the store's main to GitHub when a mirror token is set (GitHub is a copy only)
// Usage: node tools/verse-runner.mjs [--check-only] [--cr cr/<name>] [--watch] [--every <sec>] [--max-runs <n>]
//   --check-only  steps 1-3 only (any seat with a team key can run it; no main move, no deploy)
// Env (never printed): VOID_OWNER_TOKEN (moves main, reports), CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID (deploy, rollback),
//   GITHUB_MIRROR_TOKEN (Adammbeam's, optional), PAGES_PROJECT (default a-to-mind), HEALTH_URL (default https://a-to-mind.com/api/health).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as CS from './codestore.mjs';
import { wipeRefusal, deletedNames, allowWipe } from './wipe-guard.mjs';
import { runnerSecrets } from './runner-token-guard.mjs';
import { createAwake } from './keep-awake.mjs';
import { fold } from './growth-fold.mjs';

export const PROJECT = () => process.env.PAGES_PROJECT || 'a-to-mind';
export const HEALTH = () => process.env.HEALTH_URL || 'https://a-to-mind.com/api/health';
export const GATES = [['review', 'node', ['tools/review-pr.mjs', '--gate']], ['merge-gate', 'node', ['tools/merge-gate.mjs']]];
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
  const done = new Set([...latest].filter(([, c]) => c.state === 'green' || c.state === 'running').map(([key]) => key));
  return (status.changes || []).filter((r) => !only || r.name === 'refs/heads/' + only).filter((r) => !done.has(r.name + ' ' + r.sha)).sort((a, b) => (a.name < b.name ? -1 : 1))[0] || null;
}
/** what to do after a deploy, from the health answer: 'keep' | 'rollback' | 'nothing to roll back to'. Pure. */
export function afterDeploy(health, good) { if (health && health.ok) return 'keep'; return good ? 'rollback' : 'nothing to roll back to'; }

/** plain verdict when a change request no longer applies on main. files: conflicted paths. Pure. */
export function conflictVerdict(files) {
  const list = (Array.isArray(files) ? files : []).map((s) => String(s).trim()).filter(Boolean);
  return 'conflicts with main in ' + (list.slice(0, 20).join(', ') || 'the overlapping files') + '; rebase and re-push';
}
/** a code-store checkout reused across passes (VERSE_RUNNER_CACHE), or '' when this process should clone. Pure. */
export function cacheDirFromEnv(env = process.env) {
  const d = String(env.VERSE_RUNNER_CACHE || '').trim();
  return d && existsSync(join(d, '.git')) ? d : '';
}

/** merge a change request onto main in `dir` and run the gates. -> { ok, why, sha, gates, conflict?, files? } */
export function check(dir, cr, { run = sh } = {}) {
  const gates = [], g = (args) => run('git', ['-c', 'user.email=runner@verse', '-c', 'user.name=verse-runner', ...args], { cwd: dir });
  const co = g(['checkout', '-q', '-B', 'land', 'origin/main']); if (!co.ok) return { ok: false, why: 'no main in the store: ' + tail(co.out, 1), gates };
  const m = g(['merge', '--no-ff', '-q', '-m', 'change request ' + cr.name.replace('refs/heads/', '') + ' (' + cr.sha.slice(0, 9) + ')', cr.sha]);
  if (!m.ok) {
    const u = g(['diff', '--name-only', '--diff-filter=U']);
    g(['merge', '--abort']);
    const files = String(u.ok ? u.out : '').split('\n').map((s) => s.trim()).filter(Boolean);
    return { ok: false, conflict: true, files, why: 'it does not merge onto main: rebase it on the newest main and push again', gates };
  }
  const del = g(['diff', '--name-only', '--diff-filter=D', 'origin/main', 'HEAD']), tree = g(['ls-tree', '-r', '--name-only', 'HEAD']);
  const wipe = wipeRefusal({ deleted: deletedNames(del.ok ? del.out : '').length, treeSize: tree.ok ? tree.out.split('\n').filter(Boolean).length : 0, allow: allowWipe() });
  if (wipe) return { ok: false, why: wipe, gates };
  for (const [name, cmd, args] of GATES) {
    const r = run(cmd, args, { cwd: dir }); gates.push({ name, ok: r.ok, why: r.ok ? '' : tail(r.out) });
    if (!r.ok) return { ok: false, why: name + ': ' + gates[gates.length - 1].why, gates };
  }
  const sha = g(['rev-parse', 'HEAD']); return { ok: true, why: 'green', sha: sha.out.trim(), gates };
}

const cf = async (path, { method = 'GET', f = fetch } = {}) => {
  const sec = runnerSecrets();
  if (!sec.ok) throw new Error(sec.why);
  const r = await f('https://api.cloudflare.com/client/v4/accounts/' + sec.account + '/pages/projects/' + PROJECT() + path, { method, headers: { authorization: 'Bearer ' + sec.token } });
  const j = await r.json().catch(() => ({})); if (!r.ok || j.success === false) throw new Error('Cloudflare ' + method + ' ' + path + ': ' + r.status + ' ' + ((j.errors && j.errors[0] && j.errors[0].message) || '')); return j.result;
};
/** Fold growth/entries into the ledger copy the upload serves. The old deploy did this
 *  (growth-fold --keep). GitHub Pages publishes void-live-deploy with an empty build command, so it
 *  cannot run the fold: growth-fold.yml commits the folded ledger onto main instead.
 *  A change that never wrote an entry file still gets no public line: the merge does not invent one
 *  from the commit subject. A checkout with no waiting files is unchanged, so a tiny test tree deploys. */
export function foldServedLedger(dir) {
  return fold({ ledger: join(dir, 'void-live-deploy', 'void.growth.json'), dir: join(dir, 'growth', 'entries'), keep: true });
}

/** the wrangler command for this machine: Windows needs cmd.exe to run the npx.cmd shim. Pure. */
export function deployCommand(sha, platform = process.platform) {
  const args = ['--yes', 'wrangler', 'pages', 'deploy', '.', '--project-name', PROJECT(), '--branch', 'main', '--commit-hash', sha, '--commit-message', 'verse-runner ' + sha.slice(0, 9)];
  return platform === 'win32' ? { cmd: 'cmd.exe', args: ['/c', 'npx', ...args] } : { cmd: 'npx', args };
}
/** deploy `dir`/void-live-deploy to Pages production, then the newest deployment's id and url */
export async function deploy(dir, sha, { run = sh, f = fetch } = {}) {
  try { foldServedLedger(dir); }
  catch (e) { return { ok: false, why: 'changelog fold failed: ' + String(e && e.message || e).slice(0, 300) }; }
  const { cmd, args } = deployCommand(sha);
  // wrangler reads functions/ and wrangler.toml from where it runs, and both live in void-live-deploy: run there, or the upload has the files and no API (404 on /api/health)
  const d = run(cmd, args, { cwd: join(dir, 'void-live-deploy'), env: process.env });
  if (!d.ok) return { ok: false, why: 'wrangler pages deploy failed: ' + tail(d.out) };
  const list = await cf('/deployments?env=production&per_page=1', { f }), top = (list || [])[0];
  return top ? { ok: true, deployment: top.id, url: top.url } : { ok: false, why: 'deployed, but the deployment list was empty' };
}
export const rollback = (id, f = fetch) => cf('/deployments/' + id + '/rollback', { method: 'POST', f });
export async function healthOf(f = fetch, url = HEALTH(), waitMs = 5000) {
  for (let i = 0; i < 3; i++) { // a fresh deploy can take a few seconds to reach every edge
    try { const r = await f(url + '?runner=' + Date.now(), { signal: AbortSignal.timeout(10000) }); const j = await r.json(); if (r.ok && j.ok) return j; } catch (_) {}
    if (i < 2) await new Promise((res) => setTimeout(res, waitMs * (i + 1)));
  }
  return { ok: false };
}
const report = async (key, what, body, f = fetch) => { const r = await f(CS.URL_() + '/' + what, { method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: JSON.stringify(body) }); if (!r.ok) throw new Error('reporting ' + what + ': ' + r.status); };
const crIdFromRef = (ref) => String(ref || '').replace(/^refs\/heads\/cr\//, '');
async function patchCr(key, ref, body, f = fetch) {
  const id = crIdFromRef(ref);
  if (!id || id === ref) return;
  try { await f(CS.URL_() + '/crs/' + encodeURIComponent(id), { method: 'PATCH', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: JSON.stringify(body) }); } catch (_) {}
}
export async function acquireLock(key, { branch = 'main', holder = 'verse-runner', ttlMs = 600000, f = fetch } = {}) {
  const r = await f(CS.URL_() + '/lock', { method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: JSON.stringify({ action: 'acquire', branch, holder, ttlMs }) });
  if (r.status === 404) return { ok: true, unsupported: true, token: '' };
  const j = await r.json().catch(() => ({}));
  if (r.status === 409) return { ok: false, contended: true, say: j.say || 'locked' };
  if (!r.ok) return { ok: false, say: j.say || ('lock ' + r.status) };
  return { ok: true, token: j.token || '' };
}
export async function releaseLock(key, token, { branch = 'main', f = fetch } = {}) {
  if (!token) return;
  try { await f(CS.URL_() + '/lock', { method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: JSON.stringify({ action: 'release', branch, token }) }); } catch (_) {}
}

export async function runOnce({ checkOnly = false, only = null, key = CS.keyOf(), f = fetch, run = sh, say = console.log, waitMs = 5000, cacheDir = '', awake = null } = {}) {
  const st = await CS.status(key, f), cr = nextChange(st, only);
  if (!cr) { say('No change request waits for a check.'); return { ok: true, idle: true }; }
  if (awake) awake.start();
  const cached = cacheDir && existsSync(join(cacheDir, '.git')) ? cacheDir : '';
  const dir = cached ? '' : mkdtempSync(join(tmpdir(), 'verse-runner-'));
  const r = cached || join(dir, 'r');
  try {
    if (!cached) await CS.clone(key, r);
    const c = check(r, cr, { run });
    say((c.ok ? 'checked: ' : 'red: ') + cr.name + ' ' + cr.sha.slice(0, 9) + (c.ok ? '' : ' (' + c.why + ')'));
    if (checkOnly) return { ok: c.ok, check: c };
    if (!c.ok) {
      await report(key, 'checks', { ref: cr.name, sha: cr.sha, state: 'red', summary: c.why }, f);
      if (c.conflict) await patchCr(key, cr.name, { state: 'needs_rebase', verdict: conflictVerdict(c.files) }, f);
      return { ok: false, check: c };
    }
    const lk = await acquireLock(key, { branch: 'main', holder: 'verse-runner', f });
    if (!lk.ok) {
      say('deferred (merge lock busy): ' + lk.say);
      return { ok: true, contended: true, why: lk.say };
    }
    try {
      await report(key, 'checks', { ref: cr.name, sha: cr.sha, state: 'running', summary: c.why }, f);
      await patchCr(key, cr.name, { state: 'merging', merge_sha: c.sha }, f);
      let moved;
      try { moved = await CS.push({ key, ref: c.sha, to: 'main', cwd: r, f }); } // compare and swap: a main that moved meanwhile refuses, the next pass re-checks
      catch (e) {
        const why = 'main move failed: ' + String(e && e.message || e);
        await report(key, 'checks', { ref: cr.name, sha: cr.sha, state: 'red', summary: why }, f);
        await patchCr(key, cr.name, { state: 'red', verdict: why }, f);
        say('red: ' + why);
        return { ok: false, check: c, why };
      }
      await report(key, 'checks', { ref: cr.name, sha: cr.sha, state: 'green', summary: c.why }, f);
      say('green: ' + cr.name + ' ' + cr.sha.slice(0, 9));
      say('main is ' + moved.sha.slice(0, 9));
      const sec = runnerSecrets();
      if (!sec.ok) { say(sec.why); return { ok: true, landed: c.sha, deployed: false }; }
      const good = (await CS.status(key, f)).deploys || [], last = good.find((d) => d.state === 'live') || null; // newest first
      const d = await deploy(r, c.sha, { run, f });
      if (!d.ok) {
        await patchCr(key, cr.name, { state: 'red', verdict: d.why }, f);
        say(d.why);
        return { ok: false, landed: c.sha, deployed: false, why: d.why };
      }
      const health = await healthOf(f, HEALTH(), waitMs), next = afterDeploy(health, last);
      if (next === 'rollback') {
        await rollback(last.deployment, f);
        await report(key, 'deploys', { sha: c.sha, deployment: d.deployment, state: 'rolled back', url: d.url }, f);
        await patchCr(key, cr.name, { state: 'rolled_back', deploy_id: d.deployment, verdict: 'health failed, rolled back to ' + last.deployment }, f);
        say('Health failed: rolled back to ' + last.deployment);
        return { ok: false, landed: c.sha, rolledBack: last.deployment };
      }
      await report(key, 'deploys', { sha: c.sha, deployment: d.deployment, state: next === 'keep' ? 'live' : 'failed', url: d.url }, f);
      if (next === 'keep') await patchCr(key, cr.name, { state: 'verified', deploy_id: d.deployment, verdict: 'live and health ok: ' + d.url }, f);
      else await patchCr(key, cr.name, { state: 'red', deploy_id: d.deployment, verdict: 'health failed and no earlier deploy to roll back to' }, f);
      say(next === 'keep' ? 'live: ' + d.url : 'Health failed and there is no earlier good deploy to go back to');
      if (process.env.GITHUB_MIRROR_TOKEN) { const p = run('git', ['push', '-q', 'https://github.com/Adammbeam/Verse-A-to-Mind.git', c.sha + ':refs/heads/main'], { cwd: r, env: { ...process.env, GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'http.extraHeader', GIT_CONFIG_VALUE_0: 'Authorization: Basic ' + Buffer.from('x-access-token:' + process.env.GITHUB_MIRROR_TOKEN).toString('base64'), GIT_TERMINAL_PROMPT: '0' } }); say(p.ok ? 'GitHub main mirrored' : 'GitHub mirror refused (fast-forward only): ' + tail(p.out, 1)); }
      return { ok: next === 'keep', landed: c.sha, deployment: d.deployment };
    } finally {
      await releaseLock(key, lk.token, { branch: 'main', f });
    }
  } finally { if (dir) rmSync(dir, { recursive: true, force: true }); if (awake) awake.stop(); }
}

/** Always-on runner loop: polls for pending change requests on a fixed interval without crashing on transient errors. */
export async function runLoop({ everyMs = 60000, maxRuns = Infinity, once = runOnce, say = console.log, opts = {}, signal = null } = {}) {
  let runs = 0, errors = 0;
  while (runs < maxRuns && !(signal && signal.aborted)) {
    runs++;
    try { await once(opts); }
    catch (e) { errors++; say('runner tick error: ' + String(e && e.message || e)); }
    if (runs >= maxRuns || (signal && signal.aborted)) break;
    await new Promise((res) => setTimeout(res, everyMs));
  }
  return { ok: true, runs, errors };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2);
  const val = (flag) => { const idx = a.indexOf(flag); return idx >= 0 && a[idx + 1] && !a[idx + 1].startsWith('--') ? a[idx + 1] : null; };
  const awake = createAwake({ say: console.log });
  process.on('exit', () => awake.stop());
  const opts = { checkOnly: a.includes('--check-only'), only: val('--cr'), awake };
  if (a.includes('--watch')) {
    const sec = Number(val('--every')) || 60;
    const max = val('--max-runs') ? Number(val('--max-runs')) : Infinity;
    const ac = new AbortController();
    process.on('SIGINT', () => ac.abort());
    process.on('SIGTERM', () => ac.abort());
    runLoop({ everyMs: Math.max(1000, sec * 1000), maxRuns: max, opts, signal: ac.signal }).then(() => process.exit(0), (e) => { console.error(e.message); process.exit(1); });
  } else {
    runOnce(opts).then((r) => process.exit(r.ok ? 0 : 1), (e) => { console.error(e.message); process.exit(1); });
  }
}

// Verse's runner without GitHub (owner, 2026-11-26: "make it so that github is not needed to update the site directly").
// One pass, oldest change request first:
//   1. clone Verse's code store (a-to-mind.com/code/verse.git, tools/codestore.mjs) and merge the change request (refs/heads/cr/<name>) onto main
//   2. run the gates on the merge (the same as tools/local-ship.mjs: the wipe guard, tools/review-pr.mjs --gate, tools/merge-gate.mjs)
//   3. report the check to the store (POST /code/verse.git/checks); red stops here and the seat rebases or fixes
//   4. green: move the store's main to the merge (compare and swap: two landings never pass each other), then deploy that tree straight to
//      Cloudflare Pages (wrangler pages deploy, Direct Upload: it works for a Git-connected project too, docs: pages/get-started/direct-upload)
//   5. ask the live site's /api/health; not ok -> roll back to the last good deploy (Pages API .../deployments/<id>/rollback) and say so
//   6. mirror the store's main to GitHub when a mirror token is set (GitHub is a copy only)
// Several change requests in one pass (owner, 2026-12-12: "build multiple"): every waiting change request is claimed first (one lock row each in the store, so
// two runners never check the same one), checked side by side in its own worktree of ONE warm checkout (a fetch of what is new, never a re-clone), and the
// green ones land together: merged onto the newest main, the gates run once more on that combined tree (the review gate always, in full), main moves by compare
// and swap once, and ONE deploy ships the batch. Where the time went prints at the end, slowest first.
// Usage: node tools/verse-runner.mjs [--check-only] [--cr cr/<name>] [--watch] [--every <sec>] [--max-runs <n>]
//                                    [--concurrency <n|auto>] [--batch <n>] [--lock-wait <sec>] [--cache <dir>] [--no-cache]
//   --check-only  steps 1-3 only (any seat with a team key can run it; no main move, no deploy)
//   --concurrency how many change requests are checked at once (default auto: a share of the cores, fewer while the machine is busy)
//   --batch       the most change requests claimed and landed in one pass (default 4)
//   --lock-wait   seconds to wait for another runner's landing to finish before deferring (default 600 in the CLI)
//   --cache       the warm checkout (default VERSE_RUNNER_CACHE, else ~/.cache/verse-runner/repo); --no-cache clones fresh for the pass
//   run several runners side by side: start this command more than once (each claims different change requests); the merge lock keeps landings in turn
// Env (never printed): VOID_OWNER_TOKEN (moves main, reports), CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID (deploy, rollback),
//   GITHUB_MIRROR_TOKEN (Adammbeam's, optional), PAGES_PROJECT (default a-to-mind), HEALTH_URL (default https://a-to-mind.com/api/health).
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir, cpus, loadavg } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as CS from './codestore.mjs';
import { wipeRefusal, deletedNames, allowWipe } from './wipe-guard.mjs';
import { runnerSecrets } from './runner-token-guard.mjs';
import { createAwake } from './keep-awake.mjs';
import { fold } from './growth-fold.mjs';
import { writeVersion } from './verse-version.mjs';
import { phaseTimer, fmtPhases, runnerConcurrency } from './gate-timing.mjs';
import * as RM from './runner-multi.mjs';

export const PROJECT = () => process.env.PAGES_PROJECT || 'a-to-mind';
export const HEALTH = () => process.env.HEALTH_URL || 'https://a-to-mind.com/api/health';
export const GATES = [['review', 'node', ['tools/review-pr.mjs', '--gate']], ['merge-gate', 'node', ['tools/merge-gate.mjs']]];
const sh = RM.shAsync; // does not block the event loop, so change requests check side by side
const tail = (s, n = 3) => String(s || '').trim().split('\n').slice(-n).join(' ').slice(0, 400);

/** the change request to run next: the oldest-named one whose latest check is not green or running. status: the store's /status. Pure. */
export function nextChange(status, only = null) { return RM.pendingChanges(status, only)[0] || null; }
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

/** merge a change request onto main in `dir` (a clone or a worktree) and look for a wipe. -> { ok, why, base, conflict?, files? }; ok means merged cleanly. */
export async function mergeChange(dir, cr, { run = sh, branch = null } = {}) {
  const g = (args) => run('git', ['-c', 'user.email=runner@verse', '-c', 'user.name=verse-runner', ...args], { cwd: dir });
  const co = await g(branch ? ['checkout', '-q', '-B', branch, 'origin/main'] : ['checkout', '-q', '--detach', 'origin/main']); if (!co.ok) return { ok: false, why: 'no main in the store: ' + tail(co.out, 1) };
  const base = String((await g(['rev-parse', 'HEAD'])).out).trim();
  const m = await g(['merge', '--no-ff', '-q', '-m', 'change request ' + cr.name.replace('refs/heads/', '') + ' (' + cr.sha.slice(0, 9) + ')', cr.sha]);
  if (!m.ok) {
    const u = await g(['diff', '--name-only', '--diff-filter=U']);
    await g(['merge', '--abort']);
    const files = String(u.ok ? u.out : '').split('\n').map((s) => s.trim()).filter(Boolean);
    return { ok: false, conflict: true, files, base, why: 'it does not merge onto main: rebase it on the newest main and push again' };
  }
  const wipe = await wipeOf(dir, run);
  return wipe ? { ok: false, why: wipe, base } : { ok: true, why: 'merged', base };
}
/** the wipe guard on the tree in `dir` against origin/main: '' when fine, else the refusal. */
export async function wipeOf(dir, run = sh) {
  const g = (args) => run('git', args, { cwd: dir });
  const del = await g(['diff', '--name-only', '--diff-filter=D', 'origin/main', 'HEAD']), tree = await g(['ls-tree', '-r', '--name-only', 'HEAD']);
  return wipeRefusal({ deleted: deletedNames(del.ok ? del.out : '').length, treeSize: tree.ok ? tree.out.split('\n').filter(Boolean).length : 0, allow: allowWipe() }) || '';
}
/** the "where the time went" lines a gate printed (tools/merge-gate.mjs), or []. Pure. */
export function phasesOf(text) {
  const lines = String(text || '').split('\n'), i = lines.findIndex((l) => /^merge-gate: where the time went/.test(l));
  return i < 0 ? [] : lines.slice(i + 1).filter((l) => /^\s+\S+\s+\d+%\s/.test(l)).map((l) => l.trimEnd());
}
/** the gates, in order, stopping at the first red. Always both: the review gate (review-pr.mjs --gate, in full) and the merge gate. env: given to the gates (a runner running several gates side by side tells each to share the machine). */
export async function runGates(dir, { run = sh, env = null, T = null, label = '', gates = GATES } = {}) {
  const out = [];
  for (const [name, cmd, args] of gates) {
    const t = Date.now(), r = await run(cmd, args, env ? { cwd: dir, env } : { cwd: dir }), ms = Date.now() - t;
    if (T) T.add(name + (label ? ' ' + label : ''), ms);
    out.push({ name, ok: r.ok, ms, why: r.ok ? '' : tail(r.out), phases: phasesOf(r.out) });
    if (!r.ok) return { ok: false, why: name + ': ' + out[out.length - 1].why, gates: out };
  }
  return { ok: true, why: 'green', gates: out };
}
/** merge a change request onto main in `dir` and run the gates. -> { ok, why, sha, base, gates, conflict?, files? } */
export async function check(dir, cr, { run = sh, branch = null, env = null, T = null } = {}) {
  const m = await mergeChange(dir, cr, { run, branch });
  if (!m.ok) return { ...m, gates: [] };
  const r = await runGates(dir, { run, env, T, label: cr.name.replace('refs/heads/cr/', '') });
  if (!r.ok) return { ok: false, why: r.why, base: m.base, gates: r.gates };
  const sha = await run('git', ['rev-parse', 'HEAD'], { cwd: dir });
  return { ok: true, why: 'green', sha: String(sha.out).trim(), base: m.base, gates: r.gates };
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

/** Write this tree's version number (Verse 1.<landed change requests>) to void-live-deploy/version.json, so every landing
 *  ships a higher number for /api/version, /whats-new/ and the build notes. A failure here never stops a deploy. */
export function stampVersion(dir) {
  try { return writeVersion(dir); } catch (_) { return null; }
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
  stampVersion(dir);
  const { cmd, args } = deployCommand(sha);
  // wrangler reads functions/ and wrangler.toml from where it runs, and both live in void-live-deploy: run there, or the upload has the files and no API (404 on /api/health)
  const d = await run(cmd, args, { cwd: join(dir, 'void-live-deploy'), env: process.env });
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

/**
 * One pass over every waiting change request (or just `only`): claim, check side by side in worktrees of one warm checkout, land the green ones together
 * (compare and swap on main, once), one deploy, one health check. -> { ok, idle?, contended?, results: [{ cr, check }], landed?, deployed?, deployment?, rolledBack?, why?, check? }
 * (check, why, landed and the rest describe the first change request, as the one-at-a-time runner answered.)
 */
export async function runBatch({ checkOnly = false, only = null, key = CS.keyOf(), f = fetch, run = sh, say = console.log, waitMs = 5000, cacheDir = '', awake = null,
  concurrency = 1, maxBatch = 4, lockWaitMs = 0, lockPollMs = 3000, holder = 'verse-runner-' + process.pid, cores = cpus().length, load = () => loadavg()[0] } = {}) {
  const T = phaseTimer(), wall0 = Date.now();
  const st = await T.time('status', () => CS.status(key, f)), pending = RM.pendingChanges(st, only);
  if (!pending.length) { say('No change request waits for a check.'); return { ok: true, idle: true }; }
  const claims = new Map(), mine = [], stops = [];
  for (const cr of pending) {
    if (mine.length >= Math.max(1, maxBatch)) break;
    const cl = await RM.claimChange(key, cr, { holder, f });
    if (cl.ok) { claims.set(cr.name, cl); mine.push(cr); stops.push(RM.keepAlive(key, cl, { f })); }
    else say('skipped, ' + (cl.contended ? 'another runner has it' : cl.say) + ': ' + cr.name.replace('refs/heads/', '') + ' ' + cr.sha.slice(0, 9));
  }
  if (!mine.length) { say('Every waiting change request is already claimed by another runner.'); return { ok: true, idle: true, busy: true }; }
  if (awake) awake.start();
  const cached = !!cacheDir, tmp = mkdtempSync(join(tmpdir(), 'verse-runner-')), r = cached ? cacheDir : join(tmp, 'r');
  const results = [], limit = () => runnerConcurrency({ want: concurrency, cores, load1: load() }), share = Math.max(1, Math.min(limit(), mine.length));
  const gateEnv = share > 1 || process.env.VOID_POOL_SHARE ? { ...process.env, VOID_POOL_SHARE: String(share) } : null; // the gates of side-by-side change requests share the cores
  let wtN = 0, mainStop = () => {}, mainLock = null;
  const done = async () => { for (const s of stops) s(); mainStop(); for (const cl of claims.values()) await RM.releaseClaim(key, cl, { f }); if (mainLock && mainLock.token) await releaseLock(key, mainLock.token, { branch: 'main', f }); };
  const out = (o) => { const lines = fmtPhases(T.list, { top: 10 }); say('where the time went (' + ((Date.now() - wall0) / 1000).toFixed(1) + 's wall, slowest first):'); for (const l of lines) say(l); return { results, ...o }; };
  try {
    if (cached) await T.time('fetch the store (warm checkout)', () => RM.refreshCache(cacheDir, { env: CS.gitEnv(key), run, say }));
    else await T.time('clone the store', () => CS.clone(key, r));
    const task = async (cr) => {
      const wt = join(tmp, 'wt-' + (wtN++));
      const add = await T.time('worktree', () => RM.addWorktree(r, wt, 'origin/main', run));
      if (!add.ok) return { cr, check: { ok: false, why: 'worktree: ' + tail(add.out, 1), gates: [], runnerError: true } };
      try {
        const c = await check(wt, cr, { run, env: gateEnv, T });
        for (const gt of c.gates || []) if (gt.phases && gt.phases.length) { say(cr.name.replace('refs/heads/', '') + ' ' + gt.name + ' (' + (gt.ms / 1000).toFixed(1) + 's), slowest first:'); for (const l of gt.phases.slice(0, 5)) say(l); }
        say((c.ok ? 'checked: ' : 'red: ') + cr.name + ' ' + cr.sha.slice(0, 9) + (c.ok ? '' : ' (' + c.why + ')'));
        if (!c.ok && !checkOnly) {
          await report(key, 'checks', { ref: cr.name, sha: cr.sha, state: 'red', summary: c.why }, f);
          if (c.conflict) await patchCr(key, cr.name, { state: 'needs_rebase', verdict: conflictVerdict(c.files) }, f);
        }
        return { cr, check: c };
      } finally { await RM.removeWorktree(r, wt, run).catch(() => {}); }
    };
    const raw = await RM.mapLimit(mine, limit, task);
    raw.forEach((x, i) => results.push(x && x.cr ? x : { cr: mine[i], check: { ok: false, why: 'runner error: ' + String(x && x.error && x.error.message || x && x.error || 'unknown').slice(0, 300), gates: [], runnerError: true } }));
    const first = results[0].check, greens = results.filter((x) => x.check.ok);
    if (checkOnly) return out({ ok: results.every((x) => x.check.ok), check: first });
    if (!greens.length) return out({ ok: false, check: first });
    const { land } = RM.planLanding(greens, maxBatch);
    // the merge lock: one landing at a time. Another runner's landing in progress is waited for (lockWaitMs), then this pass defers and its claims are let go.
    const lockT0 = Date.now(); let lk = await acquireLock(key, { branch: 'main', holder, f });
    while (!lk.ok && lk.contended && Date.now() - lockT0 < lockWaitMs) { await new Promise((res) => setTimeout(res, lockPollMs)); lk = await acquireLock(key, { branch: 'main', holder, f }); }
    T.add('wait for the merge lock', Date.now() - lockT0);
    if (!lk.ok) { say('deferred (merge lock busy): ' + lk.say); return out({ ok: true, contended: true, why: lk.say, check: first }); }
    mainLock = lk; mainStop = RM.keepAlive(key, { branch: 'main', token: lk.token, ttlMs: 600000 }, { f });
    if (cached) await T.time('fetch the store (warm checkout)', () => RM.refreshCache(cacheDir, { env: CS.gitEnv(key), run, say })); // main may have moved while this pass was checking
    const baseNow = String((await run('git', ['rev-parse', 'origin/main'], { cwd: r })).out).trim();
    // the batch: one change request that was checked on this very main lands as checked; anything else is merged together onto the newest main and the gates run once more on that tree
    let tip = null, batch = [];
    if (land.length === 1 && land[0].check.base === baseNow) { tip = land[0].check.sha; batch = land; }
    else {
      for (const members of land.length > 1 ? [land, land.slice(0, 1)] : [land]) {
        const wt = join(tmp, 'wt-tip-' + (wtN++));
        const add = await RM.addWorktree(r, wt, 'origin/main', run);
        if (!add.ok) { say('worktree for the batch: ' + tail(add.out, 1)); break; }
        try {
          const g = (args) => run('git', ['-c', 'user.email=runner@verse', '-c', 'user.name=verse-runner', ...args], { cwd: wt });
          const merged = [];
          for (const x of members) {
            const m = await g(['merge', '--no-ff', '-q', '-m', 'change request ' + x.cr.name.replace('refs/heads/', '') + ' (' + x.cr.sha.slice(0, 9) + ')', x.cr.sha]);
            if (m.ok) { merged.push(x); continue; }
            const u = await g(['diff', '--name-only', '--diff-filter=U']); await g(['merge', '--abort']);
            const files = String(u.ok ? u.out : '').split('\n').map((s) => s.trim()).filter(Boolean), why = 'it does not merge onto the newest main (another change landed first): ' + conflictVerdict(files);
            say('red: ' + x.cr.name + ' (' + why + ')');
            await report(key, 'checks', { ref: x.cr.name, sha: x.cr.sha, state: 'red', summary: why }, f);
            await patchCr(key, x.cr.name, { state: 'needs_rebase', verdict: conflictVerdict(files) }, f);
            x.check = { ok: false, conflict: true, why, gates: x.check.gates };
          }
          if (!merged.length) continue;
          const wipe = await wipeOf(wt, run);
          if (wipe) { say('red: ' + wipe); for (const x of merged) { await report(key, 'checks', { ref: x.cr.name, sha: x.cr.sha, state: 'red', summary: wipe }, f); x.check = { ok: false, why: wipe, gates: [] }; } continue; }
          const gr = await runGates(wt, { run, env: gateEnv, T, label: 'on the batch (' + merged.length + ')' });
          if (!gr.ok) {
            say('the batch is red: ' + gr.why);
            if (merged.length === 1) { await report(key, 'checks', { ref: merged[0].cr.name, sha: merged[0].cr.sha, state: 'red', summary: gr.why }, f); merged[0].check = { ok: false, why: gr.why, gates: gr.gates }; }
            continue; // several: the first one alone next
          }
          tip = String((await run('git', ['rev-parse', 'HEAD'], { cwd: wt })).out).trim(); batch = merged; break;
        } finally { await RM.removeWorktree(r, wt, run).catch(() => {}); }
      }
    }
    if (!tip) return out({ ok: false, check: (results.find((x) => !x.check.ok) || results[0]).check, why: 'nothing in the batch could land on the newest main' });
    const names = batch.map((x) => x.cr.name.replace('refs/heads/', '')).join(', ');
    for (const x of batch) { await report(key, 'checks', { ref: x.cr.name, sha: x.cr.sha, state: 'running', summary: 'green' }, f); await patchCr(key, x.cr.name, { state: 'merging', merge_sha: tip }, f); }
    let moved;
    try { moved = await T.time('move main (compare and swap)', () => CS.push({ key, ref: tip, to: 'main', cwd: r, f })); } // a main that moved meanwhile refuses, the next pass re-checks
    catch (e) {
      const why = 'main move failed: ' + String(e && e.message || e);
      for (const x of batch) { await report(key, 'checks', { ref: x.cr.name, sha: x.cr.sha, state: 'red', summary: why }, f); await patchCr(key, x.cr.name, { state: 'red', verdict: why }, f); }
      say('red: ' + why);
      return out({ ok: false, check: batch[0].check, why });
    }
    for (const x of batch) { await report(key, 'checks', { ref: x.cr.name, sha: x.cr.sha, state: 'green', summary: 'green' }, f); say('green: ' + x.cr.name + ' ' + x.cr.sha.slice(0, 9)); }
    say('main is ' + moved.sha.slice(0, 9) + (batch.length > 1 ? ' (' + batch.length + ' change requests landed together: ' + names + ')' : ''));
    const sec = runnerSecrets();
    if (!sec.ok) { say(sec.why); return out({ ok: true, landed: tip, deployed: false, check: batch[0].check }); }
    const good = (await CS.status(key, f)).deploys || [], last = good.find((d) => d.state === 'live') || null; // newest first
    const dwt = join(tmp, 'wt-deploy');
    const dadd = await RM.addWorktree(r, dwt, tip, run);
    if (!dadd.ok) { const why = 'worktree for the deploy: ' + tail(dadd.out, 1); for (const x of batch) await patchCr(key, x.cr.name, { state: 'red', verdict: why }, f); say(why); return out({ ok: false, landed: tip, deployed: false, why }); }
    let d;
    try { d = await T.time('wrangler pages deploy (one for the batch)', () => deploy(dwt, tip, { run, f })); } finally { await RM.removeWorktree(r, dwt, run).catch(() => {}); }
    if (!d.ok) {
      for (const x of batch) await patchCr(key, x.cr.name, { state: 'red', verdict: d.why }, f);
      say(d.why);
      return out({ ok: false, landed: tip, deployed: false, why: d.why });
    }
    const health = await T.time('health check', () => healthOf(f, HEALTH(), waitMs)), next = afterDeploy(health, last);
    if (next === 'rollback') {
      await rollback(last.deployment, f);
      await report(key, 'deploys', { sha: tip, deployment: d.deployment, state: 'rolled back', url: d.url }, f);
      for (const x of batch) await patchCr(key, x.cr.name, { state: 'rolled_back', deploy_id: d.deployment, verdict: 'health failed, rolled back to ' + last.deployment }, f);
      say('Health failed: rolled back to ' + last.deployment);
      return out({ ok: false, landed: tip, rolledBack: last.deployment });
    }
    await report(key, 'deploys', { sha: tip, deployment: d.deployment, state: next === 'keep' ? 'live' : 'failed', url: d.url }, f);
    for (const x of batch) {
      if (next === 'keep') await patchCr(key, x.cr.name, { state: 'verified', deploy_id: d.deployment, verdict: 'live and health ok: ' + d.url }, f);
      else await patchCr(key, x.cr.name, { state: 'red', deploy_id: d.deployment, verdict: 'health failed and no earlier deploy to roll back to' }, f);
    }
    say(next === 'keep' ? 'live: ' + d.url : 'Health failed and there is no earlier good deploy to go back to');
    if (process.env.GITHUB_MIRROR_TOKEN) { const p = await run('git', ['push', '-q', 'https://github.com/Adammbeam/Verse-A-to-Mind.git', tip + ':refs/heads/main'], { cwd: r, env: { ...process.env, GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'http.extraHeader', GIT_CONFIG_VALUE_0: 'Authorization: Basic ' + Buffer.from('x-access-token:' + process.env.GITHUB_MIRROR_TOKEN).toString('base64'), GIT_TERMINAL_PROMPT: '0' } }); say(p.ok ? 'GitHub main mirrored' : 'GitHub mirror refused (fast-forward only): ' + tail(p.out, 1)); }
    return out({ ok: next === 'keep', landed: tip, deployment: d.deployment, check: batch[0].check });
  } finally {
    await done();
    if (cached) await run('git', ['worktree', 'prune'], { cwd: r }).catch(() => {});
    rmSync(tmp, { recursive: true, force: true });
    if (awake) awake.stop();
  }
}
/** one change request at a time, as before: a pass that claims and lands at most one. */
export const runOnce = (opts = {}) => runBatch({ ...opts, concurrency: 1, maxBatch: 1 });

/** Always-on runner loop: polls for pending change requests on a fixed interval without crashing on transient errors. */
export async function runLoop({ everyMs = 60000, maxRuns = Infinity, once = runBatch, say = console.log, opts = {}, signal = null } = {}) {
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
  const conc = val('--concurrency') || 'auto', cacheArg = a.includes('--no-cache') ? '' : (val('--cache') || RM.defaultCacheDir());
  const opts = { checkOnly: a.includes('--check-only'), only: val('--cr'), awake, concurrency: conc === 'auto' ? 'auto' : Number(conc) || 1, maxBatch: Math.max(1, Number(val('--batch')) || 4), lockWaitMs: Math.max(0, Number(val('--lock-wait') ?? 600)) * 1000, cacheDir: cacheArg };
  if (a.includes('--watch')) {
    const sec = Number(val('--every')) || 60;
    const max = val('--max-runs') ? Number(val('--max-runs')) : Infinity;
    const ac = new AbortController();
    process.on('SIGINT', () => ac.abort());
    process.on('SIGTERM', () => ac.abort());
    runLoop({ everyMs: Math.max(1000, sec * 1000), maxRuns: max, opts, signal: ac.signal }).then(() => process.exit(0), (e) => { console.error(e.message); process.exit(1); });
  } else {
    runBatch(opts).then((r) => process.exit(r.ok ? 0 : 1), (e) => { console.error(e.message); process.exit(1); });
  }
}

// Verse fixes its own stale change requests (owner, 2026-12-13: "set it up so they are auto fixed"). A change request that went red because it no longer
// merges onto main (the store says needs_rebase, or its check says "does not merge onto main") is brought up to date here, the same way a seat would:
//   1. a worktree of the change request's own commit in the runner's warm checkout (tools/runner-multi.mjs), main fetched fresh
//   2. tools/merge-main.mjs brings main in: it settles the append-only records, the skill index, the check list and the generated files, regenerates
//      the build outputs, and stops on any hand-written conflict (nothing is guessed: those files are named and left for the builder)
//   3. both gates on the result, in full (tools/review-pr.mjs --gate and tools/merge-gate.mjs, the runner's own GATES); a red never leaves this machine
//   4. green: the merge is pushed to the change request (tools/codestore.mjs push --to cr/<name>). Its new commit is unchecked, so the next
//      tools/verse-runner.mjs pass checks it again and lands it through the normal reviewed route. This tool never moves main and never deploys.
// A change request already tried at its commit is not tried again (the record lives beside the warm checkout) until its builder pushes something new, so a
// hand-written conflict never holds a slot pass after pass. A merge that leaves nothing beyond main is reported as superseded and not pushed.
// Usage: node tools/verse-autofix.mjs [--limit <n>] [--cr cr/<name> ...] [--retry] [--dry-run] [--cache <dir>]
//   --limit   the most change requests tried in one pass (default 4)   --cr  only these (tried even when already tried at that commit)
//   --retry   try again even where this commit was tried before         --dry-run  merge and gate, but push nothing and report nothing
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as CS from './codestore.mjs';
import * as RM from './runner-multi.mjs';
import { runGates, GATES } from './verse-runner.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const tail = (s, n = 3) => String(s || '').trim().split('\n').slice(-n).join(' ').slice(0, 400);
const short = (ref) => String(ref || '').replace(/^refs\/heads\//, '');

/** a red check that says the change request no longer merges onto main. Pure. */
export function isConflictRed(c) { return !!c && c.state === 'red' && /does not merge onto/.test(String(c.summary || '')); }
/** the record key of one attempt: the change request at one commit. Pure. */
export const triedKey = (cr) => cr.name + ' ' + cr.sha;

/**
 * the change requests to bring up to date, oldest name first: each one whose latest check on its current commit is a conflict red, or that the store
 * marks needs_rebase at that commit. only: names ('cr/<name>') to take whatever their state; tried: { [ref sha]: result } skipped unless retry. Pure.
 */
export function autofixTargets(status, { only = null, limit = 4, tried = {}, retry = false } = {}) {
  const latest = RM.latestChecks(status), want = only && only.length ? new Set(only.map((n) => 'refs/heads/' + short(n))) : null;
  const rebase = new Set(((status && status.crs) || []).filter((c) => c.state === 'needs_rebase').map((c) => c.ref + ' ' + c.head_sha));
  return ((status && status.changes) || [])
    .filter((cr) => want ? want.has(cr.name) : (isConflictRed(latest.get(cr.name + ' ' + cr.sha)) || rebase.has(cr.name + ' ' + cr.sha)))
    .filter((cr) => want || retry || !tried[triedKey(cr)])
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .slice(0, Math.max(1, Number(limit) || 4));
}

/** the plain verdict a builder reads on the change request. Pure. */
export function verdictOf(r) {
  if (r.outcome === 'pushed') return 'auto-fixed: main merged in, both gates green; pushed ' + String(r.sha || '').slice(0, 9) + ' for the runner to land';
  if (r.outcome === 'conflict') return 'auto-fix stopped: hand-written conflict with main in ' + ((r.files || []).slice(0, 12).join(', ') || 'the overlapping files') + '; merge main in by hand and re-push';
  if (r.outcome === 'superseded') return 'auto-fix: main already has everything this change request carries (superseded); nothing to land';
  if (r.outcome === 'red') return 'auto-fix merged main in cleanly, but ' + r.why + '; fix that and re-push';
  return 'auto-fix could not run: ' + (r.why || 'unknown');
}

/** the conflicted files tools/merge-main.mjs named ("conflicts need a person: a, b (merge left in progress)"), or []. Pure. */
export function conflictFilesOf(text) {
  const m = /conflicts need a person: (.+?) \(merge left in progress\)/.exec(String(text || ''));
  if (m) return m[1].split(',').map((s) => s.trim()).filter(Boolean);
  const k = /conflict markers left in: (.+?) \(merge left in progress/.exec(String(text || ''));
  return k ? k[1].split(',').map((s) => s.trim()).filter(Boolean) : [];
}

/** bring main into dir (checked out at the change request) with tools/merge-main.mjs; on a stop, abort so nothing half-merged is left. -> { ok, files?, why? } */
export async function mergeMain(dir, { run = RM.shAsync, env = process.env } = {}) {
  const r = await run(process.execPath, [join(here, 'merge-main.mjs')], { cwd: dir, env: { ...env, GIT_AUTHOR_NAME: 'verse-autofix', GIT_AUTHOR_EMAIL: 'autofix@verse', GIT_COMMITTER_NAME: 'verse-autofix', GIT_COMMITTER_EMAIL: 'autofix@verse' } });
  if (r.ok) return { ok: true };
  const u = await run('git', ['diff', '--name-only', '--diff-filter=U'], { cwd: dir });
  await run('git', ['merge', '--abort'], { cwd: dir });
  const named = conflictFilesOf(r.out), files = named.length ? named : String(u.ok ? u.out : '').split('\n').map((s) => s.trim()).filter(Boolean);
  return { ok: false, files, why: files.length ? 'conflict' : 'merge-main: ' + tail(r.out) };
}

/**
 * one change request: worktree at its commit, main merged in, gates, push when green. Never moves main, never pushes red.
 * -> { cr, outcome: 'pushed' | 'conflict' | 'superseded' | 'red' | 'error', sha?, files?, why? }
 */
export async function fixOne(repo, cr, { key, tmp, run = RM.shAsync, merge = mergeMain, gates = GATES, push = CS.push, f = fetch, dryRun = false, env = process.env, say = () => {} } = {}) {
  const wt = join(tmp, 'fix-' + cr.sha.slice(0, 12)), name = short(cr.name), g = (args) => run('git', args, { cwd: wt });
  const add = await RM.addWorktree(repo, wt, cr.sha, run);
  if (!add.ok) return { cr, outcome: 'error', why: 'worktree: ' + tail(add.out, 1) };
  try {
    const co = await g(['checkout', '-q', '-B', 'autofix/' + cr.sha.slice(0, 12), cr.sha]);
    if (!co.ok) return { cr, outcome: 'error', why: 'checkout: ' + tail(co.out, 1) };
    const m = await merge(wt, { run, env });
    if (!m.ok) return m.files && m.files.length ? { cr, outcome: 'conflict', files: m.files } : { cr, outcome: 'error', why: m.why };
    const head = String((await g(['rev-parse', 'HEAD'])).out).trim();
    if (head === cr.sha) return { cr, outcome: 'error', why: 'main is already in this commit: the red is not a conflict (run it with verse-runner --cr ' + name + ')' };
    const left = await g(['diff', '--name-only', 'origin/main', 'HEAD']);
    if (left.ok && !String(left.out).trim()) return { cr, outcome: 'superseded', sha: head };
    say('merged main into ' + name + ' (' + head.slice(0, 9) + '); running the gates');
    const gr = await runGates(wt, { run, gates, label: 'autofix ' + name });
    if (!gr.ok) return { cr, outcome: 'red', sha: head, why: gr.why };
    if (dryRun) return { cr, outcome: 'pushed', sha: head, dryRun: true };
    const p = await push({ key, ref: head, to: name, cwd: wt, f });
    return { cr, outcome: 'pushed', sha: p.sha || head };
  } catch (e) {
    return { cr, outcome: 'error', why: String(e && e.message || e).slice(0, 300) };
  } finally { await RM.removeWorktree(repo, wt, run).catch(() => {}); }
}

export const triedFile = (cacheDir) => join(cacheDir, '.git', 'verse-autofix-tried.json');
export function loadTried(cacheDir) { try { return JSON.parse(readFileSync(triedFile(cacheDir), 'utf8')) || {}; } catch (_) { return {}; } }
export function saveTried(cacheDir, tried) {
  const keep = Object.entries(tried).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(0, 500); // the newest 500 attempts
  writeFileSync(triedFile(cacheDir), JSON.stringify(Object.fromEntries(keep), null, 1));
}

/** one pass: pick the stale change requests, fix each in turn, record what happened on the change request. -> { ok, results } */
export async function runAutofix({ key = CS.keyOf(), cacheDir = RM.defaultCacheDir(), only = null, limit = 4, retry = false, dryRun = false, f = fetch, run = RM.shAsync, say = console.log, merge, gates, push } = {}) {
  if (!cacheDir || !existsSync(join(cacheDir, '.git'))) return { ok: false, results: [], why: 'no warm checkout at ' + cacheDir + ' (run tools/verse-runner.mjs once, or pass --cache)' };
  const st = await CS.status(key, f), tried = loadTried(cacheDir), todo = autofixTargets(st, { only, limit, tried, retry });
  if (!todo.length) { say('No change request needs an auto-fix.'); return { ok: true, idle: true, results: [] }; }
  await RM.refreshCache(cacheDir, { env: CS.gitEnv(key), run, say });
  const tmp = mkdtempSync(join(tmpdir(), 'verse-autofix-')), results = [];
  try {
    for (const cr of todo) {
      say('auto-fix: ' + short(cr.name) + ' ' + cr.sha.slice(0, 9));
      const r = await fixOne(cacheDir, cr, { key, tmp, run, f, dryRun, env: CS.gitEnv(key), say, ...(merge ? { merge } : {}), ...(gates ? { gates } : {}), ...(push ? { push } : {}) });
      results.push(r);
      say('  ' + r.outcome + ': ' + verdictOf(r));
      if (dryRun) continue;
      tried[triedKey(cr)] = { outcome: r.outcome, at: Date.now(), files: r.files, why: r.why };
      const id = short(cr.name).replace(/^cr\//, '');
      const body = r.outcome === 'pushed' ? { state: 'submitted', verdict: verdictOf(r) } : r.outcome === 'superseded' ? { state: 'needs_rebase', verdict: verdictOf(r) } : { verdict: verdictOf(r) };
      try { await f(CS.URL_() + '/crs/' + encodeURIComponent(id), { method: 'PATCH', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: JSON.stringify(body) }); } catch (_) {}
    }
  } finally {
    if (!dryRun) saveTried(cacheDir, tried);
    await run('git', ['worktree', 'prune'], { cwd: cacheDir }).catch(() => {});
    rmSync(tmp, { recursive: true, force: true });
  }
  return { ok: results.every((r) => r.outcome !== 'error'), results };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2), val = (flag) => { const i = a.indexOf(flag); return i >= 0 && a[i + 1] && !a[i + 1].startsWith('--') ? a[i + 1] : null; };
  const only = a.flatMap((x, i) => (a[i - 1] === '--cr' ? [x] : []));
  runAutofix({ cacheDir: val('--cache') || RM.defaultCacheDir(), only: only.length ? only : null, limit: Number(val('--limit')) || 4, retry: a.includes('--retry'), dryRun: a.includes('--dry-run') })
    .then((r) => { const n = (o) => r.results.filter((x) => x.outcome === o).length; if (r.results.length) console.log('auto-fix: ' + n('pushed') + ' pushed, ' + n('conflict') + ' need their builder, ' + n('red') + ' red after the merge, ' + n('superseded') + ' superseded, ' + n('error') + ' errors'); else if (r.why) console.log(r.why); process.exit(r.ok ? 0 : 1); }, (e) => { console.error(e.message); process.exit(1); });
}

// The runner for proposals: take a patch that arrived at /api/proposals, prove it on this machine, then ship it.
//
//   node tools/local-ship.mjs                 what is waiting, and what each one would need (changes nothing)
//   node tools/local-ship.mjs --check         apply each patch in a throwaway worktree and run the gates, then report back
//   node tools/local-ship.mjs --ship          the same, and when a patch is green: merge it, deploy, report shipped
//   node tools/local-ship.mjs --id <id> --ship    one proposal only
//   node tools/local-ship.mjs --to-store          apply each open proposal onto the code store's main and push as cr/proposal-<id>
//
// Why this exists rather than a GitHub Action: on 2026-11-24 the account was flagged, Actions returned 422, and a green patch had no
// way to be proven. This runs on a machine that has git and wrangler, which is the part the edge cannot do.
//
// Env: VOID_OWNER_TOKEN (the Pages secret the workflows already use), FORGE_URL (default https://a-to-mind.com/api/proposals).
// Exit: 0 nothing to do or everything green, 1 something failed a gate, 2 it could not run.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { wipeRefusal, deletedNames, allowWipe } from './wipe-guard.mjs';
import * as CS from './codestore.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : d; };
const has = (k) => process.argv.includes(k);
const URL_ = process.env.FORGE_URL || 'https://a-to-mind.com/api/proposals';
const TOKEN = process.env.VOID_OWNER_TOKEN || '';

const CREDENTIAL = /TOKEN|SECRET|KEY|PASSWORD|CREDENTIAL/i;
// A patched seat runs gates in a child process. It gets the machine basics and nothing that identifies the owner;
// a caller can add one named credential back for the trusted deploy with allowEnv (never from opts.env by accident).
export function runnerEnv(env = process.env, extra = {}, allowEnv = []) {
  const keep = new Set(['PATH', 'PATHEXT', 'SystemRoot', 'TEMP', 'TMP', 'TMPDIR', 'HOME', 'USERPROFILE', 'ComSpec', 'LANG', 'LC_ALL']);
  const allow = new Set(allowEnv || []);
  const safe = (k) => keep.has(k) || allow.has(k) || !CREDENTIAL.test(k);
  const out = {};
  for (const [k, v] of Object.entries(env || {})) if (safe(k) && v !== undefined) out[k] = v;
  for (const [k, v] of Object.entries(extra || {})) if (safe(k) && v !== undefined) out[k] = v;
  return out;
}

const sh = (cmd, args, opts = {}) => {
  // stdio keeps a pipe on stdin: a patch arrives through stdin (git apply -), so it must not be 'ignore'
  const { env: extra, allowEnv = [], ...rest } = opts;
  const env = runnerEnv(process.env, extra, allowEnv);
  try { return { ok: true, out: execFileSync(cmd, args, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], env, ...rest }) }; }
  catch (e) { return { ok: false, out: String(e.stdout || '') + String(e.stderr || '') }; }
};

async function api(path, init = {}) {
  if (!TOKEN) throw new Error('VOID_OWNER_TOKEN is not set');
  const r = await fetch(URL_ + path, { ...init, headers: { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json', ...(init.headers || {}) } });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('proposals ' + r.status + ': ' + (body.error || 'no detail'));
  return body;
}

/**
 * Prove one patch on a throwaway worktree. Returns { ok, why, gates, sha }. Never merges into anything.
 *
 * The worktree is deleted afterwards, so the patch has to be captured as a commit before that happens: merging the branch it came
 * from would merge the branch as it already was, with none of the patch in it. `sha` is the only thing worth carrying out.
 */
export async function prove(p, { root = process.cwd(), run = sh } = {}) {
  let dir = mkdtempSync(join(tmpdir(), 'proposal-'));
  const gates = [];
  try {
    const add = run('git', ['worktree', 'add', '--detach', dir, p.branch], { cwd: root });
    if (!add.ok) {
      const seat = String(p.branch || '').startsWith('team/') || String(p.author || '').startsWith('team:');
      if (!seat) return { ok: false, why: 'no such branch here: ' + p.branch, gates };
      rmSync(dir, { recursive: true, force: true });
      mkdirSync(dir, { recursive: true });
      let base = '';
      for (const ref of [p.base, 'origin/main', 'main', 'HEAD'].filter(Boolean)) {
        const a = run('git', ['worktree', 'add', '--detach', dir, ref], { cwd: root });
        if (a.ok) { base = ref; break; }
        rmSync(dir, { recursive: true, force: true });
        mkdirSync(dir, { recursive: true });
      }
      if (!base) return { ok: false, why: 'no base to apply this patch on: ' + p.branch, gates };
    }
    // Pin the gates to this exact parent, not to a moving origin/main: a fallback may have based the worktree on
    // main or HEAD, and the patch has to be judged against the commit it was applied to.
    const baseSha = String(run('git', ['rev-parse', 'HEAD'], { cwd: dir }).out || '').trim();
    if (!baseSha) return { ok: false, why: 'the throwaway worktree has no base commit', gates };
    const apply = run('git', ['apply', '--index', '-'], { cwd: dir, input: p.diff });
    if (!apply.ok) return { ok: false, why: 'the patch does not apply: ' + apply.out.trim().split('\n')[0], gates };
    const del = run('git', ['diff', '--cached', '--name-only', '--diff-filter=D'], { cwd: dir });
    const tree = run('git', ['ls-tree', '-r', '--name-only', 'HEAD'], { cwd: dir });
    const wipe = wipeRefusal({ deleted: deletedNames(del.ok ? del.out : '').length, treeSize: tree.ok ? String(tree.out || '').split('\n').filter(Boolean).length : 0, allow: allowWipe() });
    if (wipe) return { ok: false, why: wipe, gates };
    // commit the applied patch first so the gates (which read committed changes) actually validate it
    const commit = run('git', ['-c', 'user.email=runner@local', '-c', 'user.name=verse-runner', 'commit', '-m', 'proposal ' + p.id], { cwd: dir });
    if (!commit.ok) return { ok: false, why: 'green, but the patch would not commit: ' + commit.out.trim().split('\n')[0], gates };
    const sha = String(run('git', ['rev-parse', 'HEAD'], { cwd: dir }).out || '').trim();
    if (!sha) return { ok: false, why: 'green, but the commit has no sha to merge', gates };
    for (const [name, cmd, args, env] of [
      ['review', 'node', ['tools/review-pr.mjs', '--gate', '--base', baseSha, '--head', sha], {}],
      ['merge-gate', 'node', ['tools/merge-gate.mjs'], { MERGE_GATE_BASE: baseSha }],
    ]) {
      const r = run(cmd, args, { cwd: dir, env });
      gates.push({ name, ok: r.ok, why: r.ok ? '' : r.out.trim().split('\n').slice(-3).join(' ') });
      if (!r.ok) return { ok: false, why: name + ': ' + gates[gates.length - 1].why, gates };
    }
    return { ok: true, why: 'both gates passed on ' + sha.slice(0, 7), gates, sha };
  } finally {
    // the worktree is throwaway either way: a red patch must not leave a directory or an empty worktree dir behind
    run('git', ['worktree', 'remove', '--force', dir], { cwd: root });
    try { rmSync(dir, { recursive: true, force: true }); } catch (_) {}
  }
}


/** Turn a proposal id into a valid code-store change-request ref name (cr/proposal-<id>). Pure. */
export function crRefOf(id) {
  const clean = String(id || 'unknown').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 31) || 'unknown';
  return 'cr/proposal-' + clean;
}

/**
 * Apply one open proposal onto the code store's main in a clean clone, commit, and push as cr/proposal-<id>
 * so tools/verse-runner.mjs checks and lands it like any change request. Returns { ok, cr, sha?, why }.
 */
export async function toStore(p, { key = CS.keyOf(), run = sh, clone = CS.clone, push = CS.push, f = fetch } = {}) {
  const cr = crRefOf(p && p.id);
  if (!key) return { ok: false, cr, why: 'no code-store key (set VERSE_KEY, ~/.verse-team-key, or VOID_OWNER_TOKEN)' };
  const dir = mkdtempSync(join(tmpdir(), 'proposal-store-'));
  const repoDir = join(dir, 'repo');
  try {
    try { await clone(key, repoDir); } catch (e) { return { ok: false, cr, why: 'clone failed: ' + String(e && e.message || e).split('\n')[0] }; }
    const apply = run('git', ['apply', '--index', '-'], { cwd: repoDir, input: String(p.diff || '') });
    if (!apply.ok) return { ok: false, cr, why: 'the patch does not apply: ' + apply.out.trim().split('\n')[0] };
    const del = run('git', ['diff', '--cached', '--name-only', '--diff-filter=D'], { cwd: repoDir });
    const tree = run('git', ['ls-tree', '-r', '--name-only', 'HEAD'], { cwd: repoDir });
    const wipe = wipeRefusal({ deleted: deletedNames(del.ok ? del.out : '').length, treeSize: tree.ok ? String(tree.out || '').split('\n').filter(Boolean).length : 0, allow: allowWipe() });
    if (wipe) return { ok: false, cr, why: wipe };
    const msg = ('proposal ' + p.id + (p.title ? ': ' + p.title : '')).slice(0, 140);
    const commit = run('git', ['-c', 'user.email=runner@local', '-c', 'user.name=verse-runner', 'commit', '-m', msg], { cwd: repoDir });
    if (!commit.ok) return { ok: false, cr, why: 'the patch would not commit: ' + commit.out.trim().split('\n')[0] };
    const pushed = await push({ key, ref: 'HEAD', to: cr, cwd: repoDir, f });
    return { ok: true, cr, sha: pushed.sha, why: 'change request ' + cr + ' (' + String(pushed.sha || '').slice(0, 7) + ')' };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** What to do after a green prove(): a proposal already in `checking` must not be sent back to `check`. Pure. */
export function checkAction(p, ship = false) {
  if (ship) return 'ship';
  return String(p && p.state) === 'checking' ? 'already-checked' : 'check';
}

/** The trusted deploy child. On Windows npx is a batch file: spawn it through cmd.exe, not as a bare executable. Pure. */
export function deployCommand(platform = process.platform) {
  const args = ['wrangler', 'pages', 'deploy', 'void-live-deploy', '--project-name', 'a-to-mind'];
  return platform === 'win32' ? { cmd: 'cmd.exe', args: ['/c', 'npx', ...args] } : { cmd: 'npx', args };
}

/** Read both queues: a proposal that --check moved to `checking` is still waiting for --ship. Pure apart from api. */
export async function collectProposals(api, id = '') {
  const out = [], seen = new Set();
  for (const state of ['open', 'checking']) {
    const list = await api('?state=' + state);
    for (const p of list.proposals || []) {
      if (id && p.id !== id) continue;
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      out.push(p);
    }
  }
  return out;
}

async function main() {
  const picks = await collectProposals(api, arg('--id', ''));
  if (!picks.length) { console.log('nothing waiting'); return 0; }
  let bad = 0;
  for (const p of picks) {
    console.log('#' + p.id + ' ' + p.title + ' → ' + p.branch + ' · ' + p.files + ' files, +' + p.added + ' −' + p.removed);
    if (!has('--check') && !has('--ship') && !has('--to-store')) { console.log('  (dry: pass --check to prove it, --to-store to push a change request, --ship to land it)'); continue; }
    const full = (await api('?id=' + encodeURIComponent(p.id))).proposal;
    if (has('--to-store')) {
      const r = await toStore(full);
      console.log('  ' + (r.ok ? 'pushed' : 'red') + ': ' + r.why);
      if (!r.ok) { bad++; await api('', { method: 'PATCH', body: JSON.stringify({ id: p.id, action: 'refuse', verdict: r.why.slice(0, 400) }) }); continue; }
      if (p.state === 'open') await api('', { method: 'PATCH', body: JSON.stringify({ id: p.id, action: 'check', verdict: r.why.slice(0, 400) }) });
      else console.log('  already checked');
      continue;
    }
    const r = await prove(full);
    console.log('  ' + (r.ok ? 'green' : 'red') + ': ' + r.why);
    if (!r.ok) { bad++; await api('', { method: 'PATCH', body: JSON.stringify({ id: p.id, action: 'refuse', verdict: r.why.slice(0, 400) }) }); continue; }
    const next = checkAction(p, has('--ship'));
    if (next === 'already-checked') { console.log('  already checked; pass --ship to land it'); continue; }
    if (next === 'check') {
      await api('', { method: 'PATCH', body: JSON.stringify({ id: p.id, action: 'check', verdict: 'gates passed on a throwaway worktree' }) });
      continue;
    }
    // merge the commit that was proven, never the branch it arrived from: that branch never received the patch
    const merged = sh('git', ['merge', '--no-ff', '-m', 'proposal: ' + p.title + ' (#' + p.id + ')', r.sha]);
    if (!merged.ok) { bad++; console.log('  merge refused: ' + merged.out.trim().split('\n')[0]); continue; }
    // The trusted deploy is the one child that needs a credential; runnerEnv adds it back by name.
    const { cmd, args } = deployCommand();
    const dep = sh(cmd, args, { allowEnv: ['CLOUDFLARE_API_TOKEN'] });
    const verdict = dep.ok ? 'merged and deployed' : 'merged, deploy failed: ' + dep.out.trim().split('\n').slice(-2).join(' ');
    console.log('  ' + verdict);
    await api('', { method: 'PATCH', body: JSON.stringify({ id: p.id, action: 'ship', verdict: verdict.slice(0, 400) }) });
  }
  return bad ? 1 : 0;
}

if (process.argv[1] && process.argv[1].endsWith('local-ship.mjs')) {
  main().then((c) => process.exit(c)).catch((e) => { console.error(String(e.message || e)); process.exit(2); });
}

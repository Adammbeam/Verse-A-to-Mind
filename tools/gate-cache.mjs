// A gate result a tree has already earned (owner, 2026-12-12: "can you build it to be better and faster?").
// The merge gate's verdict is a function of the merged tree and the main it is compared with: the same tree against the same main runs the
// same checks and gets the same answer. A green one is remembered (in the repository's own git directory, shared by every worktree of it), so a
// re-run after a lock was busy, a failed deploy, a batch that came out the same tree, or a second runner picking up the same change request does
// not pay the checks again. Only green is remembered; red is always run again. MERGE_GATE_FULL=1 (or --full) ignores and rewrites it.
//   key       = sha1(version | merged tree | main's commit | node major)
//   main-red  = the failed checks that are just as red on a given main alone (the comparison run is slow), keyed by main's tree and the names
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

export const VERSION = 'gate-cache-1';
export const KEEP = 400;
const sha1 = (s) => createHash('sha1').update(String(s)).digest('hex');

/** true when the caller asked for every check, uncached. */
export function fullRun(env = process.env, argv = process.argv) { return env.MERGE_GATE_FULL === '1' || argv.includes('--full'); }

/** the cache folder for a repository: VERSE_GATE_CACHE, else <git common dir>/verse-gate-cache (never in the working tree). '' when git cannot say. */
export function cacheDirOf(repo, env = process.env) {
  if (env.VERSE_GATE_CACHE) return resolve(env.VERSE_GATE_CACHE);
  const r = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: repo, encoding: 'utf8' });
  if (r.status !== 0) return '';
  const g = String(r.stdout).trim();
  return g ? join(isAbsolute(g) ? g : resolve(repo, g), 'verse-gate-cache') : '';
}

/** the key for a gate verdict. tree: the merged tree; base: main's commit. Pure. */
export function gateKey({ tree, base, node = process.versions.node } = {}) { return sha1([VERSION, tree, base, String(node).split('.')[0]].join('|')); }
/** the key for "these checks are red on main alone". Pure. */
export function mainRedKey({ baseTree, failed, node = process.versions.node } = {}) { return sha1([VERSION, 'main-red', baseTree, [...new Set(failed || [])].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).join(','), String(node).split('.')[0]].join('|')); }

const file = (dir, kind, key) => join(dir, kind + '-' + key + '.json');
/** the remembered record, or null. */
export function recall(dir, kind, key) {
  if (!dir) return null;
  try { return JSON.parse(readFileSync(file(dir, kind, key), 'utf8')); } catch (_) { return null; }
}
/** remember a record (atomic: written beside, then renamed), and keep the newest KEEP files. Never throws: a cache that cannot write is a cache miss. */
export function remember(dir, kind, key, record) {
  if (!dir) return false;
  try {
    mkdirSync(dir, { recursive: true });
    const tmp = file(dir, kind, key) + '.' + process.pid + '.tmp';
    writeFileSync(tmp, JSON.stringify({ ...record, at: new Date().toISOString(), version: VERSION }) + '\n');
    renameSync(tmp, file(dir, kind, key));
    prune(dir);
    return true;
  } catch (_) { return false; }
}
/** drop the oldest records beyond keep. */
export function prune(dir, keep = KEEP) {
  try {
    const rows = readdirSync(dir).filter((n) => /^(?:green|main-red)-[0-9a-f]{40}\.json$/.test(n)).map((n) => ({ n, t: statSync(join(dir, n)).mtimeMs })).sort((a, b) => b.t - a.t);
    for (const r of rows.slice(keep)) rmSync(join(dir, r.n), { force: true });
  } catch (_) {}
}
/** the shared node_modules for a lockfile: { path } when one is installed, else null. */
export function sharedModules(dir, lockText) { const p = join(dir, 'nm-' + sha1(lockText).slice(0, 16), 'node_modules'); return existsSync(p) ? { path: p } : null; }
export const sharedModulesHome = (dir, lockText) => join(dir, 'nm-' + sha1(lockText).slice(0, 16));

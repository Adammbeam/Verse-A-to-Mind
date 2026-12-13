// Test the pull request as it will be after main is merged in (owner, 2026-11-04: the code is perfect
// going in). A conflict in a build output is regenerated; any other conflict fails and names the files.
// The fast checks then run on that tree. The full suite still runs on main after the merge.
// A merge-policy failure names the rule and the file, branch or label that broke it. The check used to
// print only "FAIL merge-policy" and a duration (2026-11-05, #2315).
//   node tools/merge-gate.mjs
import { spawnSync } from 'node:child_process';
import { surfacesOf } from './vision-judge.mjs';
import { copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, rmdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BUILD_OUTPUTS } from './generated.mjs';
import { APPEND_JSON, APPEND_TEXT, keyOf } from './records.mjs';
import { settleText } from './shared-merge.mjs';
import { wipeRefusal, allowWipe } from './wipe-guard.mjs';
import { phaseTimer, fmtPhases } from './gate-timing.mjs';
import { fmtMs } from './pool.mjs';
import { leftoversInTree, leftoverMessage } from './deploy-leftovers.mjs';
import { cacheDirOf, fullRun, gateKey, mainRedKey, recall, remember, sharedModules, sharedModulesHome } from './gate-cache.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const build = new Set(BUILD_OUTPUTS);
// the append-mostly text files: a conflict there is two branches appending at the same spot, settled by keeping
// both sides' new lines (the same rule tools/merge-main.mjs applies); anything else still needs a person
const APPEND_MOSTLY = new Set([...APPEND_TEXT, ...APPEND_JSON, 'tools/families.mjs']);

/** the npm packages a red run could not find ("Cannot find package 'playwright-core'", ERR_MODULE_NOT_FOUND on a bare name), with
 *  their scope; relative and absolute paths are a real missing file, not a missing install. Pure. (closed PR #2335's leftover, lists run 25) */
export function missingPackages(report) {
  const out = new Set();
  for (const m of String(report || '').matchAll(/Cannot find (?:package|module) '([^']+)'/g)) {
    const spec = m[1];
    if (/^(?:\.|\/|[a-z]:\\|file:|node:)/i.test(spec)) continue;
    out.add(spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]);
  }
  return [...out].sort();
}

/** true when a pull request changes only package metadata; its lockfile is installed before the narrow gate checks run. Pure. */
export function dependencyOnly(files) {
  const list = (Array.isArray(files) ? files : String(files || '').split('\n')).map((f) => String(f).trim()).filter(Boolean);
  return list.length > 0 && list.every((f) => /^package(?:-lock)?\.json$/.test(f));
}

/** the failed check names a gate run printed for merge-gate (VOID_GATE_FAILED), once each. Pure. */
export function failedChecks(report) {
  const out = [];
  for (const m of String(report || '').matchAll(/^FAILED-CHECK (.+)$/gm)) out.push(m[1].trim());
  return [...new Set(out)];
}

/** the failed checks this pull request turned red: the ones main alone does not also fail. Pure. */
export function freshFailures(prFailed, mainFailed) {
  const inherited = new Set(mainFailed || []);
  return [...new Set(prFailed || [])].filter((name) => !inherited.has(name));
}

export const REQUIRED_AUTO_CHECKS = ['Verse check'];
export const HUMAN_HOLD = 'pitcrew:needs-human';

/** When the bot may land a pull request: required checks green on this head, no human hold. Pure. */
export function automergeGate({ labels = [], checks = [] } = {}) {
  const names = (Array.isArray(labels) ? labels : String(labels || '').split('\n'))
    .map((l) => (l && typeof l === 'object' ? l.name : l)).filter(Boolean);
  if (names.some((n) => String(n).trim() === HUMAN_HOLD)) return { state: 'stop', why: HUMAN_HOLD + ' is on this pull request' };
  const runs = Array.isArray(checks) ? checks : [];
  for (const name of REQUIRED_AUTO_CHECKS) {
    const latest = runs.filter((c) => c && c.name === name).sort((a, b) => (b.id || 0) - (a.id || 0))[0];
    if (!latest) return { state: 'wait', why: name + ' has not reported on this head' };
    if (latest.status !== 'completed' || latest.conclusion !== 'success') {
      const what = latest.status === 'completed' ? latest.conclusion : latest.status;
      return { state: 'wait', why: name + ' is ' + what + ' on this head' };
    }
  }
  return { state: 'merge', why: REQUIRED_AUTO_CHECKS.join(', ') + ' green and no human hold' };
}

/** true when every conflicted path is a file the deploy rewrites. Pure. */
export function onlyBuildConflicts(files) {
  return files.length > 0 && files.every((f) => build.has(f));
}

// an assertion that names no file still belongs to the source it was written against
const POLICY_FILE = [
  [/enablePullRequestAutoMerge|mergeMethod:SQUASH|merge_method=squash|disablePullRequestAutoMerge|update-branch/, 'file tools/automerge.mjs'],
  [/pull-requests: write|17 \\?\* \\?\*|STUCK:/, 'file .github/workflows/automerge.yml'],
];

/** the first line of a node:test error, without the source dump that follows "Input:". Pure. */
function policyError(block) {
  const quoted = String(block || '').match(/\n  error: '([^'\n]*)'/);
  if (quoted) return quoted[1];
  const multi = String(block || '').match(/\n  error: \|-\n([\s\S]*?)\n  [A-Za-z]/);
  if (!multi) return '';
  const line = multi[1].split('\n').map((l) => l.replace(/^ {4}/, '')).join('\n').split(/\n\s*\n/)[0].split('\n')[0].trim();
  return line.replace(/\s*Input:\s*$/, '').trim();
}

/** the file, branch or label a failure is about. The earliest one the message names wins. Pure. */
function policyOffender(msg) {
  const text = String(msg || '');
  const marks = [];
  const take = (re, kind) => { const m = re.exec(text); if (m) marks.push({ at: m.index, text: kind + ' ' + m[1].replace(/[.,;:)]+$/, '') }); };
  take(/\bfile\s+(\S+)/, 'file');
  take(/\bbranch\s+(\S+)/, 'branch');
  take(/\blabel\s+["']?([A-Za-z0-9][\w.-]*)/, 'label');
  take(/((?:tools|void-live-deploy|\.github)\/[\w./-]+\.\w+)/, 'file');
  take(/\b((?:helper|loop|lab|cursor)\/[\w./-]+)\b/, 'branch');
  if (marks.length) return marks.sort((a, b) => a.at - b.at)[0].text;
  for (const [re, who] of POLICY_FILE) if (re.test(text)) return who;
  return '';
}

/**
 * One line per failed merge-policy test. The rule is the test's name. The offender is the file, branch
 * or label the failure names (a bare auto-merge assertion is tools/automerge.mjs). `tap` is what
 * `node --test tools/merge-policy.test.mjs` prints. Pure.
 */
export function explainPolicyFailure(tap) {
  const out = [];
  for (const block of String(tap || '').split(/\n(?=not ok \d+ - )/)) {
    const head = block.match(/^not ok \d+ - (.+)$/m);
    if (!head) continue;
    const rule = head[1].trim();
    const why = policyError(block);
    const who = policyOffender(why);
    out.push('merge-policy rule "' + rule + '" violated' + (who ? ' by ' + who : '') + (why ? ': ' + why : ''));
  }
  return out;
}

function git(args, cwd) {
  return spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 20e6 });
}

/** deletions in the current index versus a parent tree, for the wipe cap. Pure given the two git texts. */
export function mergeWipe({ deletedText, treeText, allow = false } = {}) {
  const deleted = String(deletedText || '').split('\n').filter(Boolean).length;
  const treeSize = String(treeText || '').split('\n').filter(Boolean).length;
  return wipeRefusal({ deleted, treeSize, allow });
}

/** Run only the failed checks on main alone, in its own worktree. -> { failed, timedOut } or { error }. */
function redOnMain({ repo, base, failed, installFrom }) {
  const dir = resolve(mkdtempSync(resolve(tmpdir(), 'merge-gate-main-')), 'tree');
  const added = git(['worktree', 'add', '--detach', '-q', dir, base], repo);
  if (added.status !== 0) return { error: String(added.stderr || added.stdout || 'git worktree add failed').trim().slice(0, 300) };
  let linked = '';
  try {
    // run the runner that printed the names: an older main's checks.mjs predates VOID_GATE_FAILED, so lend it
    // this pull request's runner when that is the only way the comparison can see the red checks (a bootstrap)
    const mainRunner = resolve(dir, 'tools/checks.mjs'), pullRunner = resolve(installFrom, 'tools/checks.mjs');
    if (existsSync(pullRunner) && !readFileSync(mainRunner, 'utf8').includes('VOID_GATE_FAILED')) copyFileSync(pullRunner, mainRunner);
    // the pull request's worktree already installed the lockfile; lend it to main so a package a check needs
    // fails for its own reason, not because this worktree never ran npm ci
    const modules = resolve(installFrom, 'node_modules');
    if (existsSync(modules)) {
      linked = resolve(dir, 'node_modules');
      try { symlinkSync(modules, linked, process.platform === 'win32' ? 'junction' : 'dir'); } catch (_) { linked = ''; }
    }
    const r = spawnSync(process.execPath, [resolve(dir, 'tools/checks.mjs'), '--only', ...failed, '--skip-browser', '--all'], {
      cwd: dir, encoding: 'utf8', maxBuffer: 20e6, timeout: 600000,
      env: { ...process.env, VOID_ALLOW_CHANGED: '1', VOID_SKIP_BENCH: '1', VOID_GATE_FAILED: '1', CI: '', GITHUB_ACTIONS: '' },
    });
    return { failed: failedChecks(String(r.stdout || '') + String(r.stderr || '')), timedOut: !!(r.error && r.error.code === 'ETIMEDOUT') };
  } finally {
    // remove the junction first: a recursive delete that follows it would eat the pull request's real node_modules
    if (linked) { try { rmdirSync(linked); } catch (_) {} }
    git(['worktree', 'remove', '--force', dir], repo);
  }
}

function main() {
  // where the time went, slowest first, on every exit (owner, 2026-12-12: "can you build it to be better and faster?"); MERGE_GATE_FULL=1 (or --full) runs every step uncached
  const T = phaseTimer(), full = fullRun();
  process.on('exit', () => { if (T.list.length) { console.log('merge-gate: where the time went (slowest first; ' + fmtMs(T.total()) + ' timed):'); for (const l of fmtPhases(T.list)) console.log(l); } });
  const repo = process.env.MERGE_GATE_ROOT ? resolve(process.env.MERGE_GATE_ROOT) : root;
  const dir = mkdtempSync(resolve(tmpdir(), 'merge-gate-'));
  const rm = () => git(['worktree', 'remove', '--force', dir], repo);
  const add = git(['worktree', 'add', '--detach', '-q', dir, 'HEAD'], repo);
  if (add.status !== 0) { console.error('merge-gate: ' + (add.stderr || add.stdout)); process.exit(2); }
  let code = 0;
  try {
    const base = process.env.MERGE_GATE_BASE || 'origin/main';
    git(['config', 'user.email', 'merge-gate@users.noreply.github.com'], dir);
    git(['config', 'user.name', 'merge-gate'], dir);
    const ours = String(git(['rev-parse', 'HEAD'], dir).stdout || '').trim();
    const merged = T.timeSync('merge main in', () => git(['merge', '--no-commit', '--no-ff', base], dir));
    let conflicted = []; // the paths the merge could not take whole: their settles stay as committed, never put back from ours
    if (merged.status !== 0) {
      const files = String(git(['diff', '--name-only', '--diff-filter=U'], dir).stdout || '').split('\n').map((s) => s.trim()).filter(Boolean);
      conflicted = files;
      const merging = git(['rev-parse', '-q', '--verify', 'MERGE_HEAD'], dir).status === 0;
      if (!files.length && merging) console.log('merge-gate: main is in, nothing left unmerged');
      else if (!onlyBuildConflicts(files)) {
        // the append-mostly files settle the same way merge-main.mjs settles them (both sides' new lines), so a
        // branch that only appended does not need a person here either; anything else still stops below
        const shared = files.filter((f) => settleText(f, git(['show', `:3:${f}`], dir).stdout || '', git(['show', `:2:${f}`], dir).stdout || '') != null);
        const settled = files.filter((f) => (APPEND_MOSTLY.has(f) || shared.includes(f)));
        const rest = files.filter((f) => !settled.includes(f));
        for (const f of shared) {
          const text = settleText(f, git(['show', `:3:${f}`], dir).stdout || '', git(['show', `:2:${f}`], dir).stdout || '');
          writeFileSync(resolve(dir, f), text);
          git(['add', '--', f], dir);
          console.log('merge-gate: settled ' + f + ' by skill id or inbox row');
        }
        for (const f of settled.filter((f) => !shared.includes(f))) {
          if (APPEND_JSON.includes(f)) {
            const theirs = JSON.parse(git(['show', `:3:${f}`], dir).stdout || '[]');
            const ours = JSON.parse(git(['show', `:2:${f}`], dir).stdout || '[]');
            const seen = new Set(theirs.map((x) => keyOf(f, x)));
            const mine = ours.filter((x) => !seen.has(keyOf(f, x)) && seen.add(keyOf(f, x)));
            writeFileSync(resolve(dir, f), JSON.stringify(theirs.concat(mine), null, 2) + '\n');
            git(['add', '--', f], dir);
            console.log('merge-gate: settled the append-collision in ' + f + ' (main entries plus ' + mine.length + ' new entries)');
            continue;
          }
          const base = git(['show', `:1:${f}`], dir).stdout || '';
          const ours = git(['show', `:2:${f}`], dir).stdout || '';
          const theirs = git(['show', `:3:${f}`], dir).stdout || '';
          const added = (s) => s.startsWith(base) ? s.slice(base.length) : s.split('\n').filter((l) => !base.split('\n').includes(l)).join('\n');
          const text = base + added(theirs).replace(/^\n+/, '') + (added(theirs).endsWith('\n') ? '' : '\n') + added(ours).replace(/^\n+/, '');
          writeFileSync(resolve(dir, f), text);
          git(['add', '--', f], dir);
          console.log('merge-gate: settled the append-collision in ' + f + ' (both sides\' new lines)');
        }
        if (rest.length) {
          console.error('merge-gate: conflicts with main in ' + (rest.join(', ') || '(none)'));
          console.error(String(merged.stderr || merged.stdout || (merged.error && merged.error.message) || '').slice(0, 800));
          console.error('A build output is regenerated here. These files still conflict: run node tools/merge-main.mjs on the branch. Verse\'s coder resolves what that leaves.');
          process.exit(1);
        }
      } else {
        for (const f of files) git(['checkout', '--ours', '--', f], dir);
        git(['add', '--', ...files], dir);
        console.log('merge-gate: regenerated through the conflict in ' + files.join(', '));
      }
    }
    // a merge that would delete most of the tree (the 9a726fe shape) is refused before the merge-gate commit
    const refs = [...new Set([base, ours].filter(Boolean))];
    for (const ref of refs) {
      const del = git(['diff', '--cached', '--name-only', '--diff-filter=D', ref], dir);
      const tree = git(['ls-tree', '-r', '--name-only', ref], dir);
      const wipe = mergeWipe({ deletedText: del.stdout, treeText: tree.stdout, allow: allowWipe() });
      if (wipe) { console.error('merge-gate: ' + wipe); rm(); process.exit(1); }
    }
    // commit the merge so the checks see this pull request's files, not every file main just brought in
    const committed = git(['commit', '-q', '--no-edit'], dir);
    if (committed.status === 0) console.log('merge-gate: committed the merge');
    if (process.env.MERGE_GATE_STOP_AFTER_WIPE === '1') return;
    // merge backups (.orig) and editor backups (.bak) under void-live-deploy/ are served publicly: refused before the green cache can skip the checks
    const leftovers = leftoversInTree(dir);
    if (leftovers.length) { console.error('merge-gate: ' + leftoverMessage(leftovers)); rm(); process.exit(1); }
    // the same merged tree against the same main has been through every check below and came out green: say so and stop (a green is the only thing remembered)
    const gcache = cacheDirOf(repo), gtree = String(git(['rev-parse', 'HEAD^{tree}'], dir).stdout || '').trim(), gbase = String(git(['rev-parse', base], dir).stdout || '').trim();
    const gkey = gtree && gbase ? gateKey({ tree: gtree, base: gbase }) : '';
    const hit = !full && gkey ? recall(gcache, 'green', gkey) : null;
    if (hit) { console.log('merge-gate: this merged tree was already green against ' + base + ' (' + hit.at + '): the checks are not run again. MERGE_GATE_FULL=1 runs everything.'); rm(); process.exit(0); }
    // the generators, so a build output that conflicted is rewritten before we put the tree back. The files the
    // merge itself rewrote (the append-mostly settles, and build outputs taken from ours) stay as committed in the
    // merge commit: resetting them would drop the settle and re-break the very files this branch appends to.
    const keep = new Set([...APPEND_MOSTLY, ...conflicted]);
    const generate = () => { for (const args of [
      ['tools/skills-index.mjs', '--write'],
      ['tools/deps.mjs'],
      ['tools/families.mjs'],
      ['tools/guide.mjs'],
      ['tools/what-skills.mjs'],
      ['tools/incident-log.mjs', 'assemble'],
      ['tools/tower-files.mjs', 'assemble'],
    ]) {
      const r = spawnSync(process.execPath, [resolve(dir, args[0]), ...args.slice(1)], { cwd: dir, encoding: 'utf8' });
      if (r.status !== 0) console.log('merge-gate: ' + args[0] + ' exited ' + r.status + ' (the check below says if that matters)');
    } };
    // the generators rewrite build outputs, and every one they rewrite on a clean merge is put straight back below; they matter only to settle a conflict
    if (conflicted.length || full) T.timeSync('generators', generate);
    else console.log('merge-gate: no conflict, so the generators are skipped (they only rewrite build outputs that are put back); MERGE_GATE_FULL=1 runs them');
    // put the regenerated build outputs back so a rewritten file does not pull a pre-existing red check into this
    // pull request — but never the conflicted paths: those carry this branch's settle and stay as merged
    const changed = String(git(['diff', '--name-only'], dir).stdout || '').split('\n').map((s) => s.trim()).filter(Boolean);
    const restore = changed.filter((f) => !keep.has(f));
    if (restore.length) git(['checkout', '--', ...restore], dir);
    git(['clean', '-fd'], dir);
    const guard = T.timeSync('guard-source', () => spawnSync(process.execPath, [resolve(dir, 'tools/guard-source.mjs')], { cwd: dir, encoding: 'utf8', maxBuffer: 20e6 }));
    if (guard.stdout) process.stdout.write(guard.stdout);
    if (guard.stderr) process.stderr.write(guard.stderr);
    if ((guard.status ?? 1) !== 0) { console.error('merge-gate: guard-source failed (scripts must parse and ledgers must not be wiped)'); process.exit(guard.status ?? 1); }
    const runChecks = () => T.timeSync('checks.mjs --changed', () => spawnSync(process.execPath, [resolve(dir, 'tools/checks.mjs'), '--changed', '--skip-browser'], {
      cwd: dir, encoding: 'utf8', maxBuffer: 20e6,
      env: { ...process.env, VOID_ALLOW_CHANGED: '1', VOID_SKIP_BENCH: '1', VOID_GATE: '1', VOID_GATE_FAILED: '1', CI: '', GITHUB_ACTIONS: '' },
    }));
    let install = null; // the lockfile is installed at most once per gate (no install scripts), whoever needs it first
    // an install this machine already made for this exact lockfile is linked in, not made again (a fresh worktree has no node_modules)
    const lockText = existsSync(resolve(dir, 'package-lock.json')) ? readFileSync(resolve(dir, 'package-lock.json'), 'utf8') : '';
    const nmHome = gcache && lockText ? sharedModulesHome(gcache, lockText) : '';
    const linkKind = process.platform === 'win32' ? 'junction' : 'dir';
    if (nmHome && !full && !existsSync(resolve(dir, 'node_modules'))) {
      const have = sharedModules(gcache, lockText);
      if (have) { try { symlinkSync(have.path, resolve(dir, 'node_modules'), linkKind); console.log('merge-gate: linked the node_modules this machine already installed for this lockfile'); } catch (_) {} }
    }
    // the install just made is kept for the next gate (copied beside the cache; a failure here only means the next gate installs again)
    const keepModules = () => {
      try {
        const from = resolve(dir, 'node_modules'), tmp = nmHome + '.tmp-' + process.pid;
        if (!nmHome || !existsSync(from) || lstatSync(from).isSymbolicLink() || existsSync(nmHome)) return;
        mkdirSync(tmp, { recursive: true }); cpSync(from, resolve(tmp, 'node_modules'), { recursive: true, verbatimSymlinks: true });
        try { renameSync(tmp, nmHome); } catch (_) { rmSync(tmp, { recursive: true, force: true }); }
      } catch (_) {}
    };
    const installOnce = () => install || (install = T.timeSync('npm ci', () => { const r = spawnSync('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: dir, encoding: 'utf8', maxBuffer: 20e6, timeout: 300000 }); if (r.status === 0) keepModules(); return r; }));
    const prFiles = String(git(['diff', '--name-only', base + '...HEAD'], dir).stdout || '').split('\n').map((s) => s.trim()).filter(Boolean);
    let checks;
    if (dependencyOnly(prFiles)) {
      // A dependency-only pull has no source for the whole suite to cover. Install its lockfile so a bad one fails here,
      // then run just the dependency checks; main still runs every check after the merge.
      console.log('merge-gate: dependency-only change; installing the lockfile before the narrow checks');
      const ci = installOnce();
      if (ci.status !== 0) {
        console.error('merge-gate: npm ci exited ' + ci.status + ': ' + String(ci.stderr || (ci.error && ci.error.message) || '').split('\n').slice(-3).join(' ').slice(0, 300));
        process.exit(ci.status ?? 1);
      }
      checks = runChecks();
    } else checks = runChecks();
    // a red run that only lacked an installed package: install the lockfile once (no install scripts) and run the checks again, so a
    // missing package does not fail every pull request; a second red run is the real answer
    const missing = (checks.status ?? 1) !== 0 ? missingPackages(String(checks.stdout || '') + String(checks.stderr || '')) : [];
    if (missing.length && existsSync(resolve(dir, 'package-lock.json'))) {
      console.log('merge-gate: the checks could not find ' + missing.join(', ') + '; installing the lockfile once and running them again');
      const ci = installOnce();
      if (ci.status === 0) checks = runChecks();
      else console.error('merge-gate: npm ci exited ' + ci.status + ': ' + String(ci.stderr || (ci.error && ci.error.message) || '').split('\n').slice(-3).join(' ').slice(0, 300));
    }
    if (checks.stdout) process.stdout.write(checks.stdout);
    if (checks.stderr) process.stderr.write(checks.stderr);
    if (checks.error) console.error('merge-gate: ' + checks.error.message);
    const report = String(checks.stdout || '') + String(checks.stderr || '');
    // the check keeps two lines. The test's own output names the rule, and that output was thrown away (2026-11-05, #2315).
    if ((checks.status ?? 1) !== 0 && /FAIL\s+merge-policy\b/.test(report)) {
      const again = spawnSync(process.execPath, ['--test', resolve(dir, 'tools/merge-policy.test.mjs')], { cwd: dir, encoding: 'utf8', maxBuffer: 20e6 });
      const lines = explainPolicyFailure(String(again.stdout || '') + '\n' + String(again.stderr || ''));
      if (lines.length) for (const line of lines) console.error('merge-gate: ' + line);
      else console.error('merge-gate: merge-policy failed and named no rule');
    }
    code = checks.status ?? 1;
    // a check just as red on main alone does not hold this pull request (the rule tools/suite-diff.mjs applies to a
    // batch, for the single-pull-request gate): run the failed checks on main, and let only the fresh reds hold it
    if (code !== 0) {
      const failed = failedChecks(report);
      if (failed.length) {
        // the comparison run is slow and the answer is a fact about main: the same names red on the same main are remembered
        const rkey = mainRedKey({ baseTree: String(git(['rev-parse', base + '^{tree}'], dir).stdout || '').trim(), failed });
        const known = !full ? recall(gcache, 'main-red', rkey) : null;
        const onMain = known ? { failed: known.failed || [], timedOut: false } : T.timeSync('red checks on main alone', () => redOnMain({ repo, base, failed, installFrom: dir }));
        if (known) console.log('merge-gate: the main-alone answer for these checks is remembered from ' + known.at);
        else if (!onMain.error && !onMain.timedOut) remember(gcache, 'main-red', rkey, { failed: onMain.failed });
        if (onMain.error) console.error('merge-gate: could not run the red checks on main alone: ' + onMain.error);
        else if (onMain.timedOut) console.error('merge-gate: the main-alone run timed out; the red checks hold this pull request');
        else {
          const fresh = freshFailures(failed, onMain.failed);
          const inherited = failed.filter((name) => !fresh.includes(name));
          if (inherited.length) console.log('merge-gate: ' + inherited.length + ' of ' + failed.length + ' failed check(s) are just as red on ' + base + ' alone: ' + inherited.join(', '));
          if (fresh.length) console.error('merge-gate: red here and not on main alone: ' + fresh.join(', '));
          else { console.log('merge-gate: no new red check; this pull request can merge'); code = 0; }
        }
      }
    }
    // the runtime gate: a pull request that changes a page people see does not land unless that page, opened in a real browser at
    // desktop and phone size, shows no console error, plays its media and passes the look checks (tools/vision-judge.mjs)
    if (code === 0) {
      const files = prFiles;
      if (surfacesOf(files).length) {
        if (!existsSync(resolve(dir, 'node_modules/playwright-core'))) installOnce();
        const shots = process.env.VISION_JUDGE_SHOTS; const vj = [resolve(dir, 'tools/vision-judge.mjs'), '--files', files.join(',')];
        if (shots) vj.push('--shots', resolve(shots));
        const seen = T.timeSync('vision-judge (browser)', () => spawnSync(process.execPath, vj, { cwd: dir, encoding: 'utf8', maxBuffer: 20e6, timeout: 480000 }));
        if (seen.stdout) process.stdout.write(seen.stdout);
        if (seen.stderr) process.stderr.write(seen.stderr);
        if ((seen.status ?? 1) !== 0) { console.error('merge-gate: the runtime gate failed (tools/vision-judge.mjs): a changed page broke in the browser'); code = seen.status ?? 1; }
      }
    }
    if (code === 0 && gkey) remember(gcache, 'green', gkey, { tree: gtree, base: gbase });
  } finally { rm(); }
  process.exit(code);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();

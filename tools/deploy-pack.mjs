// Pack a deploy for a-to-mind.com: a clean checkout of a commit, the regen steps tools/deploy-direct.mjs runs before its
// upload (the cards, the served ledger and quotes, the ledger proof), a commit.json that names the commit, then box-deploy's
// upload and proof. Nothing here touches GitHub; a store clone's main or a change request's merge is enough.
//   node tools/deploy-pack.mjs                          pack + deploy origin/main (of the repo it runs in) and prove it
//   node tools/deploy-pack.mjs --ref <sha|ref>           another commit (the store's main, a runner merge)
//   node tools/deploy-pack.mjs --repo <dir>              run the checkout from that repo (a store clone: fetch it first)
//   node tools/deploy-pack.mjs --no-regen                upload the committed tree as it is, like the Git build did
//   node tools/deploy-pack.mjs --dry-run                 print what would run, upload nothing
// Exit: 0 deployed and proven live, 1 deployed but not proven (the caller rolls back), 2 not deployed.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { deploy } from './box-deploy.mjs';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
/** the regen steps deploy-direct.mjs runs before its upload. Pure. */
export const REGEN = [['refresh.mjs', '--keep-going'], ['public-ledger.mjs'], ['public-quotes.mjs'], ['ledger-proof.mjs', '--out', 'void-live-deploy']];
/** commit.json names the commit the site serves; /api/health reads it back. The same shape box-deploy writes. Pure. */
export const commitJson = (sha, by = 'deploy-pack') => JSON.stringify({ sha, by }) + '\n';
/** run one command quietly. -> { ok, out } */
const run0 = (cmd, args, opts = {}) => { const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 26, ...opts }); return { ok: r.status === 0, out: String(r.stdout || '') + String(r.stderr || '') }; };
/** the regen steps in a tree, with the same order and flags deploy-direct.mjs uses. -> [{ step, ok, out }] */
export function regen(tree, run = run0, exec = process.execPath) {
  return REGEN.map(([tool, ...args]) => { const r = run(exec, [join('tools', tool), ...args], { cwd: tree }); return { step: tool, ok: r.ok, out: r.out }; });
}

/** pack one commit: checkout, regen, commit.json, upload, prove. -> box-deploy's deploy() answer, plus `regen` and `cleanup`. */
export async function pack({ ref = 'origin/main', repo = null, dir = null, noRegen = false, dry = false, run = run0, f = fetch, say = console.log } = {}) {
  let tree = dir, tmp = null, cleanup = null;
  try {
    const cwd = repo || root;
    if (!tree) {
      if (!existsSync(join(cwd, 'void-live-deploy', 'index.html')) && !run('git', ['rev-parse', '--git-dir'], { cwd }).ok) return { ok: false, deployed: false, why: 'no repo at ' + cwd };
      tmp = mkdtempSync(join(tmpdir(), 'deploy-pack-')); tree = join(tmp, 'tree');
      const w = run('git', ['worktree', 'add', '--detach', '-q', tree, ref], { cwd });
      if (!w.ok) { rmSync(tmp, { recursive: true, force: true }); tmp = null; return { ok: false, deployed: false, why: 'no clean checkout of ' + ref + ' in ' + cwd + ' (fetch the store first: node tools/codestore.mjs clone)' }; }
      cleanup = () => { run('git', ['worktree', 'remove', '--force', tree], { cwd }); rmSync(tmp, { recursive: true, force: true }); };
    }
    if (!dry && !noRegen) {
      const steps = regen(tree, run);
      for (const s of steps) if (!s.ok) return { ok: false, deployed: false, why: s.step + ' failed; not deploying', regen: steps, cleanup };
      if (dry === false && steps.length) say('deploy-pack: regen ok (' + steps.map((s) => s.step.replace('.mjs', '')).join(', ') + ')');
    }
    if (!dry) writeFileSync(join(tree, 'void-live-deploy', 'commit.json'), commitJson(run('git', ['rev-parse', 'HEAD'], { cwd: tree }).out.trim()));
    const r = await deploy({ dir: tree, branch: 'main', dry, run, f, say });
    return { ...r, cleanup };
  } catch (e) { return { ok: false, deployed: false, why: String(e && e.message || e), cleanup }; }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2), val = (k, d) => { const i = a.indexOf(k); return i >= 0 && a[i + 1] ? a[i + 1] : d; };
  pack({ ref: val('--ref', 'origin/main'), repo: val('--repo', null), dir: val('--dir', null), noRegen: a.includes('--no-regen'), dry: a.includes('--dry-run') }).then((r) => {
    for (const c of r.checks || []) console.log((c.ok ? '  ok   ' : '  FAIL ') + c.name + (c.ok ? '' : ' (' + c.why + ')'));
    console.log(r.ok ? 'deploy-pack: live ' + (r.sha || '').slice(0, 9) + (r.commit ? ' serving ' + String(r.commit).slice(0, 9) : '') : 'deploy-pack: ' + (r.deployed ? 'deployed, not proven: ' : 'not deployed: ') + (r.why || ''));
    if (r.cleanup) r.cleanup();
    process.exit(r.ok ? 0 : r.deployed ? 1 : 2);
  }, (e) => { console.error('deploy-pack: ' + (e && e.message || e)); process.exit(2); });
}

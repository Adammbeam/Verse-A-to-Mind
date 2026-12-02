// Deploy a-to-mind.com from a machine, with no GitHub in the path: a clean checkout of a commit, uploaded straight to Cloudflare Pages
// (Direct Upload) with the machine's own wrangler login (or CLOUDFLARE_API_TOKEN when one is set), then proven live.
//   node tools/box-deploy.mjs                       deploy origin/main to production (branch main)
//   node tools/box-deploy.mjs --ref <sha|ref>       another commit (a store clone's main, a change request's merge)
//   node tools/box-deploy.mjs --dir <tree>          a tree already checked out (tools/verse-runner.mjs passes its merge)
//   node tools/box-deploy.mjs --branch <name>       a preview deployment instead of production (nothing on a-to-mind.com changes)
//   node tools/box-deploy.mjs --dry-run             print what it would run
// The upload is the committed tree as it is, run from void-live-deploy so its wrangler.toml names the bindings: the same thing the
// Git-connected build serves today (no build command). Proof, in order:
//   1. wrangler's own deployment list shows this deployment at the top of the environment, with this commit
//   2. production only: a-to-mind.com/api/health answers ok with the same build id as the new deployment's own URL, and names this commit
//      (the upload writes void-live-deploy/commit.json with the sha; /api/health reads it back)
//   3. production only: the everyday checks (home with the ask bar, tools.json, robots, sitemap, llms.txt, www to the apex)
// Exit: 0 deployed and proven, 1 deployed but a proof failed (the caller rolls back), 2 not deployed.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync, writeFileSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const PROJECT = () => process.env.PAGES_PROJECT || 'a-to-mind';
export const SITE = () => process.env.SITE_URL || 'https://a-to-mind.com';
export const WRANGLER = 'wrangler@4';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// wrangler keeps a cache beside the nearest node_modules; a checkout without one would make it write at / (a permission error)
export const wranglerEnv = (env = process.env) => ({ ...env, WRANGLER_CACHE_DIR: env.WRANGLER_CACHE_DIR || join(tmpdir(), 'verse-wrangler-cache') });
const sh = (cmd, args, opts = {}) => { const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 26, ...opts, env: wranglerEnv(opts.env || process.env) }); return { ok: r.status === 0, out: String(r.stdout || '') + String(r.stderr || '') }; };
const tail = (s, n = 4) => String(s || '').trim().split('\n').slice(-n).join(' ').slice(0, 500);

/** the npx command that uploads `void-live-deploy` (run from inside it). Windows needs cmd.exe for the npx shim. Pure. */
export function deployCommand(sha, { branch = 'main', platform = process.platform, message = '' } = {}) {
  const args = ['--yes', WRANGLER, 'pages', 'deploy', '.', '--project-name', PROJECT(), '--branch', branch,
    // no --commit-hash: Pages fails a Git-connected project's upload when the hash is not one GitHub knows (a store-only merge), so the commit rides in the message and /commit.json
    '--commit-message', (message || 'box-deploy ' + sha.slice(0, 9)).slice(0, 200), '--commit-dirty=true'];
  return platform === 'win32' ? { cmd: 'cmd.exe', args: ['/c', 'npx', ...args] } : { cmd: 'npx', args };
}
/** the deployment URL wrangler printed ("https://<id>.<project>.pages.dev"), or ''. Pure. */
export function deploymentUrlOf(out, project = PROJECT()) {
  const m = new RegExp('https://([0-9a-f]{8})\\.' + project.replace(/[.-]/g, '\\$&') + '\\.pages\\.dev', 'i').exec(String(out || ''));
  return m ? m[0] : '';
}
/** wrangler's deployment list (--json) -> [{ id, env, branch, sha, url, status }], newest first. Pure. */
export function deploymentsOf(text) {
  let rows; try { rows = JSON.parse(String(text || '').slice(String(text || '').indexOf('['))); } catch (_) { return []; }
  return (Array.isArray(rows) ? rows : []).map((r) => ({ id: String(r.Id || r.id || ''), env: String(r.Environment || r.environment || ''), branch: String(r.Branch || r.branch || ''),
    sha: String(r.Source || r.source || ''), url: String(r.Deployment || r.url || ''), status: String(r.Status || r.status || '') }));
}
/** the machine's deployments of the project, via wrangler's login. -> rows newest first, or null when wrangler did not answer */
export function listDeployments({ environment = 'production', run = sh, cwd = root } = {}) {
  const r = run('npx', ['--yes', WRANGLER, 'pages', 'deployment', 'list', '--project-name', PROJECT(), '--environment', environment, '--json'], { cwd });
  if (!r.ok) return null;
  const rows = deploymentsOf(r.out); return rows.length ? rows : null;
}
async function getJson(f, url) { try { const r = await f(url, { headers: { 'cache-control': 'no-cache' }, signal: AbortSignal.timeout(15000) }); return { status: r.status, json: await r.json().catch(() => null) }; } catch (_) { return { status: 0, json: null }; } }
/** the everyday checks on a site. -> [{ name, ok, why }] */
export async function everyday(base = SITE(), f = fetch) {
  const get = async (p, opts = {}) => { try { const r = await f(base + p + (p.includes('?') ? '&' : '?') + 'box=' + Date.now(), { signal: AbortSignal.timeout(15000), ...opts }); return { status: r.status, text: opts.redirect === 'manual' ? '' : await r.text(), headers: r.headers }; } catch (e) { return { status: 0, text: '', why: String(e && e.message || e) }; } };
  const out = [], add = (name, ok, why = '') => out.push({ name, ok: !!ok, why: ok ? '' : why });
  const home = await get('/'); add('home answers with the ask bar', home.status === 200 && /id=["']input["']/.test(home.text), 'home ' + home.status);
  const tools = await get('/tools.json'); let tj = null; try { tj = JSON.parse(tools.text); } catch (_) {} add('tools.json', tools.status === 200 && !!tj, 'tools.json ' + tools.status);
  const robots = await get('/robots.txt'); add('robots.txt', robots.status === 200 && /user-agent/i.test(robots.text), 'robots ' + robots.status);
  const map = await get('/sitemap.xml'); add('sitemap.xml', map.status === 200 && /<(urlset|sitemapindex)/.test(map.text), 'sitemap ' + map.status);
  const llms = await get('/llms.txt'); add('llms.txt', llms.status === 200 && llms.text.length > 200, 'llms ' + llms.status);
  if (/^https:\/\/a-to-mind\.com$/.test(base)) {
    let w = { status: 0, loc: '' };
    try { const r = await f('https://www.a-to-mind.com/', { redirect: 'manual', signal: AbortSignal.timeout(15000) }); w = { status: r.status, loc: r.headers.get('location') || '' }; } catch (_) {}
    add('www goes to the apex', [301, 302, 307, 308].includes(w.status) && /^https:\/\/a-to-mind\.com\//.test(w.loc), 'www ' + w.status + ' ' + w.loc);
  }
  return out;
}
/** wait until the site's /api/health answers ok with build `want`. -> the last health answer */
export async function waitForBuild(want, { f = fetch, base = SITE(), tries = 24, waitMs = 5000, wantCommit = null } = {}) {
  let last = null;
  for (let i = 0; i < tries; i++) {
    last = (await getJson(f, base + '/api/health?box=' + Date.now())).json;
    if (last && last.ok && (!want || last.build === want) && (!wantCommit || last.commit === wantCommit)) return last;
    if (i < tries - 1) await new Promise((res) => setTimeout(res, waitMs));
  }
  return last;
}

/** deploy one tree and prove it. -> { ok, deployed, sha, url, deployment, build, checks, why } */
export async function deploy({ ref = 'origin/main', dir = null, branch = 'main', dry = false, run = sh, f = fetch, say = console.log, waitMs = 5000 } = {}) {
  let tree = dir, tmp = null;
  try {
    if (!tree) {
      tmp = mkdtempSync(join(tmpdir(), 'box-deploy-')); tree = join(tmp, 'tree');
      const w = run('git', ['worktree', 'add', '--detach', '-q', tree, ref], { cwd: root });
      if (!w.ok) return { ok: false, deployed: false, why: 'no clean checkout of ' + ref + ': ' + tail(w.out, 2) };
    }
    const sha = run('git', ['rev-parse', 'HEAD'], { cwd: tree }).out.trim();
    if (!/^[0-9a-f]{40}$/.test(sha)) return { ok: false, deployed: false, why: 'the tree has no commit' };
    if (!existsSync(join(tree, 'void-live-deploy', 'index.html'))) return { ok: false, deployed: false, why: 'the tree has no void-live-deploy/index.html' };
    const { cmd, args } = deployCommand(sha, { branch });
    // the deploy names its own commit: /commit.json, read back by /api/health (commit), so the live site says which commit it serves
    if (!dry) writeFileSync(join(tree, 'void-live-deploy', 'commit.json'), JSON.stringify({ sha, by: 'box-deploy' }) + '\n');
    if (dry) { say('box-deploy (dry run): in ' + join(tree, 'void-live-deploy') + ' would run ' + cmd + ' ' + args.join(' ')); return { ok: true, deployed: false, sha, dry: true }; }
    say('box-deploy: uploading ' + sha.slice(0, 9) + ' to ' + PROJECT() + ' (' + branch + ')');
    // upload a copy outside git, so wrangler does not read the commit from git either
    const site = mkdtempSync(join(tmpdir(), 'box-deploy-site-')); cpSync(join(tree, 'void-live-deploy'), site, { recursive: true, filter: (src) => !/[\\/]node_modules([\\/]|$)/.test(src) });
    let d; try { d = run(cmd, args, { cwd: site, env: process.env }); } finally { rmSync(site, { recursive: true, force: true }); }
    const url = deploymentUrlOf(d.out);
    if (!d.ok || !url) return { ok: false, deployed: false, sha, why: 'wrangler pages deploy failed: ' + tail(d.out) };
    const id8 = url.slice(8, 16);
    const rows = listDeployments({ environment: branch === 'main' ? 'production' : 'preview', run, cwd: root }) || [];
    const top = rows[0] || null, listed = !!top && top.id.startsWith(id8);
    const own = (await getJson(f, url + '/api/health')).json, build = own && own.build;
    const res = { deployed: true, sha, url, deployment: top && listed ? top.id : id8, build, listed };
    if (branch !== 'main') { const checks = await everyday(url, f); return { ...res, checks, ok: listed && checks.every((c) => c.ok), why: listed ? '' : 'the deployment list does not show it on top' }; }
    const live = await waitForBuild(build, { f, waitMs, wantCommit: sha });
    const checks = await everyday(SITE(), f);
    const ok = listed && !!(live && live.ok && live.build === build && live.commit === sha) && checks.every((c) => c.ok);
    return { ...res, live: live && live.build, commit: live && live.commit, checks, ok, why: ok ? '' : [!listed && 'not on top of the production list', !(live && live.build === build && live.commit === sha) && 'a-to-mind.com does not serve its build and commit', ...checks.filter((c) => !c.ok).map((c) => c.why)].filter(Boolean).join('; ') };
  } finally {
    if (tmp) { run('git', ['worktree', 'remove', '--force', tree], { cwd: root }); rmSync(tmp, { recursive: true, force: true }); }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2), val = (k, d) => { const i = a.indexOf(k); return i >= 0 && a[i + 1] ? a[i + 1] : d; };
  deploy({ ref: val('--ref', 'origin/main'), dir: val('--dir', null), branch: val('--branch', 'main'), dry: a.includes('--dry-run') }).then((r) => {
    for (const c of r.checks || []) console.log((c.ok ? '  ok   ' : '  FAIL ') + c.name + (c.ok ? '' : ' (' + c.why + ')'));
    console.log(r.ok ? 'box-deploy: live ' + (r.url || '') + ' ' + (r.sha || '').slice(0, 9) + (r.build ? ' build ' + r.build.slice(0, 12) : '') : 'box-deploy: ' + (r.deployed ? 'deployed, not proven: ' : 'not deployed: ') + (r.why || ''));
    process.exit(r.ok ? 0 : r.deployed ? 1 : 2);
  }, (e) => { console.error('box-deploy: ' + (e && e.message || e)); process.exit(2); });
}

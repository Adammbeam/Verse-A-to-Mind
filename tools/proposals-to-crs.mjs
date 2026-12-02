// Patches waiting in void_proposals (POST /api/team do:patch, /api/proposals) become change requests in Verse's code store, so the
// runner lands them like any other: no owner token, no GitHub. The machine's wrangler login reads and marks the rows in D1.
//   node tools/proposals-to-crs.mjs [--max <n>] [--dry-run]
// Each open patch: applied on the store's newest main in a kept clone, committed under its title, pushed as cr/patch/<id>, and the row
// marked 'checking' with the change request's link. A patch that no longer applies is marked 'refused' with the reason (its diff stays).
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as CS from './codestore.mjs';
import { wranglerEnv, WRANGLER } from './box-deploy.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), DB = process.env.VERSE_D1 || 'a-to-mind-board';
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
/** a store ref name for a proposal id. Pure. */
export const crNameOf = (id) => 'cr/patch/' + String(id).replace(/[^\w.-]+/g, '-').slice(0, 40);
function d1(sql) {
  const r = spawnSync('npx', ['--yes', WRANGLER, 'd1', 'execute', DB, '--remote', '--json', '--command', sql], { cwd: join(root, 'void-live-deploy'), env: wranglerEnv(), encoding: 'utf8', maxBuffer: 256 << 20 });
  if (r.status !== 0) throw new Error('d1: ' + String(r.stderr || r.stdout).trim().split('\n').slice(-2).join(' '));
  const j = JSON.parse(r.stdout.slice(r.stdout.indexOf('['))); return (j[0] && j[0].results) || [];
}
const git = (args, cwd, input) => { const r = spawnSync('git', args, { cwd, encoding: 'utf8', input }); return { ok: r.status === 0, out: (r.stdout || '') + (r.stderr || '') }; };

export async function bridge({ max = Infinity, dry = false, say = console.log, key = CS.keyOf() } = {}) {
  const rows = d1("SELECT id, title, author, diff FROM void_proposals WHERE state = 'open' ORDER BY created_at");
  const dir = process.env.VERSE_BRIDGE_CLONE || join(homedir(), '.verse-runner', 'bridge'); mkdirSync(dirname(dir), { recursive: true });
  const main = await CS.freshClone(key, dir); let made = 0, refused = 0;
  for (const p of rows.slice(0, max)) {
    const name = crNameOf(p.id), link = 'https://a-to-mind.com/code/verse.git/crs/' + name.slice(3);
    git(['checkout', '-q', '-f', '-B', 'main', main], dir); git(['clean', '-qfd'], dir);
    const f = join(tmpdir(), 'proposal-' + process.pid + '.diff'); writeFileSync(f, String(p.diff || '').endsWith('\n') ? p.diff : p.diff + '\n');
    const a = git(['apply', '--3way', '--whitespace=nowarn', f], dir); rmSync(f, { force: true });
    if (!a.ok) {
      const why = 'does not apply on main ' + main.slice(0, 9) + ': ' + a.out.trim().split('\n')[0].slice(0, 160) + ' · rebase it and push it as a change request (node tools/codestore.mjs push --to cr/<seat>/<slug>)';
      say('refused ' + p.id + ': ' + why); if (!dry) d1("UPDATE void_proposals SET state = 'refused', verdict = " + q(why) + ', decided_at = ' + q(new Date().toISOString()) + ' WHERE id = ' + q(p.id) + " AND state = 'open'");
      refused++; continue;
    }
    const c = git(['-c', 'user.name=' + (String(p.author || 'team').slice(0, 60) || 'team'), '-c', 'user.email=patch@verse', 'commit', '-q', '-m', (String(p.title || p.id).slice(0, 120)) + '\n\nproposal ' + p.id], dir);
    if (!c.ok) { say('nothing to commit for ' + p.id); continue; }
    if (dry) { say('would push ' + name); continue; }
    await CS.push({ key, ref: 'HEAD', to: name, cwd: dir });
    d1("UPDATE void_proposals SET state = 'checking', verdict = " + q('change request ' + link) + ' WHERE id = ' + q(p.id) + " AND state = 'open'");
    say('pushed ' + p.id + ' as ' + name); made++;
  }
  return { open: rows.length, made, refused };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2), i = a.indexOf('--max');
  bridge({ max: i >= 0 ? Number(a[i + 1]) : Infinity, dry: a.includes('--dry-run') }).then((r) => { console.log(JSON.stringify(r)); }, (e) => { console.error('proposals-to-crs: ' + (e && e.message || e)); process.exit(1); });
}

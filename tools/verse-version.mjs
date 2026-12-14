// Verse's version number (owner, 2026-12-14: "the newer verse announcements should say version number").
// Scheme: Verse 1.<n>, where n is how many change requests the runner has landed on main. Each landing is a merge commit
// "change request cr/<seat>/<name> (<sha>)", so n only ever grows, and every runner landing raises it by the number of
// change requests it landed. The first such landing (Dec 2 2026) is 1.1. The deploy writes the result to
// void-live-deploy/version.json (tools/verse-runner.mjs, stampVersion), which /api/version and /api/whats-new read.
//   node tools/verse-version.mjs            print the version record for this checkout
//   node tools/verse-version.mjs --write    also write void-live-deploy/version.json
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const LANDING = /^change request cr\/\S+ \([0-9a-f]{7,40}\)$/;

/** landings [{ sha, at, name }] oldest first, from git log lines "sha\tat\tsubject". Pure. */
export function landingsOf(lines) {
  const out = [];
  for (const line of String(lines || '').split('\n')) {
    const [sha, at, subject] = line.split('\t');
    if (!sha || !subject || !LANDING.test(subject.trim())) continue;
    const t = Date.parse(at);
    if (!Number.isFinite(t)) continue;
    out.push({ sha: sha.slice(0, 9), at: new Date(t).toISOString().replace(/\.\d{3}Z$/, 'Z'), name: subject.trim().replace(/^change request /, '').replace(/ \([0-9a-f]+\)$/, '') });
  }
  return out.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
}

/** the version record the site serves. Pure. */
export function versionRecord(landings, { head = '' } = {}) {
  const list = Array.isArray(landings) ? landings : [];
  const n = list.length, last = list[n - 1] || null;
  return {
    version: '1.' + n,
    label: 'Verse 1.' + n,
    landed: n,
    at: last ? last.at : null,
    commit: head ? String(head).slice(0, 9) : (last ? last.sha : null),
    scheme: 'Verse 1.<n>: n is the number of change requests landed on main by the runner; every landing raises it.',
    // oldest first: [version number, landing time]. Entry k is Verse 1.(k+1).
    history: list.map((l, i) => [i + 1, l.at]),
  };
}

export function computeVersion(dir = ROOT) {
  const git = (args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', maxBuffer: 1 << 26 });
  const lines = git(['log', '--merges', '--grep=^change request cr/', '--format=%h%x09%cI%x09%s', 'HEAD']);
  return versionRecord(landingsOf(lines), { head: git(['rev-parse', 'HEAD']).trim() });
}

export function writeVersion(dir = ROOT) {
  const rec = computeVersion(dir);
  writeFileSync(join(dir, 'void-live-deploy', 'version.json'), JSON.stringify(rec) + '\n');
  return rec;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rec = process.argv.includes('--write') ? writeVersion() : computeVersion();
  console.log(rec.label + ' (' + rec.landed + ' landed change requests, newest ' + rec.at + ')');
}

// Merge backups and editor backups (.orig, .bak) must never sit in the deploy folder: void-live-deploy/ is served
// publicly, and void-live-deploy/lib/codestore.js.orig was downloadable by anyone on 2026-12-13 after a landing.
// Both gates call this: tools/review-pr.mjs --gate and tools/merge-gate.mjs.
import { execFileSync } from 'node:child_process';

/** the *.orig / *.bak files under void-live-deploy/ in a list of repo paths. Pure. */
export function leftoverFiles(paths) {
  return [...new Set((paths || []).map((p) => String(p).trim()).filter(Boolean))]
    .filter((p) => p.startsWith('void-live-deploy/') && /\.(?:orig|bak)$/i.test(p))
    .sort();
}

/** the leftovers tracked at a git ref (default HEAD) of the repo at cwd. */
export function leftoversAt(cwd, ref = 'HEAD') {
  const out = execFileSync('git', ['ls-tree', '-r', '--name-only', '-z', ref, '--', 'void-live-deploy'], { cwd, encoding: 'utf8', maxBuffer: 64 << 20 });
  return leftoverFiles(out.split('\0'));
}

/** the leftovers tracked in the index of the checkout at cwd (the merged tree the merge gate commits). */
export function leftoversInTree(cwd) {
  const out = execFileSync('git', ['ls-files', '-z', '--', 'void-live-deploy'], { cwd, encoding: 'utf8', maxBuffer: 64 << 20 });
  return leftoverFiles(out.split('\0'));
}

/** the clear error naming every offending file. Pure. */
export function leftoverMessage(files) {
  return 'leftover backup file' + (files.length > 1 ? 's' : '') + ' in the deploy folder (public on a-to-mind.com): ' + files.join(', ') + '. Remove every *.orig and *.bak file under void-live-deploy/.';
}

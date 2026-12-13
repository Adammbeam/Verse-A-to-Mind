// Fails fast, in about a second, when a script no longer parses (a bad merge, a re-encoded file).
// Run before the full suite: a broken tools/test_void.mjs once made every deploy and ship-helper run die with no useful message.
// Ledger wipe (2026-11-11): a whole-file write replaced domains/void.frontier.md, the one build order, with the word PLACEHOLDER
// on main (PR #2701) and nothing in CI caught it. The append-only ledgers (tools/prepush.mjs LEDGERS) are checked here too, since
// this runs in CI on every pull request and every head of main (deploy.yml quick checks, the void-test action).
// The book's pages are checked for decorative art too (tools/book-art.mjs).
//   node tools/guard-source.mjs      lists each file that does not parse, with the line, and the adjacent near-duplicate lines
//                                    (the usual sign of a merge that re-encoded a file); exit 1 if any
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LEDGERS, ledgerWiped } from './prepush.mjs';
import { checkFiles } from './parse-cache.mjs';
import { cacheDirOf, fullRun } from './gate-cache.mjs';
import { poolSize, livePool } from './pool.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const walk = (d, out = []) => {
  for (const n of readdirSync(d)) {
    if (n === 'node_modules' || n.startsWith('.')) continue;
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p, out); else if (/\.(mjs|js)$/.test(n)) out.push(p);
  }
  return out;
};
const dirs = ['tools', 'domains', 'void-live-deploy/skills', 'void-live-deploy/lib', 'void-live-deploy/functions'];
const files = dirs.flatMap((d) => { try { return walk(resolve(root, d)); } catch (_) { return []; } });

const twins = (file) => {
  const L = readFileSync(file, 'utf8').split('\n'), out = [];
  for (let i = 0; i < L.length - 1; i++) if (L[i].length > 40 && L[i] !== L[i + 1] && L[i].slice(0, 40) === L[i + 1].slice(0, 40)) out.push(i + 1);
  return out;
};

let bad = 0;
// a file whose content already parsed on this machine is not parsed again; the rest are parsed side by side, as many as the machine can carry (tools/parse-cache.mjs)
const checked = await checkFiles(files, { dir: cacheDirOf(root), full: fullRun(), concurrency: () => poolSize(false, undefined, livePool()) });
for (const { file: f, error: e } of checked.results) {
  if (!e) continue;
  bad++;
  const t = twins(f);
  console.log(`FAIL ${relative(root, f)}:${e.line} ${e.msg}${t.length ? `  (near-duplicate lines at ${t.slice(0, 8).join(', ')}: a merge may have re-encoded this file)` : ''}`);
}
// the append-only ledgers: a whole-file write once left one as a placeholder (tools/prepush.mjs ledgerWiped); this check needs no base
for (const f of LEDGERS) {
  let text = null; try { text = readFileSync(resolve(root, f), 'utf8'); } catch (_) {}
  const why = text === null ? '' : ledgerWiped(f, text);
  if (why) { bad++; console.log(`FAIL ${why}`); }
}
// the book carries no decorative art (tools/book-art.mjs): a multi-colour or filled svg, an emoji or an img on any page or cover fails
try { const { auditBook } = await import('./book-art.mjs'); const art = await auditBook(root); for (const b of art.slice(0, 10)) console.log(`FAIL book art: ${b}`); if (art.length) bad++; }
catch (e) { bad++; console.log(`FAIL book art: the audit could not run (${String(e && e.message).slice(0, 160)})`); }
console.log(bad ? `${bad} file(s) do not parse or were wiped` : `${files.length} scripts parse, ${LEDGERS.length} ledgers whole`);
process.exit(bad ? 1 : 0);

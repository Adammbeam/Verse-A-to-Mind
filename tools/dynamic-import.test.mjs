// Every dynamic import of a file on disk must go through a file:// URL.
// Run: node --test tools/dynamic-import.test.mjs
//
// On Windows, `import(join(root, 'lib', 'x.js'))` throws ERR_UNSUPPORTED_ESM_URL_SCHEME because the
// resolved path is `C:\...`, and Node reads the drive letter as a URL scheme. The same call is fine on
// Linux and macOS, so this class of bug passes on a CI box and fails only on the owner's machine.
// tools/book-art.mjs was fixed that way in #140; this test stops the rest coming back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['node_modules', '.git', 'archive', 'workflows-parked']);

/** every .mjs and .js in the tree, as paths relative to ROOT */
export function scripts(dir = ROOT, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) scripts(p, out);
    else if (/\.(mjs|js)$/.test(name)) out.push(p);
  }
  return out;
}

/** `import(resolve(...))`, `import(join(...))`, `import(path.join(...))` — the broken shape, with line numbers */
export function rawImports(src) {
  const bad = [];
  const lines = src.split('\n');
  const re = /\bimport\(\s*(?:path\.)?(?:resolve|join)\(/g;
  lines.forEach((line, i) => { if (re.test(line)) bad.push({ line: i + 1, text: line.trim() }); re.lastIndex = 0; });
  return bad;
}

test('the detector catches the broken shape and leaves the fixed one alone', () => {
  assert.equal(rawImports("const m = await import(join(SITE, 'lib/tower.js'));").length, 1);
  assert.equal(rawImports("const m = await import(path.join(root, 'lib', 'a.js'));").length, 1);
  assert.equal(rawImports("const m = await import(resolve(root, 'tools/f.mjs') + '?t=' + Date.now());").length, 1);
  assert.equal(rawImports("const m = await import(pathToFileURL(join(SITE, 'lib/tower.js')).href);").length, 0);
  assert.equal(rawImports("const m = await import('./local.mjs');").length, 0);
  assert.equal(rawImports("const m = await import('node:fs');").length, 0);
});

test('no script imports a filesystem path without a file:// URL', () => {
  const found = [], self = fileURLToPath(import.meta.url);
  for (const p of scripts()) {
    if (resolve(p) === resolve(self)) continue; // this file quotes the broken shape on purpose
    const rel = p.slice(ROOT.length + 1).split('\\').join('/');
    for (const bad of rawImports(readFileSync(p, 'utf8'))) found.push(rel + ':' + bad.line + ' — ' + bad.text);
  }
  assert.deepEqual(found, [], 'import a file through pathToFileURL(...).href instead:\n' + found.join('\n'));
});

// tools/parse-cache.mjs (the parse check of tools/guard-source.mjs): a file whose content parsed before is not parsed again, a broken file is always caught and never remembered,
// the check runs side by side, and MERGE_GATE_FULL=1 ignores the memory.
// Run: node --test tools/parse-cache.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkFiles, loadKnown, saveKnown, parseWithNode, sha1 } from './parse-cache.mjs';

test('a good file parses once and is remembered; a bad one is caught every time and never remembered', async () => {
  const d = mkdtempSync(join(tmpdir(), 'pc-')), cache = join(d, 'cache');
  try {
    const good = join(d, 'good.mjs'), bad = join(d, 'bad.mjs');
    writeFileSync(good, 'export const a = 1;\nawait Promise.resolve(a);\n'); writeFileSync(bad, 'export const = ;\n');
    const one = await checkFiles([good, bad], { dir: cache, concurrency: 2 });
    assert.equal(one.parsed, 2); assert.equal(one.skipped, 0);
    assert.equal(one.results[0].error, null); assert.ok(one.results[1].error && one.results[1].error.msg, 'the bad file says why: ' + JSON.stringify(one.results[1]));
    assert.equal(loadKnown(cache).has(sha1('export const a = 1;\nawait Promise.resolve(a);\n')), true); assert.equal(loadKnown(cache).has(sha1('export const = ;\n')), false);
    const two = await checkFiles([good, bad], { dir: cache });
    assert.equal(two.parsed, 1, 'only the bad one is parsed again'); assert.equal(two.skipped, 1); assert.ok(two.results[1].error);
    const full = await checkFiles([good], { dir: cache, full: true });
    assert.equal(full.parsed, 1, 'full ignores the memory'); assert.equal(full.skipped, 0);
    writeFileSync(good, 'export const a = 2;\n'); const changed = await checkFiles([good], { dir: cache }); assert.equal(changed.parsed, 1, 'new content is a new question');
    writeFileSync(good, 'export const a = ;\n'); const broke = await checkFiles([good], { dir: cache }); assert.ok(broke.results[0].error, 'a file that used to pass and no longer parses fails');
    assert.ok(readdirSync(cache).some((n) => /^parsed-ok-node\d+\.json$/.test(n)));
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('files are parsed side by side up to the limit, results come back in file order, an unreadable file is an error', async () => {
  let live = 0, peak = 0;
  const parse = async (src) => { live++; peak = Math.max(peak, live); await new Promise((r) => setTimeout(r, 10)); live--; return src.includes('BAD') ? { line: 1, msg: 'SyntaxError' } : null; };
  const files = ['a', 'b', 'c', 'd', 'e', 'f'], text = { a: '1', b: 'BAD', c: '3', d: '4', e: '5', f: '6' };
  const out = await checkFiles(files, { read: (f) => { if (f === 'e') throw new Error('gone'); return text[f]; }, parse, concurrency: () => 3 });
  assert.equal(peak, 3); assert.deepEqual(out.results.map((r) => r.file), files);
  assert.deepEqual(out.results.map((r) => !!r.error), [false, true, false, false, true, false]); assert.match(out.results[4].error.msg, /unreadable: gone/);
  assert.equal((await checkFiles([], {})).results.length, 0);
});

test('saveKnown and loadKnown round trip per node major; an unreadable memory is an empty one', () => {
  const d = mkdtempSync(join(tmpdir(), 'pc2-'));
  try {
    assert.equal(loadKnown(d).size, 0); assert.equal(saveKnown(d, new Set(['x', 'y']), '24.1.0'), true);
    assert.equal(loadKnown(d, '24.9.9').size, 2); assert.equal(loadKnown(d, '22.0.0').size, 0, 'another node major re-checks');
    writeFileSync(join(d, 'parsed-ok-node24.json'), '{not json'); assert.equal(loadKnown(d, '24.1.0').size, 0);
    assert.equal(loadKnown('').size, 0); assert.equal(saveKnown('', new Set()), false);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('parseWithNode reads module syntax exactly as guard-source did', async () => {
  assert.equal(await parseWithNode('import { a } from "./x.mjs";\nexport default a;\n'), null);
  const e = await parseWithNode('const x = ;\n'); assert.ok(e && e.msg);
});

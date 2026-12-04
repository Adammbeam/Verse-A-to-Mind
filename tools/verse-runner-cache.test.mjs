// The runner keeps one working clone between passes (a fresh 2.5 GB clone took 7 to 35 minutes and outlived the merge lease): fetch + reset + clean per pass,
// a fresh clone when the kept one is missing, corrupt or not the store's main.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { workingClone, cacheDirFromEnv } from './verse-runner.mjs';

const g = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8' }).trim();
function setup() {
  const root = mkdtempSync(join(tmpdir(), 'vr-cache-')), src = join(root, 'src');
  execFileSync('git', ['init', '-q', '-b', 'main', src]); g(src, 'config', 'user.email', 't@t'); g(src, 'config', 'user.name', 't');
  const commit = (txt) => { writeFileSync(join(src, 'a.txt'), txt); g(src, 'add', '.'); g(src, 'commit', '-qm', txt); return g(src, 'rev-parse', 'HEAD'); };
  let clones = 0;
  const clone = async (_key, dir) => { clones++; execFileSync('git', ['clone', '-q', src, dir]); };
  return { root, src, commit, clone, clones: () => clones, cache: join(root, 'cache', 'r') };
}

test('a kept clone is fetched and reset to the store\'s main instead of cloned again, and its leftovers are cleaned', async () => {
  const s = setup();
  try {
    const m1 = s.commit('one');
    assert.equal(await workingClone('k', { cacheDir: s.cache, tmp: join(s.root, 'tmp'), main: m1, clone: s.clone }), s.cache);
    assert.equal(s.clones(), 1);
    writeFileSync(join(s.cache, 'a.txt'), 'dirty'); writeFileSync(join(s.cache, 'junk.txt'), 'x'); g(s.cache, 'checkout', '-q', '-b', 'land');
    const m2 = s.commit('two');
    assert.equal(await workingClone('k', { cacheDir: s.cache, tmp: join(s.root, 'tmp'), main: m2, clone: s.clone }), s.cache);
    assert.equal(s.clones(), 1, 'no second clone');
    assert.equal(g(s.cache, 'rev-parse', 'HEAD'), m2);
    assert.equal(readFileSync(join(s.cache, 'a.txt'), 'utf8'), 'two');
    assert.equal(existsSync(join(s.cache, 'junk.txt')), false);
  } finally { rmSync(s.root, { recursive: true, force: true }); }
});

test('a corrupt kept clone, or one that is not the store\'s main, falls back to a fresh clone', async () => {
  const s = setup();
  try {
    const m1 = s.commit('one');
    await workingClone('k', { cacheDir: s.cache, tmp: join(s.root, 'tmp'), main: m1, clone: s.clone });
    writeFileSync(join(s.cache, '.git', 'HEAD'), 'garbage\n');
    await workingClone('k', { cacheDir: s.cache, tmp: join(s.root, 'tmp'), main: m1, clone: s.clone });
    assert.equal(s.clones(), 2, 'corrupt: cloned fresh');
    assert.equal(g(s.cache, 'rev-parse', 'HEAD'), m1);
    await workingClone('k', { cacheDir: s.cache, tmp: join(s.root, 'tmp'), main: 'f'.repeat(40), clone: s.clone });
    assert.equal(s.clones(), 3, 'wrong main: cloned fresh');
  } finally { rmSync(s.root, { recursive: true, force: true }); }
});

test('without a cache folder it is a fresh clone at tmp, and the cache folder comes from VERSE_RUNNER_CACHE', async () => {
  const s = setup();
  try {
    s.commit('one');
    assert.equal(await workingClone('k', { tmp: join(s.root, 'tmp'), clone: s.clone }), join(s.root, 'tmp'));
    assert.equal(s.clones(), 1);
    assert.equal(cacheDirFromEnv({ HOME: '/h' }), join('/h', 'verse-runner-cache'));
    assert.equal(cacheDirFromEnv({ VERSE_RUNNER_CACHE: '/x/y' }), '/x/y');
    assert.equal(cacheDirFromEnv({ VERSE_RUNNER_CACHE: '0' }), null);
    assert.equal(cacheDirFromEnv({ VERSE_RUNNER_CACHE: '' }), null);
  } finally { rmSync(s.root, { recursive: true, force: true }); }
});

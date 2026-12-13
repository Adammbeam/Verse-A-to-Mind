// node --test tools/deploy-leftovers.test.mjs: a *.orig or *.bak file under void-live-deploy/ is refused by the review gate and the merge gate,
// with the offending file named (codestore.js.orig was publicly downloadable on 2026-12-13).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { leftoverFiles, leftoverMessage } from './deploy-leftovers.mjs';

const here = dirname(fileURLToPath(import.meta.url));

test('only *.orig and *.bak under void-live-deploy/ count', () => {
  assert.deepEqual(leftoverFiles([
    'void-live-deploy/lib/codestore.js.orig', 'void-live-deploy/functions/code/[[path]].js.orig', 'void-live-deploy/store/index.html.bak',
    'void-live-deploy/lib/codestore.js', 'tools/x.mjs.orig', 'drafts/a.bak', 'void-live-deploy/original.js', 'void-live-deploy/bakery/index.html',
  ]), ['void-live-deploy/functions/code/[[path]].js.orig', 'void-live-deploy/lib/codestore.js.orig', 'void-live-deploy/store/index.html.bak']);
  assert.match(leftoverMessage(['void-live-deploy/lib/codestore.js.orig']), /void-live-deploy\/lib\/codestore\.js\.orig/);
});

function repo(extra) {
  const dir = mkdtempSync(join(tmpdir(), 'void-leftovers-'));
  const git = (...a) => { const r = spawnSync('git', a, { cwd: dir, encoding: 'utf8' }); if (r.status !== 0) throw new Error(r.stderr); return r.stdout.trim(); };
  git('init', '-q', '-b', 'main'); git('config', 'user.email', 't@x'); git('config', 'user.name', 't');
  mkdirSync(join(dir, 'void-live-deploy/lib'), { recursive: true });
  writeFileSync(join(dir, 'void-live-deploy/lib/codestore.js'), 'export const a = 1;\n');
  git('add', '-A'); git('commit', '-qm', 'base');
  const base = git('rev-parse', 'HEAD');
  git('checkout', '-qb', 'change');
  writeFileSync(join(dir, 'void-live-deploy/lib/codestore.js'), 'export const a = 2;\n');
  for (const f of extra) writeFileSync(join(dir, f), 'backup\n');
  git('add', '-A'); git('commit', '-qm', 'change');
  return { dir, base, git };
}
const cleanEnv = () => { const e = { ...process.env }; delete e.MERGE_GATE_STOP_AFTER_WIPE; return e; };

for (const f of ['void-live-deploy/lib/codestore.js.orig', 'void-live-deploy/lib/codestore.js.bak']) {
  test('review gate refuses ' + f, () => {
    const r = repo([f]);
    try {
      const out = spawnSync(process.execPath, [join(here, 'review-pr.mjs'), '--base', r.base, '--head', 'HEAD', '--gate'], { cwd: r.dir, encoding: 'utf8', env: cleanEnv() });
      assert.equal(out.status, 1, out.stdout + out.stderr);
      assert.ok((out.stdout + out.stderr).includes(f), 'names the file: ' + out.stdout + out.stderr);
    } finally { rmSync(r.dir, { recursive: true, force: true }); }
  });
  test('merge gate refuses ' + f, () => {
    const r = repo([f]);
    try {
      const out = spawnSync(process.execPath, [join(here, 'merge-gate.mjs')], { cwd: r.dir, encoding: 'utf8', env: { ...cleanEnv(), MERGE_GATE_ROOT: r.dir, MERGE_GATE_BASE: r.base }, timeout: 120000 });
      assert.equal(out.status, 1, out.stdout + out.stderr);
      assert.ok((out.stdout + out.stderr).includes('merge-gate: leftover backup') && (out.stdout + out.stderr).includes(f), 'names the file: ' + out.stdout + out.stderr);
    } finally { rmSync(r.dir, { recursive: true, force: true }); }
  });
}

test('review gate passes a change with no backup files', () => {
  const r = repo([]);
  try {
    const out = spawnSync(process.execPath, [join(here, 'review-pr.mjs'), '--base', r.base, '--head', 'HEAD', '--gate'], { cwd: r.dir, encoding: 'utf8', env: cleanEnv() });
    assert.equal(out.status, 0, out.stdout + out.stderr);
    assert.ok(!(out.stdout + out.stderr).includes('deploy-leftover'));
  } finally { rmSync(r.dir, { recursive: true, force: true }); }
});

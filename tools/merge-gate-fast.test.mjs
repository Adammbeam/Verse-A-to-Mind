// The merge gate's speedups (owner, 2026-12-12: "can you build it to be better and faster?"), run for real on a small fixture repository whose tools are stubs:
// every phase is timed and printed slowest first, the generators run only to settle a conflict, a tree already green against the same main is not checked again,
// MERGE_GATE_FULL=1 runs everything uncached, and a red is never remembered.
// Run: node --test tools/merge-gate-fast.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const gate = resolve(dirname(fileURLToPath(import.meta.url)), 'merge-gate.mjs');
const g = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8' }).trim();
const GENERATORS = ['skills-index', 'deps', 'families', 'guide', 'what-skills', 'incident-log', 'tower-files'];

function fixture() {
  const repo = mkdtempSync(join(tmpdir(), 'mg-fast-')), cache = mkdtempSync(join(tmpdir(), 'mg-cache-')), counter = join(cache, 'counter.log');
  g(repo, 'init', '-q', '-b', 'main'); g(repo, 'config', 'user.email', 't@t'); g(repo, 'config', 'user.name', 't');
  mkdirSync(join(repo, 'tools'));
  const stub = (name, body) => writeFileSync(join(repo, 'tools', name), "import { appendFileSync, existsSync } from 'node:fs';\n" + body + '\n');
  stub('guard-source.mjs', "console.log('3 scripts parse, 1 ledgers whole');");
  stub('checks.mjs', "appendFileSync(process.env.COUNTER, 'checks\\n'); console.log('--changed: 1 of 1 checks'); if (existsSync('FAIL')) { console.log('FAIL stub  broken'); process.exit(1); } console.log('ok   stub');");
  for (const n of GENERATORS) stub(n + '.mjs', "appendFileSync(process.env.COUNTER, 'gen " + n + "\\n');");
  writeFileSync(join(repo, 'a.txt'), 'one\n'); g(repo, 'add', '.'); g(repo, 'commit', '-qm', 'base');
  g(repo, 'checkout', '-qb', 'cr'); writeFileSync(join(repo, 'b.txt'), 'two\n'); g(repo, 'add', '.'); g(repo, 'commit', '-qm', 'change');
  const run = (extra = {}) => { const r = spawnSync(process.execPath, [gate], { cwd: repo, encoding: 'utf8', env: { ...process.env, MERGE_GATE_ROOT: repo, MERGE_GATE_BASE: 'main', VERSE_GATE_CACHE: join(cache, 'gc'), COUNTER: counter, MERGE_GATE_FULL: '', CI: '', GITHUB_ACTIONS: '', ...extra } }); return { code: r.status, out: String(r.stdout) + String(r.stderr) }; };
  const lines = () => (existsSync(counter) ? readFileSync(counter, 'utf8').split('\n').filter(Boolean) : []);
  return { repo, run, lines, done: () => { rmSync(repo, { recursive: true, force: true }); rmSync(cache, { recursive: true, force: true }); } };
}

test('a clean merge skips the generators, runs the checks once, prints where the time went, and a second run on the same tree is not checked again', () => {
  const x = fixture();
  try {
    const a = x.run();
    assert.equal(a.code, 0, a.out); assert.match(a.out, /no conflict, so the generators are skipped/);
    assert.deepEqual(x.lines(), ['checks'], 'the checks ran once, the generators not at all');
    assert.match(a.out, /merge-gate: where the time went \(slowest first; /); assert.match(a.out, /checks\.mjs --changed/); assert.match(a.out, /guard-source/);
    const b = x.run();
    assert.equal(b.code, 0, b.out); assert.match(b.out, /already green against main/);
    assert.deepEqual(x.lines(), ['checks'], 'nothing ran again');
  } finally { x.done(); }
});

test('MERGE_GATE_FULL=1 (and --full) run every generator and every check uncached, and write the result back', () => {
  const x = fixture();
  try {
    assert.equal(x.run().code, 0);
    const full = x.run({ MERGE_GATE_FULL: '1' });
    assert.equal(full.code, 0, full.out); assert.doesNotMatch(full.out, /already green/);
    assert.deepEqual(x.lines().filter((l) => l.startsWith('gen ')).sort(), GENERATORS.map((n) => 'gen ' + n).sort(), 'every generator ran');
    assert.equal(x.lines().filter((l) => l === 'checks').length, 2);
    const flag = spawnSync(process.execPath, [gate, '--full'], { cwd: x.repo, encoding: 'utf8', env: { ...process.env, MERGE_GATE_ROOT: x.repo, MERGE_GATE_BASE: 'main', VERSE_GATE_CACHE: join(dirname(x.repo), 'unused-cache-' + process.pid), COUNTER: join(x.repo, '..', 'counter-flag.log') } });
    assert.equal(flag.status, 0, flag.stdout + flag.stderr); assert.doesNotMatch(String(flag.stdout), /already green/); rmSync(join(dirname(x.repo), 'unused-cache-' + process.pid), { recursive: true, force: true }); rmSync(join(x.repo, '..', 'counter-flag.log'), { force: true });
  } finally { x.done(); }
});

test('a red tree is never remembered: it is checked again every time, and a changed tree is a new question', () => {
  const x = fixture();
  try {
    writeFileSync(join(x.repo, 'FAIL'), 'x'); g(x.repo, 'add', '.'); g(x.repo, 'commit', '-qm', 'break');
    assert.equal(x.run().code, 1); assert.equal(x.run().code, 1);
    assert.equal(x.lines().length, 2, 'checked both times');
    rmSync(join(x.repo, 'FAIL')); g(x.repo, 'add', '-A'); g(x.repo, 'commit', '-qm', 'fix');
    assert.equal(x.run().code, 0); assert.equal(x.lines().length, 3, 'a new tree is checked');
    assert.equal(x.run().code, 0); assert.equal(x.lines().length, 3, 'and now remembered');
    g(x.repo, 'checkout', '-q', 'main'); writeFileSync(join(x.repo, 'a.txt'), 'main moved\n'); g(x.repo, 'commit', '-qam', 'main moved'); g(x.repo, 'checkout', '-q', 'cr');
    assert.equal(x.run().code, 0); assert.equal(x.lines().length, 4, 'main moved: the same change is a new question');
  } finally { x.done(); }
});

test('a real conflict still runs the generators (they settle build outputs), and the source keeps its safety nets', () => {
  const src = readFileSync(gate, 'utf8');
  assert.match(src, /if \(conflicted\.length \|\| full\) T\.timeSync\('generators', generate\)/);
  assert.match(src, /guard-source/, 'guard-source still runs'); assert.match(src, /wipeRefusal|mergeWipe/, 'the wipe guard still runs');
  assert.match(src, /'--changed', '--skip-browser'/, 'the checks still run on what changed'); assert.match(src, /redOnMain\(/, 'a red still compares with main alone');
  assert.match(src, /vision-judge/, 'the runtime gate still runs for a changed page');
  assert.doesNotMatch(src, /remember\(gcache, 'green'[^\n]*code !== 0/, 'only a green is remembered');
});

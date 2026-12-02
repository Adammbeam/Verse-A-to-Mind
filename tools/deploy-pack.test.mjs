// The deploy files build on what is already there: deploy-pack runs the same regen steps as deploy-direct and writes the same
// commit.json as box-deploy; the tick's verdict is the commit on /commit.json (never the build id, which is a hash of the shell
// files and was never the commit), and a mismatch means rollback to what the site served before.
import test from 'node:test';
import assert from 'node:assert/strict';
import { REGEN, commitJson, regen } from '../tools/deploy-pack.mjs';
import { planOf, verdictOf, rollbackRefOf, liveCommit } from '../tools/deploy-tick.mjs';
import { readFileSync } from 'node:fs';

const sha = (n) => String(n).padStart(40, '0');

test('deploy-pack runs the same regen steps as deploy-direct, in its order', () => {
  const direct = readFileSync(new URL('../tools/deploy-direct.mjs', import.meta.url), 'utf8');
  for (const [tool, ...args] of REGEN) assert.ok(direct.includes("'" + tool + "'"), tool + ' is a deploy-direct step');
  assert.deepEqual(REGEN[0], ['refresh.mjs', '--keep-going']);
  assert.equal(REGEN[3][1], '--out');
});
test('commit.json is the shape box-deploy writes and /api/health reads back', () => {
  assert.deepEqual(JSON.parse(commitJson(sha(1))), { sha: sha(1), by: 'deploy-pack' });
  assert.equal(commitJson(sha(2)).endsWith('\n'), true);
});
test('regen reports each step and stops the deploy on a failure', () => {
  const seen = [];
  const r = regen('/tmp/x', (cmd, args) => { seen.push(args[0]); return { ok: true, out: '' }; }, '/bin/node');
  assert.deepEqual(r.map((s) => s.step), REGEN.map(([t]) => t));
  assert.equal(seen.includes('tools/refresh.mjs'), true);
  const bad = regen('/tmp/x', () => ({ ok: false, out: 'boom' }));
  assert.equal(bad.every((s) => !s.ok), true);
});

test('the plan deploys only when the site is behind the store', () => {
  assert.equal(planOf(sha(7), sha(7)).act, 'none');
  assert.equal(planOf(sha(7), sha(9)).act, 'deploy');
  assert.equal(planOf(null, sha(9)).act, 'deploy');
  assert.equal(planOf(sha(7), null).act, 'none');
});
test('the verdict is the commit on /commit.json, never the build id', () => {
  assert.equal(verdictOf({ sha: sha(9), health: { build: 'anything', commit: sha(9) } }, sha(9)).ok, true);
  assert.equal(verdictOf({ sha: sha(9), health: { build: 'different-than-shipped', commit: sha(9) } }, sha(9)).ok, true); // build may differ: it hashes the shell files, not the commit
  assert.equal(verdictOf({ sha: sha(8), health: { commit: sha(9) } }, sha(9)).ok, false); // commit.json wins over health when they disagree
  assert.match(verdictOf({ sha: null }, sha(9)).why, /commit\.json says nothing/);
});
test('a rollback redeploys the commit the site served before', () => {
  assert.equal(rollbackRefOf(sha(4), () => sha(3)), sha(4));
  assert.equal(rollbackRefOf(null, () => sha(3)), sha(3));
});
test('liveCommit reads the site the tick way: commit.json first, health as the second word', async () => {
  const answers = { '/commit.json?': { status: 200, json: { sha: sha(5), by: 'x' } }, '/api/health?': { status: 200, json: { ok: true, build: 'b', commit: sha(6) } } };
  const f = async (u) => { const k = Object.keys(answers).find((p) => u.includes(p)); return answers[k] && { status: answers[k].status, json: async () => answers[k].json }; };
  assert.equal((await liveCommit(f, 'https://x.example')).sha, sha(5));
  const none = async () => ({ status: 0, json: null });
  assert.equal((await liveCommit(none)).sha, null);
});

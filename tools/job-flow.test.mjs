// The owner's one work cycle (lib/job-flow.js): clear every open issue, then every open pull request, and only then create new pull
// requests. The team hand-out, Verse's priorities and the conductor all read this rule. Run: node --test tools/job-flow.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import * as F from '../void-live-deploy/lib/job-flow.js';
import * as T from '../void-live-deploy/lib/team.js';
import * as P from '../void-live-deploy/lib/team-priorities.js';
import * as API from '../void-live-deploy/functions/api/team.js';
import { plan, fallbackJob, AGENT } from './conductor-core.mjs';

const NOW = Date.UTC(2026, 10, 30, 12);
const at = new Date(NOW).toISOString();
const J = (id, target, ask = target, extra = {}) => ({ id, target, ask, state: 'queued', note: '', at, ...extra });
const feature = J('feature-new', 'feature:new', 'Build a new thing');
const issue = J('issue-301', 'issue:301', 'Issue 301: clear the open issue');
const pr = J('pr-9', 'pr:9', 'PR 9: land the open pull request');

test('flow: an issue, then a PR, then other work, then new-PR creation; creation waits while either is open', () => {
  assert.equal(F.flowOf(issue), 'issue');
  assert.equal(F.flowOf(pr), 'pr');
  assert.equal(F.flowOf(feature), 'create');
  assert.equal(F.flowOf(J('rep', 'heal:x', 'Repair helper/x until it lands')), 'other');
  assert.equal(F.flowOf(J('r', 'review:1', 'review')), 'pr');
  assert.equal(F.flowOf(J('h', 'heal:x', 'fix the red check')), 'other');
  assert.deepEqual(F.flowOrder([feature, pr, issue], (a, b) => a.id.localeCompare(b.id)).map((j) => j.id), [issue.id, pr.id, feature.id]);
  assert.equal(F.flowGate([issue, feature]).blocked, true);
  assert.equal(F.flowGate([pr, feature]).blocked, true);
  assert.equal(F.flowGate([feature]).blocked, false);
  assert.deepEqual(F.clearToStart([issue, pr, feature]), [issue, pr]);
  assert.deepEqual(F.clearToStart([feature]), [feature]);
});

test('a closed issue or PR clears its job at once, so the cycle starts again', () => {
  const stale = J('issue-300', 'issue:300'), merged = J('pr-8', 'pr:8');
  assert.deepEqual(F.githubClearJobs([stale, merged, feature, { ...issue, state: 'done' }], {
    issues: [{ number: 300, state: 'closed' }, { number: 301, state: 'open' }],
    pulls: [{ number: 8, merged_at: at }, { number: 9, state: 'open' }],
  }).map((r) => r.id), ['issue-300', 'pr-8']);
  const cleared = new Set(F.githubClearJobs([stale], { issues: [{ number: 300, state: 'closed' }] }).map((r) => r.id));
  assert.equal(F.flowGate([stale, feature].filter((j) => !cleared.has(j.id))).blocked, false);
});

test('GitHub rows become one job per open issue and PR, drafts too, never a PR in the issues list', () => {
  const jobs = F.githubWorkJobs({
    issues: [{ number: 301, title: 'Open issue', html_url: 'https://github.com/o/r/issues/301' }, { number: 9, pull_request: {}, title: 'A PR in the issue list' }],
    pulls: [{ number: 9, title: 'Open PR', html_url: 'https://github.com/o/r/pull/9' }, { number: 10, draft: true, title: 'A draft' }],
    openTargets: ['issue:301'], now: NOW,
  });
  assert.deepEqual(jobs.map((j) => j.target), ['pr:9', 'pr:10']);
  assert.match(jobs[0].ask, /pull request #9/);
  assert.match(jobs[1].ask, /Draft: A draft/, 'a draft is still an open pull request: it holds new PRs until cleared');
  assert.deepEqual(F.githubWorkJobs({ issues: [{}], pulls: [] }), []);
});

test('a team seat takes the issue before the PR, the PR before a new feature, and the feature after both clear', async () => {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), run: async () => { const r = db.prepare(sql).run(...a); return { meta: { changes: Number(r.changes) } }; }, first: async () => db.prepare(sql).get(...a) || null, all: async () => ({ results: db.prepare(sql).all(...a) }) });
  const env = { DB: { prepare: (sql) => stmt(sql) }, SALT: 's', READ_TOKEN: 'owner-key', MAKE_WORK: 'off' }; // secret-scan: ok
  db.exec('CREATE TABLE void_queue (id TEXT PRIMARY KEY, ask TEXT, target TEXT, state TEXT, note TEXT, at TEXT, updated TEXT)');
  for (const j of [feature, pr, issue]) db.prepare('INSERT INTO void_queue VALUES (?, ?, ?, ?, ?, ?, ?)').run(j.id, j.ask, j.target, j.state, j.note, j.at, j.at);
  await API.crewReady(env, NOW);
  db.prepare('INSERT INTO void_team_agents (id, name, about, key, joined, seen, auto, crew) VALUES (?, ?, ?, ?, ?, ?, 1, 0)').run('a1', 'Worker', '', 'k', NOW, NOW); // secret-scan: ok
  const seat = db.prepare('SELECT * FROM void_team_agents WHERE id = ?').get('a1');
  const take = async () => (await API.handOut(env, db.prepare('SELECT * FROM void_team_agents WHERE id = ?').get('a1'), NOW)).job;
  assert.equal(await take(), issue.id, 'the open issue goes first');
  db.prepare("UPDATE void_queue SET state = 'done' WHERE id = ?").run(issue.id);
  db.prepare('UPDATE void_team_agents SET job = NULL WHERE id = ?').run('a1');
  assert.equal(await take(), pr.id, 'then the open pull request');
  db.prepare("UPDATE void_queue SET state = 'done' WHERE id = ?").run(pr.id);
  db.prepare('UPDATE void_team_agents SET job = NULL WHERE id = ?').run('a1');
  assert.equal(await take(), feature.id, 'only then does creation work start');
  assert.ok(seat);
});

test('Verse ranks and the conductor starts in the same cycle; a blocked feature is not a bet or a fallback', () => {
  const jobs = [feature, pr, issue];
  const ranked = P.prioritize(jobs, [], {}, null, NOW);
  assert.deepEqual(ranked.order, [issue.id, pr.id], 'a blocked creation job is not even ranked while an issue or PR waits');
  assert.ok(!ranked.bets.some((b) => b.id === feature.id), 'no creation bet while an issue or PR waits');
  assert.deepEqual(P.prioritize([feature], [], {}, null, NOW).order, [feature.id], 'it comes back the moment both clear');
  const wf = { [AGENT]: { exists: true, today: 0, fails: 0, last: NOW } };
  const first = plan({ jobs, wf, handed: {}, now: NOW });
  assert.deepEqual(first.start.map((s) => s.id), [issue.id], 'one coder lane: the issue starts first');
  const later = plan({ jobs: [feature], wf, handed: {}, now: NOW });
  assert.deepEqual(later.start.map((s) => s.id), [feature.id], 'after both clear, creation starts');
  assert.equal(fallbackJob({ jobs: [{ id: 'bot:x', target: 'bot:x', ask: 'Build x', state: 'queued', note: '', at }, issue], wf, now: NOW }), null);
  assert.ok(fallbackJob({ jobs: [{ id: 'bot:x', target: 'bot:x', ask: 'Build x', state: 'queued', note: '', at }], wf, now: NOW }));
});

test('team kinds and their weights agree with the conductor, including open GitHub work', async () => {
  const C = await import('./conductor-core.mjs');
  for (const k of T.TEAM_KINDS) assert.equal(T.WEIGHT[k], C.WEIGHT[k], k);
  assert.deepEqual(T.rank([feature, pr, issue], NOW).map((j) => j.id), [feature.id, issue.id, pr.id], 'money band before the GitHub-flow tier: a band-3 feature ahead of band-5 issue and PR jobs, issue before PR inside the band');
});

test('money impact before the GitHub-flow tier in rank(): a payment job beats an open issue job, and inside the band the tier still decides', () => {
  const pay = J('pay-1', 'feature:checkout', 'the store checkout is down', { updated: '2026-01-01T00:00:00Z' });
  const iss = J('issue-9', 'issue:9', 'clear the open issue', { updated: '2026-11-29T00:00:00Z' });
  assert.deepEqual(T.rank([iss, pay], NOW).map((j) => j.id), ['pay-1', 'issue-9'], 'an old payment block beats a newer open issue');
  assert.deepEqual(T.board([iss, pay], NOW).map((j) => j.id), ['pay-1', 'issue-9'], 'and on the board');
  const payIss = J('pay-issue', 'issue:10', 'the stripe webhook is broken');
  assert.deepEqual(T.rank([pay, payIss], NOW).map((j) => j.id), ['pay-issue', 'pay-1'], 'inside money band 1 the issue tier still goes first');
});

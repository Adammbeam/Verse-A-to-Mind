// Verse's Priorities step (lib/team-priorities.js; lib/team-crew-run.js prioritizeRun; functions/api/team.js handOut and the owner's one-message
// override): impact ÷ effort × confidence, 1-3 bets within the WIP cap (3 build + 1 research), the queue handed out in that order, a pinned
// brief posted only when the bets change, and "priority: <job>" / "drop: <job>" from the owner.
// Run: node --test tools/team-priorities.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import * as P from '../void-live-deploy/lib/team-priorities.js';
import * as API from '../void-live-deploy/functions/api/team.js';
import { prioritizeRun, crewView } from '../void-live-deploy/lib/team-crew-run.js';
import * as T from '../void-live-deploy/lib/team.js';

const T0 = Date.UTC(2026, 10, 3, 15); // a Tuesday
const J = (id, target, ask, extra = {}) => ({ id, target, ask, state: 'queued', note: '', at: '2026-11-01T00:00:00Z', ...extra });
const JOBS = [
  J('want-page-x', 'heal:want-page-x', 'Get /x/ answering again'),
  J('want-exam-images', 'gap:want-exam-images', 'Raise the images exam score'),
  J('f1', 'feature:tides', 'add a tide table to /weather/'),
  J('f2', 'feature:store-bundle', 'a bundle price on the store checkout'),
  J('n1', 'novelty:radar', 'research what View Transitions could do for the stage'),
  J('old', 'heal:flaky', 'fix a flaky check', { note: 'tries 2' }),
];
const WANTS = [
  { key: 'page-x', job: 'want-page-x', lane: 'page', title: 'Get /x/ answering again', label: '/x/ answers', baseline: 0, cite: '[{"what":"probe","url":"https://a-to-mind.com/x/"}]' },
  { key: 'exam-images', job: 'want-exam-images', lane: 'exam', title: 'Raise images', label: 'images exam score', baseline: 73.9, cite: '[{"what":"exam","url":"https://a-to-mind.com/exam/latest.json"}]' },
];

test('impact ÷ effort × confidence: breakage and evidence first, a retried job falls, each score says why', () => {
  const p = P.prioritize(JOBS, WANTS, {}, null, T0);
  assert.equal(p.ranked[0].id, 'want-page-x'); assert.match(p.ranked[0].drivers[0], /breakage/); assert.equal(p.ranked[0].evidence[0].url, 'https://a-to-mind.com/x/');
  const s = (id) => p.ranked.find((r) => r.id === id);
  assert.ok(s('f2').score > s('f1').score, 'revenue beats a plain feature');
  assert.ok(s('old').confidence < 0.5 && s('old').effort === 3, 'two tries: lower confidence, more effort');
  assert.equal(s('n1').lane, 'research');
  assert.ok(p.bets.length >= 1 && p.bets.length <= 3); assert.equal(p.bets[0].id, 'want-page-x');
  assert.ok(p.bets.every((b) => b.score >= p.bets[0].score * 0.5));
});

test('no cap on build or research lanes at hand-out; weekly brief still picks at most BETS_MAX bets', () => {
  const many = Array.from({ length: 6 }, (_, i) => J('h' + i, 'heal:h' + i, 'fix ' + i));
  const p = P.prioritize([...many, J('n1', 'novelty:x', 'research the stage'), J('n2', 'novelty:y', 'research more')], [], {}, null, T0);
  assert.equal(p.bets.length, P.BETS_MAX);
  const building = Array.from({ length: 10 }, (_, i) => J('b' + i, 'heal:b' + i, 'fix ' + i));
  assert.equal(P.wipAllows(J('h9', 'heal:z', 'z'), building), true, 'build lanes are unlimited');
  assert.equal(P.wipAllows(J('n2', 'novelty:y', 'study'), [...building, J('n1', 'novelty:x', 'r')]), true, 'research lanes are unlimited');
});

test('the owner overrides with one message: first, last, reset; a week later it lapses', () => {
  assert.deepEqual(P.overrideOf('priority: f1'), { pin: 'f1' }); assert.deepEqual(P.overrideOf('drop want-page-x.'), { drop: 'want-page-x' });
  assert.deepEqual(P.overrideOf('Priority: reset'), { reset: true }); assert.equal(P.overrideOf('what is the priority here?'), null);
  let o = P.mergeOverride(null, { pin: 'f1' }, T0); o = P.mergeOverride(o, { drop: 'want-page-x' }, T0);
  const p = P.prioritize(JOBS, WANTS, {}, o, T0);
  assert.equal(p.order[0], 'f1'); assert.equal(p.order.at(-1), 'want-page-x'); assert.equal(p.bets[0].id, 'f1'); assert.equal(p.bets[0].override, 'pinned by the owner');
  assert.equal(P.prioritize(JOBS, WANTS, {}, o, T0 + P.OVERRIDE_MS + 1).order[0], 'want-page-x', 'a week later Verse ranks again');
  assert.deepEqual(P.mergeOverride(o, { reset: true }, T0).pin, []);
});

function d1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), run: async () => { const r = db.prepare(sql).run(...a); return { meta: { changes: Number(r.changes) } }; }, first: async () => db.prepare(sql).get(...a) || null, all: async () => ({ results: db.prepare(sql).all(...a) }) });
  return { prepare: (sql) => stmt(sql), raw: db };
}
const OWNER = 'test-owner-key'; // secret-scan: ok
const req = (body, key) => new Request('https://verse.test/api/team', { method: 'POST', headers: { 'content-type': 'application/json', ...(key ? { authorization: 'Bearer ' + key } : {}) }, body: JSON.stringify(body) });
const post = async (env, body, key, now = T0) => { const r = await API.onRequestPost({ env, request: req(body, key), now }); return { status: r.status, ...(await r.json()) }; };

test('the run ranks the queue, pins a brief only when the bets change, hands jobs out in that order, and the owner\'s one message reorders it', async () => {
  const DB = d1(), env = { DB, SALT: 's', READ_TOKEN: OWNER };
  DB.raw.exec('CREATE TABLE void_queue (id TEXT PRIMARY KEY, ask TEXT, target TEXT, state TEXT, note TEXT, at TEXT, updated TEXT)');
  const add = DB.raw.prepare('INSERT INTO void_queue VALUES (?, ?, ?, ?, ?, ?, ?)');
  for (const j of JOBS) add.run(j.id, j.ask, j.target, j.state, j.note, j.at, j.at);
  await API.crewReady(env, T0);
  DB.raw.exec('CREATE TABLE IF NOT EXISTS void_team_crew (k TEXT PRIMARY KEY, v TEXT NOT NULL, at INTEGER NOT NULL)');
  DB.raw.exec("CREATE TABLE IF NOT EXISTS void_team_wants (key TEXT PRIMARY KEY, lane TEXT, kind TEXT, title TEXT, label TEXT, metric TEXT, better TEXT, baseline REAL, latest REAL, cite TEXT, private INTEGER DEFAULT 0, job TEXT, thread INTEGER, state TEXT, filed INTEGER, checked INTEGER, met_at INTEGER, reopened INTEGER DEFAULT 0, nag INTEGER DEFAULT 0)");
  const w = DB.raw.prepare("INSERT INTO void_team_wants (key, lane, title, label, baseline, cite, job, state) VALUES (?, ?, ?, ?, ?, ?, ?, 'open')");
  for (const x of WANTS) w.run(x.key, x.lane, x.title, x.label, x.baseline, x.cite, x.job);
  const r1 = await prioritizeRun(env, {}, T0);
  assert.equal(r1.changed, true); assert.equal(r1.bets[0], 'want-page-x');
  const brief = DB.raw.prepare('SELECT * FROM void_team_msgs WHERE id = ?').get(r1.brief);
  assert.equal(brief.by, 'verse'); assert.match(brief.body, /Bet 1: want-page-x .*score/); assert.match(brief.body, /Evidence: probe https:\/\/a-to-mind.com\/x\//); assert.match(brief.body, /priority: <job>/);
  assert.equal((await prioritizeRun(env, {}, T0 + 15 * 60e3)).changed, false, 'nothing moved: no re-rank, no post');
  const n = DB.raw.prepare('SELECT COUNT(*) AS n FROM void_team_msgs').get().n;
  assert.equal((await prioritizeRun(env, {}, T0 + 864e5)).why, 'the daily ranking');
  assert.equal(DB.raw.prepare('SELECT COUNT(*) AS n FROM void_team_msgs').get().n, n, 'the same bets: the brief is not posted again');
  // an agent is handed the top bet first
  const inv = await post(env, { do: 'invite', name: 'Worker' }, OWNER); const j = await post(env, { do: 'join', code: T.joinCode(inv.join) });
  const got = await post(env, { do: 'next' }, j.key, T0 + 864e5 + 1000);
  assert.equal(got.job.job, 'want-page-x');
  // the owner's one message: f1 first, at once
  const o = await post(env, { do: 'post', c: 'general', body: 'priority: f1' }, OWNER, T0 + 864e5 + 2000);
  assert.equal(o.status, 201); assert.equal(o.job, undefined, 'an override is not a job');
  const back = await post(env, { do: 'done', ok: false, failed: false, note: 'back' }, j.key, T0 + 864e5 + 3000);
  assert.equal(back.next.job, 'f1', 'the pin goes first, at once');
  const r3 = await prioritizeRun(env, {}, T0 + 864e5 + 5000, { force: true });
  assert.equal(r3.bets[0], 'f1'); assert.ok(r3.brief !== r1.brief, 'the bets changed: a new pinned brief');
  const v = await crewView(env, T0 + 864e5 + 6000);
  assert.equal(v.priorities.bets[0].id, 'f1'); assert.equal(v.priorities.brief, r3.brief); assert.deepEqual(v.priorities.override.pin, ['f1']);
});

test('a bet has a title a person reads whole: a flaky check by the head of its test name, anything else by its first clause, at a word', () => {
  const flake = P.titleOf({ ask: 'make "paste any size and read aloud: a 3,000-line pasted log reaches the server under 20 kB with its first line and its last" robust: fix the test or the code' });
  assert.equal(flake, 'Steady a flaky check: paste any size and read aloud');
  const long = P.titleOf({ ask: 'make "' + 'word '.repeat(40) + '" robust: fix it' }); assert.ok(long.length <= 102 && long.endsWith('…') && !/\s…$/.test(long), long);
  assert.equal(P.titleOf({ ask: 'Fix the podcasts exam: crime junkie plays nothing. The card waits on two asks.' }), 'Fix the podcasts exam');
  assert.equal(P.titleOf({ ask: '', id: 'team-12' }), 'team-12');
  // A check name that holds its own quotes still reads as a whole title, not a cut-off ask.
  assert.equal(P.titleOf({ ask: 'make "pdf card "Summary" page: it renders" robust: fix the test or the code' }), 'Steady a flaky check: pdf card "Summary" page');
  assert.equal(P.titleOf({ ask: 'make ""growth" board shows rows" robust: fix it' }), 'Steady a flaky check: "growth" board shows rows');
  const r = P.scoreOf({ id: 'f1', ask: 'make "sky / still" robust: fix the test or the code, never skip', target: 'flake:sky', state: 'queued' }, null, {}); assert.equal(r.title, 'Steady a flaky check: sky / still');
});

// Attention (2026-11-20): at most two repair bets, a repair given up after three failures, a want stuck at 0 scored down then set aside
import { prioritize as prio2, REPAIR_BETS_MAX, GIVE_UP, repairOf, repairFails } from '../void-live-deploy/lib/team-priorities.js';
const rep = (id, b, note = '') => ({ id, ask: 'Repair helper/' + b + ' until it lands: skills check failed', target: 'heal:helper-' + b, state: 'queued', note });
test('attention: no more than two repairs are bets, other work gets the third', () => {
  const jobs = [rep('r1', 'a'), rep('r2', 'b'), rep('r3', 'c'), rep('r4', 'd'), { id: 'g1', ask: 'Fix the definitions answer', target: 'gap:definitions', state: 'queued' }];
  const p = prio2(jobs, [], {}, null, 1e12);
  assert.equal(p.bets.filter((b) => b.repair).length, REPAIR_BETS_MAX);
  assert.ok(p.bets.some((b) => b.id === 'g1'), 'the non-repair job is a bet');
  assert.ok(p.order.indexOf('g1') < p.order.indexOf('r3'), 'the third repair waits behind other work');
});
test('attention: no more than two flaky checks are bets, other work gets the third', () => {
  const flk = (id, name) => ({ id, ask: 'make "' + name + '" robust: fix the test or the code', target: 'flake:' + id, state: 'queued' });
const jobs = [flk('k1', 'a'), flk('k2', 'b'), flk('k3', 'c'), flk('k4', 'd'), { id: 'g1', ask: 'Build a feature', target: 'feature:x', state: 'queued' }];
const p = prio2(jobs, [], {}, null, 1e12);
assert.equal(p.bets.filter((b) => b.kind === 'flake').length, P.FLAKE_BETS_MAX);
assert.ok(p.bets.some((b) => b.id === 'g1'), 'non-flake work gets a bet');
assert.ok(p.order.indexOf('g1') < p.order.indexOf('k3'), 'the third flake waits behind other work');
});
test('attention: a repair that failed three times is given up', () => {
  assert.equal(repairOf(rep('x', 'q')), 'helper/q');
  assert.equal(repairFails(rep('x', 'q', 'tries 3'), [], []), 3);
  const done = [rep('d1', 'q'), rep('d2', 'q'), rep('d3', 'q')].map((d) => ({ ...d, state: 'done' }));
  const p = prio2([rep('x', 'q'), rep('y', 'z')], [], { done }, null, 1e12);
  assert.ok(GIVE_UP <= 3);
  assert.ok(!p.bets.some((b) => b.id === 'x'));
  assert.deepEqual(p.gaveUp.map((g) => g.id), ['x']);
  assert.match(p.gaveUp[0].why, /gave up after 3 failed repairs/);
});
test('attention: a want stuck at 0 is halved at a week and set aside at two', () => {
  const now = 2e12, day = 864e5;
  const w = (key, job, ageDays) => ({ key, job, lane: 'idea', title: 'Build ' + key, label: 'the build is live', baseline: 0, latest: 0, filed: now - ageDays * day, cite: '[]' });
  const jobs = [{ id: 'j1', ask: 'Build a', target: 'feature:a', state: 'queued' }, { id: 'j2', ask: 'Build b', target: 'feature:b', state: 'queued' }, { id: 'j3', ask: 'Build c', target: 'feature:c', state: 'queued' }];
  const p = prio2(jobs, [w('a', 'j1', 1), w('b', 'j2', 8), w('c', 'j3', 15)], {}, null, now);
  const s = Object.fromEntries(p.ranked.map((r) => [r.id, r]));
  assert.equal(s.j2.score, s.j1.score / 2);
  assert.match(s.j2.drivers[0], /stuck at 0 for 8 days/);
  assert.deepEqual(p.gaveUp.map((g) => [g.id, g.want]), [['j3', 'c']]);
  assert.ok(!p.bets.some((b) => b.id === 'j3'));
});

test('daily top priority: a second look names a blind spot when bets are all breakage, and the job is high-altitude', () => {
  const p = {
    bets: [
      { id: 'r1', title: 'Repair helper/a', kind: 'heal', repair: 'helper/a', score: 4, ask: 'Repair helper/a until it lands' },
      { id: 'k1', title: 'Steady a flaky check: wheel', kind: 'flake', score: 2.5, ask: 'make "wheel" robust' },
    ],
    ranked: [
      { id: 'r1', title: 'Repair helper/a', kind: 'heal', repair: 'helper/a', score: 4, ask: 'Repair helper/a until it lands' },
      { id: 'k1', title: 'Steady a flaky check: wheel', kind: 'flake', score: 2.5, ask: 'make "wheel" robust' },
      { id: 'rev', title: 'A bundle price on the store', kind: 'feature', score: 3, ask: 'a bundle price on the store checkout', drivers: ['revenue: it touches what Verse sells'] },
    ],
  };
  const spot = P.blindSpotOf(p);
  assert.match(spot, /may be the real gap|bundle price/i);
  const now = Date.UTC(2026, 11, 2, 18, 30); // 1:30 PM ET on 2026-12-02
  assert.equal(P.dayKeyET(now), '2026-12-02');
  const job = P.dayPriorityJob(p, now);
  assert.equal(job.id, 'prio-2026-12-02');
  assert.equal(job.target, 'will:day-priority-2026-12-02');
  assert.match(job.ask, /Today's top priority:/);
  assert.match(job.ask, /Here is Verse; what should it do next/);
  assert.match(job.ask, /Post your approach first/);
  assert.match(job.note, /daily top-priority pass/);
  const empty = P.blindSpotOf({ bets: [], ranked: [] });
  assert.match(empty, /nothing is on the queue/);
});

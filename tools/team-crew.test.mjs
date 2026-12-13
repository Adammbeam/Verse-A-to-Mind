// Verse's crew on /team/ and Verse's own wants (lib/team-crew.js, lib/team-crew-run.js, functions/api/crew.js) with a FAKE D1 (node:sqlite)
// and a FAKE web. The crew takes its seats once and never over a member the owner removed; it never takes a build-queue job; each due
// member posts its own job in #work and closes it; Verse's brain files wants that cite their source and name one number, never twice;
// a want closes only when its number moves, and a job handed in with the number unmoved goes back on the queue.
// Run: node --test tools/team-crew.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import * as C from '../void-live-deploy/lib/team-crew.js';
import * as T from '../void-live-deploy/lib/team.js';
import { crewTick, crewView, foldIdeaWants, retireTowerWants, aimIdeaJobs } from '../void-live-deploy/lib/team-crew-run.js';
import * as API from '../void-live-deploy/functions/api/team.js';

function d1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), run: async () => { const r = db.prepare(sql).run(...a); return { meta: { changes: Number(r.changes) } }; }, first: async () => db.prepare(sql).get(...a) || null, all: async () => ({ results: db.prepare(sql).all(...a) }) });
  return { prepare: (sql) => stmt(sql), raw: db };
}
const T0 = Date.UTC(2026, 10, 4, 2);
const TOWER = { floors: {
  'maps': { speed: { verdict: 'worse', evidence: 'Verse (/maps/) 900 ms vs x 300 ms' }, offline: { verdict: 'equal' }, mobile: { verdict: 'better' } },
  'sports: flashscore.com': { speed: { verdict: 'equal-and-better' }, completeness: { verdict: 'equal' } },
  'calculator': { speed: { verdict: 'better', verse: 100, best: 900, at: '2026-11-03T00:00:00Z', evidence: 'Verse (/calculator/) 100 ms vs calculator.net 900 ms' } },
} };
const EXAM = { domains: { images: { score: 73.9, fails: [{ ask: 'draw a red circle' }] }, code: { score: 100, fails: [] }, words: { score: 88, fails: [] } } };
function web(over = {}) {
  const pages = {
    'https://a-to-mind.com/': '<a href="/store/">store</a><a href="/gone/">gone</a><a href="https://a-to-mind.com/team/">team</a><a href="/x.png">img</a><a href="/api/q">api</a>',
    'https://a-to-mind.com/exam/latest.json': JSON.stringify(EXAM),
    'https://a-to-mind.com/tools.json': '{"tools":[]}',
    'https://a-to-mind.com/tower.evidence.json': JSON.stringify(TOWER),
    'https://flashscore.com/robots.txt': 'User-agent: *\nSitemap: https://flashscore.com/sitemap.xml\n',
    'https://flashscore.com/sitemap.xml': '<urlset><url><loc>https://flashscore.com/football/a</loc></url><url><loc>https://flashscore.com/football/b</loc></url><url><loc>https://flashscore.com/tennis/c</loc></url></urlset>',
    'https://developer.chrome.com/static/blog/feed.xml': '<rss><channel><item><title>View transitions everywhere</title><link>https://developer.chrome.com/blog/vt</link></item></channel></rss>',
    'https://api.github.com/repos/atomeam/void-loop/pulls?state=open&per_page=30': JSON.stringify([{ number: 7, title: 'a fix', head: { sha: 'abc' } }]),
    'https://api.github.com/repos/atomeam/void-loop/pulls?state=closed&sort=updated&direction=desc&per_page=30': JSON.stringify([]),
    'https://api.github.com/repos/atomeam/void-loop/commits/abc/check-runs?per_page=100': JSON.stringify({ check_runs: [{ name: 'merge-gate', status: 'completed', conclusion: 'success' }] }),
    ...over,
  };
  const seen = [];
  const f = async (url) => {
    seen.push(url);
    if (url === 'https://a-to-mind.com/gone/') return new Response('no', { status: 404 });
    if (url in pages) return new Response(pages[url], { status: 200 });
    if (url.startsWith('https://a-to-mind.com/') && !url.endsWith('.json')) return new Response('<html>ok</html>', { status: 200 });
    return new Response('not here', { status: 404 });
  };
  f.seen = seen; f.pages = pages;
  return f;
}
function world(over) {
  const DB = d1();
  DB.raw.exec('CREATE TABLE void_queue (id TEXT PRIMARY KEY, ask TEXT, target TEXT, state TEXT, note TEXT, at TEXT, updated TEXT)');
  DB.raw.exec("CREATE TABLE void_misses (ask TEXT PRIMARY KEY, count INTEGER, first TEXT, last TEXT, fallback TEXT)");
  DB.raw.exec("CREATE TABLE void_sales (id TEXT PRIMARY KEY, resource TEXT NOT NULL, sale_id TEXT, subscription_id TEXT, product TEXT, void_id TEXT, verified INTEGER NOT NULL, effect TEXT, raw TEXT NOT NULL, at TEXT NOT NULL)");
  const m = DB.raw.prepare('INSERT INTO void_misses VALUES (?, ?, ?, ?, ?)');
  for (let i = 0; i < 6; i++) m.run('ask ' + i, 1, '2026-11-01T00:00:00Z', '2026-11-03T00:00:00Z', '');
  return { DB, SALT: 's', READ_TOKEN: 'k', CREW_FETCH: web(over) };
}
const rows = (env, sql, ...a) => env.DB.raw.prepare(sql).all(...a);

test('the wants come from evidence, cite it, name one number, and are ranked: broken pages, the exam, the Tower, then private counts', () => {
  const w = C.wantsOf({ at: '2026-11-04T02:00:00Z', exam: EXAM, tower: TOWER, probe: [{ path: '/', status: 200 }, { path: '/x/', status: 500, ms: 30 }], misses7: 9, sales30: 0 });
  assert.deepEqual(w.map((x) => x.key), ['page-x', 'exam-images', 'exam-words', 'misses-2026-w45', 'revenue-2026-11']);
  assert.equal(w.some((x) => x.lane === 'tower'), false, 'aspect counts do not file work');
  for (const x of w) { assert.ok(x.cite.length && x.cite.every((c) => /^https:\/\//.test(c.url)), x.key); assert.ok(T.TEAM_KINDS.includes(x.kind), x.key + ' is a kind the team takes'); }
  assert.equal(w[1].metric.value, 73.9); assert.match(w[1].why, /draw a red circle/);
  assert.equal(C.towerMisses(TOWER.floors.maps).length, 2, 'worse and equal are not wins; promos still read them');
  assert.ok(w.find((x) => x.key === 'misses-2026-w45').private && !/ask \d/.test(JSON.stringify(w)), 'what visitors typed never appears');
  assert.deepEqual(C.wantsOf({}), [], 'no evidence, no want: nothing is made up');
  assert.equal(C.wantsOf({ exam: { cases: [{ id: 'c1', ask: 'time in Tokyo', ok: false }] } })[0].key, 'exam-case-c1');
});

test('measure and improved read the same evidence the want was made from; a metric this read did not measure is null, not a change', () => {
  assert.equal(C.measure('exam:images', { exam: EXAM }), 73.9);
  assert.equal(C.measure('tower:maps', { tower: TOWER }), 2);
  assert.equal(C.measure('page:/x/', { probe: [{ path: '/x/', status: 200 }] }), 1);
  assert.equal(C.measure('page:/y/', { probe: [] }), null);
  assert.equal(C.measure('joblive:want-idea-a', { jobs: { 'want-idea-a': 'live' } }), 1);
  assert.ok(C.improved('up', 73.9, 80) && !C.improved('up', 73.9, 73.9) && C.improved('down', 2, 1) && !C.improved('down', 2, null));
});

test('StatusWatch and SiteOperator check every header nav link, including /dashboard/ and /agents/', () => {
  const pages = C.probePages();
  assert.ok(pages.length <= C.PROBE_CAP, 'every nav link fits in one StatusWatch probe');
  for (const href of C.NAV_PAGES) assert.ok(pages.includes(href), href);
  for (const need of ['/starboard/', '/dashboard/', '/agent/', '/agents/', '/tools/', '/contribute/']) {
    assert.ok(pages.includes(need), need);
  }
  const from = C.withHeaderLinks(new Map([['/store/', '/']]));
  assert.equal(from.get('/store/'), '/');
  for (const href of C.NAV_PAGES) assert.ok(from.has(href), href);
  assert.equal(from.get('/dashboard/'), 'header');
  const w = C.wantsOf({ probe: [{ path: '/dashboard/', status: 404 }] });
  assert.equal(w[0].key, 'page-dashboard');
});

test('the crew reads: links, sitemaps, feeds, sections, promos with a real measured win and a one-tap X link', () => {
  assert.deepEqual(C.linksIn('<a href="/a/">a</a><a href="/a/#x">a</a><a href="https://a-to-mind.com/b?x=1">b</a><a href="//evil.com/">e</a><a href="/f.pdf">f</a>'), ['/a/', '/b']);
  assert.deepEqual(C.sitemapsIn('Sitemap: https://x.com/s1.xml\nsitemap:https://x.com/s2.xml'), ['https://x.com/s1.xml', 'https://x.com/s2.xml']);
  assert.equal(C.readSitemap('<sitemapindex><sitemap><loc>https://x.com/a.xml</loc></sitemap></sitemapindex>').index, true);
  assert.deepEqual(C.sectionsOf(['https://x.com/a/1', 'https://x.com/a/2', 'https://x.com/b']), [{ section: 'a', pages: 2 }, { section: 'b', pages: 1 }]);
  assert.deepEqual(C.feedItems('<feed><entry><title>New &amp; shiny</title><link href="https://w.org/1"/></entry></feed>'), [{ title: 'New & shiny', url: 'https://w.org/1' }]);
  assert.equal(C.rivalOf('sports: flashscore.com'), 'flashscore.com'); assert.equal(C.rivalOf('maps'), '');
  assert.deepEqual(C.rotate([1, 2, 3, 4, 5], 2, 2), [5, 1]);
  const p = C.promosOf(TOWER);
  assert.equal(p.length, 1); assert.match(p[0].text, /calculator page that loads in 100 ms at phone width/); assert.doesNotMatch(p[0].text, /faster than|\dx /, 'no boast against a rival'); assert.ok(p[0].intent.startsWith('https://x.com/intent/post?text='));
  for (const b of C.CREW) assert.ok(T.NAME_RE.test(b.name) && /^[0-9a-f]{12}$/.test(b.id) && T.CODE_RE.test(b.channel) && !T.RESERVED.includes(b.channel), b.name);
});

const stocked = (env, n) => { const add = env.DB.raw.prepare("INSERT INTO void_queue VALUES (?, ?, ?, 'queued', '', '2026-11-01T00:00:00Z', '2026-11-01T00:00:00Z')"); for (let i = 0; i < n; i++) add.run('stock-' + i, 'stock job ' + i, 'heal:stock-' + i); };
test('a run seats the crew, files wants as queue jobs with #work threads, and each due member claims, works and closes its own job', async () => {
  const env = world();
  stocked(env, 12); // a full stock (lib/team-lanes.js MIN_STOCK): the base two a run
  const out = await crewTick(env, T0);
  assert.equal(out.crew.length, C.CREW.length);
  const ags = rows(env, 'SELECT * FROM void_team_agents').filter((a) => a.name !== 'HouseBuilder');
  assert.equal(ags.length, C.CREW.length); assert.ok(ags.every((a) => a.crew === 1 && a.auto === 0 && a.key.length === 64 && a.seen === T0));
  assert.deepEqual(out.filed, ['link-gone', 'exam-images'], 'two a run, most urgent first');
  const q = rows(env, "SELECT * FROM void_queue WHERE id LIKE 'want-%' ORDER BY id");
  assert.deepEqual(q.map((j) => [j.id, j.target, j.state]), [['want-exam-images', 'gap:want-exam-images', 'queued'], ['want-link-gone', 'heal:want-link-gone', 'queued']]);
  const filed = rows(env, "SELECT * FROM void_team_msgs WHERE job = 'want-exam-images'")[0];
  assert.equal(filed.by, 'verse'); assert.match(filed.body, /Source: outcome exam https:\/\/a-to-mind.com\/exam\/latest.json/); assert.match(filed.body, /closes only when that number rises/); assert.match(filed.body, /Want key: exam-images/);
  assert.equal(out.jobs.length, C.CREW.length, 'every member is due on the first run');
  for (const b of C.CREW) {
    const root = rows(env, "SELECT * FROM void_team_msgs WHERE channel = 'work' AND thread = 0 AND job = ?", 'crew-' + b.slug + '-1')[0];
    assert.ok(root, b.name + ' has its job thread'); assert.match(root.body, new RegExp('^@' + b.name + ' your next job'));
    const rep = rows(env, 'SELECT * FROM void_team_msgs WHERE thread = ? ORDER BY id', root.id);
    assert.equal(rep[0].by, b.id); assert.equal(rep[0].body, 'Claimed. Working it now.'); assert.equal(rep.at(-1).by, b.id);
  }
  const watchMsg = rows(env, "SELECT body FROM void_team_msgs WHERE by = ? AND thread > 0 ORDER BY id DESC LIMIT 1", C.CREW.find((b) => b.slug === 'status-watch').id)[0].body;
  assert.match(watchMsg, /Probed/);
  const growth = rows(env, "SELECT body FROM void_team_msgs WHERE channel = 'growth'")[0].body; assert.match(growth, /x\.com\/intent\/post/); assert.match(growth, /never post outside/);
  const sh = await API.onRequestGet({ env, request: new Request('https://verse.test/api/team'), now: T0 + 60e3 }), j = await sh.json();
  assert.equal(j.members.find((m) => m.name === 'TowerScout'), undefined);
  assert.equal(j.members.find((m) => m.name === 'ExamCoach').state, 'crew', '20 minutes after a run a crew member is still here (the clock is every 15)');
  // the second run: nobody due yet except StatusWatch at 30 minutes; nothing filed twice
  const out2 = await crewTick(env, T0 + 31 * 60e3);
  assert.deepEqual(out2.jobs.map((x) => x.bot), ['StatusWatch']);
  assert.ok(!out2.filed.some((k) => out.filed.includes(k)), 'never twice');
  assert.equal(rows(env, "SELECT COUNT(*) AS n FROM void_queue WHERE id = 'want-exam-images'")[0].n, 1);
  // the view: private wants show no number
  const v = await crewView(env, T0 + 32 * 60e3);
  assert.equal(v.crew.length, C.CREW.length); assert.ok(v.crew.every((c) => c.here && c.did));
  const pw = v.wants.find((w) => w.key.startsWith('misses-'));
  if (pw) assert.ok(pw.private && pw.baseline === null && pw.latest === null && !pw.cite.length);
  assert.equal(v.wants.find((w) => w.key === 'exam-images').baseline, 73.9);
});

test('a low stock files more a run, scaled to the shortfall, and the clock keeps the stock read for the owner\'s panel', async () => {
  const env = world();
  const out = await crewTick(env, T0);
  assert.equal(out.stock.claimable, 0); assert.equal(out.stock.target, 12);
  assert.ok(out.filed.length > 2, 'an empty board gets more than the base two: ' + out.filed.join(' '));
  assert.ok(out.filed.includes('link-gone') && out.filed.includes('exam-images'), 'most urgent still first');
  const kept = JSON.parse(rows(env, "SELECT v FROM void_team_crew WHERE k = 'stock'")[0].v);
  assert.equal(kept.low, true); assert.equal(kept.filed, out.filed.length);
});

test('a want closes only when its number moves; handed in with the number unmoved, it goes back on the queue', async () => {
  const env = world();
  await crewTick(env, T0);
  // a coder handed the exam job in, the exam did not move: a day later it goes back
  env.DB.raw.prepare("UPDATE void_queue SET state = 'live' WHERE id = 'want-exam-images'").run();
  await crewTick(env, T0 + 25 * 3600e3);
  assert.equal(rows(env, "SELECT state FROM void_queue WHERE id = 'want-exam-images'")[0].state, 'queued');
  assert.match(rows(env, "SELECT note FROM void_queue WHERE id = 'want-exam-images'")[0].note, /outcome not met yet: images exam score is 73.9 \(was 73.9\)/);
  // the exam rises: met, the job done, ExamCoach says so in the want's thread
  env.CREW_FETCH.pages['https://a-to-mind.com/exam/latest.json'] = JSON.stringify({ domains: { ...EXAM.domains, images: { score: 91, fails: [] } } });
  await crewTick(env, T0 + 26 * 3600e3);
  const w = rows(env, "SELECT * FROM void_team_wants WHERE key = 'exam-images'")[0];
  assert.equal(w.state, 'met'); assert.equal(w.latest, 91);
  assert.equal(rows(env, "SELECT state FROM void_queue WHERE id = 'want-exam-images'")[0].state, 'done');
  const said = rows(env, 'SELECT * FROM void_team_msgs WHERE thread = ? ORDER BY id DESC LIMIT 1', w.thread)[0];
  assert.equal(said.by, C.byLane('exam').id); assert.match(said.body, /Outcome met: images exam score went from 73.9 to 91/);
});

test('the owner removes a crew member and it stays removed; a crew member is never handed a build-queue job', async () => {
  const env = world();
  await crewTick(env, T0);
  env.DB.raw.prepare("UPDATE void_team_agents SET off = 1 WHERE name = 'Growth'").run();
  const out = await crewTick(env, T0 + 7 * 3600e3);
  assert.ok(!out.crew.includes('Growth')); assert.equal(rows(env, "SELECT off FROM void_team_agents WHERE name = 'Growth'")[0].off, 1);
  assert.ok(rows(env, 'SELECT job FROM void_team_agents').every((a) => a.job === null), 'no crew member holds a queue job');
  assert.equal(await API.handIdle(env, T0 + 7 * 3600e3), 0);
});

test('a crew card says when the member runs next, not a bare idle (owner, 2026-11-06: "why are all of verses own team idle ?")', async () => {
  const M = 60e3;
  assert.equal(T.crewNext(T0 + 12 * M, T0), 'next run in 12 min');
  assert.equal(T.crewNext(T0 + 179 * M, T0), 'next run in 2 h 59 min');
  assert.equal(T.crewNext(T0 + 120 * M, T0), 'next run in 2 h');
  assert.equal(T.crewNext(T0 - 5 * M, T0), 'next run due now', 'its turn came: the next knock runs it');
  assert.equal(T.crewNext(T0 - 130 * M, T0), 'next run late by 2 h 10 min (the clock missed)', 'a missed clock says so');
  assert.equal(T.crewNext(null, T0), 'runs on the next clock knock', 'before the first run');
  // the workspace and /api/crew carry each member's turn
  const env = world();
  await crewTick(env, T0);
  const ags = rows(env, 'SELECT * FROM void_team_agents');
  const turns = await API.crewTurns(env, ags);
  const growth = C.CREW.find((b) => b.slug === 'growth'), watch = C.CREW.find((b) => b.slug === 'status-watch');
  assert.equal(turns[growth.id], T0 + growth.every * M - M);
  assert.equal(turns[watch.id], T0 + watch.every * M - M);
  const view = await crewView(env, T0 + M);
  assert.equal(view.crew.find((c) => c.name === 'StatusWatch').next, T0 + watch.every * M - M);
  assert.match(T.crewNext(view.crew.find((c) => c.name === 'Growth').next, T0 + M), /^next run in 5 h 58 min$/);
});

test('a TV or radio idea is built once, by the blueprint lane: the want adopts the lane\'s tv: job, and an older want with its own job is folded into it', async () => {
  const idea = { h: 'abc123def456', topic: 'Art provenance tracker', note: 'Track who owned a painting.', show: 'Antiques Roadshow', value_cents: 900 };
  const w = C.wantsOf({ ideas: [idea] }).find((x) => x.lane === 'idea');
  assert.equal(w.target, 'tv:art-provenance-tracker'); assert.equal(C.jobOf(w).target, 'tv:art-provenance-tracker', 'filed in the blueprint lane, never as a feature: job beside it');
  assert.match(w.why, /\/photos\/details\//, 'art provenance is a mode of the photo page');
  const env = world(); await crewTick(env, T0);
  // an older want (filed before this) whose own feature: job waits beside the lane's tv: job for the same idea
  const ins = (id, target, state) => env.DB.raw.prepare('INSERT INTO void_queue (id, ask, target, state, note, at, updated) VALUES (?, ?, ?, ?, ?, ?, ?)').run(id, 'build it', target, state, '', '2026-11-04T00:00:00Z', '2026-11-04T00:00:00Z');
  ins('want-idea-old1', 'feature:want-idea-old1', 'queued'); ins('tv123', 'tv:art-provenance-tracker', 'queued');
  ins('want-idea-old2', 'feature:want-idea-old2', 'queued');
  const want = (key, title, job) => env.DB.raw.prepare("INSERT INTO void_team_wants (key, lane, kind, title, label, metric, better, baseline, latest, cite, private, job, thread, state, filed, checked) VALUES (?, 'idea', 'feature', ?, 'the build is live', ?, 'up', 0, 0, '[]', 0, ?, 0, 'open', ?, ?)").run(key, title, 'joblive:' + job, job, T0, T0);
  want('idea-old1', 'Build "Art provenance tracker" onto a-to-mind.com, linked to a paid product', 'want-idea-old1');
  want('idea-old2', 'Build "HVAC remote management" onto a-to-mind.com, linked to a paid product', 'want-idea-old2');
  assert.deepEqual((await foldIdeaWants(env, T0 + 60e3)).sort(), ['idea-old1', 'idea-old2']);
  const q = (id) => rows(env, 'SELECT target, state, note FROM void_queue WHERE id = ?', id)[0], wk = (k) => rows(env, 'SELECT job, metric FROM void_team_wants WHERE key = ?', k)[0];
  assert.equal(q('want-idea-old1').state, 'set aside'); assert.match(q('want-idea-old1').note, /one build, not two: .*tv:art-provenance-tracker \(job tv123\)/);
  assert.deepEqual({ ...wk('idea-old1') }, { job: 'tv123', metric: 'joblive:tv123' }, 'the want now closes when the lane\'s build is live');
  assert.deepEqual([q('want-idea-old2').target, q('want-idea-old2').state], ['tv:hvac-remote-management', 'queued'], 'no lane job yet: its own job moves into the lane');
  assert.deepEqual(await foldIdeaWants(env, T0 + 120e3), [], 'folded once');
  assert.deepEqual((await aimIdeaJobs(env, T0 + 180e3)).sort(), ['idea-old1', 'idea-old2']);
  assert.match(rows(env, 'SELECT ask FROM void_queue WHERE id = ?', 'tv123')[0].ask, /Improve \/photos\/details\/ as a mode/);
  assert.match(rows(env, 'SELECT ask, note FROM void_queue WHERE id = ?', 'want-idea-old2')[0].ask, /Improve \/weather\/ as a mode/);
  assert.match(rows(env, 'SELECT note FROM void_queue WHERE id = ?', 'want-idea-old2')[0].note, /wanted by Verse/);
});

test('an open tower aspect want is closed, and the queue job is set aside', async () => {
  const env = world();
  await crewTick(env, T0);
  env.DB.raw.prepare('INSERT INTO void_queue (id, ask, target, state, note, at, updated) VALUES (?, ?, ?, ?, ?, ?, ?)').run('want-tower-finance', 'win aspects', 'versus:want-tower-finance', 'queued', '', '2026-11-04T00:00:00Z', '2026-11-04T00:00:00Z');
  env.DB.raw.prepare("INSERT INTO void_team_wants (key, lane, kind, title, label, metric, better, baseline, latest, cite, private, job, thread, state, filed, checked) VALUES ('tower-finance', 'tower', 'versus', 'Win 9 more aspects on the finance floor', 'finance aspects short', 'tower:finance', 'down', 9, 9, '[]', 0, 'want-tower-finance', 4242, 'open', ?, ?)").run(T0, T0);
  assert.deepEqual(await retireTowerWants(env, T0 + 60e3), ['tower-finance']);
  assert.equal(rows(env, "SELECT state FROM void_team_wants WHERE key = 'tower-finance'")[0].state, 'set aside');
  assert.equal(rows(env, "SELECT state FROM void_queue WHERE id = 'want-tower-finance'")[0].state, 'set aside');
  assert.match(rows(env, 'SELECT body FROM void_team_msgs WHERE thread = 4242 ORDER BY id DESC')[0].body, /aspect counts no longer make work/);
});

test('the current floor\'s checklist files one want, names the kind, asks for a cheap node test, and leaves aspect counts alone', () => {
  const target = { id: 'travel: example-floor.test', since: '2026-11-09', background: [
    { id: 'travel: example-floor.test', aspect: 'journey: share the result and reopen it from the link', since: '2026-11-11', job: 'retry: script the journey' },
    { id: 'travel: example-floor.test', aspect: 'journey: do the main job and see the result', since: '2026-11-10', job: 'retry: script the journey with steps and negative controls' },
    { id: 'other: skipped.test', aspect: 'speed', since: '2026-11-01', job: 'ignore' },
  ] };
  const w = C.wantsOf({ at: '2026-11-04T02:00:00Z', exam: EXAM, tower: TOWER, target, sales30: 0 });
  const g = w.find((x) => x.lane === 'tower');
  assert.ok(g, 'a named open checklist item is work');
  assert.equal(g.key, 'floor-travel-journey-do-the-main-job');
  assert.equal(g.kind, 'versus');
  assert.match(g.title, /journey: do the main job and see the result/);
  assert.match(g.title, /travel floor/);
  assert.match(g.why, /cheap, deterministic node test/);
  assert.match(g.why, /do not start with a full browser suite/);
  assert.equal(w.filter((x) => x.lane === 'tower').length, 1, 'one floor want a run, the oldest open item');
  const pub = [g.title, g.why, g.done, g.metric.label, ...g.cite.map((c) => c.what + ' ' + c.url)].join('\n');
  assert.doesNotMatch(pub, /example-floor\.test|skipped\.test/, 'public want words name no rival host');
  assert.equal(C.measure(g.metric.id, { target }), 0);
  assert.equal(C.measure(g.metric.id, { target: { ...target, background: target.background.filter((b) => b.aspect !== 'journey: do the main job and see the result') } }), 1);
  assert.equal(C.measure(g.metric.id, {}), null, 'a read that did not load the floor measures nothing');
  assert.equal(C.floorKind('travel: example-floor.test'), 'travel');
  assert.equal(C.floorKind('password strength'), 'password strength');
  assert.equal(C.floorKind('example-floor.test'), '', 'a bare host is not a kind');
  assert.deepEqual(C.floorGapsOf({}), []);
  assert.deepEqual(C.wantsOf({ tower: TOWER }).filter((x) => x.lane === 'tower'), [], 'aspect counts still do not file work');
});

test('a checklist-gap want stays open when old aspect-count wants are retired, and a tick files it', async () => {
  const target = { id: 'travel: example-floor.test', background: [
    { id: 'travel: example-floor.test', aspect: 'journey: do the main job and see the result', since: '2026-11-10', job: 'retry: script the journey' },
  ] };
  const env = world({ 'https://a-to-mind.com/tower.target.json': JSON.stringify(target) });
  // no broken links in this world: replace the home page so SiteOperator finds nothing to file, leaving a slot for the floor gap
  env.CREW_FETCH.pages['https://a-to-mind.com/'] = '<a href="/store/">store</a><a href="/team/">team</a>';
  const out = await crewTick(env, T0);
  assert.ok(out.filed.includes('floor-travel-journey-do-the-main-job'), 'the tick files the floor gap: ' + out.filed.join(','));
  const q = rows(env, "SELECT * FROM void_queue WHERE id = 'want-floor-travel-journey-do-the-main-job'")[0];
  assert.equal(q.state, 'queued');
  assert.equal(q.target, 'versus:want-floor-travel-journey-do-the-main-job');
  assert.match(q.ask, /cheap, deterministic node test/);
  assert.doesNotMatch(q.ask, /example-floor\.test/);
  env.DB.raw.prepare('INSERT INTO void_queue (id, ask, target, state, note, at, updated) VALUES (?, ?, ?, ?, ?, ?, ?)').run('want-tower-finance', 'win aspects', 'versus:want-tower-finance', 'queued', '', '2026-11-04T00:00:00Z', '2026-11-04T00:00:00Z');
  env.DB.raw.prepare("INSERT INTO void_team_wants (key, lane, kind, title, label, metric, better, baseline, latest, cite, private, job, thread, state, filed, checked) VALUES ('tower-finance', 'tower', 'versus', 'Win 9 more aspects on the finance floor', 'finance aspects short', 'tower:finance', 'down', 9, 9, '[]', 0, 'want-tower-finance', 0, 'open', ?, ?)").run(T0, T0);
  const retired = await retireTowerWants(env, T0 + 60e3);
  assert.deepEqual(retired, ['tower-finance']);
  assert.equal(rows(env, "SELECT state FROM void_team_wants WHERE key = 'floor-travel-journey-do-the-main-job'")[0].state, 'open');
  assert.equal(rows(env, "SELECT state FROM void_queue WHERE id = 'want-floor-travel-journey-do-the-main-job'")[0].state, 'queued');
});

test('a stale open want yields a MAX_OPEN slot only for a fresh floor-gap filing', () => {
  const stale = T0 - 8 * 864e5, fresh = T0 - 1 * 864e5;
  const ideas = Array.from({ length: 12 }, (_, i) => ({ key: 'idea-' + i, lane: 'idea', filed: stale + i, metric: 'joblive:j' + i }));
  const gap = { key: 'floor-travel-journey-do-the-main-job', lane: 'tower', metric: { id: 'floorgap:travel|journey' } };
  const drop = C.yieldFor(gap, ideas, T0);
  assert.equal(drop && drop.key, 'idea-0', 'the oldest stale want yields the slot');
  assert.equal(C.yieldFor({ key: 'exam-images', lane: 'exam', metric: { id: 'exam:images' } }, ideas, T0), null, 'a non-floor want does not take a slot');
  assert.equal(C.yieldFor(gap, ideas.map((w) => ({ ...w, filed: fresh })), T0), null, 'a want still under 7 days is not set aside');
  assert.equal(C.yieldFor(gap, [{ key: 'floor-travel-share', lane: 'tower', filed: stale, metric: { id: 'floorgap:travel|share' } }], T0), null, 'another floor-gap want is not evicted');
  assert.ok(C.isFloorGap(gap) && !C.isFloorGap(ideas[0]));
});

test('a tick at MAX_OPEN sets aside a want open more than 7 days and files the floor gap', async () => {
  const target = { id: 'travel: example-floor.test', background: [
    { id: 'travel: example-floor.test', aspect: 'journey: do the main job and see the result', since: '2026-11-10', job: 'retry: script the journey' },
  ] };
  const env = world({ 'https://a-to-mind.com/tower.target.json': JSON.stringify(target) });
  env.CREW_FETCH.pages['https://a-to-mind.com/'] = '<a href="/store/">store</a><a href="/team/">team</a>';
  env.DB.raw.exec("CREATE TABLE IF NOT EXISTS void_team_wants (key TEXT PRIMARY KEY, lane TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, label TEXT NOT NULL, metric TEXT NOT NULL, better TEXT NOT NULL, baseline REAL, latest REAL, cite TEXT NOT NULL DEFAULT '[]', private INTEGER NOT NULL DEFAULT 0, job TEXT NOT NULL, thread INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL, filed INTEGER NOT NULL, checked INTEGER NOT NULL DEFAULT 0, met_at INTEGER NOT NULL DEFAULT 0, reopened INTEGER NOT NULL DEFAULT 0, nag INTEGER NOT NULL DEFAULT 0)");
  const filedAt = T0 - 8 * 864e5;
  for (let i = 0; i < C.MAX_OPEN; i++) {
    const id = 'want-idea-stale' + i;
    env.DB.raw.prepare('INSERT INTO void_queue (id, ask, target, state, note, at, updated) VALUES (?, ?, ?, ?, ?, ?, ?)').run(id, 'Build idea ' + i, 'feature:' + id, 'queued', '', new Date(filedAt).toISOString(), new Date(filedAt).toISOString());
    env.DB.raw.prepare("INSERT INTO void_team_wants (key, lane, kind, title, label, metric, better, baseline, latest, cite, private, job, thread, state, filed, checked) VALUES (?, 'idea', 'feature', ?, 'the build is live', ?, 'up', 0, 0, '[]', 0, ?, 0, 'open', ?, ?)").run('idea-stale' + i, 'Build idea ' + i, 'joblive:' + id, id, filedAt, filedAt);
  }
  const out = await crewTick(env, T0);
  assert.ok(out.filed.includes('floor-travel-journey-do-the-main-job'), 'the tick files the floor gap: ' + (out.filed || []).join(','));
  const aside = rows(env, "SELECT key, state FROM void_team_wants WHERE state = 'set aside'");
  assert.equal(aside.length, 1, 'one stale want is set aside: ' + aside.map((r) => r.key).join(','));
  assert.match(aside[0].key, /^idea-stale/);
  const q = rows(env, "SELECT * FROM void_queue WHERE id = 'want-floor-travel-journey-do-the-main-job'")[0];
  assert.equal(q.state, 'queued');
  const dropped = rows(env, "SELECT state, note FROM void_queue WHERE id = ?", 'want-' + aside[0].key)[0];
  assert.equal(dropped.state, 'set aside');
  assert.match(dropped.note, /open more than 7 days/);
  assert.equal(rows(env, "SELECT key FROM void_team_wants WHERE state = 'open'").length, C.MAX_OPEN, 'the cap itself is not raised');
});

test('one seat with nothing it can take does not stop the rest: handIdle moves on instead of giving up', async () => {
  const env = world();
  await crewTick(env, T0); // creates the team tables and the crew seats
  const at = T0 + 60e3, iso = new Date(at).toISOString();
  env.DB.raw.prepare("UPDATE void_queue SET state = 'done' WHERE state = 'queued'").run(); // one job on the queue, so the count is the seat's
  // the fresher seat gave this job back once, so its skip list keeps it from taking it again
  env.DB.raw.prepare("INSERT INTO void_team_agents (id, name, about, key, joined, seen, auto, skip) VALUES ('t-picky', 'Picky', '', 'k', ?, ?, 1, 't-job')").run(at, at + 5000);
  env.DB.raw.prepare("INSERT INTO void_team_agents (id, name, about, key, joined, seen, auto, skip) VALUES ('t-open', 'Open', '', 'k', ?, ?, 1, '')").run(at, at + 4000);
  env.DB.raw.prepare("INSERT INTO void_queue (id, ask, target, state, note, at, updated) VALUES ('t-job', 'build a thing', 'feature:thing', 'queued', '', ?, ?)").run(iso, iso);
  assert.equal(await API.handIdle(env, at + 6000), 1, 'the seat that can take it is still tried after the one that cannot');
  assert.equal(rows(env, "SELECT job FROM void_team_agents WHERE id = 't-open'")[0].job, 't-job');
  assert.equal(rows(env, "SELECT job FROM void_team_agents WHERE id = 't-picky'")[0].job, null);
});

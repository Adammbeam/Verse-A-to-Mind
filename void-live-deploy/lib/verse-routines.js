// Verse's own routines: the scheduled work that used to run on an outside assistant's clock now runs on Verse's clock.
// The verse-cron Worker (void-cron/) knocks POST /api/automations/tick every 5 minutes; the tick calls routinesTick after it answers.
// Everything here runs on Cloudflare: D1 for state and the board, Workers AI (the free model) for the two thinking routines,
// and fetches of Verse's own public pages for the watch. No GitHub call, no outside key, no human step.
// Each routine owns a slot (a half hour, two hours, a day...). A slot is claimed in one D1 statement, so two knocks never run it twice.
// What a routine finds becomes a job on the board (void_queue) and one line in the team chat (#work, or #general for a broken check).
import { FREE_MODEL } from './models.js';
import { applyShopper, SHOP_EVERY } from './mystery-shopper.js';

const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;
export const SITE = 'https://a-to-mind.com';

// at: the UTC hour a daily routine may start (7 AM and 2 PM in New York, UTC-5)
export const ROUTINES = Object.freeze([
  { id: 'watch', name: 'Live watch', every: 30 * MIN, does: 'checks the home page, tools.json, robots, sitemap, llms.txt, www, MCP and three everyday asks; a broken check becomes a fix job' },
  { id: 'lead', name: 'Lead lap', every: 2 * HOUR, does: 'finds what Verse wants and does not have yet (open frontier and wishlist items, missed asks by topic, an empty board) and files a job for each' },
  { id: 'lists', name: 'Lists caught up', every: 3 * HOUR, does: 'puts building jobs no seat holds back in the queue and counts every backlog' },
  { id: 'coordinator', name: 'Crew coordinator', every: DAY, at: 12, does: 'retires duplicate open jobs so two seats never build the same thing, and counts the seats' },
  { id: 'think', name: 'Think tank', every: 6 * HOUR, does: 'asks the free model for one compounding research line with a test, and files it' },
  { id: 'voice', name: 'Voice', every: DAY, at: 19, does: 'asks Verse what it should build next for itself, and files the answer' },
  { id: 'shopper', name: 'Mystery shopper', every: SHOP_EVERY, does: 'walks the public site as a stranger on a phone and a desktop, scores it, and files what to build next' },
]);

/** the slot a routine is in at this time, or null when a daily routine's hour has not come yet. Pure. */
export function slotOf(r, now) {
  if (r.every >= DAY) {
    const d = new Date(now);
    if (r.at != null && d.getUTCHours() < r.at) return null;
    return d.toISOString().slice(0, 10);
  }
  return String(Math.floor(now / r.every));
}

/** the routines whose slot has not run yet. state: { id: lastSlot }. Pure. */
export function dueRoutines(state, now, list = ROUTINES) {
  return list.filter((r) => { const s = slotOf(r, now); return s != null && (state || {})[r.id] !== s; });
}

// --- the live watch -------------------------------------------------------------------------------------------------------------
export const ASKS = Object.freeze([
  { id: 'ask-time', ask: 'what time is it', ok: (a) => /\d{1,2}:\d{2}/.test(a) },
  { id: 'ask-math', ask: '2+2', ok: (a) => /\b4\b/.test(a) },
  { id: 'ask-weather', ask: 'weather in Boston', ok: (a) => /°|degrees|\bF\b/i.test(a) },
]);

/** every check the watch makes, as { id, url, init, judge(res, text) -> '' or why }. Pure. */
export function watchChecks(site = SITE) {
  const page = (id, path, extra) => ({ id, url: site + path, judge: (r, t) => (r.status !== 200 ? path + ' answered ' + r.status : extra ? extra(t) : '') });
  const www = site.replace('://', '://www.');
  return [
    page('home', '/', (t) => (/id=["']input["']/.test(t) ? '' : 'the home page has no #input')),
    page('tools', '/tools.json', (t) => { try { JSON.parse(t); return ''; } catch (_) { return 'tools.json is not valid JSON'; } }),
    page('robots', '/robots.txt'),
    page('sitemap', '/sitemap.xml'),
    page('llms', '/llms.txt'),
    { id: 'www', url: www + '/', init: { redirect: 'manual' }, judge: (r) => ([301, 308].includes(r.status) && (r.headers.get('location') || '').replace(/\/$/, '') === site ? '' : 'www did not go to the apex in one hop (' + r.status + ')') },
    { id: 'mcp', url: site + '/api/mcp', init: { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' },
      judge: (r, t) => { if (r.status !== 200) return '/api/mcp answered ' + r.status; try { const j = JSON.parse(t); return j.result && Array.isArray(j.result.tools) && j.result.tools.length ? '' : '/api/mcp listed no tools'; } catch (_) { return '/api/mcp did not answer JSON'; } } },
    ...ASKS.map((a) => ({ id: a.id, url: site + '/api/answer', init: { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ask: a.ask }) },
      judge: (r, t) => { if (r.status !== 200) return 'the ask "' + a.ask + '" answered ' + r.status; let ans = ''; try { ans = String(JSON.parse(t).answer || ''); } catch (_) { return 'the ask "' + a.ask + '" did not answer JSON'; } return a.ok(ans) ? '' : 'the ask "' + a.ask + '" got a wrong or empty answer'; } })),
  ];
}

/** runs every check at once, each with its own timeout. -> [{ id, why }] for the broken ones. */
export async function runWatch(fetchFn = fetch, site = SITE) {
  const checks = watchChecks(site);
  const out = await Promise.all(checks.map(async (c) => {
    try {
      const r = await fetchFn(c.url, { ...(c.init || {}), headers: { 'user-agent': 'verse-watch', ...((c.init && c.init.headers) || {}) }, signal: AbortSignal.timeout(12000) });
      const t = r.status === 200 ? await r.text() : '';
      return { id: c.id, why: c.judge(r, t) };
    } catch (e) { return { id: c.id, why: c.id + ' did not answer (' + String((e && e.name) || 'error') + ')' }; }
  }));
  return { checked: checks.length, broken: out.filter((x) => x.why) };
}

// --- the board ------------------------------------------------------------------------------------------------------------------
const key = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 200);

/** one job on the board, unless an open job already has this target. -> true when filed */
export async function fileJob(env, { id, ask, target, note }, now) {
  const open = await env.DB.prepare("SELECT id FROM void_queue WHERE target = ? AND state IN ('queued', 'building', 'review')").bind(target).first().catch(() => null);
  if (open) return false;
  const at = new Date(now).toISOString();
  const r = await env.DB.prepare("INSERT OR IGNORE INTO void_queue (id, ask, target, state, note, at, updated) VALUES (?, ?, ?, 'queued', ?, ?, ?)").bind(id, String(ask).slice(0, 600), target, String(note || '').slice(0, 300), at, at).run();
  return !!(r && r.meta && r.meta.changes);
}

async function counts(env) {
  const { results } = await env.DB.prepare('SELECT state, COUNT(*) AS n FROM void_queue GROUP BY state').all();
  return Object.fromEntries((results || []).map((r) => [r.state, Number(r.n) || 0]));
}

/** jobs whose ask is the same as an older open job's. rows oldest first. -> [{ id, same }]. Pure. */
export function duplicates(rows) {
  const first = new Map(), out = [];
  for (const j of rows || []) {
    const k = key(j.ask);
    if (!k) continue;
    if (first.has(k)) out.push({ id: j.id, same: first.get(k) });
    else first.set(k, j.id);
  }
  return out;
}

/** a model's reply cut to one clean line for a job, or '' when there is nothing usable. Pure. */
export function oneLine(s, max = 400) {
  return String(s || '').replace(/[*#`>_]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
}

// --- the routines ---------------------------------------------------------------------------------------------------------------
async function watch(env, now, deps) {
  const w = await runWatch(deps.fetch, deps.site);
  let filed = 0;
  for (const b of w.broken) { // void-review: ok (at most the ten checks, one job each)
    if (await fileJob(env, { id: 'rt-watch-' + b.id + '-' + now.toString(36), ask: 'Fix the live site: ' + b.why + ' (Verse\'s live watch, check ' + b.id + ')', target: 'routine:watch:' + b.id, note: 'filed by Verse\'s live watch' }, now)) filed++;
  }
  if (filed) await deps.say('general', 'Live watch: ' + w.broken.map((b) => b.why).join('; ') + '. Filed ' + filed + ' fix job' + (filed > 1 ? 's' : '') + '.');
  return { checked: w.checked, broken: w.broken.map((b) => b.id), filed };
}

// the topics a missed ask is counted under. Fixed words, so a job names a topic and a count, never what a visitor typed.
export const TOPICS = Object.freeze([
  ['weather', /\b(weather|forecast|rain|snow|temperature)\b/i], ['time and dates', /\b(time|date|day|calendar|timezone|clock)\b/i],
  ['math and units', /[0-9]\s*[-+*\/x^%]\s*[0-9]|\b(convert|calculate|percent|equation|solve|units?)\b/i], ['maps and places', /\b(near me|directions|map|address|restaurant|hotel)\b/i],
  ['travel', /\b(flight|flights|train|bus|airport|trip)\b/i], ['money and prices', /\b(price|stock|crypto|bitcoin|exchange rate|loan|tax|cost)\b/i],
  ['news and sports', /\b(news|score|game tonight|match|league|election)\b/i], ['images and video', /\b(image|picture|photo|draw|video|gif)\b/i],
  ['music and films', /\b(song|lyrics|music|movie|film|show|watch)\b/i], ['code', /\b(code|function|javascript|python|sql|regex|bug)\b/i],
  ['writing', /\b(write|essay|email|letter|poem|story|summari[sz]e|translate)\b/i], ['food', /\b(recipe|cook|food|meal|calories)\b/i],
  ['health', /\b(health|symptom|doctor|medicine|sleep|exercise)\b/i], ['shopping', /\b(buy|shop|order|deal|coupon)\b/i],
  ['games', /\b(play|chess|puzzle|quiz|trivia)\b/i],
]);

/** missed asks counted by topic, biggest first; an ask outside every topic counts as "other". Pure. */
export function missTopics(rows) {
  const by = new Map();
  for (const r of rows || []) {
    const t = (TOPICS.find(([, re]) => re.test(String(r.ask || ''))) || ['other'])[0], c = Number(r.count) || 1;
    const cur = by.get(t) || { topic: t, misses: 0, asks: 0 };
    cur.misses += c; cur.asks += 1; by.set(t, cur);
  }
  return [...by.values()].sort((a, b) => b.misses - a.misses);
}

/** the open frontier items and the wishlist items not done yet, from Verse's own self.json. Pure. */
export function frontierOf(self) {
  const open = ((self && self.open) || []).filter((o) => o && o.ask && o.state !== 'shipped').map((o) => ({ kind: 'open', text: String(o.ask) }));
  const wish = ((self && self.wishlist) || []).filter((w) => w && w.item && !/^done\b/i.test(String(w.free || ''))).map((w) => ({ kind: 'wish', text: String(w.item) }));
  return [...open, ...wish];
}

async function selfJson(env, deps) {
  try {
    const r = env.ASSETS && env.ASSETS.fetch ? await env.ASSETS.fetch(deps.site + '/self.json') : await deps.fetch(deps.site + '/self.json', { signal: AbortSignal.timeout(10000) });
    return r.ok ? await r.json() : null;
  } catch (_) { return null; }
}

// what Verse wants next and does not have yet: every open frontier and wishlist item, every topic its visitors miss, an empty board.
// Each becomes one job (one open job per target, so a lap never files the same gap twice); owner and crew jobs share the same queue.
async function lead(env, now, deps) {
  const c = await counts(env), filed = { frontier: 0, topics: 0, stock: 0 };
  const file = (id, ask, target) => fileJob(env, { id: 'rt-lead-' + id + '-' + now.toString(36), ask, target, note: 'filed by Verse\'s lead lap: a gap Verse found on its own' }, now);
  for (const g of frontierOf(await selfJson(env, deps))) { // void-review: ok (the frontier and wishlist in self.json, a few dozen items)
    if (await file(g.kind + '-' + key(g.text).slice(0, 40).replace(/ /g, '-'), (g.kind === 'open' ? 'Build the open frontier item: ' : 'Build the wishlist item: ') + g.text + '. Ship it as a change request and check it live.', 'routine:lead:' + g.kind + ':' + key(g.text).slice(0, 80))) filed.frontier++;
  }
  const misses = (await env.DB.prepare('SELECT ask, count FROM void_misses ORDER BY count DESC LIMIT 2000').all().catch(() => ({ results: [] }))).results || [];
  for (const t of missTopics(misses).filter((x) => x.misses > 1)) { // void-review: ok (at most the fixed topic list)
    if (await file('topic-' + t.topic.replace(/\W+/g, '-'), 'Answer more ' + t.topic + ' asks: ' + t.misses + ' misses across ' + t.asks + ' different asks (the owner list at /api/misses names them). Add or fix the skill or route, then check it live.', 'routine:lead:topic:' + t.topic)) filed.topics++;
  }
  if ((c.queued || 0) < 10 && await file('stock', 'The board is nearly empty (' + (c.queued || 0) + ' queued). Read the frontier and file the next five jobs worth building, each with a live check.', 'routine:lead:stock')) filed.stock++;
  const unmet = await env.DB.prepare("SELECT COUNT(*) AS n FROM void_team_wants WHERE state = 'open'").first().then((r) => Number(r.n) || 0).catch(() => 0);
  const n = filed.frontier + filed.topics + filed.stock;
  await deps.say('work', 'Lead lap: ' + (c.queued || 0) + ' queued, ' + (c.building || 0) + ' building, ' + unmet + ' wants open. ' + (n ? 'Found ' + n + ' new gap' + (n > 1 ? 's' : '') + ' and filed ' + (n > 1 ? 'them' : 'it') + ' (' + filed.frontier + ' frontier, ' + filed.topics + ' missed topics' + (filed.stock ? ', 1 board stock' : '') + ').' : 'No new gaps: every one already has a job.'));
  return { counts: c, unmet, filed };
}

async function lists(env, now, deps) {
  const cutoff = new Date(now - DAY).toISOString(), at = new Date(now).toISOString();
  // a building job nobody holds, untouched for a day, goes back to the queue for the next free seat
  const r = await env.DB.prepare("UPDATE void_queue SET state = 'queued', note = substr('back in the queue: no seat held it for a day · ' || COALESCE(note, ''), 1, 300), updated = ? WHERE state = 'building' AND updated < ? AND id NOT IN (SELECT job FROM void_team_agents WHERE job IS NOT NULL)").bind(at, cutoff).run().catch(() => null);
  const requeued = (r && r.meta && r.meta.changes) || 0;
  const waiting = await env.DB.prepare("SELECT COUNT(*) AS n FROM void_team_msgs WHERE channel = 'ideas' AND thread = 0 AND (job IS NULL OR job = '')").first().then((x) => Number(x.n) || 0).catch(() => 0);
  const c = await counts(env);
  await deps.say('work', 'Lists: ' + (c.queued || 0) + ' queued, ' + (c.building || 0) + ' building, ' + waiting + ' proposals waiting for the guards. ' + (requeued ? requeued + ' stalled job' + (requeued > 1 ? 's' : '') + ' back in the queue.' : 'No stalled jobs.'));
  return { requeued, waiting, counts: c };
}

async function coordinator(env, now, deps) {
  const { results } = await env.DB.prepare("SELECT id, ask FROM void_queue WHERE state = 'queued' ORDER BY at ASC LIMIT 2000").all();
  const dups = duplicates(results).slice(0, 50), at = new Date(now).toISOString();
  for (const d of dups) await env.DB.prepare("UPDATE void_queue SET state = 'retired', note = ?, updated = ? WHERE id = ? AND state = 'queued'").bind('the same job as ' + d.same + ' (Verse\'s coordinator)', at, d.id).run(); // void-review: ok (at most 50 a day)
  const seats = await env.DB.prepare('SELECT COUNT(*) AS n FROM void_team_agents WHERE off = 0 AND seen >= ?').bind(now - DAY).first().then((x) => Number(x.n) || 0).catch(() => 0);
  await deps.say('work', 'Coordinator: ' + seats + ' seats active today. ' + (dups.length ? dups.length + ' duplicate job' + (dups.length > 1 ? 's' : '') + ' retired so no two seats build the same thing.' : 'No duplicate jobs.'));
  return { seats, retired: dups.length };
}

async function askModel(env, prompt) {
  if (!env.AI) return '';
  const r = await env.AI.run(FREE_MODEL, { messages: [{ role: 'system', content: 'You are Verse, an answer engine that builds itself. Reply with one plain sentence, no list, no names of people.' }, { role: 'user', content: prompt }], max_tokens: 160 });
  return oneLine(r && (r.response || (r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content)));
}

async function think(env, now, deps) {
  const { results } = await env.DB.prepare("SELECT title FROM void_team_wants WHERE private = 0 AND state = 'open' ORDER BY filed DESC LIMIT 6").all().catch(() => ({ results: [] }));
  const wants = (results || []).map((r) => r.title).join('; ') || 'answer more everyday asks well';
  const idea = await askModel(env, 'Open goals: ' + wants + '. Name one research line that compounds across these goals and the one test that proves it worked.');
  if (!idea) return { filed: false, why: 'the model gave nothing' };
  const filed = await fileJob(env, { id: 'rt-think-' + now.toString(36), ask: 'Research and build: ' + idea, target: 'routine:think:' + key(idea).slice(0, 80), note: 'filed by Verse\'s think tank (free model)' }, now);
  if (filed) await deps.say('work', 'Think tank filed a research job: ' + idea);
  return { filed, idea };
}

async function voice(env, now, deps) {
  let said = '';
  try {
    const r = await deps.fetch(deps.site + '/api/answer', { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'verse-voice' }, body: JSON.stringify({ ask: 'What is the one thing Verse should build next to get better for the people who use it?' }), signal: AbortSignal.timeout(20000) });
    if (r.ok) said = oneLine((await r.json()).answer);
  } catch (_) { said = ''; }
  if (!said) said = await askModel(env, 'What is the one thing you should build next to get better for the people who use you?');
  if (!said) return { filed: false, why: 'no answer' };
  const filed = await fileJob(env, { id: 'rt-voice-' + now.toString(36), ask: 'Verse asked itself what to build next and said: ' + said, target: 'routine:voice:' + new Date(now).toISOString().slice(0, 10), note: 'filed by Verse\'s voice' }, now);
  if (filed) await deps.say('work', 'Voice: asked myself what to build next. Filed it as a job.');
  return { filed, said };
}

async function shopper(env, now, deps) {
  return applyShopper(env, now, deps, fileJob);
}

const RUN = { watch, lead, lists, coordinator, think, voice, shopper };

/** claims a routine's slot; only one knock wins it. -> true when this knock runs it */
async function claim(env, r, slot, now) {
  const k = 'routine:' + r.id;
  await env.DB.prepare('INSERT OR IGNORE INTO void_team_crew (k, v, at) VALUES (?, ?, 0)').bind(k, '{}').run();
  const res = await env.DB.prepare("UPDATE void_team_crew SET v = json_set(v, '$.slot', ?, '$.started', ?), at = ? WHERE k = ? AND (json_extract(v, '$.slot') IS NULL OR json_extract(v, '$.slot') != ?)").bind(slot, now, now, k, slot).run();
  return !!(res && res.meta && res.meta.changes);
}

/** the clock's call: runs every due routine, records what each did in void_team_crew (routine:<id>). -> { id: result } */
export async function routinesTick(env, now = Date.now(), deps = {}) {
  if (!env || !env.DB) return { skipped: 'no database' };
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS void_team_crew (k TEXT PRIMARY KEY, v TEXT NOT NULL, at INTEGER NOT NULL)').run();
  // notify is the build-updates seam: pass notifyOwner once lib/build-updates.js is on main. Absent, the shopper only says a new break in #general.
  const d = { fetch: deps.fetch || fetch, site: deps.site || SITE, say: deps.say || (async () => null), notify: typeof deps.notify === 'function' ? deps.notify : null };
  const say = async (c, body) => { try { await d.say(c, body); } catch (_) { /* the chat line is a log; a failed one never fails the routine */ } };
  const { results } = await env.DB.prepare("SELECT k, v FROM void_team_crew WHERE k LIKE 'routine:%'").all();
  const state = {};
  for (const row of results || []) { try { state[row.k.slice(8)] = JSON.parse(row.v).slot; } catch (_) { /* a broken row is rewritten on the next claim */ } }
  const out = {};
  await Promise.all(dueRoutines(state, now).map(async (r) => {
    const slot = slotOf(r, now);
    if (!(await claim(env, r, slot, now))) return;
    let res;
    try { res = { ok: true, ...(await RUN[r.id](env, now, { ...d, say })) }; } catch (e) { res = { ok: false, error: String((e && e.message) || e).slice(0, 200) }; }
    out[r.id] = res;
    await env.DB.prepare('UPDATE void_team_crew SET v = ?, at = ? WHERE k = ?').bind(JSON.stringify({ slot, started: now, ended: Date.now(), ...res }).slice(0, 4000), Date.now(), 'routine:' + r.id).run().catch(() => null);
  }));
  return out;
}

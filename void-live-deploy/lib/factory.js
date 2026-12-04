// The software factory (after a Vercel CEO talk: "signals in, software changes out, with no human step"). Once a day the
// verse-cron Worker knocks POST /api/factory (functions/api/factory.js); this reads the day's signals Verse already keeps in D1,
// groups them, and files each one that recurred as a build-queue job (void_queue, the same queue the team board hands out and
// `python tools/void_queue.py claim` takes), with its evidence in the job's note. Nothing new is stored: four existing tables are read.
//   miss     void_misses   asks Verse could not answer (GET /api/misses' table); the same filters as lib/learn.js (learnable,
//                          none:<sources> skipped, agent-only quarantined) and the same target, miss:<slug>, so the two doors share one dedupe
//   misread  void_routes   asks that reached the answer engine (/api/answer, ask_void over MCP) though the router said a skill should
//                          have caught them (route 'skill'); grouped by that skill, lane: propose-fix (lib/learn.js laneOf)
//   fail     void_actions  failed execution records (failed tool calls: queue adds, builder wakes, sends) grouped by kind and error shape
//   error    void_shortfalls the model's own error and guard rows (lib/shortfall.js), grouped by place and reason
// A signal is recurring at MIN_REPEAT or more in the window. A job is never filed while one with its target is open (queued or
// building); a miss target ever queued is never queued again (lib/learn.js's rule). At most PER_DAY factory jobs a UTC day
// (env FACTORY_PER_DAY, 1 to 10). The note is mirrored into the public repo (domains/void.queue.md), so every ask and error in
// it goes through learnable() or redact() first: no key, email or pasted transcript becomes evidence.
// Pure half: collect, plan, jobOf. D1 half: gather, factoryTick. No network, no model.
import { track } from './actions.js';
import { learnable, readAndUnknown, originOf, peopleCount, slug, targetOf as missTarget, routeOf, routeNote, laneNote } from './learn.js';
import { redact } from './automation-fix.js';

export const PER_DAY = 3; // factory jobs filed per UTC day, by default
export const MIN_REPEAT = 3; // times a signal must recur in the window to become a job
export const WINDOW_H = 24; // the day's signals
export const KIND_WEIGHT = { misread: 3, fail: 2, error: 2, miss: 1 }; // a broken thing Verse already has outranks a thing it lacks, at equal counts
const SAMPLES = 3; // evidence lines kept per job
const NOTE_MAX = 300, TARGET_MAX = 40; // functions/api/queue.js keeps targets to 40 characters and notes to 300

/** an error message as a shape: ids, numbers and quoted values dropped, secrets masked, so one failure seen 40 times is one group. Pure. */
export function errorShape(msg) {
  return redact(String(msg || ''))
    .replace(/https?:\/\/\S+/g, '<url>')
    .replace(/(["'`])(?:(?!\1).){1,80}\1/g, '<v>')
    .replace(/\b[0-9a-f]{8,}\b/gi, '<id>')
    .replace(/\d+/g, '<n>')
    .replace(/\s+/g, ' ').trim().slice(0, 120) || 'no error text';
}

const cut = (s, n) => String(s || '').slice(0, n);
const tgt = (prefix, rest) => cut(prefix + ':' + slug(rest), TARGET_MAX);
// lib/learn.js learnable() plus one more wall: an ask redact() would change holds a secret-shaped string (an "sk-..." key with no digit
// gets past learnable's key pattern), and a note is public, so that ask is no evidence at all
const safeAsk = (r) => { const c = learnable(r); return c && redact(c.ask) === c.ask ? c : null; };

/** the raw rows of the four tables -> signals [{ kind, target, title, count, last, evidence, lane }]. Pure. */
export function collect({ misses = [], routes = [], actions = [], shortfalls = [] } = {}) {
  const out = [];
  // an ask the router said a skill should have caught is filed once, as that skill's misread, not again as a miss
  const misread = new Set(routes.filter((r) => r.route === 'skill').map((r) => String(r.ask || '').toLowerCase()));
  for (const r of misses) {
    const c = safeAsk(r);
    if (!c || readAndUnknown(c.fallback) || originOf(c) === 'agent') continue; // the same three filters lib/learn.js plan() keeps
    if (misread.has(c.ask.toLowerCase())) continue;
    out.push({ kind: 'miss', target: missTarget(c.ask), title: 'learn to handle "' + c.ask + '"', count: peopleCount(c), last: c.last, evidence: ['"' + c.ask + '"' + (c.fallback ? ' (fallback ' + cut(c.fallback, 40) + ')' : '')], ask: c.ask });
  }
  for (const r of routes) {
    if (r.route !== 'skill' || !/^[a-z0-9_-]{1,24}$/.test(String(r.skill || '')) || r.outcome === 'plan:skill') continue; // plan:skill was answered as the skill
    const c = safeAsk({ ask: r.ask, count: r.count, last: r.last });
    out.push({ kind: 'misread', target: tgt('misread', r.skill), title: 'make the ' + r.skill + ' skill catch the asks it misses', count: +r.count || 1, last: String(r.last || ''), evidence: c ? ['"' + c.ask + '" ×' + (+r.count || 1)] : [], lane: 'lane: propose-fix' });
  }
  for (const r of actions) {
    const shape = errorShape(r.error);
    const kind = cut(String(r.kind || 'action').replace(/[^\w.-]/g, ''), 24) || 'action';
    out.push({ kind: 'fail', target: tgt('fail', kind + '-' + shape), title: 'fix the failing ' + kind + ' action', count: +r.n || 1, last: String(r.last || ''), evidence: [kind + ': ' + shape] });
  }
  for (const r of shortfalls) {
    if (!/^(error|guard)$/.test(String(r.reason || ''))) continue; // free limit and busy are capacity, not a bug to build away
    const place = cut(String(r.place || '').replace(/[^\w-]/g, ''), 20) || 'answer';
    out.push({ kind: 'error', target: tgt('err', place + '-' + r.reason), title: 'fix the ' + place + ' model ' + r.reason + 's', count: +r.n || 1, last: String(r.last || ''), evidence: [place + ' ' + r.reason + ' ×' + (+r.n || 1)] });
  }
  // one group per target: counts add, evidence keeps the first SAMPLES distinct lines, the newest last wins
  const by = new Map();
  for (const s of out) {
    const g = by.get(s.target);
    if (!g) { by.set(s.target, { ...s, evidence: [...s.evidence] }); continue; }
    g.count += s.count;
    if (s.last > g.last) g.last = s.last;
    for (const e of s.evidence) if (g.evidence.length < SAMPLES && !g.evidence.includes(e)) g.evidence.push(e);
  }
  return [...by.values()];
}

/** groups + the queue as it stands -> what to file today. Pure.
 *  queue: [{ target, state, id, at }]; filedToday: factory jobs already filed this UTC day. */
export function plan(groups, queue = [], { perDay = PER_DAY, minRepeat = MIN_REPEAT, filedToday = 0 } = {}) {
  const open = new Set(queue.filter((q) => /^(queued|building)$/.test(q.state)).map((q) => q.target));
  const ever = new Set(queue.map((q) => q.target));
  const file = [], skipped = [];
  const ranked = [...groups].sort((a, b) => b.count * (KIND_WEIGHT[b.kind] || 1) - a.count * (KIND_WEIGHT[a.kind] || 1) || (b.last > a.last ? 1 : -1));
  for (const g of ranked) {
    if (g.count < minRepeat) { skipped.push({ target: g.target, why: 'seen ' + g.count + '×, under ' + minRepeat }); continue; }
    if (open.has(g.target)) { skipped.push({ target: g.target, why: 'already an open job' }); continue; }
    if (g.kind === 'miss' && ever.has(g.target)) { skipped.push({ target: g.target, why: 'a miss job is never queued twice' }); continue; }
    file.push(g);
  }
  const room = Math.max(0, perDay - filedToday);
  return { file: file.slice(0, room), later: file.slice(room).map((g) => g.target), skipped, room };
}

/** one group -> the void_queue row's ask, target and note (evidence attached, at most 300 characters). Pure. */
export function jobOf(g, route = null) {
  const lane = g.lane || (g.kind === 'miss' ? laneNote(route) : '');
  const note = [
    'factory: ' + g.kind + ' ×' + g.count + ' in ' + WINDOW_H + 'h, last ' + cut(g.last, 16),
    'evidence ' + g.evidence.join(' | '),
    g.kind === 'miss' ? routeNote(route) : '',
    lane,
  ].filter(Boolean).join('; ');
  return { ask: cut(g.title, 200), target: cut(g.target, TARGET_MAX), note: cut(note, NOTE_MAX) };
}

export const perDayOf = (env) => { const n = parseInt(env && env.FACTORY_PER_DAY, 10); return n >= 1 && n <= 10 ? n : PER_DAY; };
const rows = async (env, sql, ...args) => { try { return (await env.DB.prepare(sql).bind(...args).all()).results || []; } catch (_) { return []; } }; // a table not made yet is no signal

/** the day's signals from D1, each table read on its own so one missing table never hides the others. */
export async function gather(env, now = Date.now()) {
  const since = new Date(now - WINDOW_H * 3600e3).toISOString();
  const [misses, routes, actions, shortfalls] = await Promise.all([
    rows(env, 'SELECT ask, count, first, last, fallback, agent FROM void_misses WHERE last >= ? ORDER BY count DESC LIMIT 200', since)
      .then((r) => (r.length ? r : rows(env, 'SELECT ask, count, first, last, fallback FROM void_misses WHERE last >= ? ORDER BY count DESC LIMIT 200', since))), // before the agent column
    rows(env, "SELECT ask, route, skill, outcome, count, last FROM void_routes WHERE route = 'skill' AND last >= ? ORDER BY count DESC LIMIT 200", since),
    rows(env, "SELECT kind, error, COUNT(*) AS n, MAX(started) AS last FROM void_actions WHERE state = 'failed' AND started >= ? GROUP BY kind, error ORDER BY n DESC LIMIT 100", since),
    rows(env, "SELECT place, reason, SUM(n) AS n, MAX(last) AS last FROM void_shortfalls WHERE day >= ? AND reason IN ('error', 'guard') GROUP BY place, reason", since.slice(0, 10)),
  ]);
  return { misses, routes, actions, shortfalls };
}

/** The daily tick. Once per UTC day (void_kv 'factory:day'); { dry: true } reads and plans, writes nothing.
 *  Returns { day, ran, filed: [{ id, target }], later, skipped, signals }. */
export async function factoryTick(env, { now = Date.now(), dry = false, force = false } = {}) {
  const day = new Date(now).toISOString().slice(0, 10);
  if (!env || !env.DB) return { day, ran: false, why: 'no DB binding' };
  if (!dry && !force) {
    const last = await env.DB.prepare("SELECT v FROM void_kv WHERE k = 'factory:day'").first('v').catch(() => null);
    if (last === day) return { day, ran: false, why: 'already ran today' };
  }
  const groups = collect(await gather(env, now));
  const queue = await rows(env, "SELECT id, target, state, at FROM void_queue WHERE state IN ('queued', 'building') OR target LIKE 'miss:%' LIMIT 5000");
  const filedToday = +(await env.DB.prepare("SELECT COUNT(*) AS n FROM void_queue WHERE id LIKE 'fac-%' AND at >= ?").bind(day).first('n').catch(() => 0)) || 0;
  const p = plan(groups, queue, { perDay: perDayOf(env), filedToday });
  const filed = [];
  if (!dry) {
    // the day is marked before anything is filed: a second knock in the same minute finds it and stops (the cap holds either way)
    await env.DB.prepare("INSERT INTO void_kv (k, v) VALUES ('factory:day', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(day).run().catch(() => null);
    for (const g of p.file) {
      const job = jobOf(g, g.kind === 'miss' ? await routeOf(env, g.ask) : null);
      const id = 'fac-' + now.toString(36) + '-' + filed.length, at = new Date(now).toISOString();
      try {
        // the execution record (lib/actions.js), as lib/learn.js queueMiss writes it: no record, no job
        await track(env, { owner: 'void', kind: 'queue.add', ref: job.target }, async () => {
          // the open-job check again, in the insert itself: a job the team filed since the read is not doubled
          const r = await env.DB.prepare("INSERT INTO void_queue (id, ask, target, state, note, at, updated) SELECT ?, ?, ?, 'queued', ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM void_queue WHERE target = ? AND state IN ('queued', 'building'))") // void-review: ok (at most PER_DAY, 10 at the most, a day; each insert has its own execution record)
            .bind(id, job.ask, job.target, job.note, at, at, job.target).run();
          if (!r.meta.changes) return 'already open: ' + job.target;
          filed.push({ id, target: job.target });
          return 'queued ' + id + ': ' + job.ask;
        });
      } catch (_) { /* one job that could not be filed never stops the rest; its record says failed */ }
    }
  }
  return { day, ran: !dry, dry, filed, plan: dry ? p.file.map((g) => jobOf(g)) : undefined, later: p.later, skipped: p.skipped.slice(0, 20), signals: groups.length };
}

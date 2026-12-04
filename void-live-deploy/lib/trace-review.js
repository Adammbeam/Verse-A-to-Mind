// Verse's nightly trace review (Adam, 2026-12-02, from the Vercel CEO talk: "every night Verse reviews its own day and writes what could have
// gone better"). Once a night it reads the last 24 hours of its own records in D1, writes "what went wrong, what to change", keeps it,
// serves it at GET /api/review/latest and says it in the team chat's #general.
//
// What it reads (each read is its own query and a missing table is an empty list, so one absent source never stops the review):
//   void_code_deploys     deploys that failed or were rolled back           (functions/code/[[path]].js, lib/codestore.js DEPLOY_STATES)
//   void_code_checks      red checks                                        (lib/codestore.js CHECK_STATES)
//   void_queue            jobs given back to the queue or set aside          (functions/api/team.js, lib/team.js backNote: "tries N")
//   void_misses           asks Verse could not answer (counts only: an ask's text is never read into the review)
//   void_shortfalls       where the free model fell short (lib/shortfall.js)
//   void_actions          actions that failed (lib/actions.js)
//   void_automation_runs  automation runs that failed (lib/automations-run.js)
//   void_trace_hits       /api answers that were a 5xx or slower than SLOW_MS (lib/trace-hits.js, counted by lib/guard.js)
//
// The facts are counts, short shas, route names, job ids and place/reason words: nothing a request carried. The model (models('trace'),
// the free model on the site's own binding) writes the review from those facts only; a review that names a number the facts do not hold,
// or that does not parse, is dropped and the rules' review below is kept instead, so Verse's words are never made up for it (as
// functions/api/reflect.js). The model off or busy: the rules' review, marked by: 'rules'.
//
// Once per UTC day at or after REVIEW_HOUR_UTC, claimed in one statement (void_team_crew, the table lib/team-shift-report.js uses), so the
// verse-cron nightly knock and the five-minute tick (its safety net) never post twice.
import { models } from './models.js';
import { redact, INJECTION_RULE } from './automation-fix.js';
import { recordShortfall, reasonOf } from './shortfall.js';
import { hourOf, SLOW_MS, KEEP_DAYS } from './trace-hits.js';

export const REVIEW_HOUR_UTC = 4; // 23:00 in New York in winter, midnight in summer: the day is over when Verse reviews it
export const DAY_MS = 24 * 3600e3;
export const MAX_ITEMS = 4; // lines in each half of the review
export const LATEST_URL = 'https://a-to-mind.com/api/review/latest';
const KEY_REPORT = 'trace-review';
const claimKey = (day) => 'trace-review-claim:' + day;
const CREW_TABLE = 'CREATE TABLE IF NOT EXISTS void_team_crew (k TEXT PRIMARY KEY, v TEXT NOT NULL, at INTEGER NOT NULL)';

const clean = (x, max = 120) => String(x == null ? '' : x).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const word = (x, max = 40) => clean(x, max).replace(/[^\w .:/-]+/g, '').trim();
const sha7 = (s) => (/^[0-9a-f]{7,40}$/i.test(String(s || '')) ? String(s).slice(0, 7).toLowerCase() : '');
const jobId = (s) => (/^[\w:.-]{1,60}$/.test(String(s || '')) ? String(s) : '');
const branch = (ref) => word(String(ref || '').replace(/^refs\/heads\//, ''), 60);
export const utcDay = (ms) => new Date(ms).toISOString().slice(0, 10);
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const secs = (ms) => Math.round(num(ms) / 100) / 10;
const toMs = (v) => { if (typeof v === 'number') return v; const n = Number(v); if (Number.isFinite(n) && n > 1e11) return n; const p = Date.parse(v); return Number.isFinite(p) ? p : 0; };

/** The day's facts from the rows each table gave (any list may be empty). Only counts and safe identifiers survive. Pure. */
export function buildFacts({ now = Date.now(), deploys = [], checks = [], jobs = [], misses = [], shortfalls = [], actions = [], automations = [], hits = [] } = {}) {
  const since = now - DAY_MS, inWin = (t) => { const m = toMs(t); return m >= since && m <= now + 60e3; };
  const d = deploys.filter((r) => r && inWin(r.at));
  const bad = d.filter((r) => r.state === 'failed' || r.state === 'rolled back').map((r) => ({ sha: sha7(r.sha), state: r.state === 'failed' ? 'failed' : 'rolled back' })).filter((r) => r.sha);
  const c = checks.filter((r) => r && inWin(r.at));
  const red = c.filter((r) => r.state === 'red');
  const back = jobs.filter((r) => r && inWin(r.updated) && /^tries \d+/.test(String(r.note || '')) && (r.state === 'queued' || r.state === 'set aside'))
    .map((r) => ({ id: jobId(r.id), tries: num((/^tries (\d+)/.exec(r.note) || [])[1]), state: r.state })).filter((r) => r.id).sort((a, b) => b.tries - a.tries || (a.id < b.id ? -1 : 1));
  const m = misses.filter((r) => r && inWin(r.last));
  const sf = new Map();
  for (const r of shortfalls) { if (!r || !inWin(r.last)) continue; const k = word(r.place, 20) + ' / ' + word(r.reason, 20); sf.set(k, (sf.get(k) || 0) + num(r.n)); }
  const fa = new Map();
  for (const r of actions) { if (!r || r.state !== 'failed' || !inWin(r.finished || r.started)) continue; const k = word(r.kind, 30) || 'action'; fa.set(k, (fa.get(k) || 0) + 1); }
  const autoFailed = automations.filter((r) => r && inWin(r.at) && !num(r.ok)).length;
  const sinceHour = hourOf(since), errs = new Map(), slow = new Map();
  for (const r of hits) {
    if (!r || String(r.hour || '') < sinceHour || String(r.hour || '') > hourOf(now)) continue;
    const route = word(r.route, 41); if (!route) continue;
    const into = r.kind === '5xx' ? errs : r.kind === 'slow' ? slow : null; if (!into) continue;
    const was = into.get(route) || { route, n: 0, maxMs: 0 };
    into.set(route, { route, n: was.n + num(r.n), maxMs: Math.max(was.maxMs, num(r.max_ms)) });
  }
  const top = (map) => [...map.values()].sort((a, b) => b.n - a.n || (a.route < b.route ? -1 : 1)).slice(0, 8);
  const pairs = (map) => [...map.entries()].map(([k, n]) => ({ what: k, n })).sort((a, b) => b.n - a.n || (a.what < b.what ? -1 : 1)).slice(0, 8);
  return {
    window: { from: new Date(since).toISOString(), to: new Date(now).toISOString() },
    deploys: { total: d.length, live: d.filter((r) => r.state === 'live').length, failed: bad.filter((r) => r.state === 'failed').length, rolledBack: bad.filter((r) => r.state === 'rolled back').length, bad: bad.slice(0, 8) },
    checks: { total: c.length, red: red.length, redOn: [...new Set(red.map((r) => branch(r.ref) + (sha7(r.sha) ? '@' + sha7(r.sha) : '')).filter(Boolean))].slice(0, 6) },
    jobsGivenBack: { n: back.length, top: back.slice(0, 6) },
    misses: { asks: m.length, hits: m.reduce((s, r) => s + Math.max(1, num(r.count)), 0) },
    shortfalls: pairs(sf),
    failedActions: pairs(fa),
    failedAutomations: autoFailed,
    errors5xx: { total: top(errs).reduce((s, r) => s + r.n, 0), routes: top(errs) },
    slow: { overMs: SLOW_MS, total: top(slow).reduce((s, r) => s + r.n, 0), routes: top(slow) },
  };
}

/** The facts as plain lines, for the model and for the chat. Pure. */
export function factLines(f) {
  const L = [];
  L.push('Deploys: ' + f.deploys.total + ' (' + f.deploys.live + ' live, ' + f.deploys.failed + ' failed, ' + f.deploys.rolledBack + ' rolled back)' + (f.deploys.bad.length ? ': ' + f.deploys.bad.map((b) => b.sha + ' ' + b.state).join(', ') : '') + '.');
  L.push('Checks: ' + f.checks.total + ', ' + f.checks.red + ' red' + (f.checks.redOn.length ? ' (' + f.checks.redOn.join(', ') + ')' : '') + '.');
  L.push('Jobs given back: ' + f.jobsGivenBack.n + (f.jobsGivenBack.top.length ? ' (' + f.jobsGivenBack.top.map((j) => j.id + ' tries ' + j.tries).join(', ') + ')' : '') + '.');
  L.push('Missed asks: ' + f.misses.asks + ' distinct, ' + f.misses.hits + ' times.');
  L.push('Model shortfalls: ' + (f.shortfalls.length ? f.shortfalls.map((s) => s.what + ' ' + s.n).join(', ') : 'none') + '.');
  L.push('Failed actions: ' + (f.failedActions.length ? f.failedActions.map((s) => s.what + ' ' + s.n).join(', ') : 'none') + '. Failed automation runs: ' + f.failedAutomations + '.');
  L.push('API 5xx answers: ' + f.errors5xx.total + (f.errors5xx.routes.length ? ' (' + f.errors5xx.routes.map((r) => '/api/' + r.route + ' ' + r.n).join(', ') + ')' : '') + '.');
  L.push('API answers slower than ' + secs(f.slow.overMs) + ' s: ' + f.slow.total + (f.slow.routes.length ? ' (' + f.slow.routes.map((r) => '/api/' + r.route + ' ' + r.n + ', slowest ' + secs(r.maxMs) + ' s').join('; ') + ')' : '') + '.');
  return L;
}

/** The review the rules write from the facts alone: never empty, never a number the facts do not hold. Pure. */
export function rulesReview(f) {
  const wrong = [], change = [];
  if (f.deploys.failed || f.deploys.rolledBack) {
    wrong.push(f.deploys.failed + ' deploy(s) failed and ' + f.deploys.rolledBack + ' rolled back' + (f.deploys.bad.length ? ' (' + f.deploys.bad.map((b) => b.sha).join(', ') + ')' : '') + '.');
    change.push('Read the build log of each failed or rolled-back sha before the next merge, and add the check that would have stopped it.');
  }
  if (f.checks.red) {
    wrong.push(f.checks.red + ' red check(s)' + (f.checks.redOn.length ? ' on ' + f.checks.redOn.join(', ') : '') + '.');
    change.push('Fix the red check first: nothing new merges onto a red branch.');
  }
  if (f.errors5xx.total) {
    const r = f.errors5xx.routes[0];
    wrong.push(f.errors5xx.total + ' API answers were a 5xx, most on /api/' + r.route + ' (' + r.n + ').');
    change.push('Open a heal job for /api/' + r.route + ': find what threw and answer a clear 503 instead of crashing.');
  }
  if (f.slow.total) {
    const r = f.slow.routes[0];
    wrong.push(f.slow.total + ' API answers took over ' + secs(f.slow.overMs) + ' s, most on /api/' + r.route + ' (slowest ' + secs(r.maxMs) + ' s).');
    change.push('Bound the slowest call behind /api/' + r.route + ' with a time limit and a fallback.');
  }
  if (f.jobsGivenBack.n) {
    wrong.push(f.jobsGivenBack.n + ' job(s) were given back to the queue' + (f.jobsGivenBack.top.length ? ' (' + f.jobsGivenBack.top.slice(0, 3).map((j) => j.id).join(', ') + ')' : '') + '.');
    change.push('Split the job given back most often into smaller jobs, or write what blocked it into the job note.');
  }
  if (f.misses.asks) {
    wrong.push(f.misses.asks + ' ask(s) went unanswered, ' + f.misses.hits + ' time(s) in all.');
    change.push('Turn the most-asked misses on /api/misses into build jobs.');
  }
  const sfN = f.shortfalls.reduce((s, x) => s + x.n, 0);
  if (sfN) {
    wrong.push('The free model fell short ' + sfN + ' time(s), most at ' + f.shortfalls[0].what + '.');
    change.push('Hedge or cache the path where the model fell short most.');
  }
  const faN = f.failedActions.reduce((s, x) => s + x.n, 0) + f.failedAutomations;
  if (faN) {
    wrong.push(faN + ' action(s) or automation run(s) failed.');
    change.push('Read the failed runs\' errors and fix or pause the rule that keeps failing.');
  }
  if (!wrong.length) { wrong.push('Nothing in the records failed in the last 24 hours.'); change.push('Keep the bar: pick the next open build job.'); }
  return { wrong: wrong.slice(0, MAX_ITEMS), change: change.slice(0, MAX_ITEMS) };
}

export const SYSTEM = 'You are Verse, an autonomous website (a-to-mind.com), reviewing your own last 24 hours like an engineer at a blameless post-mortem. '
  + 'You are given the facts from your own records. Write what went wrong and what to change tomorrow. Use only the facts given: never invent an '
  + 'incident, a number, a route or a sha. Each line is one short plain sentence. Answer with JSON only: {"wrong": ["..."], "change": ["..."]}, '
  + 'at most ' + MAX_ITEMS + ' lines each. If nothing failed, say so in one line and give one thing to improve. ' + INJECTION_RULE;

/** The model's answer checked: parsed, cut to size, redacted, and dropped if it names a number the facts do not hold. -> review or null. Pure. */
export function checkModel(text, f) {
  const s = String(text || ''), at = s.indexOf('{'), end = s.lastIndexOf('}');
  if (at < 0 || end <= at) return null;
  let j; try { j = JSON.parse(s.slice(at, end + 1)); } catch (_) { return null; }
  const list = (v) => (Array.isArray(v) ? v : []).map((x) => clean(redact(String(x || '')), 220)).filter((x) => x.length >= 4).slice(0, MAX_ITEMS);
  const out = { wrong: list(j && j.wrong), change: list(j && j.change) };
  if (!out.wrong.length || !out.change.length) return null;
  // every number in the review must be one the facts hold (the facts' own lines, so "3 red checks" passes and "7 red checks" does not)
  const known = new Set((factLines(f).join(' ').match(/\d+(?:\.\d+)?/g) || []).concat(['1', '24']));
  for (const line of [...out.wrong, ...out.change]) {
    for (const n of line.match(/\d+(?:\.\d+)?/g) || []) if (!known.has(n)) return null;
  }
  return out;
}

const pick = (r) => { const v = r && (r.response || (r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content) || (r.result && r.result.response)); return v && typeof v === 'object' ? JSON.stringify(v) : String(v || ''); };
const modelsOn = (env) => !!(env && env.AI && typeof env.AI.run === 'function') && String(env.VOID_ANSWER_MODELS || '').trim().toLowerCase() !== 'off';

/** The review written: the model's when it answers well, else the rules'. -> { wrong, change, by: 'model' | 'rules', note? } */
export async function writeReview(env, f) {
  if (!modelsOn(env)) return { ...rulesReview(f), by: 'rules', note: 'the model is off' };
  try {
    const r = await env.AI.run(models('trace'), {
      messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: 'The facts of the last 24 hours:\n' + factLines(f).join('\n') }],
      max_tokens: 500, temperature: 0.3, chat_template_kwargs: { enable_thinking: false },
    });
    const ok = checkModel(pick(r), f);
    if (ok) return { ...ok, by: 'model' };
    await recordShortfall(env, 'trace', 'check');
    return { ...rulesReview(f), by: 'rules', note: 'the model\'s review did not hold to the facts' };
  } catch (e) {
    await recordShortfall(env, 'trace', reasonOf(e));
    return { ...rulesReview(f), by: 'rules', note: 'the model is busy' };
  }
}

/** The chat message for #general. Pure. */
export function chatBody(rec) {
  return ['Nightly trace review (' + rec.day + ' UTC, the 24 hours to ' + rec.window.to.slice(11, 16) + ' UTC)',
    'What went wrong:', ...rec.wrong.map((x) => '- ' + x),
    'What to change:', ...rec.change.map((x) => '- ' + x),
    (rec.by === 'rules' ? '(written by the rules: ' + (rec.note || 'no model') + ') ' : '') + LATEST_URL].join('\n').slice(0, 3900);
}

/** What GET /api/review/latest shows: the stored record, whitelisted field by field. Pure. */
export function publicView(rec) {
  if (!rec || typeof rec !== 'object' || !rec.day) return null;
  const f = rec.facts || {};
  return {
    ok: true, day: rec.day, at: rec.at ? new Date(rec.at).toISOString() : null, window: rec.window, by: rec.by === 'model' ? 'model' : 'rules',
    wrong: rec.wrong || [], change: rec.change || [], posted: !!rec.posted,
    facts: {
      deploys: f.deploys, checks: f.checks, jobsGivenBack: f.jobsGivenBack, misses: f.misses, shortfalls: f.shortfalls,
      failedActions: f.failedActions, failedAutomations: f.failedAutomations, errors5xx: f.errors5xx, slow: f.slow,
    },
  };
}

async function all(env, sql, ...args) {
  try { const st = env.DB.prepare(sql); const r = args.length ? await st.bind(...args).all() : await st.all(); return (r && r.results) || []; } catch (_) { return []; }
}

/** The last 24 hours' rows from every source, each one optional. */
export async function readDay(env, now = Date.now()) {
  const since = now - DAY_MS, iso = new Date(since).toISOString();
  const [deploys, checks, jobs, misses, shortfalls, actions, automations, hits] = await Promise.all([
    all(env, 'SELECT at, sha, state FROM void_code_deploys WHERE at >= ? ORDER BY at DESC LIMIT 200', since),
    all(env, 'SELECT at, ref, sha, state FROM void_code_checks WHERE at >= ? ORDER BY at DESC LIMIT 400', since),
    all(env, "SELECT id, state, note, updated FROM void_queue WHERE updated >= ? AND note LIKE 'tries %' LIMIT 400", iso),
    all(env, 'SELECT count, last FROM void_misses WHERE last >= ? LIMIT 2000', iso),
    all(env, 'SELECT place, reason, n, last FROM void_shortfalls WHERE day >= ?', utcDay(since)),
    all(env, "SELECT kind, state, started, finished FROM void_actions WHERE state = 'failed' AND COALESCE(finished, started) >= ? LIMIT 400", iso),
    all(env, 'SELECT at, ok FROM void_automation_runs WHERE at >= ? AND ok = 0 LIMIT 400', iso),
    all(env, 'SELECT hour, route, kind, n, max_ms FROM void_trace_hits WHERE hour >= ?', hourOf(since)),
  ]);
  return { now, deploys, checks, jobs, misses, shortfalls, actions, automations, hits };
}

async function getState(env, k) {
  try { const r = await env.DB.prepare('SELECT v FROM void_team_crew WHERE k = ?').bind(k).first(); return r ? JSON.parse(r.v) : null; } catch (_) { return null; }
}
async function setState(env, k, v, now) {
  await env.DB.prepare('INSERT INTO void_team_crew (k, v, at) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, at = excluded.at').bind(k, JSON.stringify(v), now).run();
}

/** The stored review, or null. */
export async function latestReview(env) {
  if (!env || !env.DB) return null;
  return getState(env, KEY_REPORT);
}

/** The nightly review: once per UTC day at or after REVIEW_HOUR_UTC (force skips the hour, never the once-a-day claim).
 *  postFn({ c, body, now }) says it in the team chat. -> { done, day, why?, review? } */
export async function reviewTick(env, now = Date.now(), { postFn, force = false } = {}) {
  const day = utcDay(now);
  if (!env || !env.DB) return { done: false, day, why: 'no database' };
  if (!force && new Date(now).getUTCHours() < REVIEW_HOUR_UTC) return { done: false, day, why: 'not yet: the review runs at ' + REVIEW_HOUR_UTC + ':00 UTC' };
  await env.DB.prepare(CREW_TABLE).run();
  const claim = await env.DB.prepare('INSERT INTO void_team_crew (k, v, at) VALUES (?, ?, ?) ON CONFLICT(k) DO NOTHING').bind(claimKey(day), '"claimed"', now).run();
  if (!claim || !claim.meta || Number(claim.meta.changes) !== 1) return { done: false, day, why: 'already reviewed today' };
  const facts = buildFacts(await readDay(env, now));
  const written = await writeReview(env, facts);
  const rec = { day, at: now, window: facts.window, facts, wrong: written.wrong, change: written.change, by: written.by, ...(written.note ? { note: written.note } : {}), posted: false };
  if (typeof postFn === 'function') {
    try { await postFn({ c: 'general', body: chatBody(rec), now }); rec.posted = true; } catch (_) { rec.posted = false; }
  }
  await setState(env, KEY_REPORT, rec, now);
  // old counts and old claims go, so the tables stay small
  try { await env.DB.prepare('DELETE FROM void_trace_hits WHERE hour < ?').bind(hourOf(now - KEEP_DAYS * DAY_MS)).run(); } catch (_) {}
  try { await env.DB.prepare("DELETE FROM void_team_crew WHERE k LIKE 'trace-review-claim:%' AND at < ?").bind(now - KEEP_DAYS * DAY_MS).run(); } catch (_) {}
  return { done: true, day, review: rec };
}

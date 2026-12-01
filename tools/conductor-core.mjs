// The conductor's decisions, pure (owner, 2026-10-26: "look at Verse autonomy and fix it so it definitly will work on its own without either
// of us and make it impeccibly effeciently productive"). Verse already writes its own work into the build queue (misses, probes, wants, tower
// rows, store gaps, flaky tests, reviews), but before this only three kinds of job were ever run without a person: 57 jobs sat queued, some
// since 2026-10-09, while propose-fix was started every 10 minutes whether or not a probe waited. Each tick (tools/conductor.mjs, every 10
// minutes from grow-clock.yml) this file decides, from the queue, which runs are busy and what ran today:
//   - which job each executor takes next (the most valuable one it can do, Verse's own asks and money first, older work rising with age),
//   - which jobs go back to the queue (claimed by the conductor, then left `building` by a run that died) and which are set aside after
//     too many tries, so a hopeless job stops costing runs,
//   - which loops are broken (three failed runs in a row): a `heal:<workflow>` job is queued for the coding agent and the loop is not
//     started again until a run of it succeeds,
//   - whether Verse writes new probe asks this hour (fewer when its fixes rarely pass: they spend the free model budget the site's
//     visitors share).
// Nothing here reads the network or the clock; tools/conductor.mjs feeds it and acts on what it returns. Tests: tools/conductor.test.mjs.

import { rankAdjust } from '../void-live-deploy/lib/visible.js';
import { overlapOf } from '../void-live-deploy/lib/team-leverage.js';
import { TEAM_KINDS } from '../void-live-deploy/lib/team.js';
import { flowGate, flowOrder, flowOf } from '../void-live-deploy/lib/job-flow.js';

const H = 3600000;

// who runs each kind of job. claims: the conductor claims the job before starting the run (the executor reads it by id and reports back);
// otherwise the executor claims for itself. input: the workflow_dispatch input that names the job (null: the executor takes its own oldest).
// cap: runs a day at most. lane: a job of this kind goes here only when its note matches.
export const AGENT = 'verse-job.yml';   // one queue job through the coder (tools/verse-job.mjs)
export const LAP = 'verse-loop.yml';    // one lap of the Verse loop: red checks, the top of docs/NEXT.md, grooming
// the two share a concurrency group (one coder at a time: the free model budget, docs/TAGTEAM.md): busy if either runs
export const ALSO_BUSY = Object.freeze({ [AGENT]: [LAP], [LAP]: [AGENT] });
export const ROUTES = Object.freeze({
  // open GitHub work, in the owner's order: every issue, then every pull request, before new creation work
  issue: { wf: AGENT, input: 'job', claims: true, cap: 72 },
  pr: { wf: AGENT, input: 'job', claims: true, cap: 72 },
  probe: { wf: 'propose-fix.yml', input: 'job', claims: false, cap: 72 },
  miss: { wf: 'build-miss.yml', input: 'job', claims: false, cap: 8, lane: /lane: new skill/i, else: AGENT },
  'store-gap': { wf: 'store-gap.yml', input: null, claims: false, cap: 6 },
  heal: { wf: AGENT, input: 'job', claims: true, cap: 40 },
  will: { wf: AGENT, input: 'job', claims: true, cap: 40 },
  voice: { wf: AGENT, input: 'job', claims: true, cap: 40 },
  versus: { wf: AGENT, input: 'job', claims: true, cap: 40 },
  feature: { wf: AGENT, input: 'job', claims: true, cap: 40 },
  // what Verse heard on TV or radio, and each blueprint, built onto the site (tools/watch-build.mjs queues at most 3 an hour, 6 open).
  // The cap counts every run of the coder today (as member's does), so 24 held every blueprint once the other kinds had used 24 runs;
  // Raised 2026-11-06 so queued blueprints build the same day. One a tick, as member: the queue's own limits and the coder's free model budget hold the rest.
  tv: { wf: AGENT, input: 'job', claims: true, cap: 144 },
  review: { wf: AGENT, input: 'job', claims: true, cap: 40 },
  gap: { wf: AGENT, input: 'job', claims: true, cap: 40 },
  novelty: { wf: AGENT, input: 'job', claims: true, cap: 40 },
  auto: { wf: AGENT, input: 'job', claims: true, cap: 40 },
  flake: { wf: AGENT, input: 'job', claims: true, cap: 40 },
  // a paid member's idea (lib/members.js); the lap holds it to add-only. The cap counts every run of the coder today, and the coder starts
  // about 144 a day (one a tick), so 30 shut members out by early morning UTC; lib/members.js limits each member, so the cap is one a tick.
  member: { wf: AGENT, input: 'job', claims: true, cap: 144 },
  // a visitor ask that failed on the live site (tools/visitor-pass.mjs, filed by the conductor from the site tester's log)
  visit: { wf: AGENT, input: 'job', claims: true, cap: 8 },
});

// what a kind of job is worth (AGENTS.md: Verse's own asks come first; STANDING.md and RULES.md 2026-10-26: Verse earns on its own, and the
// tower never stops). A broken loop stops everything after it, so its repair outranks all.
export const WEIGHT = Object.freeze({ issue: 130, pr: 125, heal: 100, will: 95, voice: 95, visit: 92, 'store-gap': 90, member: 88, tv: 87, versus: 85, feature: 75, review: 70, miss: 60, gap: 60, novelty: 50, auto: 50, flake: 45, probe: 40 });
// what goes before any score: an open issue, then an open PR, a broken loop's repair, then a paid member's idea. lib/job-flow.js is the
// one rule the team API and this planner share; FIRST only breaks ties inside the same tier.
export const FIRST = Object.freeze({ issue: 4, pr: 3, heal: 2, member: 1 });
export const MAX_TRIES = 3; // a job tried this often without landing is set aside with its last reason
export const STALE_H = 3; // a job the conductor claimed that is still `building` after this long was left by a dead run
export const SAME_JOB_H = 6; // an executor that claims for itself is not handed the same job again within this many hours
export const FAIL_STREAK = 3; // three failed runs in a row make a loop broken
export const RETRY_BROKEN_H = 6; // a broken loop gets one trial run once its newest run is this old, so a repair landed elsewhere is noticed

/** the kind of a job, from its target ("probe:abc" -> probe; "store-gap:x" -> store-gap). Pure. */
export const kindOf = (target) => { const t = String(target || ''); const i = t.indexOf(':'); return (i > 0 ? t.slice(0, i) : t).toLowerCase(); };
/** how often a job was tried, from its note ("tries 2 · ..."). Pure. */
export const triesOf = (note) => { const m = /\btries (\d+)\b/.exec(String(note || '')); return m ? Number(m[1]) : 0; };
/** a note with its try count set, keeping the rest, at most 300 characters (the queue's own cap). Pure. */
export const withTries = (note, n, why) => {
  const rest = String(note || '').replace(/^claimed by [^·]*·?\s*/i, '').replace(/\btries \d+\s*·?\s*/g, '').trim();
  return ('tries ' + n + (why ? ' · ' + why : '') + (rest ? ' · ' + rest : '')).slice(0, 300);
};
const ms = (iso) => { const t = Date.parse(iso || ''); return Number.isFinite(t) ? t : 0; };

// a try costs a job 25, so a hopeless one sinks; the will's want costs only 5 a try (2026-10-29: with 34 fresh versus jobs at 85, a want at
// 95 that had one try sank to 75 and waited behind every one of them until it was set aside untried; Verse's own ask comes first, and
// MAX_TRIES and the 2N-hour wait still stop a hopeless want)
export const TRY_COST = Object.freeze({ will: 5 });
/** extra weight when a job names the exam's lowest domain or one of its failing asks. Pure. */
export function examBoost(job, exam) {
  const low = exam && exam.lowest;
  if (!low || !low.domain) return 0;
  const blob = ((job && job.ask) || '') + ' ' + ((job && job.target) || '') + ' ' + ((job && job.note) || '');
  const dom = String(low.domain).toLowerCase();
  let n = new RegExp('\\b' + dom + '\\b', 'i').test(blob) ? 40 : 0;
  const fails = (exam.domains && exam.domains[dom] && exam.domains[dom].fails) || [];
  for (const f of fails) {
    const bit = String((f && f.ask) || '').toLowerCase().slice(0, 48);
    if (bit.length > 8 && blob.toLowerCase().includes(bit)) n += 25;
  }
  return n;
}
/** a job's worth now: its kind's weight, plus 2 a day of waiting (up to 30), minus 25 a try (TRY_COST for the will),
 *  plus a lift when it is the outcome exam's lowest domain (tools/exam.mjs). Pure. */
export function score(job, now, exam) {
  const k = kindOf(job.target), w = WEIGHT[k] ?? 30, days = Math.max(0, (now - ms(job.at)) / (24 * H));
  // Atom, 2026-11-03: a visitor-facing fix (a broken card, a wrong answer, a laggy render) ranks above internal work
  return w + Math.min(30, 2 * days) - (TRY_COST[k] ?? 25) * triesOf(job.note) + rankAdjust(String(job.note || '') + ' ' + String(job.target || '')) + examBoost(job, exam);
}

/** where a job goes: { wf, input, claims, cap } or null when nothing can run it. Pure. */
export function routeOf(job) {
  const r = ROUTES[kindOf(job.target)];
  if (!r) return null;
  if (r.lane && !r.lane.test(job.note || '')) return { ...ROUTES.feature, wf: r.else };
  return r;
}

/** Failed runs before a success, ignoring unfinished, cancelled and skipped runs. When events names
 *  distinct coverage streams, only a success in that same stream clears its failures; never sum streams. */
export function streakOf(runs, { events } = {}) {
  const count = (list) => {
    let n = 0, url = '';
    for (const r of list || []) {
      if (r.status !== 'completed' || r.conclusion === 'cancelled' || r.conclusion === 'skipped') continue;
      if (r.conclusion === 'success' || r.conclusion === 'neutral') break;
      if (!n) url = r.html_url || '';
      n++;
    }
    return { fails: n, url };
  };
  if (!events) return count(runs);
  return events.map((event) => count((runs || []).filter((r) => r.event === event)))
    .reduce((worst, stream) => stream.fails > worst.fails ? stream : worst, { fails: 0, url: '' });
}

/** should Verse write new probe asks this tick: only when few probes wait, and at most once in 6 hours while its fixes pass under 1 in
 *  10 (the probes and their fixes run on the free model budget the site shares with its visitors). Pure. */
export function probeDue({ openProbes, done24, failed24, lastProbeRunMs, now }) {
  if (openProbes > 2) return false;
  const tried = done24 + failed24, rate = tried ? done24 / tried : 1;
  const every = tried >= 10 && rate < 0.1 ? 6 * H : H;
  return now - (lastProbeRunMs || 0) >= every;
}

/** should Verse run a proving pass (grow-self.yml: asks it answers right are locked into the benchmark, the ones it misses are queued to fix) this tick: at most once every 2 hours, never while one runs. The owner's words of
 *  2026-10-24, "there should be no self hardening, it needs to say exactly what upgrades not just hardening that means fucking nothing", were
 *  read as "stop hardening"; the owner put it right on 2026-10-26: "never said there a no self hardening i said to elaborate what that
 *  means". So the pass runs again, and its report names what it improved: each ask it locked in, each one it queued to fix ("self hardening sounds like magikarp useless, it needs to say what it improved", owner, 2026-10-26). Pure. */
export const GROW_EVERY_H = 2;
export const LAP_EVERY_H = 1; // a lap of the Verse loop when the coder has no queue job to take
export function growDue({ exists, busy, lastRunMs, now }) {
  return !!exists && !busy && now - (lastRunMs || 0) >= GROW_EVERY_H * H;
}

/** should the conductor start a design pass (design-loop.yml: it measures the next 30 pages at phone width, fixes what CSS can fix, and
 *  checks the live ask bar at 390 and 1280 px): its '31 1-23/2 * * *' schedule never fired in the first 4 hours after the file landed
 *  (0 runs, 2026-11-06), so the clock keeps the 2 hours instead: a run when the last one (any trigger) is 2 hours old, never while one
 *  runs or waits. Pure. */
export const DESIGN_EVERY_H = 2;
export function designDue({ exists, busy, lastRunMs, now }) {
  return !!exists && !busy && now - (lastRunMs || 0) >= DESIGN_EVERY_H * H;
}
/** should the conductor start Verse's will (will.yml) this tick: its '7 * * * *' schedule fired every 4 to 6 hours (75 scheduled runs in
 *  2 weeks, 2026-10-29) and a deploy that automerge starts fires no workflow_run, so the will kept old wants for hours. The clock keeps
 *  the hour instead: a run when the last one (any trigger) is an hour old, never while one runs or waits. Pure. */
export const WILL_EVERY_H = 1;
export function willDue({ exists, busy, lastRunMs, now }) {
  return !!exists && !busy && now - (lastRunMs || 0) >= WILL_EVERY_H * H;
}
/** the jobs that must run every day whatever GitHub's scheduler does (owner, 2026-11-06: "why did you stop the films ... and where is my
 *  daily verse podcast", "nothing is automatic anymore"). Their crons were dropped for days: shorts.yml fired 6 hours late or not at all,
 *  so no film was made. Each tick starts a daily job once its hour (UTC) has come and it has no run since then (any trigger), never while
 *  one runs or waits. A run that failed today is not started again until tomorrow: three failures in a row queue a heal: job. Pure. */
export const DAILY = Object.freeze([
  { wf: 'verse-podcast.yml', hourUtc: 13, what: "today's episode of Verse Out Loud" },
  { wf: 'shorts.yml', hourUtc: 15, what: "today's two Shorts, written from something Verse did" },
]);
export function dailyDue({ exists, busy, lastRunMs, now, hourUtc }) {
  if (!exists || busy) return false;
  const d = new Date(now), slot = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hourUtc);
  return now >= slot && (lastRunMs || 0) < slot;
}
/** a full automerge sweep (automerge.yml with no pr) at least every SWEEP_EVERY_H: its hourly cron fired a few times a day, and a sweep
 *  is what sends ready pull requests to the suite gate. sweptMs is when the conductor last started one (its state). Pure. */
export const SWEEP_EVERY_H = 1;
export function sweepDue({ sweptMs, now }) {
  return now - (sweptMs || 0) >= SWEEP_EVERY_H * H;
}
/** queue the blueprints not built yet (tools/watch-build.mjs queueBlueprints) at least every BLUEPRINTS_EVERY_H (the owner asked on
 *  2026-11-06 for every blueprint to build by itself): the watch that also queues them runs a few times a
 *  day when GitHub drops its cron, so the clock keeps the hour. queuedMs is when the conductor last did it (its state). Pure. */
export const BLUEPRINTS_EVERY_H = 1;
export function blueprintsDue({ queuedMs, now }) {
  return now - (queuedMs || 0) >= BLUEPRINTS_EVERY_H * H;
}
/** the calls one coder run can spend: its turn cap (tools/verse-coder.mjs LIMITS.turns). A run started with fewer calls left than this
 *  gets a 429 partway and lands nothing (run 42284242262, 2026-11-06: started with 11 of 360 left, ended "no model answered"). */
export const CODER_RUN_CALLS = 30;
/** is the coder's free model budget (GET /api/coder: { hour:{used,cap}, day:{used,cap}, room, until }) too short for one whole run?
 *  Returns { until } (the UTC hour or day the short window resets) or null when there is room or the budget is unknown. spare: a free model
 *  key outside Cloudflare is set (GROQ, CEREBRAS or GEMINI, the fallbacks in tools/verse-coder.mjs), so the coder answers without this
 *  budget and is never held for it. Pure. */
export function coderShort(budget, now, need = CODER_RUN_CALLS, spare = false) {
  if (spare) return null;
  if (!budget || typeof budget !== 'object') return null;
  // past the free ceiling the treasury pays for the call. The free count is not a stop.
  if (budget.paid === true) return null;
  if (budget.room === false) return { until: budget.until || null };
  const left = (w) => (w && Number.isFinite(w.cap) && Number.isFinite(w.used) ? w.cap - w.used : Infinity);
  const d = new Date(now);
  if (left(budget.day) < need) return { until: new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1)).toISOString() };
  if (left(budget.hour) < need) return { until: new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours() + 1)).toISOString() };
  return null;
}
/** should the conductor start a lap of the Verse loop this tick: the coder is idle, took no queue job this tick, is not paused, and the last
 *  lap is an hour old. Pure. */
export function lapDue({ exists, busy, started, paused, noModel, lastRunMs, now }) {
  return !!exists && !busy && !started && !paused && !noModel && now - (lastRunMs || 0) >= LAP_EVERY_H * H;
}

/**
 * One tick's plan.
 * @param {object} p
 * @param {Array} p.jobs      queued and building jobs: { id, target, state, note, at, updated }
 * @param {object} p.wf       per workflow file: { exists, busy, today, fails, url, last (ms of its newest run) }
 * @param {object} p.handed   per job id: when it was last handed to an executor that claims for itself (ms)
 * @param {number} p.now
 * @returns {{ start: Array, requeue: Array, setAside: Array, heal: Array, held: Array }}
 */
export function plan({ jobs = [], wf = {}, handed = {}, now, exam }) {
  const out = { start: [], requeue: [], setAside: [], heal: [], held: [] };
  // broken and still cooling down; a broken loop whose newest run is RETRY_BROKEN_H old gets one trial run (a circuit breaker's half-open
  // state), so a fix that landed elsewhere, or the agent's own repair, is found out instead of the loop staying shut for good
  const broken = (f) => (wf[f] && wf[f].fails >= FAIL_STREAK && now - (wf[f].last || 0) < RETRY_BROKEN_H * H);
  // a broken loop gets a repair job (the queue keeps one open job per target, so asking again is harmless) and is not started
  // the coder cannot be handed its own repair: its back-off (tools/verse-loop.mjs: 3 failed laps pause it 6 hours) and the trial run below are its cure
  for (const [f, s] of Object.entries(wf)) if (s.exists && s.fails >= FAIL_STREAK && f !== AGENT && f !== LAP) out.heal.push({ wf: f, url: s.url, fails: s.fails });
  // the conductor's own claims left building by a run that died go back, or aside after MAX_TRIES
  for (const j of jobs) {
    if (j.state !== 'building' || !/claimed by conductor/i.test(j.note || '')) continue;
    if (now - ms(j.updated) < STALE_H * H) continue;
    const n = triesOf(j.note) + 1;
    (n >= MAX_TRIES ? out.setAside : out.requeue).push({ id: j.id, note: withTries(j.note, n, 'the run stopped without reporting') });
  }
  // the most valuable queued job each executor can take; one start per executor a tick, none while it runs, under its daily cap
  const taken = new Set();
  // an open team want (id or target want-*, or the note fileWants writes) starts before an old repair: those repairs were taking every coder run
  const teamWant = (j) => /^want-/.test(String(j.id || '')) || /(?:^|:)want-/.test(String(j.target || '')) || /wanted by Verse/.test(String(j.note || ''));
  const first = (j) => (teamWant(j) ? 3 : 0) || (FIRST[kindOf(j.target)] || 0);
  // one rule everywhere: issues, then PRs, then other work; new PR creation waits until every issue and PR is cleared
  const gate = flowGate(jobs);
  const startable = gate.blocked ? jobs.filter((j) => flowOf(j) !== 'create') : jobs;
  const queued = flowOrder(startable.filter((j) => j.state === 'queued'), (a, b) => first(b) - first(a) || score(b, now, exam) - score(a, now, exam) || ms(a.at) - ms(b.at));
  for (const j of queued) {
    // a repair of a loop that is green again (its newest finished run passed) has nothing left to repair: it is set aside, not handed to
    // the coder, where it spent a lap reaching the turn cap and the third such lap paused the Verse loop for 6 hours (#2252)
    if (kindOf(j.target) === 'heal') {
      const f = String(j.target).slice(5), h = wf[f];
      if (h && h.exists && !h.fails && h.last) { out.setAside.push({ id: j.id, note: withTries(j.note, triesOf(j.note), f + ' is green again: nothing left to repair') }); continue; }
    }
    const r = routeOf(j);
    if (!r) { out.held.push({ id: j.id, why: 'no executor for ' + kindOf(j.target) }); continue; }
    if (triesOf(j.note) >= MAX_TRIES) { out.setAside.push({ id: j.id, note: withTries(j.note, triesOf(j.note), 'set aside after ' + MAX_TRIES + ' tries') }); continue; }
    const s = wf[r.wf] || {};
    if (!s.exists) { out.held.push({ id: j.id, why: r.wf + ' is not on main yet' }); continue; }
    if (s.paused) { out.held.push({ id: j.id, why: r.wf + ' is paused (' + (s.pausedWhy || 'domains/verse-loop.pause') + ')' }); continue; }
    // the coder's free model calls are used up (functions/api/coder.js GET): a run now ends "no model answered" and spends one of the day's runs
    if (s.noModel) { out.held.push({ id: j.id, why: 'Verse\'s coder has used its free model calls' + (s.noModel.until ? ' until ' + String(s.noModel.until).slice(11, 16) + ' UTC' : '') }); continue; }
    if (taken.has(r.wf) || s.busy || (ALSO_BUSY[r.wf] || []).some((f) => wf[f] && wf[f].busy)) continue;
    if (broken(r.wf) && kindOf(j.target) !== 'heal') { out.held.push({ id: j.id, why: r.wf + ' is broken (' + s.fails + ' failed runs); its repair is queued' }); continue; }
    if ((s.today || 0) >= r.cap) { out.held.push({ id: j.id, why: r.wf + ' reached its ' + r.cap + ' runs today' }); continue; }
    // a try the queue holds back: tries N waits 2N hours after its last change
    if (triesOf(j.note) && now - ms(j.updated) < 2 * triesOf(j.note) * H) continue;
    if (!r.claims && handed[j.id] && now - handed[j.id] < SAME_JOB_H * H) continue;
    taken.add(r.wf);
    out.start.push({ id: j.id, kind: kindOf(j.target), wf: r.wf, input: r.input, claims: r.claims, score: Math.round(score(j, now, exam)) });
  }
  return out;
}

// ---- the last hand-out of the queue: a seat on the team page (functions/api/team.js handIdle + pushAll) and this tick's own starts get
// first refusal. handIdle and pushAll only take TEAM_KINDS, every one of which has a route; this fallback takes only jobs with NO route
// ("bot:" and "route:" among the 265 waiting on 2026-11-24), so those two functions return zero for it by construction. The conductor
// claims it with an owner tag and sends it to verse-job.yml. One piece of work at a time, with a lease so a dead run cannot hold the lane. ----
export const FALLBACK_OWNER = 'conductor verse-job'; // the queue's note starts "claimed by conductor verse-job ·"
export const FALLBACK_LEASE_MS = 75 * 60e3; // verse-job.yml's job step allows 60 minutes; 15 more before a claim is called left behind
const FALLBACK_NOTE = /claimed by conductor verse-job/i;

/** what to do with an earlier fallback claim, and whether this tick may take another. Pure. */
export function fallbackLease({ jobs = [], fallback = null, now, leaseMs = FALLBACK_LEASE_MS }) {
  if (!fallback || !fallback.id) return { requeue: null, clear: false, due: true };
  const j = jobs.find((x) => x.id === fallback.id);
  if (!j || j.state !== 'building' || !FALLBACK_NOTE.test(j.note || '')) return { requeue: null, clear: true, due: true };
  if (now - (fallback.at || 0) < leaseMs) return { requeue: null, clear: false, due: false };
  // a run that died left the job building: count one try and put it back, so one job cannot hold the coder's one lane for ever
  return { requeue: { id: j.id, note: withTries(j.note, triesOf(j.note) + 1, 'verse-job fallback lease expired') }, clear: true, due: true };
}

/** one fallback per tick, and never while this tick started another job or an older claim is still leased. Pure. */
export const fallbackAllowed = ({ started = [], active = null, due = false, candidate = null }) => !started.length && !active && due && !!candidate;

/** the front unroutable queued job for that fallback: one piece of work at a time, only while the coder may run.
 *  A routable job is plan()'s business (and a seat's), so it is never taken here. Pure. */
export function fallbackJob({ jobs = [], wf = {}, now, skip = [] }) {
  const coder = wf[AGENT] || {}, lap = wf[LAP] || {};
  if (!coder.exists || coder.busy || lap.busy || coder.paused || coder.noModel) return null;
  if (coder.fails >= FAIL_STREAK && now - (coder.last || 0) < RETRY_BROKEN_H * H) return null;
  const no = new Set(skip), building = jobs.filter((j) => j.state === 'building' && !no.has(j.id));
  const gate = flowGate(jobs), startable = gate.blocked ? jobs.filter((j) => flowOf(j) !== 'create') : jobs;
  return startable.filter((j) => j.state === 'queued' && !no.has(j.id) && triesOf(j.note) < MAX_TRIES
      && !routeOf(j) && !TEAM_KINDS.includes(kindOf(j.target))) // handIdle and pushAll cannot take these: they have no route
    .sort((a, b) => score(b, now) - score(a, now) || ms(a.at) - ms(b.at))
    .find((j) => !building.some((b) => overlapOf(j, b))) || null;
}

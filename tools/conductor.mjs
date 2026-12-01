// The conductor (tools/conductor-core.mjs decides; this file reads and acts). Every 10 minutes grow-clock.yml runs one tick:
//   node tools/conductor.mjs tick [--dry] [--state <file>]
// It reads the build queue (owner token, VOID_OWNER_TOKEN), the newest runs of each loop (GH_TOKEN, the workflow's own token), and what it
// handed out earlier (the state file, domains/conductor.json by default), then: puts back jobs a dead run left `building`, sets aside jobs
// tried MAX_TRIES times, queues a `heal:<workflow>` job for a loop that failed three runs in a row, claims and starts the most valuable job
// for each idle executor, and starts probe-asks when Verse should write new probe asks. --dry reads and plans but changes nothing.
// A tick never fails the clock: every error is a warning in the summary and the tick ends with exit 0. Playbook: docs/playbooks/conductor.md.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { readCensus, CENSUS_EVERY_H } from './loop-census.mjs';
import { CATCHUP, PER_TICK, cronsOf, newestSlot, catchupDue, lateDuplicates } from './catchup-core.mjs';
import { plan, fallbackLease, fallbackAllowed, fallbackJob, FALLBACK_OWNER, probeDue, growDue, designDue, willDue, lapDue, dailyDue, sweepDue, blueprintsDue, coderShort, DAILY, kindOf, triesOf, withTries, streakOf, ROUTES, AGENT, LAP } from './conductor-core.mjs';
import { wantsOf } from './visitor-pass.mjs';
import { queueBlueprints } from './watch-build.mjs'; // every blueprint Verse wrote becomes a tv: build job, a few an hour
import { composeAsk } from './skill-compose.mjs'; // Tower does not write skill files; this is the call a lane uses when a job is a new skill
import { issueJobsOf } from './site-test-close.mjs'; // open site-test issues become one fix job each
import { githubClearJobs, githubWorkJobs } from '../void-live-deploy/lib/job-flow.js'; // every open issue, then every PR, before new PRs
import { pauseState, PAUSE_TITLE, LOOP_CODE } from './verse-loop.mjs'; // the coder's own back-off rule, so the conductor and the loop agree

const API = process.env.VOID_API || 'https://a-to-mind.com/api/queue';
const REPO = process.env.GITHUB_REPOSITORY || 'Adammbeam/Verse-A-to-Mind';
const args = process.argv.slice(2), DRY = args.includes('--dry');
const STATE = (() => { const i = args.indexOf('--state'); return i >= 0 ? args[i + 1] : 'domains/conductor.json'; })();
// the loops watched for health: every executor, plus the loops the rest stand on (a broken one gets a heal: job)
export const WATCH = [...new Set([...Object.values(ROUTES).map((r) => r.wf), AGENT, LAP, 'probe-asks.yml', 'tower-gate.yml', 'deploy.yml',
  'pages-guard.yml', 'actions-failures.yml', 'grow-self.yml', 'design-loop.yml', 'will.yml', 'learn.yml', 'review-main.yml', 'traffic.yml', 'jobs-snapshot.yml', 'coins-snapshot.yml', 'void-voice.yml', 'earn-self.yml', 'exam.yml',
  // main's own suite and the live checks after a deploy (2026-11-20): three red runs in a row on main queue a heal: job for the coder
  'verify.yml', 'self-check.yml', 'site-test.yml', ...DAILY.map((d) => d.wf)])];
const BUSY = new Set(['queued', 'in_progress', 'waiting', 'requested', 'pending']);
const warnings = [];
const warn = (m) => { warnings.push(m); console.log('::warning title=Conductor::' + m); };

async function queue(method, body, query = '') {
  const token = process.env.VOID_OWNER_TOKEN;
  if (!token) throw new Error('VOID_OWNER_TOKEN is not set');
  const res = await fetch(API + query, { method, headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json', 'user-agent': 'a2m-conductor/1' }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch (_) { /* a refusal is plain text */ }
  return { status: res.status, json, text };
}
const gh = (...a) => execFileSync('gh', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000 });
export function runsOf(wf, event = '', read = gh, status = '') {
  try { return JSON.parse(read('api', `repos/${REPO}/actions/workflows/${wf}/runs?branch=main&per_page=10${event ? '&event=' + encodeURIComponent(event) : ''}${status ? '&status=' + status : ''}`)).workflow_runs || []; }
  catch (e) { if (/HTTP 404|Not Found/i.test(String(e.stderr || e.message))) return null; warn(wf + ': runs unreadable (' + String(e.message).slice(0, 80) + ')'); return []; }
}
// Tower's scheduled naming audit and deploy-triggered gate exercise different jobs. A hand run
// varies by inputs, so it cannot prove either stream fixed without inspecting its job coverage.
export const FINISHED_ONLY = new Set(['verify.yml']);
export const HEALTH_EVENTS = Object.freeze({ 'tower-gate.yml': ['schedule', 'workflow_run'] });
export function healthRunsOf(wf, recent, read = runsOf) {
  const events = HEALTH_EVENTS[wf];
  if (!events) return recent;
  const all = [...recent, ...events.flatMap((event) => read(wf, event) || [])];
  return [...new Map(all.map((r) => [r.id ?? r, r])).values()]
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
}
function todayOf(wf, day) {
  try { return JSON.parse(gh('api', `repos/${REPO}/actions/workflows/${wf}/runs?created=>=${day}&per_page=1`)).total_count || 0; } catch (_) { return 0; }
}
/** the coder's back-off as words (why and until when), or null when it is not paused. Reads the open 'Verse loop paused' issue and
 *  the newest commit to the loop's own code, as tools/verse-loop.mjs does: a fix to that code after the pause began resumes it. */
export function loopBackoff(now, read = gh) {
  let issue = null;
  try { issue = (JSON.parse(read('issue', 'list', '--repo', REPO, '--state', 'open', '--search', `"${PAUSE_TITLE}" in:title`, '--json', 'number,title,createdAt')) || []).find((i) => i.title === PAUSE_TITLE) || null; }
  catch (_) { return null; } // unreadable: started as before (the run itself still honours the pause)
  if (!issue) return null;
  let changedAt = 0;
  for (const f of LOOP_CODE) {
    try { const c = JSON.parse(read('api', `repos/${REPO}/commits?sha=main&path=${encodeURIComponent(f)}&per_page=1`))[0]; changedAt = Math.max(changedAt, Date.parse(c && c.commit && c.commit.committer && c.commit.committer.date) || 0); }
    catch (_) { /* one unreadable file: the others still count */ }
  }
  const p = pauseState({ issue, now, changedAt: changedAt || null });
  return p.paused ? `the coder's back-off, #${issue.number}, until ${new Date(p.until).toISOString().slice(11, 16)} UTC` : null;
}
function start(wf, input, id) {
  const a = ['workflow', 'run', wf, '--repo', REPO, '--ref', 'main'];
  if (input && id) a.push('-f', `${input}=${id}`);
  gh(...a);
}
function startWith(wf, inputs = {}) {
  gh('workflow', 'run', wf, '--repo', REPO, '--ref', 'main', ...Object.entries(inputs).flatMap(([k, v]) => ['-f', `${k}=${v}`]));
}
/** the catch-up clock (tools/catchup-core.mjs): each loop whose cron slot GitHub dropped or delayed is started once its grace is up, and
 *  GitHub's late duplicate of a slot the clock already ran is cancelled. state: { [wf]: { slot, startedAt } }. At most READS run lists a
 *  tick, so the clock costs the token a few calls, not one per loop. */
const CATCHUP_READS = 15, CATCHUP_WATCH_H = 10;
export async function catchUp(state, now, runs, act, done) {
  const cu = Object.fromEntries(Object.entries(state || {}).filter(([wf]) => CATCHUP.some((c) => c.wf === wf)));
  let reads = 0;
  const rows = CATCHUP.map((c) => {
    let crons = []; try { crons = cronsOf(fs.readFileSync('.github/workflows/' + c.wf, 'utf8')); } catch (_) { /* gone: skipped */ }
    const slot = newestSlot(crons, now), st = cu[c.wf] || {};
    return { c, crons, slot, st, due: !!slot && now - slot >= c.grace * 60000 && st.slot !== slot, watch: !!st.startedAt && now - st.startedAt < CATCHUP_WATCH_H * 3600000 };
  }).filter((x) => x.crons.length && (x.due || x.watch)).sort((a, b) => Number(b.due) - Number(a.due)); // the late loops are read first
  for (const { c, crons, slot, st, due, watch } of rows) {
    if (!runs[c.wf] && reads >= CATCHUP_READS) continue;
    const r = runs[c.wf] || (reads++, runsOf(c.wf));
    if (!r) continue;
    if (watch) for (const id of lateDuplicates({ crons, runs: r, counts: c.counts })) {
      if (await act('cancel late ' + c.wf, async () => { gh('api', '-X', 'POST', `repos/${REPO}/actions/runs/${id}/cancel`); return true; })) done.cancelled.push(c.wf + '#' + id);
    }
    if (!due) continue;
    if (catchupDue({ crons, runs: r, now, grace: c.grace, busy: r.some((x) => BUSY.has(x.status)), counts: c.counts })) {
      if (done.catchup.length < PER_TICK && await act('catch up ' + c.wf, async () => { startWith(c.wf, c.inputs); return true; })) { done.catchup.push(c.wf); cu[c.wf] = { slot, startedAt: now }; }
    } else if (!r.some((x) => BUSY.has(x.status)) || r.some((x) => Date.parse(x.created_at) >= slot)) cu[c.wf] = { ...st, slot }; // it ran on its own: settled
  }
  return cu;
}

async function coderBudget() {
  try {
    const r = await fetch(API.replace(/\/api\/queue$/, '/api/coder'), { headers: { 'user-agent': 'a2m-conductor/1' }, signal: AbortSignal.timeout(15000) });
    return r.ok ? await r.json() : null;
  } catch (_) { return null; }
}

async function tick() {
  const now = Date.now(), day = new Date(now).toISOString().slice(0, 10);
  const state = (() => { try { return JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch (_) { return {}; } })();
  const handed = Object.fromEntries(Object.entries(state.handed || {}).filter(([, t]) => now - t < 24 * 3600000));
  const open = await queue('GET', null, '?state=queued,building&limit=500');
  if (open.status !== 200 || !open.json) { warn('the queue answered ' + open.status + ' (' + open.text.slice(0, 80) + '); nothing started this tick'); return finish(state, now, null); }
  let jobs = open.json.items || [];
  const closed = await queue('GET', null, '?state=failed,done&limit=500');
  const recent = (closed.json && closed.json.items || []).filter((j) => kindOf(j.target) === 'probe' && now - Date.parse(j.updated || 0) < 24 * 3600000);
  const wf = {}, runs = {};
  for (const f of WATCH) {
    const r = runsOf(f);
    if (r === null) { wf[f] = { exists: false }; continue; }
    runs[f] = r;
    // main's suite runs on every head, so its newest 10 are often all waiting or cancelled: its streak is read from finished runs
    const s = streakOf(healthRunsOf(f, FINISHED_ONLY.has(f) ? (runsOf(f, '', gh, 'completed') || r) : r), { events: HEALTH_EVENTS[f] });
    wf[f] = { exists: true, busy: r.some((x) => BUSY.has(x.status)), today: 0, fails: s.fails, url: s.url, last: r[0] ? Date.parse(r[0].created_at) : 0 };
  }
  for (const r of Object.values(ROUTES)) if (wf[r.wf] && wf[r.wf].exists && !('counted' in wf[r.wf])) { wf[r.wf].today = todayOf(r.wf, day); wf[r.wf].counted = true; }
  // the kill switch is a file in the repository the clock checks out each tick (domains/verse-loop.pause): while it exists the coder takes no job
  // and the coder's own back-off (tools/verse-loop.mjs: three laps that failed or did not merge pause it 6 hours, said in an open
  // 'Verse loop paused' issue). Before 2026-11-06 the conductor did not read it: it claimed a job for the coder every tick, the run
  // answered "paused" in two seconds after a checkout, npm ci and a Chromium install, the job went back, and the tick counted it as
  // started (83 "started" in a day while the coder landed nothing).
  const backoff = loopBackoff(now);
  const paused = fs.existsSync('domains/verse-loop.pause') || !!backoff;
  for (const f of [AGENT, LAP]) if (wf[f] && wf[f].exists) { wf[f].paused = paused; if (backoff) wf[f].pausedWhy = backoff; }
  // the coder's free model budget (GET /api/coder: counts only). Too short for one whole run (fewer calls left than its turn cap, or full):
  // the coder is not started until the window resets, since a run that hits the cap partway lands nothing; unknown: started as before
  const budget = await coderBudget();
  // a free model key outside Cloudflare (grow-clock.yml says only whether one is set, never its value): the coder falls back to it
  const short = coderShort(budget, now, undefined, process.env.VERSE_CODER_SPARE === '1');
  if (short) for (const f of [AGENT, LAP]) if (wf[f] && wf[f].exists) wf[f].noModel = short;
  let exam = null; try { exam = JSON.parse(fs.readFileSync('void-live-deploy/exam/latest.json', 'utf8')); } catch (_) { exam = null; }
  const done = { started: [], requeued: [], setAside: [], healed: [], probe: false, fallback: null };
  const act = async (label, fn) => { if (DRY) return true; try { return await fn(); } catch (e) { warn(label + ': ' + String(e.message || e).slice(0, 120)); return false; } };
  // the one fallback claim this tick may own: clear it when the run finished or was taken by someone else, requeue it with a try
  // counted when its lease ran out. A failed requeue keeps the claim, so the next tick tries to put it back rather than claiming another.
  const lease = fallbackLease({ jobs, fallback: state.fallback, now });
  let fallback = state.fallback || null;
  if (lease.requeue && await act('fallback lease ' + lease.requeue.id, async () => (await queue('PATCH', { id: lease.requeue.id, state: 'queued', note: lease.requeue.note })).status === 200)) { done.requeued.push(lease.requeue.id); fallback = null; }
  else if (lease.clear && !lease.requeue) fallback = null;
  for (const r of p.requeue) if (await act('requeue ' + r.id, async () => (await queue('PATCH', { id: r.id, state: 'queued', note: r.note })).status === 200)) done.requeued.push(r.id);
  for (const r of p.setAside) if (await act('set aside ' + r.id, async () => (await queue('PATCH', { id: r.id, state: 'set aside', note: r.note })).status === 200)) done.setAside.push(r.id);
  for (const h of p.heal) {
    const target = ('heal:' + h.wf).slice(0, 40), ask = `Repair ${h.wf}: ${h.fails} failed runs in a row on main, the latest ${h.url}`.slice(0, 200);
    if (await act('heal ' + h.wf, async () => (await queue('POST', { ask, target })).status === 200)) done.healed.push(h.wf);
  }
  // visitor asks the site tester just failed, filed once each as a visible fix (weight visit, above the tower). The tester writes the
  // row; this tick, which holds the owner token, puts it on the queue. A tick with no token still plans everything else.
  try {
    const log = JSON.parse(fs.readFileSync('tools/site-test.log.json', 'utf8'));
    const seen = new Set((state.visitorFiled || []).concat(jobs.map((j) => j.target)));
    const last = [...log].reverse().find((x) => x && x.visitor && Array.isArray(x.visitor.failed));
    const fresh = last && last.at && last.at !== state.visitorAt;
    if (fresh && !DRY) {
      for (const job of wantsOf(last.visitor.failed.map((f) => ({ ok: false, ask: f.ask, why: f.why })), [...seen])) {
        if (await act('visit ' + job.target, async () => (await queue('POST', { ask: job.ask, target: job.target })).status === 200)) seen.add(job.target);
      }
      state.visitorAt = last.at; state.visitorFiled = [...seen].slice(-80);
    }
  } catch (e) { if (!/ENOENT/.test(String(e && e.code || e.message))) warn('visitor: ' + String(e.message || e).slice(0, 80)); }
  // open site-test issues the hourly recheck has not closed (tools/site-test-close.mjs): each becomes one fix job, once, after a 2-hour
  // grace in which a flake closes itself. The recheck closes the issue once the fix is live (owner, 2026-11-06: "clear the issues").
  try {
    const open = JSON.parse(gh('api', `repos/${REPO}/issues?labels=site-test&state=open&per_page=50`));
    const seen = new Set((state.issuesFiled || []).concat(jobs.map((j) => j.target)));
    if (!DRY) for (const job of issueJobsOf(open, [...seen], now)) {
      if (await act('issue ' + job.target, async () => (await queue('POST', { ask: job.ask, target: job.target })).status === 200)) seen.add(job.target);
    }
    state.issuesFiled = [...seen].filter((t) => /^issue:/.test(t)).slice(-80);
  } catch (e) { warn('site-test issues: ' + String(e.message || e).slice(0, 80)); }
  // every other open issue and pull request is work too: file each once, clear the ones GitHub closed, then plan from the fresh queue
  try {
    const rows = JSON.parse(gh('api', `repos/${REPO}/issues?state=open&per_page=100`));
    const pulls = JSON.parse(gh('api', `repos/${REPO}/pulls?state=open&per_page=100`));
    const closedIssues = JSON.parse(gh('api', `repos/${REPO}/issues?state=closed&sort=updated&direction=desc&per_page=100`));
    const closedPulls = JSON.parse(gh('api', `repos/${REPO}/pulls?state=closed&sort=updated&direction=desc&per_page=100`));
    // a job for work that is no longer open must not hold the owner's cycle forever
    const clear = githubClearJobs(jobs, { issues: closedIssues, pulls: closedPulls });
    for (const done of clear) {
      if (!DRY) await act('clear ' + done.target, async () => (await queue('PATCH', { id: done.id, state: 'done', note: done.note })).status === 200);
    }
    const seen = new Set(jobs.filter((j) => !clear.some((d) => d.id === j.id)).map((j) => String(j.target)));
    const flow = githubWorkJobs({ issues: (rows || []).filter((i) => !(i.labels || []).some((l) => l && l.name === 'site-test')), pulls, openTargets: [...seen], now });
    for (const job of flow) if (await act('flow ' + job.target, async () => (await queue('POST', { ask: job.ask, target: job.target })).status === 200)) seen.add(job.target);
    if (clear.length || flow.length) {
      const fresh = await queue('GET', null, '?state=queued,building&limit=500');
      if (fresh.status === 200 && fresh.json) jobs = fresh.json.items || jobs;
    }
  } catch (e) { warn('open GitHub work: ' + String(e.message || e).slice(0, 80)); }
  // plan only after the new issue and PR jobs are on the board: the owner's order cycles back on the very next tick
  const p = plan({ jobs, wf, handed, now, exam });
  for (const s of p.start) {
    const ok = await act('start ' + s.id, async () => {
      const job = jobs.find((x) => x.id === s.id) || {};
      const blob = [job.ask, job.note, job.target, s.kind].filter(Boolean).join(' ');
      if (/\bskills?\b|new skill|lane: new/i.test(blob)) {
        try {
          const made = await composeAsk(job.ask || job.note || blob, { limit: 3 });
          if (made.calls.length) console.log('skill builder called ' + made.calls.map((c) => c.name + (c.ok ? '' : ' (no answer)')).join(', ') + (made.parts.length ? '; built with ' + made.parts.join(', ') : ''));
        } catch (e) { warn('compose ' + s.id + ': ' + String(e.message || e).slice(0, 100)); }
      }
      if (s.claims) {
        const c = await queue('PATCH', { id: s.id, state: 'building', from: 'queued', by: 'conductor' });
        if (c.status !== 200) { warn(s.id + ' not claimed (' + c.status + ')'); return false; }
      }
      try { start(s.wf, s.input, s.id); } catch (e) {
        if (s.claims) { const j = jobs.find((x) => x.id === s.id) || {}; await queue('PATCH', { id: s.id, state: 'queued', note: withTries(j.note, triesOf(j.note), 'not started: ' + String(e.message).slice(0, 60)) }); }
        throw e;
      }
      if (!s.claims) handed[s.id] = now;
      return true;
    });
    if (ok) done.started.push({ id: s.id, kind: s.kind, wf: s.wf, score: s.score });
  }
  // A seat on the team page and every routed executor have had their turn. If neither took a job, the jobs left with no route still
  // wait: claim the front one for verse-job.yml with our own owner tag. A fresh read keeps a job a racing seat just claimed out of
  // reach; the queue's atomic from:'queued' claim means only one of us can win even if that read is a moment old.
  if (fallbackAllowed({ started: done.started, active: fallback, due: lease.due, candidate: true })) {
    const fresh = await queue('GET', null, '?state=queued,building&limit=500');
    const openNow = fresh.status === 200 && fresh.json ? fresh.json.items || [] : jobs;
    const candidate = fallbackJob({ jobs: openNow, wf, now });
    if (candidate && fallbackAllowed({ started: done.started, active: fallback, due: lease.due, candidate })) {
      const id = candidate.id, at = now;
      const ok = await act('fallback ' + id, async () => {
        const c = await queue('PATCH', { id, state: 'building', from: 'queued', by: FALLBACK_OWNER });
        if (c.status !== 200) { warn(id + ' not claimed for the fallback (' + c.status + '): a seat or run got there first'); return false; }
        fallback = { id, at }; // the lease starts the moment we own the job, before the dispatch that may die
        try { start(AGENT, 'job', id); } catch (e) {
          const back = await queue('PATCH', { id, state: 'queued', note: withTries(candidate.note, triesOf(candidate.note), 'not started: ' + String(e.message).slice(0, 60)) });
          if (back.status === 200) fallback = null; // the immediate put-back worked; no lease needed
          throw e;
        }
        return true;
      });
      if (ok) done.fallback = { id, at };
    }
  }
  const probes = (runs['probe-asks.yml'] || []);
  const due = wf['probe-asks.yml'] && wf['probe-asks.yml'].exists && !wf['probe-asks.yml'].busy && probeDue({
    openProbes: jobs.filter((j) => kindOf(j.target) === 'probe' && j.state === 'queued').length,
    done24: recent.filter((j) => j.state === 'done').length, failed24: recent.filter((j) => j.state === 'failed').length,
    lastProbeRunMs: probes[0] ? Date.parse(probes[0].created_at) : 0, now });
  if (due && await act('probe-asks', async () => { start('probe-asks.yml'); return true; })) done.probe = true;
  // a proving pass (grow-self.yml) at most every 2 hours: it locks in asks Verse answers right and queues the ones it misses as fixes
  const grow = wf['grow-self.yml'] || {};
  if (growDue({ exists: grow.exists, busy: grow.busy, lastRunMs: grow.last, now }) && await act('grow-self', async () => { start('grow-self.yml'); return true; })) done.grow = true;
  // a design pass (design-loop.yml) every 2 hours: its own schedule did not fire
  const design = wf['design-loop.yml'] || {};
  if (designDue({ exists: design.exists, busy: design.busy, lastRunMs: design.last, now }) && await act('design-loop', async () => { start('design-loop.yml'); return true; })) done.design = true;
  // Verse's will every hour (will.yml: three fresh wants, the top one to the queue); its own schedule comes hours late
  const will = wf['will.yml'] || {};
  if (willDue({ exists: will.exists, busy: will.busy, lastRunMs: will.last, now }) && await act('will', async () => { start('will.yml'); return true; })) done.will = true;
  // nothing for the coder to take from the queue: a lap of the Verse loop (red checks, the top of docs/NEXT.md, grooming) at most hourly
  const lapWf = wf[LAP] || {}, lapRuns = runs[LAP] || [];
  if (lapDue({ exists: lapWf.exists, busy: lapWf.busy || (wf[AGENT] || {}).busy, started: done.started.some((s) => s.wf === AGENT), paused, noModel: !!lapWf.noModel, lastRunMs: lapWf.last, now })
    && await act('verse-loop', async () => { start(LAP); return true; })) done.lap = true;
  void lapRuns;
  // the site's own clock (void-tick.yml, a chain like this one) is started again when no run of it is going or waiting
  const siteClock = runsOf('void-tick.yml');
  if (siteClock && !siteClock.some((x) => BUSY.has(x.status)) && await act('void-tick', async () => { start('void-tick.yml'); return true; })) done.revived = ['void-tick.yml'];
  // the daily jobs (the film, the podcast) once their hour has come, and a full automerge sweep every hour: GitHub drops their crons
  done.daily = [];
  for (const d of DAILY) {
    const w = wf[d.wf] || {};
    if (dailyDue({ exists: w.exists, busy: w.busy, lastRunMs: w.last, now, hourUtc: d.hourUtc }) && await act(d.wf, async () => { start(d.wf); return true; })) done.daily.push(d.wf);
  }
  // the catch-up clock: every other loop with a cron, on time whatever GitHub's scheduler does
  done.catchup = []; done.cancelled = [];
  let catchup = state.catchup || {};
  try { catchup = await catchUp(state.catchup, now, runs, act, done); } catch (e) { warn('catch-up: ' + String(e.message || e).slice(0, 120)); }
  if (DRY) catchup = state.catchup || {};
  // every loop in one list for the owner (tools/loop-census.mjs, GET /api/loops, /progress/): every 3 hours, one run list per workflow
  let census = state.census || null, censusAt = state.censusAt || 0;
  if (!DRY && now - censusAt >= CENSUS_EVERY_H * 3600000) {
    try { census = await readCensus({ repo: REPO, now }); censusAt = now; done.census = census.loops; } catch (e) { warn('census: ' + String(e.message || e).slice(0, 120)); }
  }
  let sweptAt = state.sweptAt || 0;
  if (sweepDue({ sweptMs: sweptAt, now }) && await act('automerge sweep', async () => { start('automerge.yml'); return true; })) { done.sweep = true; if (!DRY) sweptAt = now; }
  // every blueprint not built yet goes on the queue, a few an hour, best first (tools/watch-build.mjs queueBlueprints keeps the pace)
  let blueprintsAt = state.blueprintsAt || 0;
  if (blueprintsDue({ queuedMs: blueprintsAt, now }) && !DRY) {
    try { const out = await queueBlueprints(); done.blueprints = out.queued; for (const l of out.said) console.log('blueprints: ' + l); blueprintsAt = now; }
    catch (e) { warn('blueprints: ' + String(e.message || e).slice(0, 120)); }
  }
  return finish({ ...state, handed, fallback, sweptAt, blueprintsAt, catchup, census, censusAt }, now, { open: jobs.length, held: p.held, wf, done, coder: budget });
}

function finish(state, now, t) {
  const at = new Date(now).toISOString();
  const tick = t ? { at, open: t.open, started: t.done.started, fallback: t.done.fallback || null, requeued: t.done.requeued.length, setAside: t.done.setAside.length, healed: t.done.healed, probe: t.done.probe, grow: !!t.done.grow, design: !!t.done.design, will: !!t.done.will, lap: !!t.done.lap, revived: t.done.revived || [], daily: t.done.daily || [], catchup: t.done.catchup || [], cancelled: t.done.cancelled || [], sweep: !!t.done.sweep, blueprints: (t.done.blueprints || []).length, held: t.held.length, warnings: warnings.length }
    : { at, error: warnings[0] || 'no plan', warnings: warnings.length };
  const ticks = [...(state.ticks || []), tick].filter((x) => now - Date.parse(x.at) < 24 * 3600000).slice(-200);
  const day = { ticks: ticks.length, started: ticks.reduce((n, x) => n + ((x.started || []).length), 0), fallbacks: ticks.filter((x) => x.fallback).length, requeued: ticks.reduce((n, x) => n + (x.requeued || 0), 0),
    setAside: ticks.reduce((n, x) => n + (x.setAside || 0), 0), probes: ticks.filter((x) => x.probe).length, errors: ticks.filter((x) => x.error).length };
  const broken = t ? Object.entries(t.wf).filter(([, s]) => s.exists && s.fails >= 3).map(([f, s]) => ({ wf: f, fails: s.fails, url: s.url })) : (state.broken || []);
  const out = { about: 'What the conductor (tools/conductor.mjs, every 10 minutes from grow-clock.yml) did: the last 24 hours of ticks, loops it found broken, and the jobs it handed to executors that claim for themselves. Counts and job ids only.',
    updated: at, last24h: day, broken, held: t ? t.held.slice(0, 20) : (state.held || []), coder: t ? (t.coder || null) : (state.coder || null), handed: state.handed || {}, fallback: state.fallback || null, sweptAt: state.sweptAt || 0, blueprintsAt: state.blueprintsAt || 0, catchup: state.catchup || {}, census: state.census || null, censusAt: state.censusAt || 0, visitorAt: state.visitorAt || null, visitorFiled: state.visitorFiled || [], ticks };
  if (!DRY) { fs.mkdirSync(STATE.replace(/\/[^/]*$/, '') || '.', { recursive: true }); fs.writeFileSync(STATE, JSON.stringify(out, null, 1) + '\n'); }
  const lines = [`### Conductor ${at}${DRY ? ' (dry run)' : ''}`, t ? `open jobs ${t.open}; started ${t.done.started.map((s) => `${s.kind}:${s.id}→${s.wf}`).join(', ') || 'none'}; fallback ${t.done.fallback ? t.done.fallback.id : 'none'}; requeued ${t.done.requeued.length}; set aside ${t.done.setAside.length}; repairs queued ${t.done.healed.join(', ') || 'none'}; probe asks ${t.done.probe ? 'started' : 'not due'}; Verse loop lap ${t.done.lap ? 'started' : 'not due'}; proving pass ${t.done.grow ? 'started (locks in asks Verse answers right, queues the ones it misses as fixes)' : 'not due'}; design pass ${t.done.design ? 'started' : 'not due'}; daily jobs started ${(t.done.daily || []).join(', ') || 'none due'}; caught up ${(t.done.catchup || []).join(', ') || 'none late'}${(t.done.cancelled || []).length ? '; late duplicates cancelled ' + t.done.cancelled.join(', ') : ''}; automerge sweep ${t.done.sweep ? 'started' : 'not due'}; blueprints queued ${(t.done.blueprints || []).join(', ') || 'none'}` : 'no plan: ' + (warnings[0] || ''),
    t && t.held.length ? 'held: ' + [...new Set(t.held.map((h) => h.why))].slice(0, 6).join('; ') : '', broken.length ? 'broken loops: ' + broken.map((b) => `${b.wf} (${b.fails})`).join(', ') : 'no broken loops',
    `last 24 h: ${day.started} started, ${day.fallbacks} unroutable fallbacks, ${day.requeued} put back, ${day.setAside} set aside, ${day.probes} probe runs, ${day.errors} ticks without a plan`].filter(Boolean);
  console.log(lines.join('\n'));
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n\n') + '\n');
  return out;
}

// pathToFileURL, not `file://${process.argv[1]}`: on Windows that is file://C:\... against file:///C:/..., so the guard never matched
// and the conductor printed nothing and exited 0 (found 2026-11-24, the same shape openapi-check.mjs had).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && args[0] === 'tick') {
  process.on('unhandledRejection', (e) => warn('kept running after its call: ' + String((e && e.message) || e).slice(0, 140)));
  tick().catch((e) => { warn('tick: ' + String(e.message || e).slice(0, 160)); finish({}, Date.now(), null); }).finally(() => process.exit(0));
}

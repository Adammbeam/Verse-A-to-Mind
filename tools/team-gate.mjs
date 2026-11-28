// The done gate for team jobs (coordinator, 2026-10-30: Beam closed three versus jobs with pull requests that added a target note and
// no page, and the queue called them done). An agent hands a job in with its pull request (functions/api/team.js `done`), which leaves
// the job `building` with the note "review by team:<name> · PR: <link>". This script checks each one after its merge:
//   - the pull request merged (closed without merging: back on the queue);
//   - it changes the page or the code itself, not only notes (domains/, docs/, *.md);
//   - a versus job changes a page (void-live-deploy/<page>/index.html) or a page's engine (void-live-deploy/lib/);
//   - it takes nothing away from main: no file removed, and not more lines taken away than added past a small edit (a branch
//     built on an old copy of main carries those deletions);
//   - the deploy holds its merge, and the page it changed answers on a-to-mind.com.
// Pass: the job goes live ("live: <pr> · checked <page>"). Fail: back on the queue with why and one more try. Open, or not deployed
// yet: it waits for the next run. Runs in .github/workflows/team-gate.yml; the repository is public, so it prints job ids, pull
// request numbers and verdicts, never a job's text.
//   node tools/team-gate.mjs [--dry] [--replay=<pr>:<target>,...]
// --replay judges merged pull requests as if an agent had handed each in for that target, and moves nothing: the way to see the
// gate close a good job and send a bad one back on the live site without waiting for a hand-in.
// Needs VOID_OWNER_TOKEN (the Pages READ_TOKEN) and gh with a token; without the owner token it says so and exits 0.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { backNote, kindOf, reviewNote } from '../void-live-deploy/lib/team.js';
import { hostOf } from '../void-live-deploy/lib/crew-outcomes.js';

export const SITE = process.env.VOID_SITE || 'https://a-to-mind.com';
export const REPO = 'Adammbeam/Verse-A-to-Mind'; // the live repo (was atomeam/void-loop, now flagged)
const PR_RE = /review by team:([^·]+?) · PR: (https:\/\/github\.com\/Adammbeam\/Verse-A-to-Mind\/pull\/(\d+))\b/;
const NOTES = /^(domains\/|docs\/)|\.md$/i;
const PAGE = /^void-live-deploy\/([a-z0-9][a-z0-9-]*)\/index\.html$/;
const ENGINE = /^void-live-deploy\/lib\/[^/]+\.js$/;
export const SMALL = 40; // net lines (out minus in) a fix may take away without question

/** the handed-in job a queue row is: { agent, url, number } or null. A merge that has not been opened on the live site stays a candidate even after its queue row says live. Pure. */
export function handedIn(job) {
  const note = String((job && job.note) || '');
  const m = PR_RE.exec(note);
  if (!job || !m) return null;
  if (job.state === 'building' || (job.state === 'live' && /live page check still to come/.test(note)))
    return { agent: m[1].trim(), url: m[2], number: Number(m[3]) };
  return null;
}

/** the pages a pull request changes: ['/slug/']. Pure. */
export const pagesOf = (files) => (files || []).map((f) => PAGE.exec(f.filename)).filter(Boolean).map((m) => '/' + m[1] + '/');

/** the verdict on one handed-in job from its pull request and files, before the deploy and the live page are read:
 * { wait } | { back } | { pages } (pages to check live). Pure. */
export function judge(job, pr, files) {
  if (!pr) return { wait: 'pull request not read' };
  if (pr.state === 'open') return { wait: 'pull request still open' };
  if (!pr.merged_at) return { back: 'its pull request closed without merging' };
  const fs = files || [], removed = fs.filter((f) => f.status === 'removed').length;
  if (removed) return { back: 'its pull request removes ' + removed + ' file' + (removed > 1 ? 's' : '') + ': built on an old copy of main?' };
  const adds = fs.reduce((n, f) => n + (f.additions || 0), 0), dels = fs.reduce((n, f) => n + (f.deletions || 0), 0);
  if (dels - adds > SMALL) return { back: 'its pull request takes away more than it adds (' + dels + ' lines out, ' + adds + ' in): built on an old copy of main?' };
  if (!fs.some((f) => !NOTES.test(f.filename))) return { back: 'its pull request changes only notes, not the page or the code' };
  const pages = pagesOf(fs);
  if (kindOf(job.target) === 'versus' && !pages.length && !fs.some((f) => ENGINE.test(f.filename))) return { back: 'a versus job needs the page itself; its pull request changes no page' };
  return { pages };
}

/** the handed-in jobs a --replay list stands for: [{ id, target, state, note }]; bad items are left out. Pure. */
export function replayJobs(list) {
  return String(list || '').split(',').map((x) => /^(\d{1,6}):([a-z]+(?::[a-z0-9.-]{1,80}){0,2})$/.exec(x.trim())).filter(Boolean)
    .map((m) => ({ id: 'replay-' + m[1], target: m[2], state: 'building', note: reviewNote('replay', 'https://github.com/' + REPO + '/pull/' + m[1]) }));
}

/** what a live page answered says it works: 200 and an HTML page with a body. Pure. */
export const pageOk = (status, text) => status === 200 && /<html[\s>]/i.test(String(text || '')) && String(text).length > 500;

const owner = () => process.env.VOID_OWNER_TOKEN || process.env.VOID_MISSES_TOKEN || '';
const headers = (json) => ({ authorization: 'Bearer ' + owner(), 'user-agent': 'a2m-team-gate/1.0', ...(json ? { 'content-type': 'application/json' } : {}) });
const gh = (path) => JSON.parse(execFileSync('gh', ['api', path], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60e3 }) || 'null');
// every changed file, past the first page of 100 (a stale branch can carry hundreds)
const ghFiles = (path) => execFileSync('gh', ['api', '--paginate', path, '--jq', '.[]'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120e3, maxBuffer: 64 << 20 })
  .split('\n').filter(Boolean).map((l) => JSON.parse(l));

/** the newest successful deploy holds this merge commit (the compare from the merge to the deploy is ahead or identical) */
function deployed(sha) {
  const runs = gh(`repos/${REPO}/actions/workflows/deploy.yml/runs?status=success&per_page=1`);
  const head = runs && runs.workflow_runs && runs.workflow_runs[0] && runs.workflow_runs[0].head_sha;
  if (!head) return false;
  // only the status: the whole compare of an old merge to today's deploy lists every commit and file since, past any buffer
  // (the first replay, 2026-10-30: #1766 and #1590 failed with ENOBUFS)
  const status = execFileSync('gh', ['api', `repos/${REPO}/compare/${sha}...${head}`, '--jq', '.status'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60e3 }).trim();
  return status === 'ahead' || status === 'identical';
}

async function move(id, state, note, dry) {
  if (dry) return 'would move to ' + state;
  const res = await fetch(SITE + '/api/queue', { method: 'PATCH', headers: headers(true), body: JSON.stringify({ id, state, note: note.slice(0, 300) }) });
  return res.ok ? '-> ' + state : 'not moved: HTTP ' + res.status;
}

/** the verified-outcome line for Alien Speed: only a page this gate actually opened becomes "verified"; a failed check is
 *  "not-verified"; a gate that could not read either leaves the earlier "could not tell" alone. Never blocks the queue move. */
async function outcome(id, verdict, note, dry) {
  if (dry) return '';
  try {
    const res = await fetch(SITE + '/api/crew-outcomes', { method: 'POST', headers: headers(true), signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ site: hostOf(SITE), job: id, verdict, note: note.slice(0, 200), at: Date.now() }) });
    return res.ok ? '' : ' (outcome not recorded: HTTP ' + res.status + ')';
  } catch (_) { return ' (outcome not recorded)'; }
}

async function main() {
  const replay = (process.argv.find((a) => a.startsWith('--replay=')) || '').slice(9).trim();
  const dry = !!replay || process.argv.includes('--dry');
  let rows;
  if (replay) rows = replayJobs(replay);
  else {
    if (!owner()) { console.log('team gate: no VOID_OWNER_TOKEN, nothing checked'); return 0; }
    const load = async (state) => {
      const res = await fetch(SITE + '/api/queue?state=' + state + '&limit=500', { headers: headers() });
      if (!res.ok) return null;
      return (await res.json()).items || [];
    };
    const building = await load('building');
    if (!building) { console.log('team gate: GET /api/queue answered HTTP error'); return 1; }
    rows = building.concat(await load('live') || []);
  }
  const jobs = rows.map((j) => ({ j, h: handedIn(j) })).filter((x) => x.h);
  console.log('team gate: ' + jobs.length + (replay ? ' replayed' : ' handed-in') + ' job' + (jobs.length === 1 ? '' : 's') + ' to check' + (dry ? ' (moves nothing)' : ''));
  for (const { j, h } of jobs) {
    let v;
    try {
      const pr = gh(`repos/${REPO}/pulls/${h.number}`);
      v = judge(j, pr, pr && pr.merged_at ? ghFiles(`repos/${REPO}/pulls/${h.number}/files?per_page=100`) : []);
      if (v.pages) {
        if (!deployed(pr.merge_commit_sha)) v = { wait: 'its merge is not deployed yet' };
        else {
          const read = (p) => fetch(SITE + p, { redirect: 'follow', signal: AbortSignal.timeout(30e3) })
            .then(async (r) => ({ p, status: r.status, text: await r.text().catch(() => '') }), () => ({ p, status: 0, text: '' }));
          const bad = (await Promise.all(v.pages.map(read))).find((r) => !pageOk(r.status, r.text));
          v = bad ? { back: 'the live page ' + bad.p + ' answered ' + (bad.status ? 'HTTP ' + bad.status : 'nothing') }
            : { live: 'live: ' + h.url + (v.pages.length ? ' · checked ' + v.pages.join(' ') : '') };
        }
      }
    } catch (e) { v = { wait: 'not read: ' + String((e && e.message) || e).slice(0, 80) }; }
    const line = j.id + ' (#' + h.number + ', ' + kindOf(j.target) + '): ';
    if (v.wait) console.log(line + 'waits, ' + v.wait);
    else if (v.back) console.log(line + 'back, ' + v.back + ' ' + await move(j.id, 'queued', backNote(j.note.replace(/^review by team:[^·]*·\s*PR: \S+\s*·?\s*/, ''), v.back + ' (' + h.url + ')', true), dry)
      + await outcome(j.id, 'not-verified', v.back, dry));
    else console.log(line + 'done ' + await move(j.id, 'live', v.live, dry) + await outcome(j.id, 'verified', v.live, dry));
  }
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().then((c) => process.exit(c), (e) => { console.error('team gate: ' + ((e && e.message) || e)); process.exit(1); });

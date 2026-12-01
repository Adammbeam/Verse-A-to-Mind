// The order of work (owner, 2026-11-30): clear every open issue, then every open pull request, and only then start new pull requests.
// New creation work waits while an issue or a PR job is queued or being built; the next tick sees a new issue or PR and it goes to the
// front again. Pure: the conductor (tools/conductor-core.mjs) and the team API (lib/team.js, lib/team-priorities.js) both use this one rule.
const PR_LINK = /github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+/i;
const ISSUE_LINK = /\bissues?\/(?:#)?\d+\b|\bissue #\d+\b/i;
const CREATE = new Set(['gap', 'feature', 'novelty', 'tv', 'want', 'bot', 'route']);
export const TIER = Object.freeze({ issue: 0, pr: 1, other: 2 });

/** issue, pr, create or other: what kind of unfinished GitHub work a queue row is. Pure. */
export function flowOf(job) {
  const target = String((job && job.target) || ''), kind = target.split(':')[0].toLowerCase();
  const ask = String((job && job.ask) || ''), note = String((job && job.note) || '');
  if (kind === 'issue' || /^issue:\d+$/.test(target) || ISSUE_LINK.test(ask)) return 'issue';
  if (kind === 'pr' || kind === 'review' || PR_LINK.test(ask + ' ' + note)) return 'pr';
  if (CREATE.has(kind)) return 'create';
  return 'other';
}
export const tierOf = (job) => { const f = flowOf(job); return f === 'issue' ? TIER.issue : f === 'pr' ? TIER.pr : TIER.other; };
/** the open issue and PR jobs, and whether new creation work is held back. Pure. */
export function flowGate(jobs = []) {
  const issues = [], prs = [];
  for (const j of jobs) { const f = flowOf(j); if (f === 'issue') issues.push(j); else if (f === 'pr') prs.push(j); }
  return { issues, prs, blocked: !!(issues.length || prs.length) };
}
/** jobs in the order the owner asked for: issues, PRs, other work, then new PRs. `tie` breaks ties inside a tier. Pure. */
export const flowOrder = (jobs = [], tie = () => 0) => [...jobs].sort((a, b) => tierOf(a) - tierOf(b) || tie(a, b));
/** the jobs that may be started now: no creation work until the issues and PRs are cleared. Pure. */
export const clearToStart = (jobs = []) => (flowGate(jobs).blocked ? jobs.filter((j) => flowOf(j) !== 'create') : jobs);
/** one queue job per open GitHub issue or pull request, drafts included, once each, for the conductor to file. Pure. */
export function githubWorkJobs({ issues = [], pulls = [], openTargets = [], now = Date.now() } = {}) {
  const have = new Set(openTargets.map(String)), out = [];
  const add = (kind, n, title, url) => {
    const target = kind + ':' + n;
    if (!n || have.has(target)) return;
    have.add(target);
    out.push({ id: target, target, state: 'queued', at: new Date(now).toISOString(), note: 'open GitHub ' + (kind === 'issue' ? 'issue' : 'pull request'),
      ask: ('Clear ' + (kind === 'issue' ? 'issue' : 'pull request') + ' #' + n + ', opened by its author and still open: ' + String(title || '').slice(0, 120) + ' · ' + url).slice(0, 200) });
  };
  for (const i of issues || []) if (i && !i.pull_request) add('issue', i.number, i.title, i.html_url || '');
  for (const p of pulls || []) if (p) add('pr', p.number, (p.draft ? 'Draft: ' : '') + String(p.title || ''), p.html_url || '');
  return out;
}
/** the queued or building jobs whose GitHub issue or pull request has since closed: clear them so creation can start again. Pure. */
export function githubClearJobs(jobs = [], { issues = [], pulls = [] } = {}) {
  const closed = new Set();
  for (const i of issues || []) if (i && !i.pull_request && (i.state === 'closed' || i.closed_at)) closed.add('issue:' + i.number);
  for (const p of pulls || []) if (p && (p.state === 'closed' || p.merged_at || p.closed_at)) closed.add('pr:' + p.number);
  return (jobs || []).filter((j) => j && ['queued', 'building'].includes(j.state) && closed.has(String(j.target)))
    .map((j) => ({ id: j.id, target: j.target, note: String(j.target).startsWith('pr:') ? 'pull request closed or merged; no work left' : 'issue closed; no work left' }));
}

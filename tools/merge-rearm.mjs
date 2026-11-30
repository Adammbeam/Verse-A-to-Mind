// A green Verse check can still lose the race against a pending Devin Review: `gh pr merge` refuses with
// a base-branch-policy error, and verse-merge.yml had no reason to wake again. Re-arm the automerge label,
// wait a little, and try again a bounded number of times; after that, say so on the pull request.
// `node tools/merge-rearm.mjs --pr 42 --sha <head> [--attempt 1]` uses the caller's gh token.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const MAX_ATTEMPTS = 3;
export const BACKOFF_MS = [30_000, 60_000];
export const MARK = '<!-- void-merge-rearm -->';
const POLICY = /base branch policy|required (?:status )?check|branch protection|merge.*blocked/i;

/** Is the named check still waiting rather than finished? Pure. */
function pending(check) {
  if (!check || !/devin/i.test(check.name || '')) return false;
  return check.status !== 'completed' || check.conclusion === 'pending';
}

/** What to do after a failed merge. Pure, so the race is testable without GitHub. */
export function rearmDecision({ error = '', checks = [], attempt = 1 } = {}) {
  const text = String(error || '');
  if (!POLICY.test(text)) return { action: 'stop', why: 'not a base-branch-policy failure' };
  if (!(checks || []).some(pending)) return { action: 'stop', why: 'Devin Review is not pending' };
  if (attempt >= MAX_ATTEMPTS) return { action: 'escalate', why: 'Devin Review is still pending after ' + MAX_ATTEMPTS + ' merge attempts' };
  return { action: 'retry', waitMs: BACKOFF_MS[Math.min(attempt - 1, BACKOFF_MS.length - 1)], why: 'Devin Review is pending; automerge re-armed' };
}

export const escalateNote = (why, attempts) => MARK + '\nVerse could not merge this pull request automatically: ' + why +
  '. It re-armed `automerge' + '` and retried ' + attempts + ' times. The label stays on, so the next green check or sweep tries again.';

/** Try the merge, retry on the policy race, then escalate. Never throws; a failure is a log line and a result. */
export async function rearmMerge({ pr, sha, repo = 'Adammbeam/Verse-A-to-Mind', attempt = 1, run, gh, sleep = async () => {}, log = console.log }) {
  for (let a = Math.max(1, Number(attempt) || 1); a <= MAX_ATTEMPTS; a++) {
    try {
      run(['pr', 'merge', String(pr), '-R', repo, '--squash', '--match-head-commit', sha]);
      log('merged #' + pr + ' on attempt ' + a);
      return { merged: true, attempts: a };
    } catch (e) {
      const err = String(e.stderr || e.message || e);
      let checks = [];
      try { checks = (gh(`repos/${repo}/commits/${sha}/check-runs?per_page=100`) || {}).check_runs || []; }
      catch (read) { log('#' + pr + ': could not read check runs: ' + String(read.message || read).slice(0, 160)); }
      const d = rearmDecision({ error: err, checks, attempt: a });
      log('#' + pr + ': merge attempt ' + a + ' failed: ' + err.split('\n')[0].slice(0, 240));
      if (d.action === 'stop') return { merged: false, attempts: a, why: d.why };
      try {
        run(['api', '-X', 'POST', `repos/${repo}/issues/${pr}/labels`, '--input', '-'], JSON.stringify({ labels: ['automerge'] }));
        log('#' + pr + ': automerge re-armed');
      } catch (label) { log('#' + pr + ': could not re-arm the label: ' + String(label.stderr || label.message || label).slice(0, 160)); }
      if (d.action === 'escalate') {
        log('::error::#' + pr + ': ' + d.why + ' A person should look at Devin Review.');
        try {
          const comments = gh(`repos/${repo}/issues/${pr}/comments?per_page=100`) || [];
          if (!comments.some((c) => String(c.body || '').includes(MARK))) {
            run(['api', '-X', 'POST', `repos/${repo}/issues/${pr}/comments`, '--input', '-'], JSON.stringify({ body: escalateNote(d.why, a) }));
          }
        } catch (note) { log('#' + pr + ': could not write the escalation: ' + String(note.stderr || note.message || note).slice(0, 160)); }
        return { merged: false, attempts: a, escalated: true, why: d.why };
      }
      log('::notice::#' + pr + ': ' + d.why + '; retrying in ' + Math.round(d.waitMs / 1000) + 's');
      await sleep(d.waitMs);
    }
  }
  return { merged: false, attempts: MAX_ATTEMPTS, why: 'merge did not settle' };
}

/** gh helpers using the caller's token, so CI and a person at a terminal behave the same. */
export function cliDeps() {
  const run = (args, input) => execFileSync('gh', args, { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] });
  return { run, gh: (path) => JSON.parse(run(['api', path]) || 'null') };
}

/** Parse flags and run the merge with the supplied gh helpers. Exported because the wiring itself can break. */
export async function main(argv, deps) {
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) flags[argv[i].slice(2)] = argv[++i] || '';
  }
  return rearmMerge({ pr: flags.pr, sha: flags.sha, repo: flags.repo, attempt: flags.attempt, ...deps });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await main(process.argv.slice(2), cliDeps());
  if (!result.merged) process.exitCode = 1;
}

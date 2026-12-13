// A second seat reviews a hand-in before it lands (thread 8491). This is one more gate, never a shortcut:
// tools/local-ship.mjs still applies the diff, runs the gates and the wipe guard. An unjudged change never lands,
// and a missing free model is never a pass. Pure helpers for functions/api/team.js and tools/second-review.test.mjs.

const BY = /\bby team:([^\s·]+)/;
const VERDICT = /\bdone by team:([^\s·]+)\s*·\s*(pass|fail)\b/i;
const seat = (v) => { const s = String(v || '').trim().replace(/^team:/, ''); return s && !/[\s·]/.test(s) ? s : ''; };

/** the seat named as the author/actor in a hand-in or verdict note, or ''. Pure. */
export function authorOf(note) {
  const m = BY.exec(String(note || ''));
  return m ? m[1] : '';
}

/** a recorded review verdict from a closed review job's note: { by, pass }, or null. Pure. */
export function verdictOf(note) {
  const m = VERDICT.exec(String(note || ''));
  return m ? { by: m[1], pass: m[2].toLowerCase() === 'pass' } : null;
}

/** green means the runner proved the diff on a throwaway worktree and recorded it. Pure. */
export function gatesGreen(p) {
  return !!p && String(p.state) === 'checking' && /gates passed/i.test(String(p.verdict || ''));
}

/** the first seat that is not the author; '' when only the author is present. Pure. */
export function reviewerFor(author, seats = []) {
  for (const s of seats || []) {
    const name = typeof s === 'string' ? s : s && s.name;
    if (name && name !== author) return name;
  }
  return '';
}

/** the review job for one hand-in, or null when a review is already open, the author is the only seat, or the hand-in has no id. Pure. */
export function planReview({ id, author, seats = [], open = [], now = Date.now() } = {}) {
  const key = String(id || ''), who = String(author || '');
  if (!key || !who) return null;
  const target = 'review:' + key;
  if ((open || []).some((j) => j && j.target === target && /^(queued|building)$/.test(String(j.state)))) return null;
  const reviewer = reviewerFor(who, seats);
  if (!reviewer) return null;
  return {
    id: 'rev-' + now.toString(36),
    target,
    ask: ('Review the hand-in ' + key + ' by team:' + who + ': run the gates (node tools/local-ship.mjs, node tools/checks.mjs --changed) and the wipe guard, then close this job with done, ok and a note starting pass or fail.').slice(0, 200),
    state: 'queued',
    note: ('review of proposal ' + key + ' by team:' + who + ' · offered to team:' + reviewer + ' · author cannot review their own').slice(0, 300),
    reviewer,
    at: new Date(now).toISOString(),
  };
}

/** ready to land only when the gates are green and a seat other than the author recorded a pass. Pure. */
export function readyToLand(proposal, review = null) {
  if (!gatesGreen(proposal) || !review) return false;
  const v = verdictOf(review.note);
  if (!v || !v.pass) return false;
  const author = seat(proposal.author) || authorOf(review.note);
  return !!author && v.by !== author;
}

/**
 * Auto-review by a second seat (idea-8498).
 * When a hand-in is ready to land, offer a review job to a different seat than the author.
 * The author cannot review their own. A recorded pass makes the change ready to land.
 */
import { prOf } from './team-busy.js';

const clean = (s, n = 200) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

/** Who handed this in? Reads "review by team:<name>" note; falls back to handIn.author. */
export function authorOf(handIn) {
  const note = String((handIn && handIn.note) || '');
  const m = /^review by team:([^�]+?)\s*�/.exec(note);
  return clean(m ? m[1] : (handIn && handIn.author) || '', 80);
}

/** Pick a second seat: first active seat whose name differs from author. */
export function pickReviewer(handIn, seats) {
  const author = authorOf(handIn).toLowerCase();
  for (const s of seats || []) {
    const name = clean(s && (s.name || s), 80);
    if (!name) continue;
    if (name.toLowerCase() === author) continue;
    if (s && s.off) continue;
    return name;
  }
  return '';
}

/** File a review job for a fixture hand-in to a second seat. */
export function fileReviewJob(handIn, seats, now = Date.now()) {
  const author = authorOf(handIn);
  const reviewer = pickReviewer(handIn, seats);
  if (!author) return { ok: false, reason: 'no author' };
  if (!reviewer) return { ok: false, reason: 'no second seat available' };
  const pr = handIn && handIn.pr ? String(handIn.pr) : (prOf(handIn && handIn.note) || { url: '' }).url || '';
  const jobId = clean(handIn && handIn.id || handIn && handIn.job || 'job', 80);
  const target = 'review:' + jobId;
  const ask = 'Review the hand-in ' + pr + ' (job ' + jobId + '): run its tests and review gates, then record pass or what to fix. Author: ' + author + '.';
  return {
    ok: true,
    reviewJob: {
      id: 'rev-' + Number(now).toString(36),
      target,
      kind: 'review',
      author,
      reviewer,
      handIn: jobId,
      pr,
      ask: clean(ask, 400),
      state: 'queued',
    },
  };
}

/** Author cannot review their own hand-in. */
export function canReview(handIn, reviewer) {
  const author = authorOf(handIn).toLowerCase();
  const who = clean(reviewer, 80).toLowerCase();
  return !!who && !!author && who !== author;
}

/** Record a review verdict. On pass, the change is ready to land. */
export function recordReview(reviewJob, verdict) {
  const pass = !!(verdict && verdict.pass);
  return {
    ...reviewJob,
    state: pass ? 'ready-to-land' : 'changes-requested',
    readyToLand: pass,
    verdict: {
      pass,
      by: clean(verdict && verdict.by || reviewJob && reviewJob.reviewer || '', 80),
      note: clean(verdict && verdict.note || '', 300),
    },
  };
}

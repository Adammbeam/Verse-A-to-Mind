// Retries for a runner step that is safe to do twice. A step that posts, comments or opens a
// pull request is not retried: a second try could do the thing twice. The agent already holds
// send, pay and delete for a yes (lib/agent-core.js needsYes), and every automation run is logged.
const ONCE = new Set(['github.pr', 'github.comment', 'http.post', 'team.post', 'watch']);

/** wait before try n+1: 250ms, 500ms, 1s, 2s, then 8s at most. Pure. */
export function retryWait(attempt) {
  const n = Math.max(0, Number(attempt) || 0);
  return Math.min(8000, 250 * (2 ** n));
}

/** true when this failure is worth another try. Pure. */
export function canRetry(action, err, attempt, max = 3) {
  if (ONCE.has(action) || attempt >= max - 1) return false;
  const s = String((err && (err.status || err.message)) || err || '');
  return /\b(429|502|503|504)\b|timeout|network|fetch failed/i.test(s);
}

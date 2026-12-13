// A routine's latest result, for the inbox. The run log's text stays out: it can quote a URL or an error.
/** rows an inbox may show: time, name, ok, trigger. At most 30. Pure. */
export function inboxOf(runs, names = {}) {
  const who = names && typeof names === 'object' ? names : {};
  return (Array.isArray(runs) ? runs : []).slice(0, 30).map((r) => ({
    at: String(r && r.at || ''),
    name: String(who[r && r.rule_id] || 'routine').replace(/[\r\n]/g, ' ').slice(0, 80),
    ok: !!(r && (r.ok === true || r.ok === 1)),
    trigger: String(r && r.trigger || ''),
  }));
}

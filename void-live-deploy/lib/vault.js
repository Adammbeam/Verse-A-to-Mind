// Verse's deploy vault (owner, 2026-12-03: "build somewhere safe to keep the token in Verse so the agents can still use it").
// The Cloudflare deploy token lives ONLY as the encrypted Pages secret VERSE_DEPLOY_TOKEN (with VERSE_CF_ACCOUNT_ID beside it).
// It is never returned: a seated agent names an operation, the server makes the Cloudflare call, and the answer is scrubbed.
// This file is the pure part (no I/O): the allowed operations, the caps, the scrub, and the Cloudflare request each one makes.
export const PROJECT = 'a-to-mind';
export const API = 'https://api.cloudflare.com/client/v4';
export const TABLE = 'CREATE TABLE IF NOT EXISTS void_vault_log (at INTEGER NOT NULL, by TEXT NOT NULL, op TEXT NOT NULL, target TEXT, ok INTEGER NOT NULL, note TEXT)';
export const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// read = looks only; write = changes what is live. Caps are per hour across every seat, so a runaway agent cannot loop on the token.
export const OPS = {
  verify: { write: false },
  deployments: { write: false },
  retry: { write: true, needsId: true },
  rollback: { write: true, needsId: true },
};
export const CAPS = { read: 60, write: 6, perHour: 3600 * 1000 };

/** the Cloudflare request an operation makes. -> { method, path } or null. Pure. */
export function requestFor(op, account, id = '') {
  const base = `/accounts/${account}/pages/projects/${PROJECT}`;
  if (op === 'verify') return { method: 'GET', path: `/accounts/${account}/tokens/verify` };
  if (op === 'deployments') return { method: 'GET', path: `${base}/deployments?env=production&per_page=8` };
  if (op === 'retry') return { method: 'POST', path: `${base}/deployments/${id}/retry` };
  if (op === 'rollback') return { method: 'POST', path: `${base}/deployments/${id}/rollback` };
  return null;
}
/** is this operation over its hourly cap? `counts` = { read, write } already used in the last hour. Pure. */
export const overCap = (op, counts) => (OPS[op].write ? counts.write >= CAPS.write : counts.read >= CAPS.read);

/** remove the token (and anything token-shaped) from text on its way out. Pure. */
export function scrub(text, secrets = []) {
  let s = String(text == null ? '' : text);
  for (const v of secrets) if (v && String(v).length >= 8) s = s.split(String(v)).join('[hidden]');
  return s.replace(/\b(?:cf[a-z]{1,2}_|vt1\.|vr1\.)[A-Za-z0-9._-]{16,}/g, '[hidden]').replace(/\b[A-Za-z0-9_-]{40}\b/g, (m) => (/\d/.test(m) && /[A-Za-z]/.test(m) ? '[hidden]' : m));
}
/** a Cloudflare answer, cut down to what an agent needs. Never a header, never a request body. Pure. */
export function shape(op, j, secrets = []) {
  const ok = !!(j && j.success);
  const errors = ((j && j.errors) || []).map((e) => scrub(e && e.message, secrets).slice(0, 160));
  const r = (j && j.result) || null;
  const dep = (d) => ({ id: d.id, env: d.environment, at: d.created_on, stage: d.latest_stage && d.latest_stage.name, status: d.latest_stage && d.latest_stage.status, branch: d.deployment_trigger && d.deployment_trigger.metadata && d.deployment_trigger.metadata.branch, message: scrub(d.deployment_trigger && d.deployment_trigger.metadata && d.deployment_trigger.metadata.commit_message, secrets).slice(0, 120) });
  let out = null;
  if (ok && op === 'verify') out = { tokenStatus: r && r.status };
  else if (ok && op === 'deployments') out = { deployments: (Array.isArray(r) ? r : []).slice(0, 8).map(dep) };
  else if (ok) out = { deployment: r && r.id ? dep(r) : null };
  return { ok, errors, ...(out || {}) };
}

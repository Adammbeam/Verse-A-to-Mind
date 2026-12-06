// Off-box seat for tools/verse-runner.mjs. A Worker cannot import that file: it uses node:fs and node:child_process.
// pendingChange stays in lockstep with nextChange (tools/runner-offbox.test.mjs fails if they drift).
// Secret values are never logged. Callers pass names through missingSecrets and values only into the container env.

export const SEAT = 'verse-runner';
export const REQUIRED_SECRETS = ['VOID_OWNER_TOKEN', 'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID'];
export const OPTIONAL_SECRETS = ['GITHUB_MIRROR_TOKEN', 'CODE_URL', 'PAGES_PROJECT', 'HEALTH_URL'];
export const CONTAINER_ENV = [...REQUIRED_SECRETS, ...OPTIONAL_SECRETS];
export const BOOT_MS = 60 * 1000;
export const INACTIVITY_MS = 30 * 60 * 1000;

/** Same choice as nextChange in tools/verse-runner.mjs: oldest-named cr/* whose latest check is not green or running. */
export function pendingChange(status, only = null) {
  const latest = new Map();
  for (const c of (status && status.checks) || []) {
    const key = c.ref + ' ' + c.sha, old = latest.get(key);
    if (!old || c.at >= old.at) latest.set(key, c);
  }
  const done = new Set([...latest].filter(([, c]) => c.state === 'green' || c.state === 'running').map(([key]) => key));
  return ((status && status.changes) || []).filter((r) => !only || r.name === 'refs/heads/' + only).filter((r) => !done.has(r.name + ' ' + r.sha)).sort((a, b) => (a.name < b.name ? -1 : 1))[0] || null;
}

/** Required secret NAMES that are unset. Never returns values. */
export function missingSecrets(env, required = REQUIRED_SECRETS) {
  const e = env || {};
  return required.filter((name) => !e[name]);
}

/** Env handed to the container. Allowlisted names only, so a stray binding cannot ride along. */
export function containerEnv(env) {
  const out = {}, e = env || {};
  for (const name of CONTAINER_ENV) if (e[name]) out[name] = e[name];
  return out;
}

/** True while this seat's container is up, or during the short boot window after start(). */
export function seatBusy({ running = false, until = 0, now = 0 } = {}) {
  return Boolean(running) || (Number.isFinite(until) && until > now);
}

/**
 * Whether this tick should start the one landing container.
 * running: the seat is already landing (container.running or the boot window).
 */
export function decideTick({ status = null, running = false, env = null, only = null } = {}) {
  const missing = missingSecrets(env);
  if (missing.length) return { start: false, why: 'missing ' + missing.join(', ') };
  if (running) return { start: false, why: 'runner already landing' };
  const cr = pendingChange(status || {}, only);
  if (!cr) return { start: false, why: 'no change request waiting' };
  return { start: true, why: 'change request waiting', ref: cr.name, sha: cr.sha };
}

/** One line safe to print. Uses the decision's why and ref, never an env value. */
export function publicLog(decision) {
  const d = decision || {};
  const ref = d.ref ? ' ' + String(d.ref).replace(/^refs\/heads\//, '') : '';
  return 'verse-runner-offbox:' + (d.start ? ' start' : ' skip') + ref + ' (' + (d.why || '') + ')';
}

/** ctx.container.start options for the default scheduling policy. Image and size come from wrangler. Internet is required. */
export function startOptions() {
  return { enableInternet: true };
}

/**
 * One tick of the seat, with I/O injected. Starts at most once: a busy seat does not call start.
 * start receives the allowlisted env and must not log it.
 */
export async function landOnce({ env, running = false, readStatus, start } = {}) {
  const decision = decideTick({ status: null, running, env });
  if (!decision.start && (running || decision.why.startsWith('missing '))) return decision;
  const status = await readStatus();
  const next = decideTick({ status, running: false, env });
  if (!next.start) return next;
  await start(containerEnv(env));
  return { ...next, started: true };
}

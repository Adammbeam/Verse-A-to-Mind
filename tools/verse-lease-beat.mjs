// The merge lease is three minutes. The check renews it from this file's own thread.
// Clone and the gates call spawnSync on the runner's thread. That call does not return to the
// event loop, so a setInterval on that same thread never fires, and the store refuses to extend
// a lease that has already expired (expires_at must still be in the future). A check longer than
// the lease then ends as "runner lease expired". This thread is not that thread, so the beat lands.
import { isMainThread, parentPort, workerData, Worker } from 'node:worker_threads';

export const LEASE_TTL_MS = 3 * 60 * 1000;
export const LEASE_BEAT_MS = 45 * 1000;
export const LEASE_EXPIRED = 'runner lease expired';
export const CLONE_STARTING = 'clone starting';
export const LANDING = 'landing';

/** Does the lease still hold after `blockedMs` of work that does not return to the event loop? Pure.
 *  sameThread: the renew timer shares that thread, so it cannot fire until the block ends. */
export function leaseHoldsDuringBlock({ ttlMs = LEASE_TTL_MS, blockedMs = 0, sameThread = true } = {}) {
  if (blockedMs < ttlMs) return true;
  return !sameThread;
}

/** Running checks whose lease is gone. A 'landing' row is a request, not a check that held the lease. Pure. */
export function expiredRuns(status) {
  if (status && status.lock) return [];
  const latest = new Map();
  for (const c of (status && status.checks) || []) {
    const key = c.ref + ' ' + c.sha, old = latest.get(key);
    if (!old || c.at >= old.at) latest.set(key, c);
  }
  return [...latest.values()].filter((c) => c.state === 'running' && c.summary !== LANDING);
}

/** Renew the lease from a thread the check's spawnSync cannot block. stop() ends it. */
export function startLeaseBeat({ url, key, token, ttlMs = LEASE_TTL_MS, everyMs = LEASE_BEAT_MS } = {}) {
  if (!url || !key || !token) return { stop: async () => {} };
  const worker = new Worker(new URL('./verse-lease-beat.mjs', import.meta.url), { workerData: { url, key, token, ttlMs, everyMs } });
  worker.unref();
  worker.on('error', () => {});
  return { stop: () => worker.terminate() };
}

async function renewLoop({ url, key, token, ttlMs, everyMs }) {
  const post = async () => {
    try {
      await fetch(url, {
        method: 'POST',
        headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'renew', branch: 'main', token, ttlMs }),
      });
    } catch (_) { /* the next beat tries; a missed beat must not kill the check */ }
  };
  const timer = setInterval(post, everyMs);
  if (timer.unref) timer.unref();
  parentPort.on('message', (m) => { if (m === 'stop') { clearInterval(timer); process.exit(0); } });
}

if (!isMainThread) renewLoop(workerData || {});

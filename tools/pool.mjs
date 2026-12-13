// The small pieces tools/checks.mjs runs its checks with: a gate that lets only so many child processes run at once (the number may
// change while it runs), an async spawn with the old timeout and output rules, and the report helpers. Pure checks (no browser, no
// network, no heavy lock) go through the gate side by side; browser checks run one after another beside them (tools/heavy.mjs
// still decides who holds the browser).
import { spawn } from 'node:child_process';
import { cpus, loadavg } from 'node:os';

/**
 * How many pure workers fit right now. cores: the machine's; load1: its one-minute load average (null when unknown); cap: the most one gate
 * ever runs; share: how many gates share the machine (runners side by side), so two runners do not each take every core.
 * A quiet machine gets min(cap, cores / share); a busy one gets what is left of its cores, never fewer than one. Pure.
 */
export function safeWorkers({ cores = 1, load1 = null, cap = 4, share = 1 } = {}) {
  const c = Math.max(1, Math.floor(Number(cores) || 1)), s = Math.max(1, Math.floor(Number(share) || 1));
  const mine = Math.max(1, Math.min(Math.max(1, Math.floor(Number(cap) || 1)), Math.ceil(c / s)));
  if (load1 == null || !Number.isFinite(Number(load1))) return mine;
  const free = Math.round(c - Number(load1));
  return Math.max(1, Math.min(mine, free));
}

/** how many pure checks may run at once: one per core up to 4, and one fewer while a browser check runs so it is not starved.
 *  live (optional): { load1, share, cap } makes it load-aware (VOID_POOL_SHARE / VOID_POOL_MAX are set by a runner that runs several gates side by side). */
export function poolSize(browserRunning, cores = cpus().length, live = null) {
  const n = live ? safeWorkers({ cores, load1: live.load1 ?? null, cap: live.cap ?? 4, share: live.share ?? 1 }) : Math.max(1, Math.min(4, cores));
  return browserRunning ? Math.max(1, n - 1) : n;
}
/** the live inputs for poolSize from this machine and the environment (read each time a slot frees, so a busy machine slows the pool down). */
export function livePool(env = process.env, load = () => loadavg()[0]) {
  let load1 = null; try { load1 = load(); } catch (_) {}
  return { load1, share: Number(env.VOID_POOL_SHARE) || 1, cap: Number(env.VOID_POOL_MAX) || 4 };
}

/**
 * A gate: gate(fn) runs fn() once fewer than limit() calls are running, first come first served, and resolves to what fn returns
 * (a throw rejects). limit is read every time a slot frees, so it can change while jobs wait. gate.poke() asks it to look again
 * (after the limit rose), gate.running() says how many run now.
 */
export function makeGate(limit) {
  const waiting = []; let running = 0;
  const pump = () => { while (waiting.length && running < Math.max(1, limit())) { const w = waiting.shift(); running++; w.fn().then(w.res, w.rej).finally(() => { running--; pump(); }); } };
  const gate = (fn) => new Promise((res, rej) => { waiting.push({ fn: async () => fn(), res, rej }); pump(); });
  gate.poke = pump; gate.running = () => running;
  return gate;
}

/**
 * Run the tasks (functions returning a promise) through the gate and resolve to their results in the order of the tasks,
 * whatever order they finished in. A task that throws becomes { error } at its place; the others still run.
 */
export async function runOrdered(tasks, gate) {
  return Promise.all(tasks.map((t) => gate(t).catch((error) => ({ error }))));
}

/** the old synchronous run, async: node <args>, same cwd, same timeout; out is stdout then stderr, trimmed, split in lines, node's warning lines dropped */
export function runNode(args, { cwd, timeout = 1800000, env } = {}) { // 30 min: the full bench takes about 20 on a slow shared machine
  return new Promise((done) => {
    const c = spawn(process.execPath, args, { cwd, timeout, env: env || process.env, stdio: ['ignore', 'pipe', 'pipe'] });
    let o = '', e = '';
    c.stdout.on('data', (d) => { o += d; }); c.stderr.on('data', (d) => { e += d; });
    const end = (ok) => done({ ok, out: (o + e).trim().split('\n').filter((l) => !/ExperimentalWarning|trace-warnings/.test(l)) });
    c.on('error', (err) => { e += String(err); end(false); });
    c.on('close', (code) => end(code === 0));
  });
}

/** the n slowest of [{ name, ms }], slowest first */
export function slowest(timings, n = 5) { return [...timings].sort((a, b) => b.ms - a.ms).slice(0, n); }

/** "12.3s" or "2m05s" */
export function fmtMs(ms) { const s = ms / 1000; return s < 90 ? s.toFixed(1) + 's' : Math.floor(s / 60) + 'm' + String(Math.round(s % 60)).padStart(2, '0') + 's'; }

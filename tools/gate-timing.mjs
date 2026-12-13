// Where a gate or a runner pass spends its time, and how many workers the machine can carry right now (owner, 2026-12-12: "can you build it to be
// better and faster?"). A phase is a named stretch of wall time; the list prints slowest first, so the cost is never a guess.
// Pure helpers; tools/merge-gate.mjs and tools/verse-runner.mjs print with them, tools/pool.mjs sizes its pool with safeWorkers.
import { fmtMs } from './pool.mjs';

/** a phase timer: time(name, fn) / timeSync(name, fn) record how long fn ran (even when it throws); add(name, ms) records one measured elsewhere. */
export function phaseTimer(now = () => Date.now()) {
  const list = [];
  const add = (name, ms) => { list.push({ name, ms: Math.max(0, Math.round(ms)) }); };
  const timeSync = (name, fn) => { const t = now(); try { return fn(); } finally { add(name, now() - t); } };
  const time = async (name, fn) => { const t = now(); try { return await fn(); } finally { add(name, now() - t); } };
  return { list, add, time, timeSync, total: () => list.reduce((n, p) => n + p.ms, 0) };
}

/** the phases as printable lines, slowest first, with each one's share of the total. Pure. */
export function fmtPhases(list, { top = 12 } = {}) {
  const rows = [...(list || [])].sort((a, b) => b.ms - a.ms), total = rows.reduce((n, p) => n + p.ms, 0) || 1;
  return rows.slice(0, top).map((p) => '  ' + fmtMs(p.ms).padStart(7) + '  ' + String(Math.round((100 * p.ms) / total)).padStart(3) + '%  ' + p.name);
}

export { safeWorkers } from './pool.mjs';

/** how many change requests a runner checks side by side: share the cores, back off when the machine is busy, at most max. Pure. */
export function runnerConcurrency({ want = 1, cores = 1, load1 = null, max = 4 } = {}) {
  const asked = want === 'auto' ? Math.max(1, Math.floor(cores / 4)) : Math.max(1, Math.floor(Number(want) || 1));
  const cap = Math.max(1, Math.min(max, asked));
  if (load1 == null || !Number.isFinite(Number(load1))) return cap;
  // each gate wants about a quarter of the cores (its pool is up to four); a machine already past its cores gets one at a time
  const room = Math.max(1, Math.floor((cores - Number(load1)) / 2));
  return Math.max(1, Math.min(cap, room));
}

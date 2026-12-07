#!/usr/bin/env node
// Memory & machine guard for Verse crew seats:
// 1. Live load/memory sampling + throttle gate + crew health board seat picker.
// 2. Lazy on-demand connector pool (starts on first use, shuts down when idle, caps active concurrency).
// 3. Stale-seat job lease reaper (returns jobs when a seat stops checking in).
// 4. Crash diary (appends short cause/fix notes to JSONL for Verse's learning loop).
// Tests: tools/memory-guard.test.mjs.
import os from 'node:os';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_BUSY_LOAD = 2.0;
const DEFAULT_CRIT_LOAD = 4.0;
const DEFAULT_BUSY_MEM = 15;
const DEFAULT_CRIT_MEM = 8;

export function sampleHealth({ cpus = os.cpus().length || 1, load1 = os.loadavg()[0] || 0, totalMem = os.totalmem(), freeMem = os.freemem(), seat = os.hostname(), now = Date.now() } = {}) {
  const cores = Math.max(1, Number(cpus) || 1);
  const loadPerCpu = Math.round((Math.max(0, Number(load1) || 0) / cores) * 100) / 100;
  const total = Math.max(1, Number(totalMem) || 1);
  const free = Math.max(0, Math.min(total, Number(freeMem) || 0));
  const freeMemPct = Math.round((free / total) * 1000) / 10;
  let status = 'healthy';
  if (loadPerCpu >= DEFAULT_CRIT_LOAD || freeMemPct <= DEFAULT_CRIT_MEM) status = 'critical';
  else if (loadPerCpu >= DEFAULT_BUSY_LOAD || freeMemPct <= DEFAULT_BUSY_MEM) status = 'busy';
  return { seat: String(seat || 'local'), cores, load1: Number(load1) || 0, loadPerCpu, freeMemPct, status, at: now };
}

export function shouldThrottle(health, { maxLoadPerCpu = DEFAULT_BUSY_LOAD, minFreeMemPct = DEFAULT_BUSY_MEM } = {}) {
  if (!health) return { throttle: true, reason: 'missing health sample' };
  if (health.loadPerCpu >= maxLoadPerCpu) return { throttle: true, reason: 'load/cpu ' + health.loadPerCpu + ' >= ' + maxLoadPerCpu };
  if (health.freeMemPct <= minFreeMemPct) return { throttle: true, reason: 'free memory ' + health.freeMemPct + '% <= ' + minFreeMemPct + '%' };
  return { throttle: false, reason: '' };
}

export function pickHealthiestSeat(seats, { now = Date.now(), staleMs = 5 * 60e3, maxLoadPerCpu = DEFAULT_BUSY_LOAD, minFreeMemPct = DEFAULT_BUSY_MEM } = {}) {
  const fresh = (Array.isArray(seats) ? seats : []).filter((s) => s && s.seat && (now - (Number(s.at) || 0)) <= staleMs && !shouldThrottle(s, { maxLoadPerCpu, minFreeMemPct }).throttle);
  fresh.sort((a, b) => a.loadPerCpu - b.loadPerCpu || b.freeMemPct - a.freeMemPct);
  return fresh[0] || null;
}

export function createLazyPool({ start, stop, idleMs = 5 * 60e3, maxActive = 3, nowFn = () => Date.now() }) {
  const active = new Map();
  async function evictOldestIfFull() {
    while (active.size >= maxActive) {
      let oldestName = null, oldestAt = Infinity;
      for (const [k, v] of active.entries()) { if (v.lastUsed < oldestAt) { oldestAt = v.lastUsed; oldestName = k; } }
      if (!oldestName) break;
      const entry = active.get(oldestName);
      active.delete(oldestName);
      if (stop) await stop(oldestName, entry.handle);
    }
  }
  return {
    async use(name) {
      const n = String(name || '').trim();
      if (!n) throw new Error('connector name required');
      const hit = active.get(n);
      if (hit) { hit.lastUsed = nowFn(); return hit.handle; }
      await evictOldestIfFull();
      const handle = await start(n);
      active.set(n, { handle, startedAt: nowFn(), lastUsed: nowFn() });
      return handle;
    },
    async reapIdle(now = nowFn()) {
      const stopped = [];
      for (const [k, v] of [...active.entries()]) {
        if (now - v.lastUsed >= idleMs) {
          active.delete(k);
          if (stop) await stop(k, v.handle);
          stopped.push(k);
        }
      }
      return stopped;
    },
    activeNames() { return [...active.keys()]; },
  };
}

export function reapStaleLeases(leases, { now = Date.now(), timeoutMs = 15 * 60e3 } = {}) {
  const returned = [], kept = [];
  for (const l of (Array.isArray(leases) ? leases : [])) {
    if (!l || !l.jobId) continue;
    const age = now - (Number(l.lastBeatMs) || 0);
    if (age >= timeoutMs) returned.push({ jobId: l.jobId, seat: l.seat || '', staleMs: age, reason: 'seat dark for ' + Math.round(age / 60000) + ' min' });
    else kept.push(l);
  }
  return { returned, kept };
}

const scrubNote = (s) => String(s || '').replace(/\b(?:Bearer\s+[A-Za-z0-9._-]{16,}|(?:ghp|sk_live|AIza)[A-Za-z0-9_-]{12,})\b/g, '[redacted]').trim().slice(0, 400);

export function recordCrash(diaryPath, { seat = os.hostname(), cause, fix = '', loadPerCpu = null, freeMemPct = null, now = Date.now() }) {
  const entry = {
    at: new Date(now).toISOString(),
    seat: String(seat || 'local').slice(0, 60),
    loadPerCpu: loadPerCpu == null ? null : Number(loadPerCpu),
    freeMemPct: freeMemPct == null ? null : Number(freeMemPct),
    cause: scrubNote(cause),
    fix: scrubNote(fix),
  };
  mkdirSync(dirname(diaryPath), { recursive: true });
  appendFileSync(diaryPath, JSON.stringify(entry) + '\n', 'utf8');
  return entry;
}

export function readCrashDiary(diaryPath, limit = 20) {
  if (!existsSync(diaryPath)) return [];
  const lines = readFileSync(diaryPath, 'utf8').split(/\r?\n/).filter(Boolean);
  const out = [];
  for (const l of lines.slice(-Math.max(1, Number(limit) || 20))) {
    try { out.push(JSON.parse(l)); } catch (_) { /* ignore malformed line */ }
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const h = sampleHealth();
  console.log(JSON.stringify({ ...h, throttle: shouldThrottle(h) }, null, 2));
}

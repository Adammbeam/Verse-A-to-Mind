// Tests for tools/memory-guard.mjs (health sampling, crew seat picker, lazy connector pool, dark-seat lease reaper, crash diary).
// Run: node --test tools/memory-guard.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { sampleHealth, shouldThrottle, pickHealthiestSeat, createLazyPool, reapStaleLeases, recordCrash, readCrashDiary } from './memory-guard.mjs';

test('sampleHealth, shouldThrottle, and pickHealthiestSeat route heavy jobs to the healthiest live seat', () => {
  const now = 1_700_000_000_000;
  const choked = sampleHealth({ seat: 'choked-box', cpus: 8, load1: 272, totalMem: 16e9, freeMem: 0.5e9, now });
  const healthy = sampleHealth({ seat: 'fresh-box', cpus: 8, load1: 1.6, totalMem: 16e9, freeMem: 8e9, now });
  const stale = sampleHealth({ seat: 'dark-box', cpus: 8, load1: 0.4, totalMem: 16e9, freeMem: 12e9, now: now - 10 * 60e3 });

  assert.equal(choked.status, 'critical');
  assert.equal(shouldThrottle(choked).throttle, true);
  assert.equal(healthy.status, 'healthy');
  assert.equal(shouldThrottle(healthy).throttle, false);
  assert.equal(pickHealthiestSeat([choked, stale, healthy], { now }).seat, 'fresh-box');
});

test('createLazyPool starts connectors on demand, caps concurrency, and shuts down idle connectors', async () => {
  let clock = 1000;
  const started = [], stopped = [];
  const pool = createLazyPool({
    start: async (n) => { started.push(n); return { id: n }; },
    stop: async (n) => { stopped.push(n); },
    idleMs: 5000,
    maxActive: 2,
    nowFn: () => clock,
  });

  await pool.use('db');
  clock = 2000;
  await pool.use('search');
  clock = 3000;
  await pool.use('browser'); // evicts oldest ('db') because maxActive = 2
  assert.deepEqual(started, ['db', 'search', 'browser']);
  assert.deepEqual(stopped, ['db']);
  assert.deepEqual(pool.activeNames(), ['search', 'browser']);

  clock = 7500; // 'search' is 5500ms idle, 'browser' is 4500ms idle
  const reaped = await pool.reapIdle(clock);
  assert.deepEqual(reaped, ['search']);
  assert.deepEqual(pool.activeNames(), ['browser']);
});

test('reapStaleLeases returns jobs claimed by dark seats', () => {
  const now = 1_700_000_000_000;
  const { returned, kept } = reapStaleLeases([
    { jobId: 'job-1', seat: 'frozen-pc', lastBeatMs: now - 20 * 60e3 },
    { jobId: 'job-2', seat: 'healthy-pc', lastBeatMs: now - 2 * 60e3 },
  ], { now, timeoutMs: 15 * 60e3 });
  assert.deepEqual(returned.map((r) => r.jobId), ['job-1']);
  assert.deepEqual(kept.map((k) => k.jobId), ['job-2']);
});

test('recordCrash and readCrashDiary persist secret-scrubbed freeze notes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'verse-crash-'));
  const file = join(dir, 'crash-diary.jsonl');
  try {
    const fakeTok = 'Bearer ' + 'x'.repeat(24); // secret-scan: ok
    recordCrash(file, { seat: 'box-1', loadPerCpu: 34, freeMemPct: 4.2, cause: '12 crash-looping connectors ' + fakeTok, fix: 'Removed unused connectors and enabled lazy start' });
    const entries = readCrashDiary(file, 5);
    assert.equal(entries.length, 1);
    assert.equal(entries[0].seat, 'box-1');
    assert.ok(!entries[0].cause.includes(fakeTok));
    assert.match(entries[0].cause, /\[redacted\]/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

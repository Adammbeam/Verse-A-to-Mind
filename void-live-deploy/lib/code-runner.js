// Sandboxed JS snippet runner (Node vm, no process/fs/network) + 5-field cron / plain-schedule planner
// that produces Verse's existing void.automation.v1 schedule rules (lib/automations.js).
// Tests: tools/code-runner.test.mjs.
import vm from 'node:vm';
import { SCHEMA, EVERY_MIN, EVERY_MAX } from './automations.js';

const MAX_CODE = 20000;
const DEFAULT_TIMEOUT = 1000;
const HARD_TIMEOUT = 5000;
const MAX_OUTPUT = 8192;
const BLOCKED_SNIPPET = /\b(?:process|require|child_process|worker_threads|globalThis|__proto__|prototype)\b|\bimport\s*\(|\bconstructor\s*\.\s*constructor\b/i;

export function runSnippet(code, { timeoutMs = DEFAULT_TIMEOUT, maxOutput = MAX_OUTPUT } = {}) {
  const src = String(code || '').trim();
  if (!src) return { ok: false, error: 'Give JavaScript code to run.' };
  if (src.length > MAX_CODE) return { ok: false, error: 'Code exceeds ' + MAX_CODE + ' characters.' };
  if (BLOCKED_SNIPPET.test(src)) return { ok: false, error: 'Blocked: snippet references host or escape primitives.' };
  const msLimit = Math.max(50, Math.min(HARD_TIMEOUT, Number(timeoutMs) || DEFAULT_TIMEOUT));
  const outCap = Math.max(256, Math.min(32768, Number(maxOutput) || MAX_OUTPUT));
  const logs = [];
  let bytes = 0, truncated = false;
  const pushLog = (...args) => {
    if (truncated) return;
    const line = args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ');
    if (bytes + line.length > outCap) { logs.push(line.slice(0, Math.max(0, outCap - bytes))); truncated = true; return; }
    bytes += line.length;
    logs.push(line);
  };
  const sandbox = Object.create(null);
  sandbox.console = Object.freeze({ log: pushLog, info: pushLog, warn: pushLog, error: pushLog });
  sandbox.Math = Math;
  sandbox.JSON = JSON;
  sandbox.Date = Date;
  const ctx = vm.createContext(sandbox, { codeGeneration: { strings: false, wasm: false } });
  const t0 = Date.now();
  try {
    const val = vm.runInContext('"use strict";\n' + src, ctx, { timeout: msLimit });
    const result = val === undefined ? null : typeof val === 'object' ? JSON.parse(JSON.stringify(val)) : val;
    return { ok: true, result, logs, truncated, ms: Date.now() - t0 };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e).slice(0, 240), logs, truncated, ms: Date.now() - t0 };
  }
}

function parseField(part, min, max) {
  const set = new Set();
  for (const tok of String(part || '').split(',')) {
    const stepM = /^(.+)\/(\d+)$/.exec(tok);
    const step = stepM ? Number(stepM[2]) : 1;
    const base = stepM ? stepM[1] : tok;
    if (!Number.isInteger(step) || step < 1) return null;
    let lo = min, hi = max;
    if (base !== '*') {
      const rangeM = /^(\d+)-(\d+)$/.exec(base);
      if (rangeM) { lo = Number(rangeM[1]); hi = Number(rangeM[2]); }
      else if (/^\d+$/.test(base)) { lo = Number(base); hi = stepM ? max : lo; }
      else return null;
    }
    if (lo < min || hi > max || lo > hi) return null;
    for (let v = lo; v <= hi; v += step) set.add(v);
  }
  return set.size ? set : null;
}

export function parseCron(expr) {
  const s = String(expr || '').trim().toLowerCase();
  const alias = { '@hourly': '0 * * * *', '@daily': '0 0 * * *', '@weekly': '0 0 * * 0', hourly: '0 * * * *', daily: '0 0 * * *' };
  let norm = alias[s] || s;
  const everyM = /^every\s+(\d+)\s*(m|min|mins|minutes|h|hr|hrs|hours)$/i.exec(norm);
  if (everyM) {
    const n = Number(everyM[1]), isH = /^h/i.test(everyM[2]);
    if (isH && n >= 1 && n <= 24) norm = '0 */' + n + ' * * *';
    else if (!isH && n >= 1 && n <= 59) norm = '*/' + n + ' * * * *';
  }
  const parts = norm.split(/\s+/);
  if (parts.length !== 5) return { ok: false, error: 'Cron must have 5 fields (min hour dom mon dow) or "every N minutes/hours".' };
  const min = parseField(parts[0], 0, 59);
  const hour = parseField(parts[1], 0, 23);
  const dom = parseField(parts[2], 1, 31);
  const mon = parseField(parts[3], 1, 12);
  const dow = parseField(parts[4], 0, 6);
  if (!min || !hour || !dom || !mon || !dow) return { ok: false, error: 'Invalid cron field values.' };
  return { ok: true, expr: norm, min, hour, dom, mon, dow };
}

export function nextRuns(expr, count = 5, fromDate = new Date()) {
  const parsed = parseCron(expr);
  if (!parsed.ok) return { ok: false, error: parsed.error, runs: [] };
  const cap = Math.max(1, Math.min(20, Number(count) || 5));
  const cur = new Date(fromDate instanceof Date ? fromDate.getTime() : Date.parse(String(fromDate)));
  if (Number.isNaN(cur.getTime())) return { ok: false, error: 'Invalid start date.', runs: [] };
  cur.setUTCSeconds(0, 0);
  cur.setUTCMinutes(cur.getUTCMinutes() + 1);
  const runs = [], maxSteps = 525600; // up to 1 year of minutes
  for (let i = 0; i < maxSteps && runs.length < cap; i++) {
    if (
      parsed.mon.has(cur.getUTCMonth() + 1) &&
      parsed.dom.has(cur.getUTCDate()) &&
      parsed.dow.has(cur.getUTCDay()) &&
      parsed.hour.has(cur.getUTCHours()) &&
      parsed.min.has(cur.getUTCMinutes())
    ) runs.push(cur.toISOString());
    cur.setUTCMinutes(cur.getUTCMinutes() + 1);
  }
  return { ok: true, expr: parsed.expr, runs };
}

export function toAutomationRule({ name, everyMinutes, noteText }) {
  const cleanName = String(name || '').trim().slice(0, 60);
  const every = Math.max(EVERY_MIN, Math.min(EVERY_MAX, Math.round(Number(everyMinutes) || EVERY_MIN)));
  const text = String(noteText || '').trim().slice(0, 400);
  if (!cleanName || !text) return { ok: false, error: 'name and noteText are required.' };
  return {
    ok: true,
    rule: { schema: SCHEMA, name: cleanName, enabled: true, when: { on: 'schedule', every }, do: [{ action: 'note', text }] },
  };
}

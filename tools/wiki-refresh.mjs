#!/usr/bin/env node
// The one missing step of the self-updating wiki (owner, 2026-11-28): fetch each watched page, hash it, and append a
// record only when the text actually changed. No model is called here, so a refresh with nothing new costs one request
// per URL and writes nothing.
//
//   node tools/wiki-refresh.mjs                 fetch every watch URL, append what changed
//   node tools/wiki-refresh.mjs --dry           say what would change, write nothing
//   node tools/wiki-refresh.mjs --topic <file>  another topic file
//
// raw is domains/inputs/wiki-<source>/records.jsonl, written only through tools/intake.mjs, so every line is
// hash-chained and an edit or a dropped line is caught by `node tools/intake.mjs verify`.
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { append } from './intake.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

/** The topic file, read strictly: `key: value` and `- item` lists under a key. Anything else is an error, not a guess. */
export function parseTopic(text) {
  const out = { watch: [] };
  let listKey = '';
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.replace(/\s+#.*$/, '');
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const item = line.match(/^\s*-\s+(.+?)\s*$/);
    if (item) {
      if (!listKey) throw new Error('a list item with no key above it: ' + line.trim());
      out[listKey].push(item[1]);
      continue;
    }
    const kv = line.match(/^([a-z_]+):\s*(.*)$/i);
    if (!kv) throw new Error('not a key or a list item: ' + line.trim());
    const [, k, v] = kv;
    if (v === '') { listKey = k; out[k] = []; } else { listKey = ''; out[k] = /^\d+$/.test(v) ? Number(v) : v; }
  }
  if (!out.topic) throw new Error('the topic file needs a topic');
  if (!out.watch.length) throw new Error('the topic file needs at least one watch URL');
  return out;
}

/** Visible text, whitespace collapsed. The hash is over this, so markup churn does not look like a change. */
export function textOf(html) {
  return String(html || '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/\s+/g, ' ')
    .trim();
}

export const hashOf = (text) => crypto.createHash('sha256').update(String(text || '')).digest('hex');

// The ledger: one visible file, so "when did this last change" is a read, not a re-fetch.
//   { version: 1, topic, sources: { <url>: { hash, at, changed, rev, state, status } } }
const ledgerFile = (dir = root) => path.join(dir, 'domains', 'inputs', 'sources.json');
const intakeFile = (topic, dir = root) => path.join(dir, 'domains', 'inputs', 'wiki-' + topic.topic, 'records.jsonl');

export function loadLedger(dir = root) {
  try {
    const j = JSON.parse(fs.readFileSync(ledgerFile(dir), 'utf8'));
    return { version: 1, topic: j.topic || '', sources: j.sources || {} };
  } catch { return { version: 1, topic: '', sources: {} }; }
}

export function saveLedger(ledger, dir = root) {
  const f = ledgerFile(dir);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const sorted = Object.fromEntries(Object.keys(ledger.sources).sort().map((k) => [k, ledger.sources[k]]));
  fs.writeFileSync(f, JSON.stringify({ version: 1, topic: ledger.topic, sources: sorted }, null, 2) + '\n');
}

/** Fetch one URL and say whether it is new, changed or unchanged. Pure apart from the fetch. */
export async function check(url, seen, { fetchImpl = fetch, at = new Date().toISOString() } = {}) {
  const r = await fetchImpl(url, { headers: { 'user-agent': UA, accept: 'text/html,*/*' }, redirect: 'follow', signal: AbortSignal.timeout(30000) });
  if (!r.ok) return { url, state: 'failed', why: 'HTTP ' + r.status };
  const text = textOf(await r.text());
  if (!text) return { url, state: 'failed', why: 'no text on the page' };
  const hash = hashOf(text);
  const before = seen[url] && seen[url].hash;
  const state = !before ? 'new' : before === hash ? 'unchanged' : 'changed';
  return { url, state, hash, text, at, before };
}

/**
 * One refresh pass. `--dry` reports without writing; otherwise new and changed pages are appended to raw and the
 * hash file is updated. Returns the results so a caller (or a test) can assert on them.
 */
export async function refresh(topic, { dry = false, fetchImpl = fetch, now = new Date().toISOString(), dir = root } = {}) {
  const ledger = loadLedger(dir);
  ledger.topic = topic.topic;
  const results = [];
  for (const url of topic.watch) {
    const before = ledger.sources[url] || {};
    let r;
    try { r = await check(url, { [url]: before }, { fetchImpl, at: now }); } catch (e) { r = { url, state: 'failed', why: e.message }; }
    results.push(r);
    if (r.state === 'failed') { if (!dry) ledger.sources[url] = { ...before, at: now, state: 'failed', status: Number((r.why || '').replace(/\D+/g, '')) || 0 }; continue; }
    if (r.state === 'unchanged') { if (!dry) ledger.sources[url] = { ...before, at: now, state: 'unchanged', status: 200 }; continue; }
    if (dry) continue;
    const file = intakeFile(topic, dir);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (!fs.existsSync(file)) fs.writeFileSync(file, '');
    append(file, [{
      at: now,
      source: topic.source || 'wiki-' + topic.topic,
      url,
      hash: r.hash,
      keep: Number(topic.keep) || 4000,
      text: r.text.slice(0, Number(topic.keep) || 4000),
      verified: false,
      stale: false,
    }], { now });
    ledger.sources[url] = {
      hash: r.hash,
      at: now,
      changed: now,
      rev: (Number(before.rev) || 0) + 1,
      state: r.state,
      status: 200,
    };
  }
  if (!dry) saveLedger(ledger, dir);
  return results;
}

const WORD = { new: 'new', changed: 'changed', unchanged: 'unchanged', failed: 'failed' };

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const dry = args.includes('--dry');
  const at = args.indexOf('--topic');
  const file = at >= 0 ? args[at + 1] : path.join(root, 'domains', 'wiki', 'topic.yaml');
  const topic = parseTopic(fs.readFileSync(file, 'utf8'));
  const results = await refresh(topic, { dry });
  for (const r of results) console.log((WORD[r.state] || r.state).padEnd(10) + r.url + (r.why ? '  (' + r.why + ')' : ''));
  const n = results.filter((r) => r.state === 'new' || r.state === 'changed').length;
  const failed = results.filter((r) => r.state === 'failed').length;
  console.log('\n' + topic.topic + ': ' + n + ' to write, ' + results.filter((r) => r.state === 'unchanged').length + ' unchanged, ' + failed + ' failed' + (dry ? ' (dry run, nothing written)' : ''));
  if (failed === results.length) process.exit(1);
}

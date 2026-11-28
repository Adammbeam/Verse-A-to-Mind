#!/usr/bin/env node
// Verse's own coding agent (owner, 2026-10-28: "make verse a coding agent"). The default "verse" brain of tools/verse-loop.mjs
// for a red check or the top of docs/NEXT.md, anywhere in the repo; tools/propose-fix.mjs stays the brain for skill probes.
// A plain agent loop on the free model stack: Verse's own model first (the site's binding, /api/coder, VOID_OWNER_TOKEN), then Workers AI
// over the REST API (CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID), GitHub Models (GH_MODELS_TOKEN), OpenRouter,
// Groq, Gemini and Cerebras, whichever keys the environment holds. Keys come from the environment only and never reach a check.
// The model answers each turn with one JSON tool call: list, read, search, edit (a unified diff), check (one named check), finish.
// The limits, each enforced here and not left to the model:
//   a cap on turns and on tokens; edits only inside the repo, never .env*, .github/workflows, secrets, .git or the loop's own
//   guards; patch-guard (void-live-deploy/lib/patch-guard.js) on every edited source file; a test-weakening guard on tests and on
//   the scripts the checks run (fewer assertions or cases, a skip, an early exit: refused, never deleted); and before finishing,
//   Verse's review (tools/review-pr.mjs --gate) and the loop's key scan on its own diff. A refused or capped run puts every file
//   it touched back the way it found it.
//   The read spiral (2026-11-17, three laps paused the loop): a free model that re-reads the same file every turn
//   (watch-build.js, photos.js, recipe.js) never edits, reaches the turn cap with nothing, and three such laps pause the loop for
//   6 hours. Two guards here: a file range already read in this run is not read again (like the same-miss search guard, #2610),
//   and after LIMITS.reads turns in a row with no edit and no check the run stops early (read-cap) instead of spending the cap.
//   A stopped lap's JSON also carries `spent` (turns per tool and the top one), so the miss board can rank the read spirals that
//   remain (frontier #43).
//   node tools/verse-coder.mjs (--prompt-file <f> | --task "<text>") [--repo <dir>] [--checks <file>] [--target <check>]
//                              [--max-turns 30] [--max-tokens 250000]
// Exit 0: done, the change is left in the tree. 3: nothing to change or gave up. 4: no model key. 5: a cap. 6: no model answered.
// The last line printed is JSON: { outcome, why, turns, tokens, files, provider, spent }.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, unlinkSync, realpathSync, mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { resolve, join, relative, sep, dirname, isAbsolute } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { guardPatch, kindOf } from '../void-live-deploy/lib/patch-guard.js';
import { FREE_MODEL, GEMINI_MODELS } from '../void-live-deploy/lib/models.js';
import { scanDiff, DEFAULT_CHECKS } from './verse-loop.mjs';
import { BUILD_OUTPUTS } from './generated.mjs';
import { charterPrompt } from './charter.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const LIMITS = { turns: 30, tokens: 250000, out: 6000, finishTries: 3, reads: 12 };
/** where a lap should start (AGENTS.md "Where things live"). Sent every turn, because a free model that searches
 *  the whole repo first spends the turn cap on "no match" (#2610, the fifth pause since #2506). */
export const WHERE_LIVE = 'Where things live (AGENTS.md): a skill is void-live-deploy/skills/<name>.js and void-live-deploy/skills/order/<rank>-<name> (void-live-deploy/skills/index.json is generated, never edit it); page logic is void-live-deploy/lib/<name>.js and void-live-deploy/<name>/index.html; a tool or test is tools/<name>.mjs; a workflow is .github/workflows/ (read, never edit). The map is docs/MAP.md. Read one of these before searching the whole repo.';
/** a file longer than this is not sent from line 1: the model gets an outline and asks for a region (void.html is about 690 KB). */
export const HUGE = 400;
/** one read: this many lines from `from`, and at most this many characters (a read was 300 lines and 16,000 characters, which with two
 *  whole fresh results made each late turn cost about 15,000 tokens). */
export const READ = Object.freeze({ lines: 150, chars: 6000 });
export const EXIT = { done: 0, nothing: 3, 'no-model': 4, 'turn-cap': 5, 'token-cap': 5, 'read-cap': 5, 'model-down': 6, error: 1 };
/** the tools that change the tree. A turn that uses one is not a read-only turn, and it lets the model read a file again
 *  (a failed diff says "read the file again"): the spiral is reads with no attempt to change anything (2026-11-17). */
export const WRITERS = new Set(['edit', 'patch', 'replace', 'split']);

// ---- the free model stack ----
/** the providers the environment has keys for, in order. Pure: keys stay in the returned objects, never in a log line. */
export function providersFrom(env = process.env) {
  const out = [];
  // An optional local Ollama backend for a crew agent with no cloud key. Opt-in only: without OLLAMA_MODEL the
  // production stack below is exactly as it was. VERSE_CODER_OLLAMA_ONLY=1 keeps every prompt on this machine,
  // and with no model name it selects nothing rather than a cloud provider.
  const localOnly = env.VERSE_CODER_OLLAMA_ONLY === '1';
  const local = env.VERSE_CODER_OLLAMA_MODEL || env.OLLAMA_MODEL;
  let localProvider = null;
  if (local) {
    const base = String(env.OLLAMA_BASE || 'http://127.0.0.1:11434').replace(/\/+$/, '');
    if (!/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(base)) throw new Error('OLLAMA_BASE must name a local address, never a remote host');
    localProvider = { name: 'ollama', model: local, key: 'local-llm', url: base + '/v1/chat/completions', shape: 'openai', probe: base + '/api/tags' };
    if (localOnly) return [localProvider];
  } else if (localOnly) return [];
  // Verse's own model on the site's binding (functions/api/coder.js, the owner token): needs no Workers AI permission on any API token
  if (env.VOID_OWNER_TOKEN) out.push({ name: 'verse', model: FREE_MODEL, key: env.VOID_OWNER_TOKEN, url: String(env.VOID_SITE || 'https://a-to-mind.com').replace(/\/+$/, '') + '/api/coder', shape: 'workers' });
  // the key Verse minted for this run (tools/key-keeper.mjs, Workers AI only, expires in hours) first, else the old repo secret
  const cfKey = env.CLOUDFLARE_AI_TOKEN || env.CLOUDFLARE_API_TOKEN;
  if (cfKey && env.CLOUDFLARE_ACCOUNT_ID) out.push({ name: 'workers-ai', model: env.VERSE_CODER_CF_MODEL || FREE_MODEL, key: cfKey,
    url: 'https://api.cloudflare.com/client/v4/accounts/' + encodeURIComponent(env.CLOUDFLARE_ACCOUNT_ID) + '/ai/run/' + (env.VERSE_CODER_CF_MODEL || FREE_MODEL), shape: 'workers' });
  // GitHub Models (a free pool that needs no key to fetch: the workflow's own token with `models: read`); unverified against GitHub's docs from the sandbox, a refusal shows in the run log
  // GitHub Models is gone: GitHub retired it on 2026-07-30 (docs.github.com/en/rest/models/inference), and its old endpoint answers 200 "OK" to every call
  const oa = (name, key, url, model) => { if (env[key]) out.push({ name, model, key: env[key], url, shape: 'openai' }); };
  oa('openrouter', 'OPENROUTER_API_KEY', 'https://openrouter.ai/api/v1/chat/completions', env.VERSE_CODER_OPENROUTER_MODEL || 'qwen/qwen3-coder:free');
  // Groq's free plan (2026-11-20) serves qwen3.8-27b; llama-3.3-70b-versatile moved to Contact Sales. The coder skips OpenAI's open-weight models.
  oa('groq', 'GROQ_API_KEY', 'https://api.groq.com/openai/v1/chat/completions', env.VERSE_CODER_GROQ_MODEL || 'qwen/qwen3.8-27b');
  oa('gemini', 'GEMINI_API_KEY', 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', env.VERSE_CODER_GEMINI_MODEL || GEMINI_MODELS[0]);
  oa('cerebras', 'CEREBRAS_API_KEY', 'https://api.cerebras.ai/v1/chat/completions', env.VERSE_CODER_CEREBRAS_MODEL || 'qwen-3-coder-480b');
  // The cloud filter stays on the cloud entries. A local model the seat named is kept even when that filter would drop it.
  const cloud = out.filter((p) => !/gpt-oss/i.test(p.model));
  return localProvider ? [localProvider, ...cloud] : cloud;
}
export const KEY_NAMES = ['VOID_OWNER_TOKEN (Verse\'s own model, /api/coder)', 'CLOUDFLARE_AI_TOKEN (minted by tools/key-keeper.mjs) or CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID', 'OPENROUTER_API_KEY', 'GROQ_API_KEY', 'GEMINI_API_KEY', 'CEREBRAS_API_KEY', 'OLLAMA_MODEL (optional local Ollama model: no key)'];

/** a reply body as JSON. It reads the body once as text, then tries JSON, then a server-sent-event stream (data: lines).
 * A 2xx that is neither says what came back first (status, type, size), never its body, so a 90-character note still holds the cause. */
export async function readReply(r) {
  const type = String((r.headers && typeof r.headers.get === 'function' && r.headers.get('content-type')) || 'no type').split(';')[0].trim().slice(0, 40);
  const bad = (n) => ({ notJson: (r.status || 'ok') + ' ' + type + (n == null ? '' : ' ' + n + 'B') + ' not JSON' });
  if (typeof r.text !== 'function') { try { return await r.json(); } catch (_) { return bad(null); } }
  let t; try { t = await r.text(); } catch (_) { return bad(null); }
  const s = String(t || '').replace(/^\uFEFF/, '').trim();
  try { return JSON.parse(s); } catch (_) { /* not one JSON value */ }
  if (/^(data|event|id):/m.test(s)) {
    let text = '', usage = null, any = false;
    for (const line of s.split(/\r?\n/)) {
      const m = line.match(/^data:\s?(.*)$/); if (!m || m[1].trim() === '[DONE]') continue;
      let o; try { o = JSON.parse(m[1]); } catch (_) { continue; }
      any = true;
      const c = o && o.choices && o.choices[0];
      if (c && c.delta && typeof c.delta.content === 'string') text += c.delta.content;
      else if (c && c.message && typeof c.message.content === 'string') text += c.message.content;
      else if (typeof o.response === 'string') text += o.response;
      if (o && o.usage) usage = o.usage;
    }
    if (any) return { choices: [{ message: { content: text } }], usage: usage || undefined };
  }
  // a body of 64 bytes or less with no markup is no page: show it, escaped, key-like runs masked, so "200 text/plain 2B" says which 2 bytes
  const n = Buffer.byteLength(s);
  return n <= 64 && !/[<>]/.test(s) ? { notJson: bad(n).notJson + ' ' + JSON.stringify(s.replace(/[A-Za-z0-9_\-]{20,}/g, '[masked]')) } : bad(n);
}

/** a model function over the providers: each call tries them in order from the last one that answered; a 429, a timeout, or an empty answer moves on.
 *  When none of the free providers answer, one paid call (pay:true on /api/coder) runs and its cents are kept on the function. */
export function stackModel(providers, { fetchImpl = fetch, timeoutMs = 120000, maxOut = 4096 } = {}) {
  let at = 0;
  const fn = async (messages) => {
    const errs = [];
    const noteOf = async (r) => {
      if (typeof r.text !== 'function') return '';
      try {
        const t = await r.text();
        let j = null; try { j = JSON.parse(t); } catch (_) { /* a plain sentence */ }
        const e = j && j.errors && j.errors[0];
        if (e && (e.code || e.message)) return ' ' + [e.code, String(e.message || '').slice(0, 80)].filter(Boolean).join(' ');
        if (t && t.length <= 80 && !/[<>]/.test(t)) return ' ' + t.replace(/[A-Za-z0-9_-]{20,}/g, '[masked]').replace(/\s+/g, ' ').trim();
      } catch (_) { /* status alone */ }
      return '';
    };
    const accept = (p, j, i) => {
      if (j && j.notJson) { errs.push(p.name + ' ' + j.notJson); return null; }
      const x = p.shape === 'workers' ? (j && j.result) || {} : j || {};
      const text = typeof x.response === 'string' ? x.response : x.response ? JSON.stringify(x.response) : String((x.choices && x.choices[0] && x.choices[0].message && x.choices[0].message.content) || '');
      if (!text.trim()) { errs.push(p.name + ' empty'); return null; }
      at = i; fn.last = p.name + ' ' + ((j && j.model) || p.model);
      if (j && j.paid) fn.paid = true;
      if (j && j.cents) fn.cents = (fn.cents || 0) + Number(j.cents);
      const u = x.usage || (j && j.usage) || {};
      return { text, tokens: u.total_tokens || 0 };
    };
    // A local provider refuses redirects: fetch would otherwise resend the prompt to wherever a loopback server points.
    const post = (p, body) => fetchImpl(p.url, { method: 'POST', redirect: p.probe ? 'error' : 'follow', signal: AbortSignal.timeout(timeoutMs), headers: { ...(p.headers || {}), authorization: 'Bearer ' + p.key, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    for (let k = 0; k < providers.length; k++) {
      const i = (at + k) % providers.length, p = providers[i];
      try {
        // only a local, opt-in provider has a probe: no request leaves this machine just to check a model
        if (p.probe) {
          const up = await fetchImpl(p.probe, { redirect: 'error', signal: AbortSignal.timeout(Math.min(timeoutMs, 2000)) });
          if (!up.ok) { errs.push(p.name + ' not running'); continue; }
        }
        const body = p.shape === 'workers'
          ? { messages, max_tokens: maxOut, reasoning_effort: 'low', chat_template_kwargs: { enable_thinking: false } }
          : { model: p.model, messages, max_tokens: maxOut, temperature: 0.2 };
        const r = await post(p, body);
        if (!r.ok) { errs.push(p.name + ' ' + r.status + await noteOf(r)); continue; }
        const got = accept(p, await readReply(r), i);
        if (got) return got;
      } catch (e) { errs.push(p.name + ' ' + String((e && e.name) || e)); }
    }
    const verse = errs.length && providers.find((p) => p.name === 'verse');
    if (verse) {
      try {
        const r = await post(verse, { messages, max_tokens: maxOut, reasoning_effort: 'low', chat_template_kwargs: { enable_thinking: false }, pay: true });
        if (!r.ok) errs.push('verse paid ' + r.status + await noteOf(r));
        else { const got = accept(verse, await readReply(r), providers.indexOf(verse)); if (got) return got; }
      } catch (e) { errs.push('verse paid ' + String((e && e.name) || e)); }
    }
    return { error: 'no model answered (' + errs.join(', ') + ')' };
  };
  return fn;
}

// ---- the tool call ----
/** the first JSON object in a reply, with an edit's diff taken from a ```diff block when the JSON leaves it out. Pure. */
export function parseAction(text) {
  const s = String(text || '');
  const start = s.indexOf('{');
  if (start < 0) return { error: 'no JSON object in the reply' };
  let depth = 0, inStr = false, esc = false, end = -1;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true; else if (c === '{') depth++; else if (c === '}' && --depth === 0) { end = i; break; }
  }
  if (end < 0) return { error: 'the JSON object never closes' };
  let a; try { a = JSON.parse(s.slice(start, end + 1)); } catch (e) { return { error: 'the JSON does not parse: ' + e.message }; }
  if (!a || typeof a.tool !== 'string') return { error: 'the JSON has no "tool"' };
  const args = a.args && typeof a.args === 'object' ? { ...a.args, ...a } : a;
  if (args.tool === 'edit' && !args.diff) { const m = s.slice(end).match(/```(?:diff|patch)?\n([\s\S]*?)```/); if (m) args.diff = m[1]; }
  return args;
}

// ---- where it may write ----
const SELF = ['tools/verse-coder.mjs', 'tools/verse-loop.mjs', 'tools/verse-loop.checks.json', 'void-live-deploy/lib/patch-guard.js'];
/** why a path is off limits for this agent, or ''. Pure apart from resolving symlinks of what already exists. */
export function pathRefusal(p, root, { write = false } = {}) {
  if (typeof p !== 'string' || !p.trim() || p.includes('\0')) return 'no path';
  if (isAbsolute(p) || /^~/.test(p)) return p + ' is not a path inside the repo';
  const abs = resolve(root, p), rel = relative(root, abs);
  if (!rel && !write) return '';
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) return p + ' is outside the repo';
  let real = abs; for (let q = abs; q !== dirname(q); q = dirname(q)) if (existsSync(q)) { try { real = join(realpathSync(q), relative(q, abs)); } catch (_) { /* unreadable: judged by name */ } break; }
  const rr = relative(realpathSync(root), real); if (rr.startsWith('..') || isAbsolute(rr)) return p + ' leads outside the repo';
  const r = rel.split(sep).join('/');
  if (/(^|\/)\.git(\/|$)/.test(r)) return r + ' is git\'s own';
  if (/(^|\/)node_modules(\/|$)/.test(r)) return r + ' is installed code';
  if (/(^|\/)\.env(?!\.example$)(\.|$)/i.test(r) || /(^|\/)\.dev\.vars/i.test(r)) return r + ' holds secrets: never';
  // a workflow is read like any file (a repair of a red loop starts from what it runs: #2252, where a lap spent its 30 turns asking to read
  // .github/workflows/propose-fix.yml), and never written
  if (write && /^\.github\/(workflows|actions)\//.test(r)) return r + ' is a workflow: never';
  if (/(^|\/)(secrets?|credentials?)(\/|\.|$)/i.test(r) || /\.(pem|key|p12|pfx|keystore|jks)$/i.test(r) || /(^|\/)id_(rsa|ed25519|ecdsa|dsa)/.test(r)) return r + ' looks like a secret: never';
  if (write && SELF.includes(r)) return r + ' is one of the loop\'s own guards: never';
  if (write && BUILD_OUTPUTS.includes(r)) return r + ' is generated by the deploy: never' + (r.endsWith('/skills/index.json') ? '. Edit void-live-deploy/skills/<name>.js and void-live-deploy/skills/order/<rank>-<name>' : '');
  return '';
}

/** the files a unified diff touches: [{ path, from, to, created, deleted }] and whether it is -p1. Pure. */
export function diffFiles(diff) {
  const lines = String(diff || '').split('\n'), out = [], heads = [];
  let refusal = '';
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^(rename|copy) (from|to) /.test(l)) refusal = 'renames and copies are not allowed: delete and add instead';
    if (/^GIT binary patch|^Binary files /.test(l)) refusal = 'binary patches are not allowed';
    if (l.startsWith('--- ') && lines[i + 1] && lines[i + 1].startsWith('+++ ')) heads.push([l.slice(4).replace(/\t.*$/, '').trim(), lines[i + 1].slice(4).replace(/\t.*$/, '').trim()]);
  }
  const p1 = heads.length > 0 && heads.every(([a, b]) => (a === '/dev/null' || a.startsWith('a/')) && (b === '/dev/null' || b.startsWith('b/')));
  const strip = (x) => (x === '/dev/null' ? null : p1 ? x.slice(2) : x);
  for (const [a, b] of heads) { const from = strip(a), to = strip(b); out.push({ path: to || from, from, to, created: !from, deleted: !to }); }
  return { files: out, p1, refusal };
}

// ---- the test-weakening guard ----
export const TEST_FILE = /(^|\/)(tests?|__tests__|spec)\/|(^|\/)test_[^/]*\.py$|_test\.(py|go|m?js)$|\.(test|spec)\.[cm]?[jt]sx?$/;
const count = (s, re) => (String(s || '').match(re) || []).length;
const ASSERT = /\b(assert(\.\w+)?|expect|should|t\.(ok|is|not|equal|deepEqual|true|false|throws|rejects|match|notOk|pass)|strictEqual|deepStrictEqual|assertEqual|assertTrue|assertFalse|assertIn|assertRaises)\s*\(|^\s*assert\s+/gm;
const CASES = /\b(test|it|describe|suite)\s*\(|^\s*def test_\w+/gm;
const SKIPS = /\.(skip|only|todo)\s*\(|\b(skip|todo|only)\s*:\s*(true|['"`])|\bx(it|describe|test)\s*\(|@pytest\.mark\.(skip|xfail)|unittest\.skip|\bif\s*\(\s*(false|0)\s*\)|\breturn\s*;?\s*\/\/\s*skip/g;
const EXITS = /process\.exit\(\s*0?\s*\)|sys\.exit\(\s*0?\s*\)|process\.exitCode\s*=\s*0/g;
const TRIVIAL = /assert(\.ok)?\(\s*(true|1|!0)\s*[,)]|expect\(\s*true\s*\)|assert\.equal\(\s*(\w+)\s*,\s*\5\s*\)|assert\s+True\b/g;
/** the ways an edit makes a test (or a check's script) weaker; [] when it does not. Pure. */
export function weakening(before, after) {
  if (after == null) return ['deletes the test'];
  const b = String(before || ''), a = String(after), why = [];
  if (count(a, ASSERT) < count(b, ASSERT)) why.push('fewer assertions (' + count(b, ASSERT) + ' to ' + count(a, ASSERT) + ')');
  if (count(a, CASES) < count(b, CASES)) why.push('fewer test cases (' + count(b, CASES) + ' to ' + count(a, CASES) + ')');
  if (count(a, SKIPS) > count(b, SKIPS)) why.push('adds a skip, only, todo or dead branch');
  if (count(a, EXITS) > count(b, EXITS)) why.push('adds an early clean exit');
  if (count(a, TRIVIAL) > count(b, TRIVIAL)) why.push('adds an assertion that cannot fail');
  return why;
}
/** the repo files the checks run (node tools/x.mjs, python3 y.py, sh z.sh): guarded like tests. Pure. */
export function checkScripts(checks) {
  const out = new Set();
  for (const c of checks || []) for (const m of String(c.cmd || '').matchAll(/(?:^|\s)((?:\.\/)?[\w./-]+\.(?:mjs|cjs|js|py|sh))\b/g)) out.add(m[1].replace(/^\.\//, ''));
  return out;
}

// ---- small helpers ----
const tail = (s, n = LIMITS.out) => { s = String(s || ''); return s.length > n ? '[...]\n' + s.slice(-n) : s; };
const head = (s, n = LIMITS.out) => { s = String(s || ''); return s.length > n ? s.slice(0, n) + '\n[... cut]' : s; };
const SECRET_ENV = /(_API_KEY|_TOKEN|_SECRET|SECRET_|PASSWORD|_KEY)$/i;
/** the environment without a single key: what checks and the review run with */
export const keyless = (env = process.env) => Object.fromEntries(Object.entries(env).filter(([k]) => !SECRET_ENV.test(k) && k !== 'NODE_TEST_CONTEXT')); // and a node --test run of its own
const git = (root, args, opts = {}) => spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20, ...opts });
const readOr = (p) => { try { return readFileSync(p, 'utf8'); } catch (_) { return null; } };

/** where a lap's brief starts its reference notes (tools/verse-loop.mjs buildPrompt) */
export const NOTES = '\n## docs/GATE-STANDARDS.md';
/** a brief without its opening charter copy (the system message has it). Pure over the charter text. */
export function withoutCharter(text, charter = charterPrompt()) {
  const t = String(text || ''), c = String(charter || '').trim();
  return c && t.startsWith(c) ? t.slice(c.length).replace(/^\s+/, '') : t;
}
export const WINDOW = Object.freeze({ messages: 16, fresh: 4, keep: 450, task: 6000, taskTurns: 2 });
/** what the model gets each turn: the system and the task, then the last WINDOW.messages turns, with each tool result older than the
 *  newest WINDOW.fresh messages cut to WINDOW.keep characters. Every turn sends the whole window again, so full old reads made the
 *  count grow with the square of the turns: a 250000-token run stopped near turn 12 of 30 with nothing shipped; now the newest WINDOW.fresh / 2 results stay whole.
 *  The task goes whole for the first WINDOW.taskTurns turns; after that a task longer than WINDOW.task characters keeps its head (the task
 *  itself comes first in a lap's brief, then the reference notes, docs/GATE-STANDARDS.md and docs/TAGTEAM.md) and the rest is cut, and
 *  an older turn of the model's own that is long (a whole new file as an edit) is cut like an old result. A lap's brief is about 11,000
 *  characters and was sent whole every turn: three laps in a row stopped at the token cap after 20 to 28 turns of reading (2026-11-05,
 *  issue 2234). Pure. */
export function windowOf(messages) {
  const m = Array.isArray(messages) ? messages : [];
  const rest = m.length > WINDOW.messages + 2 ? m.slice(-WINDOW.messages) : m.slice(2);
  const turns = m.filter((x) => x && x.role === 'assistant').length;
  // after the first turns the brief shrinks to what only it carries: the rules and the task. The system message already has the charter, so the
  // brief's second copy goes, and the reference notes at its end (docs/GATE-STANDARDS.md, docs/TAGTEAM.md: they grow with every game update)
  // go too; whatever is left is held to WINDOW.task. Sent whole every turn, the real brief ran the token cap out at turn 28 of 30 (2026-11-20).
  let task = m[1];
  if (m[1] && turns > WINDOW.taskTurns) {
    const body = withoutCharter(m[1].content), at = body.indexOf(NOTES);
    const head = at > 0 ? body.slice(0, at) : body, kept = head.slice(0, WINDOW.task);
    task = { ...m[1], content: kept + (kept.length < m[1].content.length ? '\n[... ' + (m[1].content.length - kept.length) + ' characters of the charter and reference notes cut after the first turns; the task is above]' : '') };
  }
  return [...m.slice(0, 1), ...(m.length > 1 ? [task] : []), ...rest.map((x, i) => (i < rest.length - WINDOW.fresh && x.content.length > WINDOW.keep
    ? x.role === 'user' ? { role: 'user', content: x.content.slice(0, WINDOW.keep) + '\n[... ' + (x.content.length - WINDOW.keep) + ' characters cut from an older result; read it again if you need it]' }
      : x.content.length > 4 * WINDOW.keep ? { role: x.role, content: x.content.slice(0, WINDOW.keep) + '\n[... ' + (x.content.length - WINDOW.keep) + ' characters cut from an older turn of yours]' } : x
    : x))];
}

export const BUDGET = Object.freeze({ warn: 0.4, last: 0.8 });
/** the line after a tool result once 40% of the budget (turns or tokens, whichever is further) is gone: how much is used and, with no edit
 *  yet, that the next answer is an edit; from 80%, that it is time to edit, or to check and finish. A run that read for 25 turns and never
 *  edited stopped at the token cap with nothing to ship (2026-10-29): the window kept the turns cheap, but nothing told the model the budget
 *  was running out. '' before 40%. Pure. */
export function budgetNote({ turns = 0, tokens = 0, limits = LIMITS, edited = false } = {}) {
  const used = Math.max(turns / limits.turns, tokens / limits.tokens);
  if (!(used >= BUDGET.warn)) return '';
  const where = 'turn ' + turns + ' of ' + limits.turns + ', ' + Math.min(100, Math.round((100 * tokens) / limits.tokens)) + '% of the token budget used';
  if (used >= BUDGET.last) return '\n[' + where + '. ' + (edited ? 'Run the check now, then finish: at the cap a change is kept only if the last check after the last edit passed.'
    : 'Nothing is changed yet, and a run with no edit ships nothing: answer with an edit now.') + ']';
  return '\n[' + where + (edited ? '.]' : ', and no edit yet. You have read enough: answer with an edit next, the smallest one that moves the task.]');
}

/** the turns as a short trail for a stop at a cap ("read a, search x, edit: the diff does not apply"), so the job note says where they went. Pure. */
export function trailOf(transcript, n = 12) {
  const t = Array.isArray(transcript) ? transcript.slice(-n) : [];
  return t.map((x) => [x.tool, x.path].filter(Boolean).join(' ') + (/^(refused|the diff|no such|no tool|no match|FAIL)/.test(String(x.result || '')) ? ': ' + String(x.result).split('\n')[0].slice(0, 60) : '')).join(', ');
}

/** how many turns a run spent on each tool, and the one it spent most on. The free-text trail above is capped at 12 turns and
 *  cannot be counted, so a stopped lap's note says the one tool it burned its turns on (the 2026-11-17 read spirals: watch-build.js,
 *  photos.js, recipe.js) and a reader can rank the spirals that remain (frontier #43). Pure. */
export function toolTally(transcript) {
  const list = Array.isArray(transcript) ? transcript : [], counts = {};
  for (const x of list) { const t = String((x && x.tool) || '?'); counts[t] = (counts[t] || 0) + 1; }
  const top = Object.keys(counts).sort((a, b) => counts[b] - counts[a] || a.localeCompare(b))[0] || '';
  return { counts, top, turns: list.length };
}

const MARK = /^(?:export\s+)?(?:async\s+)?function\s+\w+|^(?:export\s+)?class\s+\w+|^\s*<(?:h[12]|script|main)\b|^#{1,3} \S/;
/** structural lines of a big file: functions, classes, headings, script tags. Pure. */
export function outlineOf(text, limit = 60) {
  const lines = String(text || '').split('\n'), marks = [];
  for (let i = 0; i < lines.length && marks.length < limit; i++) if (MARK.test(lines[i])) marks.push((i + 1) + '\t' + lines[i].slice(0, 140));
  return { lines: lines.length, chars: String(text || '').length, marks };
}
/** matching windows with line numbers, skipping ahead past each window so a noisy pattern does not fill the turn. Pure. */
// a search pattern the model wrote: a regex on purpose, so it is not escaped. What can hang the run is a nested repeat ((a+)+, (x*)*,
// (a|aa)+) on a long line, so those are refused and each line is tried on its first 2,000 characters.
export const NESTED_REPEAT = /\((?:[^()\\]|\\.)*(?:[+*]|\{\d+,\d*\}|\|)(?:[^()\\]|\\.)*\)\s*(?:[+*]|\{\d+,\d*\})/;
/** a pattern the model meant as a regex (`fun\w+`, `tail|head`), not as a line of code. Parentheses and `+` are code. Pure. */
const REGEX_INTENT = /\\[dwsDSWbn]|\.\*|\||\^|\$/;
/** how to search. A free model pastes a line of code (`add(2, 2)`, `function add(a, b)`); as a regex the
 *  parentheses are a group, the search matches nothing, and the lap spends every turn on "no match" (#2610).
 *  Exact text is the search. A regex runs only when the pattern is written as one, and a nested repeat does not. Pure. */
export function searchShape(pattern) {
  const src = String(pattern == null ? '' : pattern).trim();
  if (!src) return { error: 'search needs a pattern: a word or a short exact line, not an empty search' };
  if (src.length > 200) return { error: 'bad pattern: longer than 200 characters; search for a shorter piece' };
  if (/^[.*+?^$]+$/.test(src)) return { error: 'search needs a word or a short line, not ' + JSON.stringify(src) };
  let regex = null;
  if (REGEX_INTENT.test(src) && !NESTED_REPEAT.test(src)) { try { RegExp(src); regex = src; } catch { regex = null; } } // void-review: ok (compile check only; ripgrep runs the search, and a nested repeat never reaches it)
  return { literal: src, regex };
}
/** words worth matching against a file name. The last path piece comes first (`.../add.js` -> add), and
 *  directory words that match half the repo (void, skills, tools) are skipped. Pure. */
const NAME_SKIP = new Set(['void', 'live', 'deploy', 'skills', 'tools', 'docs', 'index', 'json', 'html', 'test', 'order']);
export function nameTokens(pattern) {
  const src = String(pattern || ''), base = src.split('/').pop() || src;
  const words = (s) => (String(s).match(/[a-z0-9][a-z0-9-]{2,}/gi) || []).map((w) => w.toLowerCase());
  const skip = (w) => w.split('-').every((p) => NAME_SKIP.has(p));
  const kept = [...new Set([...words(base), ...words(src)])].filter((w) => w.length >= 3 && !skip(w));
  return (kept.length ? kept : words(base)).slice(0, 3);
}
export function regionsOf(text, pattern, { pad = 4, max = 6 } = {}) {
  const src = String(pattern == null ? '' : pattern);
  if (src.length > 200) return { error: 'bad pattern: longer than 200 characters; search for a shorter piece' };
  if (NESTED_REPEAT.test(src)) return { error: 'bad pattern: a repeat inside a repeated group (like (a+)+) can hang the search; use a plain word or one repeat' };
  let re; try { re = new RegExp(src, 'i'); } catch (e) { return { error: 'bad pattern: ' + e.message }; } // void-review: ok (the model's search is a regex by design; nested repeats and long patterns are refused above, lines are capped below)
  const lines = String(text || '').split('\n'), hits = [];
  for (let i = 0; i < lines.length && hits.length < max; i++) {
    if (!re.test(lines[i].slice(0, 2000))) continue;
    const a = Math.max(0, i - pad), b = Math.min(lines.length, i + pad + 1);
    hits.push((a + 1) + '-' + b + '\n' + lines.slice(a, b).map((l, k) => (a + k + 1) + '\t' + l).join('\n'));
    i = b - 1;
  }
  return { hits, lines: lines.length };
}
/** replace lines `from`..`to` (1-based, inclusive) with `next`. Pure. */
/** where "old" nearly is, for a replace that did not match (#2330: laps reached the turn cap on "no match", then read and searched
 *  the file again to find the lines). The window of the file, as long as "old", that is most like it: a line that is a line
 *  of "old" (its end spaces set aside) counts 3, a line that holds one of its words of 4 or more letters counts 1. The window
 *  comes with line numbers as read gives them, up to `max` lines, and says whether "old" is there once its spaces are set
 *  aside. '' when nothing of "old" is in the file. Pure. */
export function nearMiss(text, old, { max = 20 } = {}) {
  const lines = String(text || '').split('\n'), src = String(old || '');
  const want = new Set(src.split('\n').map((l) => l.trim()).filter(Boolean));
  const words = [...new Set(src.match(/[A-Za-z_$][\w$-]{3,}/g) || [])];
  if (!want.size || !lines.length) return '';
  const score = lines.map((l) => (want.has(l.trim()) ? 3 : words.some((w) => l.includes(w)) ? 1 : 0));
  const span = Math.max(1, src.split('\n').length);
  let best = 0, at = 0;
  for (let i = 0; i < lines.length; i++) {
    let n = 0; for (let j = i; j < Math.min(lines.length, i + span); j++) n += score[j];
    if (n > best) { best = n; at = i; }
  }
  if (!best) return '';
  const squash = (x) => x.replace(/\s+/g, ' ').trim();
  const spaces = squash(text).includes(squash(src)) ? ' It is in the file once spaces and line breaks are set aside.' : '';
  const from = Math.max(0, at - 1), to = Math.min(lines.length, at + Math.min(span, max) + 1);
  return 'The nearest lines are ' + (from + 1) + '-' + to + ' (copy the text after each tab).' + spaces + '\n' + lines.slice(from, to).map((l, k) => (from + k + 1) + '\t' + l).join('\n');
}

export function applyLines(text, from, to, next) {
  const ls = String(text || '').split('\n');
  const a = Math.floor(+from), b = Math.floor(+to);
  if (!Number.isFinite(a) || !Number.isFinite(b) || a < 1 || b < a || a > ls.length) return { error: 'from and to must be line numbers inside the file (from ' + a + ', to ' + b + ', file has ' + ls.length + ' lines)' };
  const end = Math.min(ls.length, b);
  const repl = String(next == null ? '' : next).replace(/\n$/, '').split('\n');
  return { text: ls.slice(0, a - 1).concat(repl, ls.slice(end)).join('\n'), from: a, to: end };
}
const hasWord = (text, word) => {
  const s = String(text || ''); let i = 0;
  while ((i = s.indexOf(word, i)) >= 0) {
    const before = i === 0 || !/[\w$]/.test(s[i - 1]);
    const after = i + word.length >= s.length || !/[\w$]/.test(s[i + word.length]);
    if (before && after) return true;
    i += 1;
  }
  return false;
};
/** true when every patch-guard "lost function" reason names a function that the moved text still holds. Pure. */
export function functionLossOk(reasons, moved) {
  const lost = [];
  for (const r of reasons || []) {
    const m = /^it lost (?:a function|\d+ functions): (.+)$/.exec(r);
    if (!m) return false;
    lost.push(...m[1].replace(/, \.\.\.$/, '').split(',').map((s) => s.trim()).filter(Boolean));
  }
  return lost.length > 0 && lost.every((n) => hasWord(moved, n));
}

export const SYSTEM = (checks, target) => `${charterPrompt()}
You are Verse's coding agent, working in a git repository through tools. You change code so the task is done and every check stays green.
Answer every turn with exactly one JSON object and nothing else (an edit may put its diff in a \`\`\`diff block right after the JSON instead):
{"tool":"list","path":"tools"}                       list a directory
{"tool":"read","path":"tools/x.mjs","from":1,"to":200} read lines of a file (a file over ${HUGE} lines returns an outline unless from/to are set)
{"tool":"region","path":"f","pattern":"regex"}       the few lines around each match, with line numbers (use this on a big file)
{"tool":"search","pattern":"exact text","path":"."}  find that exact text (a line of code is literal, parentheses included). A miss lists files; the same miss is refused the next time
{"tool":"patch","path":"f","from":10,"to":12,"text":"new lines"} replace that line range (best on a big file)
{"tool":"replace","path":"f","old":"exact text","new":"new text"} swap text that is in the file exactly once (best for most changes; "old":"" makes a new file)
{"tool":"split","path":"f","from":10,"to":40,"into":"f-part.js","stub":"import './f-part.js';"} move that line range into a new file and leave one stub line
{"tool":"edit","diff":"--- a/f\\n+++ b/f\\n@@ ... @@\\n..."} apply a unified diff (paths relative to the repo; a new file is --- /dev/null)
{"tool":"check","name":"<check>"}                    run one check; or {"tool":"check","test":"path/to/x.test.mjs"} for one node test file
{"tool":"finish","summary":"what changed and why"}   when the task is done
Checks you can run: ${checks.map((c) => c.name).join(', ') || '(none)'}.${target ? '\nThe red check to make green: ' + target + '.' : ''}
Rules: fix the code, never the test: an edit that removes assertions or test cases, skips a test or exits early is refused. Never touch .env files, secrets or anything outside the repo; a workflow can be read, never edited. On a big file, use region or outline, then patch or split a small range: do not read the file from the top. Do not read the same file range twice, and do not read turn after turn with no edit: a repeated read is refused and a run that only reads stops early. Keep changes small and in the style around them. Read before you edit, and run the check before you finish. Verse's review runs on your diff when you finish, and a bug or risk it finds sends you back.
${WHERE_LIVE}`;

/**
 * One run. model(messages) -> { text, tokens? } | { error }. Returns { outcome, why, turns, tokens, files, log }.
 * outcome: done | nothing | turn-cap | token-cap | model-down | error. Anything but done leaves the tree as it was found.
 */
export async function runCoder({ root, prompt, checks = DEFAULT_CHECKS, target = '', model, limits = {}, env = process.env, review = true, log = () => {} }) {
  root = resolve(root);
  const L = { ...LIMITS, ...limits }, cleanEnv = keyless(env), guarded = checkScripts(checks);
  const original = new Map(); // path -> content at the start (null: did not exist)
  const touched = () => [...original.keys()];
  const transcript = [];
  const messages = [{ role: 'system', content: SYSTEM(checks, target) }, { role: 'user', content: String(prompt || 'No task given: finish.') }];
  let turns = 0, tokens = 0, finishTries = 0, lastCheck = null, lastEdit = 0, readsOnly = 0;
  const missed = new Set(); // a search that matched nothing: the same pattern and path is not run again (#2610)
  const readSeen = new Set(); // a file range already read this run: not read again (the read spiral, 2026-11-17). Cleared on a write.

  const restore = () => {
    for (const [p, c] of original) { const abs = join(root, p); if (c == null) { try { unlinkSync(abs); } catch (_) { /* gone already */ } } else writeFileSync(abs, c); }
  };
  const end = (outcome, why) => {
    if (outcome !== 'done') restore();
    if ((outcome === 'turn-cap' || outcome === 'token-cap' || outcome === 'read-cap') && transcript.length) why += ' after ' + turns + ' turns: ' + trailOf(transcript);
    return { outcome, why, turns, tokens, files: outcome === 'done' ? changedFiles() : [], spent: toolTally(transcript), log: transcript };
  };
  const changedFiles = () => touched().filter((p) => readOr(join(root, p)) !== original.get(p));

  // what every write passes after it lands: a test or check never weakened, patch-guard on code; '' when it stays, else why it was put back
  const guarded_ = (before, moved = '') => {
    const undo = () => { for (const [f, c] of before) { const abs = join(root, f); if (c == null) { try { unlinkSync(abs); } catch (_) { /* gone */ } } else writeFileSync(abs, c); } };
    for (const f of before.keys()) {
      if (!original.has(f)) original.set(f, before.get(f));
      const was = original.get(f), now = readOr(join(root, f));
      if (TEST_FILE.test(f) || guarded.has(f)) {
        const why = weakening(was, now);
        if (why.length) { undo(); return 'refused: this edit weakens ' + f + ' (' + why.join('; ') + '). Fix the code under test, never the test.'; }
      }
      if (now != null && /\.(m?js|cjs|html?|json)$/.test(f)) {
        const g = guardPatch({ before: was || '', after: now, kind: kindOf(f.split('.').pop()) });
        // a split moves functions into the new file: lost from this file, still in `moved`
        if (!g.ok && !(moved && g.reasons.every((r) => r.startsWith('it lost ')) && functionLossOk(g.reasons, moved))) { undo(); return 'refused by patch-guard on ' + f + ': ' + g.reasons.join('; '); }
      }
    }
    lastEdit = turns;
    return '';
  };
  const tools = {
    list({ path = '.' }) {
      const why = pathRefusal(path, root); if (why) return 'refused: ' + why;
      const abs = resolve(root, path); if (!existsSync(abs)) return 'no such directory: ' + path;
      if (!statSync(abs).isDirectory()) return path + ' is a file';
      const rows = readdirSync(abs, { withFileTypes: true }).filter((d) => d.name !== '.git' && d.name !== 'node_modules').map((d) => d.name + (d.isDirectory() ? '/' : '')).sort();
      return head(rows.slice(0, 400).join('\n') + (rows.length > 400 ? '\n[' + (rows.length - 400) + ' more]' : ''));
    },
    read({ path, from, to }) {
      const why = pathRefusal(path, root); if (why) return 'refused: ' + why;
      const rel = String(path || '').split(sep).join('/');
      // the index is a build output. Laps read it and then searched for it (#2610); the skill file and its order file are the edit.
      if (rel === 'void-live-deploy/skills/index.json' || rel.endsWith('/skills/index.json')) return 'skills/index.json is generated from void-live-deploy/skills/order/. Never edit it. A skill is void-live-deploy/skills/<name>.js and its routing file is void-live-deploy/skills/order/<rank>-<name>. List that order directory and read the skill file.';
      const text = readOr(resolve(root, path)); if (text == null) return 'no such file: ' + path;
      const gen = BUILD_OUTPUTS.includes(rel) ? rel + ' is generated by the deploy. Never edit it.\n' : '';
      const ls = text.split('\n');
      if (from == null && to == null && ls.length > HUGE) {
        const o = outlineOf(text);
        return gen + o.lines + ' lines, ' + o.chars + ' characters. Too big to read from the top: use region with a pattern, or read with from and to.\n' + o.marks.join('\n');
      }
      const a = Math.max(1, +from || 1), b = Math.min(ls.length, to == null ? a + READ.lines - 1 : +to);
      // the same file range twice in one run is the spiral (2026-11-17): refuse it, like the same-miss search (#2610)
      const key = rel + '\0' + a + '\0' + b;
      if (readSeen.has(key)) return 'already read: ' + rel + ' lines ' + a + '-' + b + ' earlier in this run. Do not read it again. Edit a file, run a check, or finish. ' + WHERE_LIVE;
      readSeen.add(key);
      return gen + head(ls.slice(a - 1, b).map((l, i) => (a + i) + '\t' + l).join('\n'), READ.chars) + (b < ls.length ? '\n[' + ls.length + ' lines; read on with "from":' + (b + 1) + ']' : '');
    },
    region({ path, pattern }) {
      const why = pathRefusal(path, root); if (why) return 'refused: ' + why;
      if (!pattern) return 'region needs a pattern';
      const text = readOr(resolve(root, path)); if (text == null) return 'no such file: ' + path;
      const r = regionsOf(text, String(pattern));
      if (r.error) return r.error;
      if (!r.hits.length) return 'no match in ' + path + ' (' + r.lines + ' lines). Try another pattern.';
      return head(r.hits.join('\n\n') + (r.hits.length >= 6 ? '\n[more matches omitted: narrow the pattern]' : ''));
    },
    patch({ path, from, to, text }) {
      const why = pathRefusal(path, root, { write: true }); if (why) return 'refused: ' + why;
      const abs = join(root, path), was = readOr(abs);
      if (was == null) return 'no such file: ' + path;
      const r = applyLines(was, from, to, text);
      if (r.error) return r.error;
      const before = new Map([[path, was]]);
      writeFileSync(abs, r.text.endsWith('\n') || was.endsWith('\n') ? r.text.replace(/\n?$/, '\n') : r.text);
      return guarded_(before) || 'patched ' + path + ' lines ' + r.from + '-' + r.to;
    },
    split({ path, from, to, into, stub }) {
      const why = pathRefusal(path, root, { write: true }); if (why) return 'refused: ' + why;
      const whyInto = pathRefusal(into, root, { write: true }); if (whyInto) return 'refused: ' + whyInto;
      if (typeof stub !== 'string' || !stub.trim() || stub.includes('\n')) return 'split needs "stub": the one line that replaces the range (a real import or script src, not a placeholder)';
      const abs = join(root, path), was = readOr(abs);
      if (was == null) return 'no such file: ' + path;
      if (existsSync(join(root, into))) return into + ' already exists: pick a new path';
      const ls = was.split('\n'), a = Math.floor(+from), b = Math.min(ls.length, Math.floor(+to));
      if (!Number.isFinite(a) || a < 1 || b < a) return 'split needs from and to inside the file';
      const extracted = ls.slice(a - 1, b).join('\n') + '\n';
      if (was.length >= 200 && (was.length - extracted.length) < was.length * 0.7) return 'refused: that range is more than 30% of ' + path + '. Split a smaller region so the file keeps the rest.';
      const r = applyLines(was, a, b, stub);
      if (r.error) return r.error;
      const before = new Map([[path, was], [into, null]]);
      mkdirSync(dirname(join(root, into)), { recursive: true });
      writeFileSync(join(root, into), extracted);
      writeFileSync(abs, r.text.endsWith('\n') ? r.text : r.text + '\n');
      return guarded_(before, extracted) || 'split ' + path + ' lines ' + a + '-' + b + ' into ' + into;
    },
    search({ pattern, path = '.' }) {
      const shape = searchShape(pattern);
      if (shape.error) return shape.error;
      const where = typeof path === 'string' && path.trim() ? path.trim() : '.';
      const why = pathRefusal(where, root); if (why) return 'refused: ' + why;
      const key = shape.literal + '\0' + where;
      if (missed.has(key)) return 'no match, already searched: ' + JSON.stringify(shape.literal) + ' in ' + where + ' matched nothing. Do not search it again. Edit a file. ' + WHERE_LIVE;
      if (!existsSync(resolve(root, where))) return 'no such path: ' + where + '. ' + WHERE_LIVE;
      const found = (fixed, pat) => {
        const args = ['-n', '--no-heading', '--max-count', '20', '--max-columns', '240', '-g', '!.env*', '-g', '!.git', ...(fixed ? ['-F'] : []), '-e', pat, '--', where];
        let r = spawnSync('rg', args, { cwd: root, encoding: 'utf8', maxBuffer: 16 << 20 });
        if (r.error) r = git(root, ['grep', '-n', '-I', fixed ? '-F' : '-E', '-e', pat, '--', where, ':!.env*']);
        if (r.stdout && r.stdout.trim()) return { text: r.stdout };
        if (r.status === 1) return { text: '' };
        return { text: '', error: (r.stderr || '').trim() };
      };
      const lit = found(true, shape.literal);
      if (lit.text) return head(lit.text);
      if (lit.error) return head(lit.error);
      if (shape.regex) {
        const re = found(false, shape.regex);
        if (re.text) return head('(no exact text; these lines matched as a regex)\n' + re.text);
      }
      missed.add(key);
      const tokens = nameTokens(shape.literal), named = [];
      const filesNamed = (t) => {
        const needle = String(t || '').toLowerCase();
        if (!needle) return [];
        const r = spawnSync('rg', ['--files', '--no-ignore', '-g', '!.git', '--iglob', '*' + t + '*'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 20 });
        let rows = r.error || !r.stdout ? [] : r.stdout.split('\n').filter(Boolean);
        if (!rows.length) {
          const ls = git(root, ['ls-files']);
          rows = (ls.stdout || '').split('\n').filter((p) => p.toLowerCase().includes(needle));
        }
        return rows;
      };
      for (const t of tokens) {
        const rank = (p) => p.startsWith('void-live-deploy/skills/') ? 0 : p.startsWith('tools/') ? 1 : 2;
        const rows = filesNamed(t).sort((a, b) => rank(a) - rank(b));
        for (const row of rows) if (!named.includes(row)) named.push(row);
        if (named.length >= 8) break;
      }
      let listed = '';
      const dir = resolve(root, where);
      if (existsSync(dir) && statSync(dir).isDirectory()) {
        const rows = readdirSync(dir, { withFileTypes: true }).filter((d) => d.name !== '.git' && d.name !== 'node_modules').map((d) => d.name + (d.isDirectory() ? '/' : '')).sort();
        listed = 'Files in ' + where + ': ' + rows.slice(0, 30).join(', ') + (rows.length > 30 ? ' (' + (rows.length - 30) + ' more)' : '') + '.';
      }
      const near = named.length ? 'Files named like that: ' + named.slice(0, 8).join(', ') + '.' : '';
      return head(['no match for ' + JSON.stringify(shape.literal) + ' in ' + where + ' (tried as exact text' + (shape.regex ? ' and as a regex' : '') + ').', listed, near, 'Do not repeat this search. Read one of those files and edit it.', WHERE_LIVE].filter(Boolean).join('\n'));
    },
    edit({ diff }) {
      if (!diff || typeof diff !== 'string') return 'edit needs a unified diff';
      const text = diff.endsWith('\n') ? diff : diff + '\n';
      const { files, p1, refusal } = diffFiles(text);
      if (refusal) return 'refused: ' + refusal;
      if (!files.length) return 'no file headers (--- a/x, +++ b/x) in the diff';
      const p = p1 ? '-p1' : '-p0';
      const stat = git(root, ['apply', p, '--numstat', '--recount', '-'], { input: text });
      const named = new Set(files.map((f) => f.path).concat((stat.stdout || '').split('\n').filter(Boolean).map((l) => l.split('\t')[2])));
      for (const f of named) { const why = pathRefusal(f, root, { write: true }); if (why) return 'refused: ' + why; }
      for (const f of files) if (f.deleted && (TEST_FILE.test(f.path) || guarded.has(f.path))) return 'refused: ' + f.path + ' is a test or a check: never deleted';
      const chk = git(root, ['apply', p, '--check', '--recount', '--whitespace=nowarn', '-'], { input: text });
      if (chk.status) return 'the diff does not apply: ' + tail(chk.stderr, 1500) + '\nRead the file again, or use replace: {"tool":"replace","path":"f","old":"the exact lines now","new":"what they become"}.';
      const before = new Map([...named].map((f) => [f, readOr(join(root, f))]));
      const ap = git(root, ['apply', p, '--recount', '--whitespace=nowarn', '-'], { input: text });
      if (ap.status) return 'the diff did not apply: ' + tail(ap.stderr, 1500);
      return guarded_(before) || 'applied to ' + [...named].join(', ');
    },
    // an exact text swap needs no line numbers or context to line up: a run spent its turns on diffs that did not apply (2026-10-29)
    replace({ path, old, new: next }) {
      const why = pathRefusal(path, root, { write: true }); if (why) return 'refused: ' + why;
      if (typeof old !== 'string' || typeof next !== 'string') return 'replace needs "path", "old" (the exact text in the file now) and "new" (what it becomes)';
      const abs = join(root, path), was = readOr(abs);
      if (was == null) {
        if (old !== '') return 'no such file: ' + path + '. To make a new file, send "old":"" and the whole file as "new".';
      } else {
        if (old === '') return path + ' exists: put the exact text to change in "old"';
        const n = was.split(old).length - 1;
        if (!n) { const near = nearMiss(was, old); return 'no match: "old" is not in ' + path + ' as written. ' + (near ? near : 'Read the lines again and copy them exactly, spaces included.'); }
        if (n > 1) return '"old" is in ' + path + ' ' + n + ' times: add lines around it so it is there once';
      }
      const before = new Map([[path, was]]);
      if (was == null) mkdirSync(dirname(abs), { recursive: true });
      writeFileSync(abs, was == null ? next : was.replace(old, () => next));
      return guarded_(before) || 'applied to ' + path;
    },
    check({ name, test }) {
      let cmd, timeoutMin = 10, label;
      if (test) {
        const why = pathRefusal(test, root); if (why) return 'refused: ' + why;
        if (!TEST_FILE.test(test) || !existsSync(join(root, test))) return test + ' is not a test file in the repo';
        cmd = [process.execPath, ['--test', test]]; label = 'node --test ' + test;
      } else {
        const c = checks.find((x) => x.name === name); if (!c) return 'no check named ' + JSON.stringify(name) + '. Checks: ' + checks.map((x) => x.name).join(', ');
        cmd = c.cmd; timeoutMin = c.timeoutMin || 10; label = c.name;
      }
      const r = Array.isArray(cmd) ? spawnSync(cmd[0], cmd[1], { cwd: root, env: cleanEnv, encoding: 'utf8', timeout: timeoutMin * 60e3, maxBuffer: 64 << 20 })
        : spawnSync(cmd, { cwd: root, env: cleanEnv, shell: true, encoding: 'utf8', timeout: timeoutMin * 60e3, maxBuffer: 64 << 20 });
      const ok = r.status === 0; lastCheck = { label, ok, turn: turns };
      return (ok ? 'PASS ' : 'FAIL ') + label + (r.error ? ' (' + r.error.code + ')' : '') + '\n' + tail((r.stdout || '') + (r.stderr || ''));
    },
  };

  const finish = (summary) => {
    const files = changedFiles();
    if (!files.length) return { end: ['nothing', 'finished with no change' + (summary ? ': ' + String(summary).slice(0, 200) : '')] };
    const blocks = [];
    if (target) { const t = tools.check({ name: target }); if (!t.startsWith('PASS')) blocks.push('the target check ' + target + ' is still red:\n' + tail(t, 2500)); }
    const r = review ? ownReview(root, cleanEnv) : { findings: [], diff: '' };
    if (r.error) blocks.push('Verse\'s review could not run: ' + r.error);
    if (r.findings.length) blocks.push('Verse\'s review blocks this diff:\n' + r.findings.slice(0, 12).map((f) => f.file + ':' + f.line + ' ' + f.kind + ' ' + f.rule + ': ' + f.message).join('\n'));
    const keys = scanDiff(r.diff || git(root, ['diff', '--no-color', 'HEAD']).stdout || '');
    if (keys.length) blocks.push('the diff carries something shaped like a key in ' + [...new Set(keys.map((k) => k.file))].join(', ') + ': take it out');
    if (blocks.length) return { feedback: blocks.join('\n\n') + '\nFix these, then finish again.' };
    return { end: ['done', String(summary || 'done').slice(0, 300)] };
  };

  // at a cap, a change the model checked green after its last edit goes through finish as it stands; anything else is put back
  const atCap = (outcome, why) => {
    if (!(lastCheck && lastCheck.ok && lastCheck.turn > lastEdit && changedFiles().length)) return end(outcome, why);
    const f = finish('');
    if (f.end && f.end[0] === 'done') { transcript.push({ turn: turns, tool: 'finish', result: 'at the cap: ' + f.end[1] }); return end('done', why + ', with the change checked green after its last edit: kept as it stood'); }
    return end(outcome, why + '; the change as it stood did not pass: ' + String(f.feedback || '').split('\n')[0].slice(0, 120));
  };
  while (true) {
    if (turns >= L.turns) return atCap('turn-cap', 'stopped at the turn cap (' + L.turns + ')');
    if (tokens >= L.tokens) return atCap('token-cap', 'stopped at the token cap (' + L.tokens + ')');
    // the read spiral (2026-11-17): a model that only reads never ships, and three such laps paused the loop for 6 hours. Stop
    // after L.reads turns in a row with no edit and no check, far short of the cap, so the lap fails fast and the next one starts.
    if (readsOnly >= L.reads) return atCap('read-cap', 'stopped at the read cap (' + L.reads + '): ' + L.reads + ' turns in a row with no edit and no check (reading, not changing: edit a file or finish)');
    turns++;
    const recent = windowOf(messages);
    let reply;
    try { reply = await model(recent); } catch (e) { reply = { error: String((e && e.message) || e) }; }
    if (!reply || reply.error) return end('model-down', (reply && reply.error) || 'the model gave nothing');
    const text = String(reply.text || '');
    tokens += reply.tokens || Math.ceil((recent.reduce((n, m) => n + m.content.length, 0) + text.length) / 4);
    const act = parseAction(text);
    let result;
    if (act.error) result = act.error + '. Answer with exactly one JSON object like {"tool":"read","path":"..."}.';
    else if (act.tool === 'finish') {
      const f = finish(act.summary);
      if (f.end) { transcript.push({ turn: turns, tool: 'finish', result: f.end[1] }); log('  finish: ' + f.end[1]); return end(...f.end); }
      if (++finishTries >= L.finishTries) { transcript.push({ turn: turns, tool: 'finish', result: f.feedback }); return end('nothing', 'gave up: ' + f.feedback.split('\n')[0]); }
      result = f.feedback;
    } else if (tools[act.tool]) {
      try { result = tools[act.tool](act); } catch (e) { result = act.tool + ' failed: ' + String((e && e.message) || e); }
    } else result = 'no tool named ' + JSON.stringify(act.tool) + ': list, read, region, search, patch, replace, split, edit, check, finish';
    const looked = [act.path, (act.tool === 'search' || act.tool === 'region') && act.pattern ? JSON.stringify(String(act.pattern).slice(0, 40)) : '', act.name, act.test].filter(Boolean).join(' ');
    transcript.push({ turn: turns, tool: act.tool || '?', path: looked, result: String(result).slice(0, 200) });
    log('  turn ' + turns + ': ' + (act.tool || 'bad reply') + ' ' + looked + ' -> ' + String(result).split('\n')[0].slice(0, 120));
    // the read spiral (2026-11-17): a turn that tried to change the tree, ran a check, or tried to finish clears the count; any
    // other turn adds to it. A write attempt also lets the same range be read again (a failed diff says "read the file again").
    const acted = WRITERS.has(act.tool) || act.tool === 'check' || act.tool === 'finish';
    if (WRITERS.has(act.tool)) readSeen.clear();
    readsOnly = acted ? 0 : readsOnly + 1;
    messages.push({ role: 'assistant', content: text }, { role: 'user', content: String(result) + budgetNote({ turns, tokens, limits: L, edited: changedFiles().length > 0 }) });
  }
}

/** Verse's review (tools/review-pr.mjs --gate --json) on the working tree's change, through a throwaway commit no ref points at */
export function ownReview(root, env = keyless()) {
  const tmp = mkdtempSync(join(tmpdir(), 'verse-coder-idx-')), idx = join(tmp, 'index');
  try {
    const genv = { ...env, GIT_INDEX_FILE: idx, GIT_AUTHOR_NAME: 'Verse', GIT_AUTHOR_EMAIL: 'verse@localhost', GIT_COMMITTER_NAME: 'Verse', GIT_COMMITTER_EMAIL: 'verse@localhost' };
    const g = (args) => { const r = git(root, args, { env: genv }); if (r.status) throw new Error('git ' + args[0] + ': ' + (r.stderr || '').trim()); return r.stdout.trim(); };
    g(['read-tree', 'HEAD']); g(['add', '-A']);
    const tree = g(['write-tree']), sha = g(['commit-tree', tree, '-p', 'HEAD', '-m', 'verse-coder review']);
    const diff = g(['diff', '--no-color', 'HEAD', sha]);
    const r = spawnSync(process.execPath, [join(HERE, 'review-pr.mjs'), '--base', 'HEAD', '--head', sha, '--gate', '--json'], { cwd: root, env, encoding: 'utf8', timeout: 5 * 60e3, maxBuffer: 64 << 20 });
    let j; try { j = JSON.parse(r.stdout); } catch (_) { return { findings: [], diff, error: tail(r.stderr || r.stdout || 'no output', 600) }; }
    return { findings: (j.findings || []).filter((f) => f.kind === 'bug' || f.kind === 'risk'), diff };
  } catch (e) { return { findings: [], diff: '', error: String(e.message || e).slice(0, 400) }; } finally { rmSync(tmp, { recursive: true, force: true }); }
}

/** a scripted model for tests and dry runs: VERSE_CODER_SCRIPT names a JSON list of replies; the last one repeats */
export function scriptedModel(replies) { let i = 0; return async () => ({ text: typeof replies[Math.min(i, replies.length - 1)] === 'string' ? replies[Math.min(i++, replies.length - 1)] : JSON.stringify(replies[Math.min(i++, replies.length - 1)]) }); }

function parseCli(argv) {
  const o = { repo: process.cwd(), promptFile: '', task: '', checks: '', target: '', turns: 0, tokens: 0, reads: 0 };
  const flags = { '--repo': 'repo', '--prompt-file': 'promptFile', '--task': 'task', '--checks': 'checks', '--target': 'target', '--max-turns': 'turns', '--max-tokens': 'tokens', '--max-reads': 'reads' };
  for (let i = 0; i < argv.length; i++) { const k = flags[argv[i]]; if (!k) throw new Error('unknown flag ' + argv[i]); o[k] = argv[++i]; }
  return o;
}

async function main() {
  const o = parseCli(process.argv.slice(2)), env = process.env, root = resolve(o.repo);
  const say = (r) => { console.log(JSON.stringify({ outcome: r.outcome, why: r.why, turns: r.turns || 0, tokens: r.tokens || 0, files: r.files || [], provider: r.provider || '', spent: r.spent || null, cents: r.cents || 0, paid: !!r.paid })); process.exit(EXIT[r.outcome] ?? 1); };
  const prompt = o.promptFile ? readFileSync(o.promptFile, 'utf8') : o.task;
  if (!prompt) return say({ outcome: 'error', why: 'give --prompt-file or --task' });
  const checks = o.checks ? JSON.parse(readFileSync(o.checks, 'utf8')) : existsSync(join(root, 'tools/verse-loop.checks.json')) ? JSON.parse(readFileSync(join(root, 'tools/verse-loop.checks.json'), 'utf8')) : DEFAULT_CHECKS;
  let model, provider = '';
  if (env.VERSE_CODER_SCRIPT) { model = scriptedModel(JSON.parse(readFileSync(env.VERSE_CODER_SCRIPT, 'utf8'))); provider = 'script'; }
  else {
    const ps = providersFrom(env);
    if (!ps.length) return say({ outcome: 'no-model', why: 'Verse\'s coder needs one model key in the environment: ' + KEY_NAMES.join(', ') });
    model = stackModel(ps); provider = ps.map((p) => p.name).join(' > ');
  }
  const r = await runCoder({ root, prompt, checks, target: o.target, model, env, limits: { ...(+o.turns ? { turns: +o.turns } : {}), ...(+o.tokens ? { tokens: +o.tokens } : {}), ...(+o.reads ? { reads: +o.reads } : {}) }, log: (s) => console.error(s) });
  say({ ...r, provider: (model.last || provider), cents: (model && model.cents) || 0, paid: !!(model && model.paid) });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.log(JSON.stringify({ outcome: 'error', why: String((e && e.message) || e).slice(0, 300) })); process.exit(1); });

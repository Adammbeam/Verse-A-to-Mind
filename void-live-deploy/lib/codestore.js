// Verse's own code store (owner, 2026-11-26: "Verse taking on GitHub's abilities"). The repository lives in Cloudflare R2 (bucket
// verse-code, binding CODE) and git itself can clone, fetch and pull it over plain HTTP from a-to-mind.com/code/verse.git: git's "dumb"
// HTTP protocol, which needs only files (info/refs, HEAD, objects/info/packs, the packs and their indexes). Every object git reads is
// checked against its hash, so a stored pack cannot pass for different code. A push is a pack plus a ref update that only moves from
// the ref's value now (compare and swap in D1), so two pushes never lose each other's work. tools/codestore.mjs pushes and clones.
// Pure helpers here; functions/code/[[path]].js is the route, lib/codestore-tick.js the clock's mirror job, /tower.code/ the page.
export const REPO = 'verse.git';
export const BRANCH = 'refs/heads/main';
export const GITHUB = 'Adammbeam/Verse-A-to-Mind';
export const GITHUB_REFS = 'https://github.com/' + GITHUB + '.git/info/refs?service=git-upload-pack';
export const PACK_MAX = 95 * 1024 * 1024; // under the 100 MB request body limit; a bigger push is split into packs by --max-pack-size
export const JOB_TARGET = 'auto:codestore';
export const JOB_ASK = 'Mirror GitHub main into Verse\'s code store: node tools/codestore.mjs push (your team key from ~/.verse-team-key or VERSE_KEY; it never prints it). Hand in with done, ok and a note with the tip it stored.';
export const ZERO = '0'.repeat(40);
// runner keys: "vr1.<name>.<64 hex>"; the store keeps only the SHA-256 of the whole key (functions/code/[[path]].js runnerOf)
export const RUNNER_KEY = /^vr1\.([a-z0-9-]{1,32})\.([0-9a-f]{64})$/;
export const RUNNERS_TABLE = 'CREATE TABLE IF NOT EXISTS void_code_runners (name TEXT PRIMARY KEY, hash TEXT NOT NULL, at INTEGER NOT NULL)';
export async function sha256Hex(text) { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text))); return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join(''); }
/** Owner registers a runner by the hash of a key the caller already holds. The key itself is refused. Pure. */
export function runnerRegOf(b) {
  if (!b || typeof b !== 'object') return { ok: false, say: 'send name and hash' };
  for (const v of Object.values(b)) if (typeof v === 'string' && RUNNER_KEY.test(v.trim())) return { ok: false, say: 'send the sha-256 only, not the key' };
  const name = String(b.name || '').trim();
  const hash = String(b.hash || '').trim().toLowerCase();
  if (!/^[a-z0-9-]{1,32}$/.test(name)) return { ok: false, say: 'name is 1 to 32 of a-z, 0-9 and -' };
  if (!/^[0-9a-f]{64}$/.test(hash)) return { ok: false, say: 'hash is 64 hex, the sha-256 of the whole runner key' };
  return { ok: true, name, hash };
}
/** constant-time compare of two hex strings. Pure. */
export function sameHex(a, b) { a = String(a || ''); b = String(b || ''); if (!a || a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; }
export const TABLES = [
  'CREATE TABLE IF NOT EXISTS void_code_refs (name TEXT PRIMARY KEY, sha TEXT NOT NULL, at INTEGER NOT NULL, by TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS void_code_packs (name TEXT PRIMARY KEY, at INTEGER NOT NULL, by TEXT NOT NULL, bytes INTEGER NOT NULL, tip TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS void_code_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, by TEXT NOT NULL, what TEXT NOT NULL, bytes INTEGER NOT NULL DEFAULT 0)',
  // the checks the runner (tools/verse-runner.mjs) ran on a change request's commit, and every deploy it made, newest last
  'CREATE TABLE IF NOT EXISTS void_code_checks (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, ref TEXT NOT NULL, sha TEXT NOT NULL, state TEXT NOT NULL, summary TEXT NOT NULL, by TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS void_code_deploys (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, sha TEXT NOT NULL, deployment TEXT NOT NULL, state TEXT NOT NULL, url TEXT NOT NULL, by TEXT NOT NULL)',
  // canonical change-request lifecycle linking proposals, cr/* refs, checks, merges and deploys (GitHub-free MVP #1)
  "CREATE TABLE IF NOT EXISTS void_code_cr (id TEXT PRIMARY KEY, ref TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', author TEXT NOT NULL DEFAULT '', job_id TEXT NOT NULL DEFAULT '', proposal_id TEXT NOT NULL DEFAULT '', head_sha TEXT NOT NULL DEFAULT '', base_sha TEXT NOT NULL DEFAULT '', state TEXT NOT NULL DEFAULT 'submitted', check_state TEXT NOT NULL DEFAULT '', check_summary TEXT NOT NULL DEFAULT '', merge_sha TEXT NOT NULL DEFAULT '', deploy_id TEXT NOT NULL DEFAULT '', verdict TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)",
  'CREATE TABLE IF NOT EXISTS void_code_merged (pr INTEGER PRIMARY KEY, sha TEXT NOT NULL, at INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS void_code_merge_lock (branch TEXT PRIMARY KEY, holder TEXT NOT NULL, token TEXT NOT NULL, acquired_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)',
];
// Change requests (GitHub's pull requests, without GitHub): a seat pushes its work to refs/heads/cr/<name>; the runner checks the merge of
// it onto main, and on green moves main, deploys and records both here. Only the owner's key (the runner's) moves main past GitHub.
export const CR = /^refs\/heads\/cr\/[\w.-]{1,40}(?:\/[\w.-]{1,40})?$/;
export const isCr = (ref) => CR.test(String(ref || ''));
export const CHECK_STATES = ['green', 'red', 'running'], DEPLOY_STATES = ['live', 'failed', 'rolled back'];
/** a check report -> { ok, ref, sha, state, summary } or { ok: false, say }. Pure. */
export function checkOf(b) {
  const ref = String((b && b.ref) || ''), sha = String((b && b.sha) || ''), state = String((b && b.state) || ''), summary = String((b && b.summary) || '').slice(0, 500);
  if (!/^refs\/heads\/[\w./-]{1,90}$/.test(ref) || !validSha(sha) || !CHECK_STATES.includes(state)) return { ok: false, say: 'ref, a 40-hex sha and state (green, red or running)' };
  return { ok: true, ref, sha, state, summary };
}
/** a deploy report -> { ok, sha, deployment, state, url } or { ok: false, say }. Pure. */
export function deployOf(b) {
  const sha = String((b && b.sha) || ''), deployment = String((b && b.deployment) || ''), state = String((b && b.state) || ''), url = String((b && b.url) || '');
  if (!validSha(sha) || !/^[\w-]{6,64}$/.test(deployment) || !DEPLOY_STATES.includes(state) || (url && !/^https:\/\/[\w.-]+\.pages\.dev\/?$|^https:\/\/a-to-mind\.com\/?$/.test(url))) return { ok: false, say: 'sha, deployment id, state (live, failed or rolled back) and an https pages.dev url' };
  return { ok: true, sha, deployment, state, url };
}
const SHA = /^[0-9a-f]{40}$/;
export const validSha = (s) => SHA.test(String(s || ''));
const PACK_FILE = /^pack-([0-9a-f]{40})\.(pack|idx)$/;
/** a pack file name -> { name: 'pack-<sha>', kind: 'pack'|'idx' } or null. Pure. */
export function packFile(file) { const m = PACK_FILE.exec(String(file || '')); return m ? { name: 'pack-' + m[1], kind: m[2] } : null; }
export const keyOf = (file) => REPO + '/objects/pack/' + file;
export const SHARED_PREFIX = 'verse-code/';
/** where the packs live: the CODE bucket when it is bound, else the FILMS bucket under verse-code/ (no new bucket needed to start) */
export function bucketOf(env) {
  if (env && env.CODE) return env.CODE;
  const b = env && env.FILMS; if (!b) return null;
  return { get: (k) => b.get(SHARED_PREFIX + k), head: (k) => b.head(SHARED_PREFIX + k), put: (k, v) => b.put(SHARED_PREFIX + k, v) };
}
/** the first bytes of a real pack ("PACK", version 2 or 3) or a real index (\377tOc, version 2). Pure. */
export function headOk(kind, bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  if (b.length < 8) return false;
  if (kind === 'pack') return b[0] === 0x50 && b[1] === 0x41 && b[2] === 0x43 && b[3] === 0x4b && b[4] === 0 && b[5] === 0 && b[6] === 0 && (b[7] === 2 || b[7] === 3);
  return b[0] === 0xff && b[1] === 0x74 && b[2] === 0x4f && b[3] === 0x63 && b[4] === 0 && b[5] === 0 && b[6] === 0 && b[7] === 2;
}
/** what anyone may read without a key: git's dumb-protocol files for a clone or fetch of main (GET or HEAD), never status or a write. Pure. */
const PUBLIC_FILES = /^(?:info\/refs|HEAD|objects\/info\/packs|objects\/pack\/pack-[0-9a-f]{40}\.(?:pack|idx))$/;
export function publicRead(method, path) {
  const p = String(path || ''), m = String(method || '').toUpperCase();
  return (m === 'GET' || m === 'HEAD') && p.startsWith(REPO + '/') && PUBLIC_FILES.test(p.slice(REPO.length + 1));
}
/** the files git's dumb protocol reads. Pure. */
export const infoRefs = (refs) => refs.filter((r) => validSha(r.sha)).sort((a, b) => (a.name < b.name ? -1 : 1)).map((r) => r.sha + '\t' + r.name + '\n').join('');
export const infoPacks = (packs) => packs.map((p) => 'P ' + p.name + '.pack\n').join('') + '\n';
export const headFile = () => 'ref: ' + BRANCH + '\n';
/** main's commit in a git smart-HTTP ref advertisement (GitHub's /info/refs). Pure. */
export function mainOf(text) { const m = /([0-9a-f]{40}) refs\/heads\/main(?:\0|\n|$)/.exec(String(text || '')); return m ? m[1] : null; }
/** a ref update body -> { ok, ref, old, sha, packs } or { ok: false, say }. Pure. */
export function refUpdate(b) {
  const ref = String((b && b.ref) || BRANCH), old = String((b && b.old) || ZERO), sha = String((b && b.new) || ''), packs = Array.isArray(b && b.packs) ? b.packs.map(String) : [];
  if (!/^refs\/heads\/[\w.-]{1,60}$/.test(ref) && !isCr(ref)) return { ok: false, say: 'ref is refs/heads/<name> or refs/heads/cr/<name>' };
  if (!validSha(old) || !validSha(sha) || sha === ZERO) return { ok: false, say: 'old and new are 40-hex commit ids' };
  if (packs.length > 20 || !packs.every((p) => /^pack-[0-9a-f]{40}$/.test(p))) return { ok: false, say: 'packs: the pack-<sha> names this push uploaded (at most 20)' };
  return { ok: true, ref, old, sha, packs };
}
/** the store against GitHub's main: 'empty' | 'same' | 'behind' | 'unknown'. Pure. */
export function syncOf(storeMain, githubMain) { if (!githubMain) return 'unknown'; if (!storeMain) return 'empty'; return storeMain === githubMain ? 'same' : 'behind'; }

// ---- Canonical Change Request (CR) model & Merge Lock helpers (GitHub-free MVP #1/#3/#4) ----
export const CR_STATES = Object.freeze(['submitted', 'checking', 'green', 'red', 'needs_rebase', 'merging', 'deployed', 'verified', 'rolled_back', 'closed']);
export const LOCK_DEFAULT_MS = 10 * 60 * 1000;
export const LOCK_MAX_MS = 30 * 60 * 1000;

/** Canonical CR id from a ref ("refs/heads/cr/alice/fix-1" or "cr/fix-1" -> "alice/fix-1" or "fix-1"). Pure. */
export function crIdOf(ref) {
  const s = String(ref || '').trim();
  const m = /^(?:refs\/heads\/)?cr\/([\w.-]{1,40}(?:\/[\w.-]{1,40})?)$/.exec(s);
  return m ? m[1] : '';
}

/** Canonical full ref name from a CR id or ref. Pure. */
export function crRefFrom(refOrId) {
  const id = crIdOf(refOrId) || (/^[\w.-]{1,40}(?:\/[\w.-]{1,40})?$/.test(String(refOrId || '').trim()) ? String(refOrId).trim() : '');
  return id ? 'refs/heads/cr/' + id : '';
}

/** Validate POST /crs payload -> { ok, id, ref, title, job_id, proposal_id } or { ok: false, say }. Pure. */
export function crOf(b) {
  const id = crIdOf(b && b.ref) || (b && !b.ref ? crIdOf('cr/' + String(b.id || '')) : '');
  const ref = id ? 'refs/heads/cr/' + id : '';
  if (!id || !isCr(ref)) return { ok: false, say: 'ref must be cr/<name> or refs/heads/cr/<name>' };
  const title = String((b && b.title) || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 200);
  const job_id = String((b && (b.job_id || b.job)) || '').trim().slice(0, 80);
  const proposal_id = String((b && (b.proposal_id || b.proposal)) || '').trim().slice(0, 80);
  return { ok: true, id, ref, title, job_id, proposal_id };
}

/** Validate PATCH /crs/<id> payload (runner/owner state transition). Pure. */
export function crPatchOf(b) {
  if (!b || typeof b !== 'object') return { ok: false, say: 'json body required' };
  const out = {};
  if (b.state !== undefined) {
    const st = String(b.state);
    if (!CR_STATES.includes(st)) return { ok: false, say: 'state must be one of: ' + CR_STATES.join(', ') };
    out.state = st;
  }
  if (b.title !== undefined) out.title = String(b.title).replace(/[\r\n\t]+/g, ' ').trim().slice(0, 200);
  if (b.merge_sha !== undefined) {
    const ms = String(b.merge_sha);
    if (ms && !validSha(ms)) return { ok: false, say: 'merge_sha must be a 40-hex sha' };
    out.merge_sha = ms;
  }
  if (b.deploy_id !== undefined) out.deploy_id = String(b.deploy_id).trim().slice(0, 80);
  if (b.verdict !== undefined) out.verdict = String(b.verdict).trim().slice(0, 500);
  if (b.job_id !== undefined) out.job_id = String(b.job_id).trim().slice(0, 80);
  if (b.proposal_id !== undefined) out.proposal_id = String(b.proposal_id).trim().slice(0, 80);
  if (!Object.keys(out).length) return { ok: false, say: 'nothing to update' };
  return { ok: true, patch: out };
}

/** Validate POST /lock payload -> { ok, action, branch, holder, token, ttlMs } or { ok: false, say }. Pure. */
export function lockReqOf(b) {
  const action = String((b && b.action) || '').toLowerCase();
  if (!['acquire', 'renew', 'release'].includes(action)) return { ok: false, say: 'action must be acquire, renew or release' };
  const branch = String((b && b.branch) || 'main').trim();
  if (!/^[\w.-]{1,60}$/.test(branch)) return { ok: false, say: 'invalid branch name' };
  const holder = String((b && b.holder) || 'runner').trim().slice(0, 80) || 'runner';
  const token = String((b && b.token) || '').trim().slice(0, 120);
  if ((action === 'renew' || action === 'release') && !token) return { ok: false, say: 'token required to ' + action + ' lock' };
  const rawTtl = Number(b && b.ttlMs);
  const ttlMs = Number.isFinite(rawTtl) && rawTtl > 0 ? Math.min(LOCK_MAX_MS, Math.max(5000, Math.round(rawTtl))) : LOCK_DEFAULT_MS;
  return { ok: true, action, branch, holder, token, ttlMs };
}

/** the runner's merged list: { prs: [{ pr, sha }] } -> { ok, prs } (at most 200, a pull request number and a 40-hex sha each). Pure. */
export function mergedOf(b) {
  const prs = Array.isArray(b && b.prs) ? b.prs : null;
  if (!prs || prs.length > 200) return { ok: false, say: 'prs: a list of at most 200 { pr, sha }' };
  const out = [];
  for (const x of prs) { const pr = Number(x && x.pr), sha = String((x && x.sha) || ''); if (!Number.isInteger(pr) || pr < 1 || pr > 1e7 || !validSha(sha)) return { ok: false, say: 'each item is { pr: a number, sha: 40 hex }' }; out.push({ pr, sha }); }
  return { ok: true, prs: out };
}
/** "(#123)" pull request numbers in commit subjects ("<sha> <subject>" lines) -> [{ pr, sha }]. Pure. */
export function mergedFromLog(text) {
  const out = [];
  for (const line of String(text || '').split('\n')) { const m = /^([0-9a-f]{40}) (.*)$/.exec(line.trim()); if (!m) continue; for (const n of m[2].matchAll(/\(#(\d{1,7})\)/g)) out.push({ pr: Number(n[1]), sha: m[1] }); }
  return out;
}

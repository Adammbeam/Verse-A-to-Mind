// a-to-mind.com/code/verse.git/...: Verse's code store over git's dumb HTTP protocol (lib/codestore.js has the rules).
//   GET  info/refs | HEAD | objects/info/packs | objects/pack/pack-<sha>.(pack|idx)   what `git clone` and `git fetch` read
//   GET  status                                   -> { main, github, sync, packs, bytes, log }  (the Tower code page reads this)
//   PUT  objects/pack/pack-<sha>.(pack|idx)       one pack or its index (a real pack or index header, at most PACK_MAX); never overwritten
//   POST refs  { ref, old, new, packs }           moves a branch from `old` to `new` (compare and swap); every named pack must be stored
//   POST checks { ref, sha, state, summary }      the runner's check result on a change request (owner key only)
//   POST deploys { sha, deployment, state, url }  the runner's Pages deploy, live / failed / rolled back (owner key only)
// WHAT A STRANGER COULD MAKE THIS DO: read main, the way GitHub's public copy could be read: GET info/refs (main only), HEAD,
// objects/info/packs and the packs. Nothing else: status, every PUT and every POST still answer 404 without the owner's or a team agent's key.
// Packs are listed whole, so an open change request's objects can be fetched by a stranger too, as a team seat (open to any agent) already could.
// A team agent pushes change requests (refs/heads/cr/<name>) and may only move main to the commit GitHub's main is at now (it mirrors);
// the owner's key (tools/verse-runner.mjs) moves main to a checked merge, and reports checks and deploys.
// Git checks every object's hash on clone, so a bad pack fails loudly on the reader's side and cannot pass for other code.
import { whoIs } from '../api/team.js';
import * as C from '../../lib/codestore.js';

const H = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' };
const json = (o, status = 200) => Response.json(o, { status, headers: H });
const text = (s, type = 'text/plain; charset=utf-8') => new Response(s, { headers: { ...H, 'content-type': type } });
const missing = () => new Response('Not found', { status: 404, headers: H });

async function ready(env) { for (const t of C.TABLES) await env.DB.prepare(t).run(); }
const refsOf = async (env) => (await env.DB.prepare('SELECT name, sha FROM void_code_refs').all()).results || [];
const packsOf = async (env) => (await env.DB.prepare('SELECT name, bytes, tip, at FROM void_code_packs ORDER BY at ASC').all()).results || [];
const log = (env, by, what, bytes = 0, now = Date.now()) => env.DB.prepare('INSERT INTO void_code_log (at, by, what, bytes) VALUES (?, ?, ?, ?)').bind(now, by, what.slice(0, 200), bytes).run();
export async function githubMain(fetchFn = fetch) {
  try { const r = await fetchFn(C.GITHUB_REFS, { headers: { 'user-agent': 'git/2.45 verse-codestore' }, signal: AbortSignal.timeout(6000) }); return r.ok ? C.mainOf(await r.text()) : null; } catch (_) { return null; }
}
// A runner key (tools/verse-runner.mjs on a machine with git and wrangler) acts with the owner's rights here and only here: it moves main to a
// checked merge and reports checks and deploys. Only its SHA-256 is stored, in void_code_runners. The owner registers that hash
// (POST runners); the key itself is never sent and never stored. wrangler d1 execute can still insert the same row.
async function runnerOf(request, env) {
  const m = C.RUNNER_KEY.exec((request.headers.get('authorization') || '').replace(/^Bearer /, ''));
  if (!m) return null;
  const row = await env.DB.prepare('SELECT name, hash FROM void_code_runners WHERE name = ?').bind(m[1]).first().catch(() => null);
  return row && C.sameHex(await C.sha256Hex(m[0]), row.hash) ? { kind: 'owner', runner: row.name } : null;
}
async function who(request, env) {
  if (env && env.DB) { await env.DB.prepare(C.RUNNERS_TABLE).run().catch(() => null); const r = await runnerOf(request, env); if (r) return r; }
  const me = await whoIs(request, env).catch(() => null); return me && (me.kind === 'owner' || me.kind === 'agent') ? me : null;
}
const byOf = (me) => (me.kind === 'owner' ? (me.runner ? 'runner:' + me.runner : 'owner') : 'team:' + me.agent.name);
const pathOf = (params) => (Array.isArray(params && params.path) ? params.path : [params && params.path].filter(Boolean)).join('/');

export async function onRequest({ request, env, params, fetchFn = fetch, now = Date.now() }) {
  const me = await who(request, env);
  const store = C.bucketOf(env);
  if (!store || !env.DB) return missing();
  if (!me && !C.publicRead(request.method, pathOf(params))) return missing(); // a stranger reads main and nothing else
  const path = pathOf(params);
  if (!path.startsWith(C.REPO + '/') && path !== C.REPO) return missing();
  const rest = path.slice(C.REPO.length + 1);
  await ready(env);
  const m = request.method;
  if (m === 'GET' || m === 'HEAD') {
    if (rest === 'info/refs') { const refs = await refsOf(env); return text(C.infoRefs(me ? refs : refs.filter((r) => r.name === C.BRANCH))); } // a stranger sees main only
    if (rest === 'HEAD') return text(C.headFile());
    if (rest === 'objects/info/packs') return text(C.infoPacks(await packsOf(env)));
    if (rest === 'status') {
      const refs = await refsOf(env), packs = await packsOf(env), main = (refs.find((r) => r.name === C.BRANCH) || {}).sha || null;
      // GitHub is read only when asked (?github=1): a runner polls this, and every read of GitHub is a request Verse does not need
      const gh = new URL(request.url).searchParams.get('github') === '1' ? await githubMain(fetchFn) : null;
      const recent = (await env.DB.prepare('SELECT at, by, what, bytes FROM void_code_log ORDER BY id DESC LIMIT 30').all()).results || [];
      const lk = await env.DB.prepare('SELECT branch, holder, acquired_at, expires_at FROM void_code_merge_lock WHERE branch = ? AND expires_at > ?').bind('main', now).first();
      // A missing lease condemns a running check only after the whole lease (3 minutes), not after 30 seconds. The renew runs on its own thread; a status read must not mark a check the runner is still inside.
      if (!lk) {
        const staleAt = now - (3 * 60 * 1000);
        await env.DB.prepare("UPDATE void_code_checks SET state = 'red', summary = 'runner lease expired; retrying' WHERE state = 'running' AND at < ?").bind(staleAt).run().catch(() => null);
        await env.DB.prepare("UPDATE void_code_cr SET state = 'submitted', check_state = '', check_summary = 'runner lease expired; retrying', updated_at = ? WHERE state = 'checking' AND updated_at < ?").bind(now, staleAt).run().catch(() => null);
      }
      const checks = (await env.DB.prepare('SELECT at, ref, sha, state, summary, by FROM void_code_checks ORDER BY id DESC LIMIT 30').all()).results || [];
      const latestChecks = (await env.DB.prepare('SELECT c.at, c.ref, c.sha, c.state, c.summary, c.by FROM void_code_checks c JOIN void_code_refs r ON r.name = c.ref AND r.sha = c.sha WHERE c.id = (SELECT MAX(c2.id) FROM void_code_checks c2 WHERE c2.ref = c.ref AND c2.sha = c.sha)').all()).results || [];
      const deploys = (await env.DB.prepare('SELECT at, sha, deployment, state, url, by FROM void_code_deploys ORDER BY id DESC LIMIT 20').all()).results || [];
      const crs = (await env.DB.prepare('SELECT id, ref, title, author, job_id, proposal_id, head_sha, base_sha, state, check_state, check_summary, merge_sha, deploy_id, verdict, created_at, updated_at FROM void_code_cr ORDER BY updated_at DESC LIMIT 30').all()).results || [];
      return json({ ok: true, main, github: gh, sync: C.syncOf(main, gh), refs, changes: refs.filter((r) => C.isCr(r.name)), crs, lock: lk || null, checks, latest_checks: latestChecks, deploys, packs: packs.length, bytes: packs.reduce((n, p) => n + p.bytes, 0), log: recent, clone: 'node tools/codestore.mjs clone <dir> (the key goes to git in its environment, never on a command line)' });
    }
    if (rest === 'crs') {
      const u = new URL(request.url);
      const st = u.searchParams.get('state') || '', au = u.searchParams.get('author') || '', jb = u.searchParams.get('job') || '', prp = u.searchParams.get('proposal') || '';
      const rows = (await env.DB.prepare('SELECT * FROM void_code_cr ORDER BY updated_at DESC LIMIT 100').all()).results || [];
      const crs = rows.filter((r) => (!st || r.state === st) && (!au || r.author === au) && (!jb || r.job_id === jb) && (!prp || r.proposal_id === prp));
      return json({ ok: true, crs });
    }
    if (rest.startsWith('crs/')) {
      const q = decodeURIComponent(rest.slice(4));
      const fullRef = C.crRefFrom(q);
      const cr = await env.DB.prepare('SELECT * FROM void_code_cr WHERE id = ? OR ref = ? OR proposal_id = ? OR job_id = ? LIMIT 1').bind(q, fullRef || q, q, q).first();
      if (!cr) return json({ ok: false, say: 'change request not found' }, 404);
      const checks = (await env.DB.prepare('SELECT at, ref, sha, state, summary, by FROM void_code_checks WHERE ref = ? ORDER BY id DESC LIMIT 20').bind(cr.ref).all()).results || [];
      const deploys = cr.merge_sha ? ((await env.DB.prepare('SELECT at, sha, deployment, state, url, by FROM void_code_deploys WHERE sha = ? ORDER BY id DESC LIMIT 10').bind(cr.merge_sha).all()).results || []) : [];
      return json({ ok: true, cr, checks, deploys });
    }
    const f = rest.startsWith('objects/pack/') ? C.packFile(rest.slice(13)) : null;
    if (!f) return missing();
    const obj = await store.get(C.keyOf(rest.slice(13)));
    if (!obj) return missing();
    // a pack is never overwritten (its name is its hash), so a stranger's copy may be cached for good
    return new Response(m === 'HEAD' ? null : obj.body, { headers: { ...H, ...(me ? {} : { 'cache-control': 'public, max-age=31536000, immutable' }), 'content-type': 'application/octet-stream', 'content-length': String(obj.size) } });
  }
  if (m === 'PUT') {
    const f = rest.startsWith('objects/pack/') ? C.packFile(rest.slice(13)) : null;
    if (!f) return missing();
    const len = Number(request.headers.get('content-length') || 0);
    if (!len || len > C.PACK_MAX) return json({ ok: false, say: 'send one pack or index with a Content-Length of at most ' + C.PACK_MAX + ' bytes' }, 400);
    const key = C.keyOf(rest.slice(13));
    if (await store.head(key)) return json({ ok: true, key, already: true });
    const body = new Uint8Array(await request.arrayBuffer());
    if (body.length !== len || !C.headOk(f.kind, body)) return json({ ok: false, say: 'not a git ' + f.kind + ' file' }, 400);
    await store.put(key, body);
    await log(env, byOf(me), 'stored ' + rest.slice(13), body.length, now);
    return json({ ok: true, key }, 201);
  }
  if (m === 'POST' && rest === 'refs') {
    let b = null; try { b = await request.json(); } catch (_) {}
    const u = C.refUpdate(b); if (!u.ok) return json(u, 400);
    if (me.kind === 'agent' && !C.isCr(u.ref)) { // a seat's own change request goes anywhere; main moves only as GitHub's mirror
      if (u.ref !== C.BRANCH) return json({ ok: false, say: 'a team agent pushes change requests (refs/heads/cr/<name>) and mirrors main only' }, 403);
      const gh = await githubMain(fetchFn);
      if (!gh || gh !== u.sha) return json({ ok: false, say: 'a team agent may only store the commit GitHub main is at now (' + (gh || 'unreadable') + ')' }, 409);
    }
    let bytes = 0; const sizes = {};
    for (const p of u.packs) {
      const a = await store.head(C.keyOf(p + '.pack')), i = await store.head(C.keyOf(p + '.idx')); // void-review: ok (at most 20)
      if (!a || !i) return json({ ok: false, say: p + ' is not stored (both its .pack and .idx): upload them first' }, 409);
      sizes[p] = a.size; bytes += a.size;
    }
    const cur = await env.DB.prepare('SELECT sha, by FROM void_code_refs WHERE name = ?').bind(u.ref).first();
    if (me.kind === 'agent' && C.isCr(u.ref) && cur && cur.by && cur.by !== byOf(me)) {
      return json({ ok: false, say: u.ref + ' belongs to ' + cur.by + ': push under your own cr/<seat>/<slug> ref' }, 403);
    }
    if ((cur ? cur.sha : C.ZERO) !== u.old) return json({ ok: false, say: u.ref + ' is at ' + (cur ? cur.sha : 'nothing') + ' now, not ' + u.old + ': fetch, then push again', now: cur ? cur.sha : null }, 409);
    const moved = cur
      ? await env.DB.prepare('UPDATE void_code_refs SET sha = ?, at = ?, by = ? WHERE name = ? AND sha = ?').bind(u.sha, now, byOf(me), u.ref, u.old).run()
      : await env.DB.prepare('INSERT OR IGNORE INTO void_code_refs (name, sha, at, by) VALUES (?, ?, ?, ?)').bind(u.ref, u.sha, now, byOf(me)).run();
    if (!(moved && moved.meta && moved.meta.changes)) return json({ ok: false, say: 'another push moved ' + u.ref + ' first: fetch, then push again' }, 409);
    for (const p of u.packs) await env.DB.prepare('INSERT OR IGNORE INTO void_code_packs (name, at, by, bytes, tip) VALUES (?, ?, ?, ?, ?)').bind(p, now, byOf(me), sizes[p], u.sha).run(); // void-review: ok (at most 20)
    if (C.isCr(u.ref)) {
      const crId = C.crIdOf(u.ref);
      const mainRow = await env.DB.prepare('SELECT sha FROM void_code_refs WHERE name = ?').bind(C.BRANCH).first();
      const baseSha = (mainRow && mainRow.sha) || '';
      const existing = await env.DB.prepare('SELECT id FROM void_code_cr WHERE id = ?').bind(crId).first();
      if (existing) {
        await env.DB.prepare("UPDATE void_code_cr SET head_sha = ?, base_sha = ?, state = 'submitted', check_state = '', check_summary = '', updated_at = ? WHERE id = ?").bind(u.sha, baseSha, now, crId).run();
      } else {
        await env.DB.prepare("INSERT INTO void_code_cr (id, ref, title, author, head_sha, base_sha, state, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'submitted', ?, ?)").bind(crId, u.ref, crId, byOf(me), u.sha, baseSha, now, now).run();
      }
    }
    await log(env, byOf(me), u.ref + ' ' + u.old.slice(0, 9) + '..' + u.sha.slice(0, 9), bytes, now);
    return json({ ok: true, ref: u.ref, sha: u.sha });
  }
  if (m === 'POST' && (rest === 'checks' || rest === 'deploys')) { // the runner's reports: the owner's key only
    if (me.kind !== 'owner') return json({ ok: false, say: 'only the runner (the owner\'s key) reports checks and deploys' }, 403);
    let b = null; try { b = await request.json(); } catch (_) {}
    if (rest === 'checks') {
      const c = C.checkOf(b); if (!c.ok) return json(c, 400);
      await env.DB.prepare('INSERT INTO void_code_checks (at, ref, sha, state, summary, by) VALUES (?, ?, ?, ?, ?, ?)').bind(now, c.ref, c.sha, c.state, c.summary, byOf(me)).run();
      if (C.isCr(c.ref)) {
        const crState = c.state === 'running' ? 'checking' : c.state;
        await env.DB.prepare('UPDATE void_code_cr SET check_state = ?, check_summary = ?, state = ?, updated_at = ? WHERE ref = ? AND (head_sha = ? OR head_sha = \'\')').bind(c.state, c.summary, crState, now, c.ref, c.sha).run();
      }
      return json({ ok: true }, 201);
    }
    const d = C.deployOf(b); if (!d.ok) return json(d, 400);
    await env.DB.prepare('INSERT INTO void_code_deploys (at, sha, deployment, state, url, by) VALUES (?, ?, ?, ?, ?, ?)').bind(now, d.sha, d.deployment, d.state, d.url, byOf(me)).run();
    const depCrState = d.state === 'live' ? 'deployed' : d.state === 'rolled back' ? 'rolled_back' : 'red';
    await env.DB.prepare('UPDATE void_code_cr SET deploy_id = ?, state = ?, updated_at = ? WHERE merge_sha = ?').bind(d.deployment, depCrState, now, d.sha).run();
    await log(env, byOf(me), 'deploy ' + d.deployment + ' ' + d.state + ' at ' + d.sha.slice(0, 9), 0, now);
    return json({ ok: true }, 201);
  }
  if (m === 'POST' && rest === 'merged') { // the runner's sync: GitHub pull requests whose "(#n)" reached main, so a hand-in settles with no GitHub read
    if (me.kind !== 'owner') return json({ ok: false, say: 'only the runner reports merged pull requests' }, 403);
    let b = null; try { b = await request.json(); } catch (_) {}
    const list = C.mergedOf(b); if (!list.ok) return json(list, 400);
    for (const x of list.prs) await env.DB.prepare('INSERT OR IGNORE INTO void_code_merged (pr, sha, at) VALUES (?, ?, ?)').bind(x.pr, x.sha, now).run(); // void-review: ok (at most 200)
    return json({ ok: true, stored: list.prs.length }, 201);
  }
  if (m === 'POST' && rest === 'crs') {
    let b = null; try { b = await request.json(); } catch (_) {}
    const c = C.crOf(b); if (!c.ok) return json(c, 400);
    const existing = await env.DB.prepare('SELECT id, author FROM void_code_cr WHERE id = ?').bind(c.id).first();
    if (me.kind === 'agent' && existing && existing.author && existing.author !== byOf(me)) {
      return json({ ok: false, say: 'change request ' + c.id + ' belongs to ' + existing.author }, 403);
    }
    const refRow = await env.DB.prepare('SELECT sha FROM void_code_refs WHERE name = ?').bind(c.ref).first();
    const mainRow = await env.DB.prepare('SELECT sha FROM void_code_refs WHERE name = ?').bind(C.BRANCH).first();
    if (existing) {
      await env.DB.prepare('UPDATE void_code_cr SET title = COALESCE(NULLIF(?, \'\'), title), job_id = COALESCE(NULLIF(?, \'\'), job_id), proposal_id = COALESCE(NULLIF(?, \'\'), proposal_id), updated_at = ? WHERE id = ?').bind(c.title, c.job_id, c.proposal_id, now, c.id).run();
    } else {
      await env.DB.prepare("INSERT INTO void_code_cr (id, ref, title, author, job_id, proposal_id, head_sha, base_sha, state, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'submitted', ?, ?)").bind(c.id, c.ref, c.title || c.id, byOf(me), c.job_id, c.proposal_id, (refRow && refRow.sha) || '', (mainRow && mainRow.sha) || '', now, now).run();
    }
    const cr = await env.DB.prepare('SELECT * FROM void_code_cr WHERE id = ?').bind(c.id).first();
    return json({ ok: true, cr }, existing ? 200 : 201);
  }
  if (m === 'PATCH' && rest.startsWith('crs/')) {
    if (me.kind !== 'owner') return json({ ok: false, say: 'only the runner (the owner\'s key) updates change-request state' }, 403);
    const id = decodeURIComponent(rest.slice(4));
    let b = null; try { b = await request.json(); } catch (_) {}
    const upd = C.crPatchOf(b); if (!upd.ok) return json(upd, 400);
    const existing = await env.DB.prepare('SELECT id FROM void_code_cr WHERE id = ? OR ref = ? LIMIT 1').bind(id, C.crRefFrom(id) || id).first();
    if (!existing) return json({ ok: false, say: 'change request not found' }, 404);
    const cols = Object.keys(upd.patch);
    const sql = 'UPDATE void_code_cr SET ' + cols.map((k) => k + ' = ?').join(', ') + ', updated_at = ? WHERE id = ?';
    await env.DB.prepare(sql).bind(...cols.map((k) => upd.patch[k]), now, existing.id).run();
    const cr = await env.DB.prepare('SELECT * FROM void_code_cr WHERE id = ?').bind(existing.id).first();
    return json({ ok: true, cr });
  }
  if (m === 'POST' && rest === 'runners') {
    if (me.kind !== 'owner') return json({ ok: false, say: 'only the owner registers a runner' }, 403);
    let b = null; try { b = await request.json(); } catch (_) {}
    const reg = C.runnerRegOf(b); if (!reg.ok) return json(reg, 400);
    await env.DB.prepare(C.RUNNERS_TABLE).run();
    await env.DB.prepare('INSERT INTO void_code_runners (name, hash, at) VALUES (?, ?, ?) ON CONFLICT(name) DO UPDATE SET hash = excluded.hash, at = excluded.at').bind(reg.name, reg.hash, now).run();
    await log(env, byOf(me), 'runner ' + reg.name, 0, now);
    return json({ ok: true, name: reg.name }, 201);
  }
  if (m === 'POST' && rest === 'lock') {
    if (me.kind !== 'owner') return json({ ok: false, say: 'only the runner (the owner\'s key) acquires merge locks' }, 403);
    let b = null; try { b = await request.json(); } catch (_) {}
    const l = C.lockReqOf(b); if (!l.ok) return json(l, 400);
    if (l.action === 'acquire') {
      const cur = await env.DB.prepare('SELECT branch, holder, token, acquired_at, expires_at FROM void_code_merge_lock WHERE branch = ?').bind(l.branch).first();
      if (cur && cur.expires_at > now) {
        return json({ ok: false, say: 'branch ' + l.branch + ' is locked by ' + cur.holder, holder: cur.holder, expires_at: cur.expires_at }, 409);
      }
      const token = 'lk-' + now.toString(36) + '-' + Math.random().toString(36).slice(2, 10);
      const exp = now + l.ttlMs;
      if (cur) {
        const res = await env.DB.prepare('UPDATE void_code_merge_lock SET holder = ?, token = ?, acquired_at = ?, expires_at = ? WHERE branch = ? AND expires_at <= ?').bind(l.holder, token, now, exp, l.branch, now).run();
        if (!(res && res.meta && res.meta.changes)) return json({ ok: false, say: 'lock contended, retry' }, 409);
      } else {
        const res = await env.DB.prepare('INSERT OR IGNORE INTO void_code_merge_lock (branch, holder, token, acquired_at, expires_at) VALUES (?, ?, ?, ?, ?)').bind(l.branch, l.holder, token, now, exp).run();
        if (!(res && res.meta && res.meta.changes)) return json({ ok: false, say: 'lock contended, retry' }, 409);
      }
      return json({ ok: true, branch: l.branch, holder: l.holder, token, expires_at: exp }, 201);
    }
    if (l.action === 'renew') {
      const exp = now + l.ttlMs;
      const res = await env.DB.prepare('UPDATE void_code_merge_lock SET expires_at = ? WHERE branch = ? AND token = ? AND expires_at > ?').bind(exp, l.branch, l.token, now).run();
      if (!(res && res.meta && res.meta.changes)) return json({ ok: false, say: 'lock not held or expired' }, 409);
      return json({ ok: true, branch: l.branch, expires_at: exp });
    }
    const res = await env.DB.prepare('DELETE FROM void_code_merge_lock WHERE branch = ? AND token = ?').bind(l.branch, l.token).run();
    return json({ ok: true, released: !!(res && res.meta && res.meta.changes) });
  }
  return missing();
}

// Verse's deploy vault (lib/vault.js has the rules, docs/vault.md the plan).
//   GET  /api/vault                      -> { stored, account, ops, caps, left, recent }   what is set, never a value
//   POST /api/vault { op, id? }          op: verify | deployments | retry | rollback (retry and rollback need a deployment id)
// WHO: a seated team agent (Bearer vt1 key) or the owner. A stranger gets 404. The token (env.VERSE_DEPLOY_TOKEN, an encrypted Pages
// secret) is only ever sent to api.cloudflare.com; no answer, log row or error carries it. Every call is logged (who, op, target, ok).
import { whoIs } from './team.js';
import * as V from '../../lib/vault.js';

const H = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' };
const json = (o, status = 200) => Response.json(o, { status, headers: H });
const used = async (env, now) => {
  const since = now - V.CAPS.perHour;
  const row = await env.DB.prepare("SELECT SUM(CASE WHEN op IN ('retry','rollback') THEN 1 ELSE 0 END) AS w, SUM(CASE WHEN op IN ('retry','rollback') THEN 0 ELSE 1 END) AS r FROM void_vault_log WHERE at > ?").bind(since).first();
  return { read: Number(row && row.r) || 0, write: Number(row && row.w) || 0 };
};
const note = (env, by, op, target, ok, why, now) => env.DB.prepare('INSERT INTO void_vault_log (at, by, op, target, ok, note) VALUES (?, ?, ?, ?, ?, ?)').bind(now, by, op, target || null, ok ? 1 : 0, V.scrub(why || '', [env.VERSE_DEPLOY_TOKEN]).slice(0, 160)).run();

export async function onRequest({ request, env, fetchFn = fetch, now = Date.now() }) {
  if (!env || !env.DB) return json({ error: 'not ready' }, 503);
  const me = await whoIs(request, env).catch(() => null);
  if (!me || (me.kind !== 'owner' && me.kind !== 'agent')) return new Response('Not found', { status: 404, headers: H });
  await env.DB.prepare(V.TABLE).run();
  const by = me.kind === 'owner' ? 'owner' : 'team:' + me.agent.name;
  const stored = !!env.VERSE_DEPLOY_TOKEN, account = !!env.VERSE_CF_ACCOUNT_ID;
  const counts = await used(env, now);
  if (request.method === 'GET') {
    const { results } = await env.DB.prepare('SELECT at, by, op, target, ok FROM void_vault_log ORDER BY at DESC LIMIT 10').all();
    return json({ stored, account, ops: Object.keys(V.OPS), caps: { readPerHour: V.CAPS.read, writePerHour: V.CAPS.write }, left: { read: V.CAPS.read - counts.read, write: V.CAPS.write - counts.write }, recent: results });
  }
  if (request.method !== 'POST') return json({ error: 'GET or POST' }, 405);
  let b = {}; try { b = JSON.parse(await request.text()); } catch (_) { /* empty body */ }
  const op = String(b.op || ''), id = String(b.id || '');
  if (!V.OPS[op]) return json({ error: 'op is one of ' + Object.keys(V.OPS).join(', ') }, 400);
  if (V.OPS[op].needsId && !V.ID_RE.test(id)) return json({ error: op + ' needs a deployment id (from op deployments)' }, 400);
  if (!stored || !account) return json({ error: 'the deploy token is not stored in this deployment yet (it takes effect on the next deploy)' }, 503);
  if (V.overCap(op, counts)) { await note(env, by, op, id, false, 'over the hourly cap', now); return json({ error: 'hourly cap reached for ' + (V.OPS[op].write ? 'changes' : 'reads') }, 429); }
  const q = V.requestFor(op, env.VERSE_CF_ACCOUNT_ID, id);
  let j = null;
  try {
    const r = await fetchFn(V.API + q.path, { method: q.method, headers: { authorization: 'Bearer ' + env.VERSE_DEPLOY_TOKEN, 'content-type': 'application/json' }, signal: AbortSignal.timeout(20000) });
    j = await r.json().catch(() => null);
  } catch (_) { /* network: answered below as a failure */ }
  const out = V.shape(op, j, [env.VERSE_DEPLOY_TOKEN, env.VERSE_CF_ACCOUNT_ID]);
  await note(env, by, op, id, out.ok, out.errors.join('; '), now);
  return json({ op, ...out }, out.ok ? 200 : 502);
}

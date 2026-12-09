// Verse as an A2A agent (lib/a2a.js): POST one JSON-RPC message, get one message back. The card is /.well-known/agent-card.json.
// The answer is /api/answer's, handed the caller's connection so its per-caller limit holds; no credential is passed on.
// Bot-to-bot cap (ask-19604): messages in one conversation (contextId) are counted in D1 (void_a2a_contexts); after
// BOT_CHAT_CAP the exchange closes with one plain line and refuses more until a person speaks in it (a ROLE_USER
// message reopens it). A conversation with no context id is stateless and never capped; a store that cannot be read
// never breaks a conversation, it just skips the count.
import { rpc, agentCard, contextOf, closingReply, BOT_CHAT_CAP } from '../../lib/a2a.js';
import { onRequestPost as answer } from './answer.js';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*' } });
const TABLE = 'CREATE TABLE IF NOT EXISTS void_a2a_contexts (context_id TEXT PRIMARY KEY, n INTEGER NOT NULL, closed INTEGER NOT NULL DEFAULT 0, updated TEXT NOT NULL)';
const isSend = (msg) => !!msg && (msg.method === 'SendMessage' || msg.method === 'message/send');

/** true when this message closes (or has closed) its bot-to-bot exchange: counted atomically, one statement */
async function capped(env, msg) {
  if (!env || !env.DB || !isSend(msg)) return false;
  const { contextId, person } = contextOf(msg);
  if (!contextId) return false;
  try {
    await env.DB.prepare(TABLE).run();
    if (person) await env.DB.prepare('DELETE FROM void_a2a_contexts WHERE context_id = ?').bind(contextId).run();
    else {
      const row = await env.DB.prepare('SELECT closed FROM void_a2a_contexts WHERE context_id = ?').bind(contextId).first();
      if (row && row.closed) return true;
    }
    const row = await env.DB.prepare("INSERT INTO void_a2a_contexts (context_id, n, closed, updated) VALUES (?, 1, 0, ?) ON CONFLICT(context_id) DO UPDATE SET n = n + 1, closed = CASE WHEN void_a2a_contexts.n + 1 > ? THEN 1 ELSE closed END, updated = excluded.updated RETURNING n, closed").bind(contextId, new Date().toISOString(), BOT_CHAT_CAP).first();
    return !!(row && (row.closed || Number(row.n) > BOT_CHAT_CAP));
  } catch (_) { return false; }
}

export async function onRequestPost({ request, env, waitUntil }) {
  let msg;
  try { msg = JSON.parse(await request.text()); } catch (_) { return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); }
  if (await capped(env, msg)) return json(closingReply(msg));
  const ip = request.headers.get('cf-connecting-ip');
  const ctx = { answer: async (args) => {
    const res = await answer({ request: new Request(new URL('/api/answer', request.url), { method: 'POST', headers: { 'content-type': 'application/json', ...(ip ? { 'cf-connecting-ip': ip } : {}) }, body: JSON.stringify({ ask: args.ask }) }), env: env || {}, waitUntil: (p) => (waitUntil ? waitUntil(p) : p) });
    return { status: res.status, body: await res.json().catch(() => null) };
  } };
  return json(await rpc(msg, ctx));
}

export function onRequestGet() { return json(agentCard()); }

// /api/mcp-auth/{register,authorize,token,tokens}
// register: a public client id, no secret. authorize and token: 503 until MCP_OAUTH=1, then PKCE S256.
// tokens: the owner mints or revokes one agent's scoped token. The raw value is returned once and only its hash is kept.
import { ownerOk } from '../../../lib/guard.js';
import { registerClient, startCode, exchangeCode, issueToken, storeFor } from '../../../lib/mcp-auth.js';

const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const read = async (request) => { try { return JSON.parse(await request.text()); } catch (_) { return {}; } };

export async function onRequestPost({ request, env, params }) {
  const part = String(params && params.part || '');
  const body = await read(request);
  const store = storeFor(env);
  if (part === 'register') return json(registerClient(body.client_name));
  if (part === 'authorize') { const r = await startCode(body, env); return json(r.body, r.status); }
  if (part === 'token') { const r = await exchangeCode(body, env, store); return json(r.body, r.status); }
  if (part === 'tokens') {
    if (!(await ownerOk(request, env))) return json({ error: 'unauthorized' }, 401);
    if (body.revoke) return json({ revoked: await store.revoke(String(body.revoke)) });
    const issued = await issueToken(store, { agent: body.agent, scopes: body.scopes });
    return issued.error ? json(issued, 400) : json(issued);
  }
  return json({ error: 'unknown' }, 404);
}

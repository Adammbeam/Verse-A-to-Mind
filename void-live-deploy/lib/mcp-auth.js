// Per-agent MCP tokens and the OAuth 2.1 metadata a remote client needs.
// The public read-only /api/mcp stays open: that is the product, and it has no write scope.
// A caller that sends a vat_ token is checked. Set MCP_AGENT_AUTH=require to 401 everyone else.
// PKCE login stays off (MCP_OAUTH=1) until an authorization server is wanted. No new secret is stored.
export const SCOPES = ['notes:read', 'notes:write'];

const mem = new Map();
const codes = new Map();

export const sha256 = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s))))].map((x) => x.toString(16).padStart(2, '0')).join('');
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => x.toString(16).padStart(2, '0')).join('');
const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');

/** S256 code challenge for a PKCE verifier. */
export async function codeChallenge(verifier) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(verifier)));
  return b64url(new Uint8Array(digest));
}

export function protectedResource(origin) {
  return { resource: origin + '/api/mcp', authorization_servers: [origin], scopes_supported: [...SCOPES], bearer_methods_supported: ['header'] };
}
export function authorizationServer(origin) {
  return {
    issuer: origin,
    authorization_endpoint: origin + '/api/mcp-auth/authorize',
    token_endpoint: origin + '/api/mcp-auth/token',
    registration_endpoint: origin + '/api/mcp-auth/register',
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
  };
}
export function wwwAuthenticate(origin) {
  return 'Bearer realm="verse", resource_metadata="' + origin + '/.well-known/oauth-protected-resource"';
}
export function unauthorized(origin) {
  return Response.json({ error: 'unauthorized', authorization_server: origin + '/.well-known/oauth-authorization-server' }, {
    status: 401, headers: { 'www-authenticate': wwwAuthenticate(origin), 'cache-control': 'no-store' },
  });
}

export function memoryStore(map = new Map()) {
  return {
    async save(row) { map.set(row.hash, { ...row }); },
    async byHash(hash) { return map.get(hash) || null; },
    async revoke(id) { for (const row of map.values()) if (row.id === id) { row.revoked = 1; return true; } return false; },
  };
}

/** D1 when the site has a database, otherwise this isolate's memory. The raw token is never stored. */
export function storeFor(env, fallback = mem) {
  if (!env || !env.DB) return memoryStore(fallback);
  const db = env.DB;
  const ready = db.prepare('CREATE TABLE IF NOT EXISTS void_agent_tokens (id TEXT PRIMARY KEY, agent TEXT NOT NULL, scopes TEXT NOT NULL, hash TEXT NOT NULL, revoked INTEGER NOT NULL, at TEXT NOT NULL)').run();
  return {
    async save(row) {
      await ready;
      await db.prepare('INSERT INTO void_agent_tokens (id, agent, scopes, hash, revoked, at) VALUES (?, ?, ?, ?, ?, ?)').bind(row.id, row.agent, JSON.stringify(row.scopes), row.hash, row.revoked ? 1 : 0, row.at).run();
    },
    async byHash(hash) {
      await ready;
      const r = await db.prepare('SELECT id, agent, scopes, hash, revoked FROM void_agent_tokens WHERE hash = ?').bind(hash).first();
      return r ? { id: r.id, agent: r.agent, scopes: JSON.parse(r.scopes || '[]'), hash: r.hash, revoked: r.revoked ? 1 : 0 } : null;
    },
    async revoke(id) {
      await ready;
      const r = await db.prepare('UPDATE void_agent_tokens SET revoked = 1 WHERE id = ? AND revoked = 0').bind(id).run();
      return !!(r.meta && r.meta.changes);
    },
  };
}

export async function issueToken(store, { agent, scopes }) {
  const name = String(agent || '').trim().slice(0, 60);
  const scope = [...new Set((Array.isArray(scopes) ? scopes : []).filter((s) => SCOPES.includes(s)))];
  if (!name || !scope.length) return { error: 'name an agent and at least one of ' + SCOPES.join(', ') };
  const token = 'vat_' + hex(16);
  const row = { id: 'ag_' + hex(4), agent: name, scopes: scope, hash: await sha256(token), revoked: 0, at: new Date().toISOString() };
  await store.save(row);
  return { token, id: row.id, agent: row.agent, scopes: row.scopes };
}

/** null when the call may proceed. A vat_ token is checked. Other Authorization values are left for the route that already owns them. */
export async function blockedRequest(request, env, store) {
  const origin = new URL(request.url).origin;
  const header = request.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return String(env && env.MCP_AGENT_AUTH || '') === 'require' ? unauthorized(origin) : null;
  if (!token.startsWith('vat_')) return null;
  const row = await (store || storeFor(env)).byHash(await sha256(token));
  if (!row || row.revoked) return unauthorized(origin);
  return null;
}

export function registerClient(name) {
  return { client_id: 'verse-client-' + hex(4), client_name: String(name || 'agent').slice(0, 80), token_endpoint_auth_method: 'none' };
}

export async function startCode(body, env) {
  if (String(env && env.MCP_OAUTH || '') !== '1') return { status: 503, body: { error: 'not enabled' } };
  const challenge = String(body && body.code_challenge || '');
  if (!/^[A-Za-z0-9_-]{43,128}$/.test(challenge)) return { status: 400, body: { error: 'invalid_challenge' } };
  const code = 'code_' + hex(8);
  codes.set(code, { challenge, agent: String(body.agent || 'agent').slice(0, 60) });
  return { status: 200, body: { code, code_challenge_method: 'S256' } };
}

export async function exchangeCode(body, env, store) {
  if (String(env && env.MCP_OAUTH || '') !== '1') return { status: 503, body: { error: 'not enabled' } };
  const row = codes.get(String(body && body.code || ''));
  if (!row) return { status: 400, body: { error: 'invalid_grant' } };
  if (await codeChallenge(body.code_verifier || '') !== row.challenge) return { status: 400, body: { error: 'invalid_grant' } };
  codes.delete(String(body.code));
  const issued = await issueToken(store, { agent: row.agent, scopes: ['notes:read'] });
  return issued.error ? { status: 400, body: issued } : { status: 200, body: { access_token: issued.token, token_type: 'Bearer', scope: issued.scopes.join(' ') } };
}

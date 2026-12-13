// Per-agent MCP tokens, a 401 with OAuth metadata, and PKCE that stays off until MCP_OAUTH=1.
// Run: node --test tools/mcp-auth.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { codeChallenge, blockedRequest, memoryStore, issueToken, startCode, exchangeCode, protectedResource, authorizationServer } from '../void-live-deploy/lib/mcp-auth.js';
import { onRequestPost as authPost } from '../void-live-deploy/functions/api/mcp-auth/[part].js';
import { onRequestGet as resourceGet } from '../void-live-deploy/functions/.well-known/oauth-protected-resource.js';
import { onRequestGet as serverGet } from '../void-live-deploy/functions/.well-known/oauth-authorization-server.js';
import { onRequestPost as mcpPost } from '../void-live-deploy/functions/api/mcp.js';

const origin = 'https://a-to-mind.com';
const post = (part, body, headers = {}) => authPost({
  request: new Request(origin + '/api/mcp-auth/' + part, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }),
  env: headers.authorization ? { READ_TOKEN: 'owner-example' } : {},
  params: { part },
});

test('metadata names PKCE S256 and the resource, and a protected call is 401', async () => {
  const meta = await (await resourceGet({ request: new Request(origin + '/.well-known/oauth-protected-resource') })).json();
  assert.equal(meta.resource, origin + '/api/mcp');
  assert.deepEqual(protectedResource(origin).scopes_supported, ['notes:read', 'notes:write']);
  const as = await (await serverGet({ request: new Request(origin + '/.well-known/oauth-authorization-server') })).json();
  assert.deepEqual(as.code_challenge_methods_supported, ['S256']);
  assert.equal(as.token_endpoint_auth_methods_supported[0], 'none');
  assert.equal(authorizationServer(origin).authorization_endpoint, origin + '/api/mcp-auth/authorize');
  const denied = await blockedRequest(new Request(origin + '/api/mcp', { method: 'POST' }), { MCP_AGENT_AUTH: 'require' });
  assert.equal(denied.status, 401);
  assert.match(denied.headers.get('www-authenticate'), /resource_metadata="https:\/\/a-to-mind.com\/\.well-known\/oauth-protected-resource"/);
  const open = await mcpPost({ request: new Request(origin + '/api/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }) }), env: {} });
  assert.equal(open.status, 200);
});

test('an owner mints a scoped token, a bad one is 401, and revoke sticks', async () => {
  const store = memoryStore();
  const issued = await issueToken(store, { agent: 'runner-a', scopes: ['notes:read', 'nope'] });
  assert.deepEqual(issued.scopes, ['notes:read']);
  const ok = await blockedRequest(new Request(origin + '/api/mcp', { headers: { authorization: 'Bearer ' + issued.token } }), {}, store);
  assert.equal(ok, null);
  const bad = await blockedRequest(new Request(origin + '/api/mcp', { headers: { authorization: 'Bearer vat_example_missing' } }), {}, store);
  assert.equal(bad.status, 401);
  assert.equal(await store.revoke(issued.id), true);
  const gone = await blockedRequest(new Request(origin + '/api/mcp', { headers: { authorization: 'Bearer ' + issued.token } }), {}, store);
  assert.equal(gone.status, 401);
  const stranger = await post('tokens', { agent: 'x', scopes: ['notes:write'] });
  assert.equal(stranger.status, 401);
  const minted = await post('tokens', { agent: 'runner-b', scopes: ['notes:write'] }, { authorization: 'Bearer owner-example' });
  assert.equal(minted.status, 200);
  const body = await minted.json();
  assert.ok(body.token.startsWith('vat_'));
  const revoked = await post('tokens', { revoke: body.id }, { authorization: 'Bearer owner-example' });
  assert.equal((await revoked.json()).revoked, true);
});

test('PKCE is not enabled until the flag, then a verifier exchanges for one token', async () => {
  assert.equal((await startCode({ code_challenge: 'x' }, {})).status, 503);
  const verifier = 'example-verifier-example-verifier-example-ok';
  const challenge = await codeChallenge(verifier);
  const started = await startCode({ code_challenge: challenge, agent: 'cursor' }, { MCP_OAUTH: '1' });
  assert.equal(started.status, 200);
  const store = memoryStore();
  const wrong = await exchangeCode({ code: started.body.code, code_verifier: verifier + '-no' }, { MCP_OAUTH: '1' }, store);
  assert.equal(wrong.status, 400);
  const again = await startCode({ code_challenge: challenge, agent: 'cursor' }, { MCP_OAUTH: '1' });
  const traded = await exchangeCode({ code: again.body.code, code_verifier: verifier }, { MCP_OAUTH: '1' }, store);
  assert.equal(traded.status, 200);
  assert.equal(traded.body.scope, 'notes:read');
  assert.match(traded.body.access_token, /^vat_/);
});

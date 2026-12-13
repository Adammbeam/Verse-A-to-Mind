// OAuth 2.1 authorization-server metadata. PKCE S256, no client secret.
import { authorizationServer } from '../../lib/mcp-auth.js';

export function onRequestGet({ request }) {
  return Response.json(authorizationServer(new URL(request.url).origin), { headers: { 'cache-control': 'public, max-age=3600' } });
}

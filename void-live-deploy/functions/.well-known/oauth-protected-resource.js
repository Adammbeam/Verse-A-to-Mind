// RFC 9728 protected-resource metadata for Verse's MCP server.
import { protectedResource } from '../../lib/mcp-auth.js';

export function onRequestGet({ request }) {
  return Response.json(protectedResource(new URL(request.url).origin), { headers: { 'cache-control': 'public, max-age=3600' } });
}

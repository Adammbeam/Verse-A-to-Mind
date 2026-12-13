// GET /api/agent/catalog: products and prices as JSON for an agent. Not the store checkout.
import { agentCatalog } from '../../../lib/agent-catalog.js';

export function onRequestGet() {
  return Response.json({ products: agentCatalog() }, { headers: { 'cache-control': 'public, max-age=300' } });
}

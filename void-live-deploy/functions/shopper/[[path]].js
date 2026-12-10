// GET /shopper/: what a stranger found, for the owner only. Anyone else gets the same answer as a missing page.
import { ownerGate } from '../../lib/owner-gate.js';
import { readShopper, shopperHtml } from '../../lib/mystery-shopper.js';

const NO = () => new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });

export async function onRequestGet({ request, env }) {
  if (!(await ownerGate(request, env))) return NO();
  const path = new URL(request.url).pathname;
  if (path !== '/shopper' && path !== '/shopper/') return NO();
  return new Response(shopperHtml(await readShopper(env)), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
}

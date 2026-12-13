// GET /api/shopper: the latest stranger walk, for the owner only. Anyone else gets the same answer as a missing page.
// The clock writes the row (lib/mystery-shopper.js). This route only reads it. No input, no secret.
import { ownerGate } from '../../lib/owner-gate.js';
import { readShopper } from '../../lib/mystery-shopper.js';

const NO = () => new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });

export async function onRequestGet({ request, env }) {
  if (!(await ownerGate(request, env))) return NO();
  const report = await readShopper(env);
  return Response.json(report || { score: null, findings: [], trend: [], note: 'no walk yet' }, { headers: { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
}

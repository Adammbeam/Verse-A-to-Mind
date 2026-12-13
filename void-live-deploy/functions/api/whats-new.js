// GET /api/whats-new?days=7  plain lines and a short summary from the growth changelog. No model.
import { recap } from '../../lib/layer/whats-new.js';

async function entriesOf(env, request) {
  if (!env || !env.ASSETS) return [];
  try {
    const res = await env.ASSETS.fetch(new Request(new URL('/void.growth.json', request.url)));
    if (!res.ok) return [];
    const json = await res.json();
    return Array.isArray(json) ? json : [];
  } catch (_) { return []; }
}

export async function onRequestGet({ request, env }) {
  const days = new URL(request.url).searchParams.get('days');
  const body = recap(await entriesOf(env, request), { now: Date.now(), days });
  return Response.json(body, { headers: { 'cache-control': 'public, max-age=300' } });
}

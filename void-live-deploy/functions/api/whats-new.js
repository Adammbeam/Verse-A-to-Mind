// GET /api/whats-new?days=7  plain lines and a short summary from the growth changelog. No model.
import { recap, plain } from '../../lib/layer/whats-new.js';
import { readVersion, groupByVersion } from '../../lib/verse-version.js';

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
  const entries = await entriesOf(env, request);
  const body = recap(entries, { now: Date.now(), days });
  const record = await readVersion(env, new URL(request.url).origin);
  if (record) {
    body.version = record.version;
    body.label = record.label;
    body.groups = groupByVersion(entries, record, { since: Date.parse(body.since), limit: body.lines.length || 30, plain });
  }
  return Response.json(body, { headers: { 'cache-control': 'public, max-age=300' } });
}

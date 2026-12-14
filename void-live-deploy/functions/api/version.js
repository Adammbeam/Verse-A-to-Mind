// GET /api/version  Verse's version number: Verse 1.<n>, n = change requests landed on main (tools/verse-version.mjs writes /version.json on every deploy).
import { readVersion } from '../../lib/verse-version.js';

export async function onRequestGet({ request, env }) {
  const rec = await readVersion(env, new URL(request.url).origin);
  const headers = { 'cache-control': 'public, max-age=60', 'access-control-allow-origin': '*' };
  if (!rec) return Response.json({ version: null, label: null }, { status: 503, headers });
  const { history, ...rest } = rec;
  return Response.json(rest, { headers });
}

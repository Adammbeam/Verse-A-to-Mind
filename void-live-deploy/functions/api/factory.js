// The software factory's door (lib/factory.js): POST runs the daily tick (the verse-cron Worker knocks it once a day; a second knock
// the same UTC day does nothing), GET plans it without writing (?dry is implied): which signals would become which jobs. Owner token only.
import { ownerOk } from '../../lib/guard.js';
import { factoryTick } from '../../lib/factory.js';

export async function onRequestGet({ request, env }) {
  if (!(await ownerOk(request, env))) return new Response('no', { status: 401 });
  try { return Response.json(await factoryTick(env, { dry: true })); } catch (_) { return new Response('factory error', { status: 500 }); }
}

export async function onRequestPost({ request, env }) {
  if (!(await ownerOk(request, env))) return new Response('no', { status: 401 });
  try { return Response.json(await factoryTick(env)); } catch (_) { return new Response('factory error', { status: 500 }); }
}

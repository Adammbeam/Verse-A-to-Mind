// POST /api/services  save a service intake before checkout. GET is the owner's list.
// Payment is not taken here. The page calls POST /api/store/checkout itself.
import { ownerOk } from '../../lib/guard.js';
import { cleanIntake } from '../../lib/layer/service-intake.js';

const TABLE = 'CREATE TABLE IF NOT EXISTS void_service_intake (id TEXT PRIMARY KEY, service TEXT NOT NULL, email TEXT NOT NULL, answers TEXT NOT NULL, status TEXT NOT NULL, at TEXT NOT NULL)';
const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => x.toString(16).padStart(2, '0')).join('');

export async function onRequestGet({ request, env }) {
  if (!(await ownerOk(request, env))) return json({ error: 'owner only' }, 401);
  if (!env || !env.DB) return json({ intakes: [] });
  try {
    await env.DB.prepare(TABLE).run();
    const rows = (await env.DB.prepare('SELECT id, service, email, answers, status, at FROM void_service_intake ORDER BY at DESC LIMIT 50').all()).results || [];
    return json({ intakes: rows.map((r) => ({ id: r.id, service: r.service, email: r.email, answers: JSON.parse(r.answers || '{}'), status: r.status, at: r.at })) });
  } catch (_) { return json({ intakes: [] }); }
}

export async function onRequestPost({ request, env }) {
  let body = {};
  try { body = JSON.parse((await request.text()).slice(0, 4000)); } catch (_) { return json({ error: 'bad' }, 400); }
  const cleaned = cleanIntake(body);
  if (!cleaned.ok) return json({ error: cleaned.error }, 400);
  if (!env || !env.DB) return json({ error: 'could not save that just now' }, 503);
  const id = 'in_' + hex(8), at = new Date().toISOString();
  try {
    await env.DB.prepare(TABLE).run();
    await env.DB.prepare('INSERT INTO void_service_intake (id, service, email, answers, status, at) VALUES (?, ?, ?, ?, ?, ?)').bind(id, cleaned.service.id, cleaned.answers.email, JSON.stringify(cleaned.answers), 'saved', at).run();
  } catch (_) { return json({ error: 'could not save that just now' }, 503); }
  return json({ saved: true, id }, 201);
}

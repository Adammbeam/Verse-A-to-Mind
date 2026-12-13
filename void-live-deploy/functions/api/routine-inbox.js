// GET /api/routine-inbox: the latest scheduled automation results. No log text.
import { inboxOf } from '../../lib/routine-inbox.js';

const json = (results) => Response.json({ results }, { headers: { 'cache-control': 'no-store' } });

export async function onRequestGet({ env }) {
  if (!env || !env.DB) return json([]);
  try {
    const runs = (await env.DB.prepare("SELECT rule_id, at, trigger, ok FROM void_automation_runs WHERE trigger = 'schedule' ORDER BY at DESC LIMIT 30").all()).results || [];
    const rules = (await env.DB.prepare('SELECT id, name FROM void_automations').all()).results || [];
    const names = {};
    for (const r of rules) names[r.id] = r.name;
    return json(inboxOf(runs, names));
  } catch (_) { return json([]); }
}

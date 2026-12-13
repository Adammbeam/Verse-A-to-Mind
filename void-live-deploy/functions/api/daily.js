// Today's arcade challenge board. Scores live in D1. The address is hashed and not stored. No new secret: the existing SALT is used when it is set.
import { nyDay, prevDay, pick, cleanName, scoreOk, nextRow } from '../../lib/daily-challenge.js';

const TABLE = 'CREATE TABLE IF NOT EXISTS void_daily_score (day TEXT NOT NULL, game TEXT NOT NULL, ip TEXT NOT NULL, name TEXT NOT NULL, score INTEGER NOT NULL, tries INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (day, game, ip))';
const json = (o, status = 200) => Response.json(o, { status, headers: { 'cache-control': 'no-store' } });

async function ipOf(request, env) {
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip + '|' + ((env && env.SALT) || 'verse-daily')));
  return [...new Uint8Array(buf)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function onRequest({ request, env }) {
  if (!env || !env.DB) return json({ ok: false, error: 'no database' }, 503);
  await env.DB.prepare(TABLE).run();
  const day = nyDay();
  const game = pick(day);
  const face = { id: game.id, name: game.name, href: game.href, max: game.max, unit: game.unit, hint: game.hint };
  if (request.method === 'GET') {
    const top = (await env.DB.prepare('SELECT name, score FROM void_daily_score WHERE day = ? AND game = ? ORDER BY score DESC, at ASC LIMIT 10').bind(day, game.id).all()).results || [];
    const yDay = prevDay(day);
    const yGame = pick(yDay);
    const y = await env.DB.prepare('SELECT name, score FROM void_daily_score WHERE day = ? AND game = ? ORDER BY score DESC, at ASC LIMIT 1').bind(yDay, yGame.id).first();
    return json({ ok: true, day, game: face, top, yesterday: y ? { day: yDay, game: yGame.name, name: y.name, score: y.score } : null });
  }
  if (request.method !== 'POST') return json({ ok: false, error: 'GET or POST' }, 405);
  let body = {};
  try { body = await request.json(); } catch (_) { return json({ ok: false, error: 'bad json' }, 400); }
  if (!body || body.game !== game.id) return json({ ok: false, error: 'that is not today\'s game' }, 400);
  const name = cleanName(body.name);
  if (!name) return json({ ok: false, error: 'use 2 to 16 letters or numbers' }, 400);
  if (!scoreOk(game, body.score)) return json({ ok: false, error: 'that score is not plausible' }, 400);
  const ip = await ipOf(request, env);
  const prev = await env.DB.prepare('SELECT name, score, tries, at FROM void_daily_score WHERE day = ? AND game = ? AND ip = ?').bind(day, game.id, ip).first();
  const next = nextRow(prev, name, body.score, Date.now());
  if (next.error) return json({ ok: false, error: next.error }, 429);
  await env.DB.prepare('INSERT INTO void_daily_score (day, game, ip, name, score, tries, at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(day, game, ip) DO UPDATE SET name = excluded.name, score = excluded.score, tries = excluded.tries, at = excluded.at').bind(day, game.id, ip, next.name, next.score, next.tries, next.at).run();
  return json({ ok: true, name: next.name, score: next.score });
}

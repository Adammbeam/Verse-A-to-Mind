// /api/drift — Verse's Telemetry drift store.
// POST { ask, guess1, guess2, skillAsk, skillGuess, meaning, skillMatch, textLeak,
//        phoneReadable, drift, cause, shots, verseVersion, calibration, round, at }
//   stores one drift entry in D1 (void_drift). Owner-gated: only the bench or a
//   caller with the owner token writes here.
// GET -> { entries: [...] } all drift entries, newest first. Public: the drift
// map page reads this to show the heat grid (green survived, red mutated).
import { tablesReady } from '../../lib/db.js';
import { json as jsonPlain } from '../../lib/http.js';
import { ownerOk } from '../../lib/guard.js';

const TABLES = [
  `CREATE TABLE IF NOT EXISTS void_drift (
    id TEXT PRIMARY KEY,
    ask TEXT NOT NULL,
    guess1 TEXT NOT NULL,
    guess2 TEXT NOT NULL,
    skill_ask TEXT,
    skill_guess TEXT,
    meaning INTEGER,
    skill_match INTEGER,
    text_leak INTEGER,
    phone_readable INTEGER,
    drift INTEGER NOT NULL,
    cause TEXT NOT NULL,
    shots TEXT,
    verse_version TEXT,
    calibration INTEGER,
    round INTEGER,
    at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS void_drift_at ON void_drift(at DESC)`,
  `CREATE INDEX IF NOT EXISTS void_drift_cause ON void_drift(cause)`,
];
const ready = tablesReady(TABLES);
const json = (body, status = 200) => jsonPlain(body, status);

// one drift entry's id: ask + timestamp, so reruns of the same ask are distinct.
const idOf = (ask, at) => {
  let h = 0;
  for (const ch of String(ask)) h = ((h << 5) - h + ch.charCodeAt(0)) | 0;
  return 'drift-' + Math.abs(h).toString(36) + '-' + String(at || '').slice(0, 16).replace(/[^a-z0-9]/g, '-');
};

export async function onRequestPost({ request, env }) {
  if (!(await ownerOk(request))) return new Response('no', { status: 401 });
  let body;
  try { body = await request.json(); } catch (_) { return json({ error: 'send JSON drift entry' }, 400); }
  const ask = String(body && body.ask || '').slice(0, 300);
  if (!ask) return json({ error: 'an ask, please' }, 400);
  const at = String(body && body.at || new Date().toISOString());
  const id = idOf(ask, at);
  try {
    await ready(env);
    await env.DB.prepare(
      `INSERT INTO void_drift (id, ask, guess1, guess2, skill_ask, skill_guess, meaning,
        skill_match, text_leak, phone_readable, drift, cause, shots, verse_version,
        calibration, round, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      id, ask,
      String(body.guess1 || '').slice(0, 300),
      String(body.guess2 || '').slice(0, 300),
      String(body.skillAsk || '').slice(0, 60) || null,
      String(body.skillGuess || '').slice(0, 60) || null,
      body.meaning == null ? null : Number(body.meaning),
      body.skillMatch === true ? 1 : 0,
      body.textLeak === true ? 1 : 0,
      body.phoneReadable === true ? 1 : 0,
      Number(body.drift || 0),
      String(body.cause || 'clean').slice(0, 60),
      body.shots ? JSON.stringify(body.shots) : null,
      String(body.verseVersion || '').slice(0, 20) || null,
      body.calibration === true ? 1 : 0,
      body.round == null ? null : Number(body.round),
      at
    ).run();
  } catch (e) { return json({ error: 'drift store failed: ' + String(e && e.message || e).slice(0, 100) }, 503); }
  return json({ ok: true, id });
}

export async function onRequestGet({ request, env }) {
  try {
    await ready(env);
    const { results } = await env.DB.prepare(
      'SELECT * FROM void_drift ORDER BY at DESC LIMIT 200'
    ).all();
    return json({ entries: results || [] });
  } catch (e) { return json({ error: 'drift read failed: ' + String(e && e.message || e).slice(0, 100) }, 503); }
}

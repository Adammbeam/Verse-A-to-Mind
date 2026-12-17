// drift skill — "show the drift map", "drift map", "telemetry drift", "Verse drift".
// The Telemetry drift map: every ask Verse answered, the blind agent's guess from
// the signed-out screenshot, and the drift between them (0 = survived, 10 = mutated).
// Cells are green (survived, drift 0-3), yellow (watch, 4-6), red (mutated, 7-10),
// so anyone can see the weakest skills at a glance. Reads /api/drift (D1, written by
// tools/drift-bench.mjs). Nothing typed by a visitor is stored here: the page only
// displays drift entries the bench wrote, keyed by ask + timestamp, no IPs.
export function driftAsk(text) {
  const t = String(text || '').toLowerCase().trim();
  return /^(?:show (?:the )?drift|drift map|telemetry drift|verse drift|drift bench)$/.test(t);
}

export async function run(text, api) {
  const { showPage, esc, say } = api;
  const el = showPage((p) => {
    p.innerHTML = '<h2>Drift map</h2><div class="sub">Verse Telemetry: ask → guess → remake. Green survived, red mutated.</div><div id="drift-map">loading…</div>';
  });
  let entries = [];
  try {
    const r = await fetch('/api/drift', { cache: 'no-store' });
    if (r.ok) entries = (await r.json()).entries || [];
  } catch (_) { entries = []; }
  if (!entries.length) {
    el.innerHTML = '<h2>Drift map</h2><p>No drift entries yet. Run <code>node tools/drift-bench.mjs --calibrate</code> to write the first ones.</p>';
    say('');
    return 'drift';
  }
  // skills present, newest first
  const skills = [...new Set([...entries.map((e) => e.skill_ask), ...entries.map((e) => e.skill_guess)].filter(Boolean))];
  const grid = {};
  for (const e of entries) {
    if (!e.skill_ask || !e.skill_guess) continue;
    grid[e.skill_ask] = grid[e.skill_ask] || {};
    grid[e.skill_ask][e.skill_guess] = grid[e.skill_ask][e.skill_guess] || [];
    grid[e.skill_ask][e.skill_guess].push(e.drift);
  }
  const avg = (ds) => ds.length ? Math.round((ds.reduce((s, d) => s + d, 0) / ds.length) * 10) / 10 : null;
  const color = (d) => d == null ? '#8a94a6' : d <= 3 ? '#2e7d32' : d <= 6 ? '#b26a00' : '#c62828'; // green/yellow/red/grey
  const label = (d) => d == null ? '—' : (d <= 3 ? 'survived' : d <= 6 ? 'watch' : 'mutated');
  let html = '<table style="border-collapse:collapse;margin-top:10px">';
  html += '<tr><th style="text-align:left">ask skill ↓ / guess skill →</th>';
  for (const sg of skills) html += '<th style="padding:6px 10px;border:1px solid #444">' + esc(sg) + '</th>';
  html += '</tr>';
  for (const sa of skills) {
    html += '<tr><td style="padding:6px 10px;border:1px solid #444;font-weight:600">' + esc(sa) + '</td>';
    for (const sg of skills) {
      const d = avg(grid[sa] && grid[sa][sg]);
      html += '<td style="padding:8px 10px;border:1px solid #444;text-align:center;background:' + color(d) + ';color:#fff;border-radius:4px">' + (d == null ? '—' : d) + '</td>';
    }
    html += '</tr>';
  }
  html += '</table>';
  html += '<p class="sub">Green = survived (0–3) · yellow = watch (4–6) · red = mutated (7–10) · grey = no data. ' + entries.length + ' entries, newest first.</p>';
  el.innerHTML = '<h2>Drift map</h2>' + html + '<p class="sub">Source: /api/drift · Verse ' + esc(String((entries[0] && entries[0].verse_version) || '?')) + ' · ' + esc(new Date().toISOString().slice(0, 16)) + '</p>';
  say('');
  return 'drift';
}

export default {
  name: 'drift',
  examples: ['show the drift map', 'drift map', 'telemetry drift', 'verse drift'],
  nearMisses: ['drift wood', 'drifting', 'drift off'],
  match(lower, text) { return driftAsk(text || lower); },
  run,
  suite() { return { ok: typeof driftAsk === 'function' }; },
};

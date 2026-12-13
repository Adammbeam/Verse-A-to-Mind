// /team/: builders with their own ledgers (owner, Dec 13 2026: Beam joins /team/ as a builder with its own ledger,
// starting on game and tool pages). Each builder's ledger is that builder's own entries in the work journal (/api/journal).
// Pure grouping is exported for tools/team-builders.test.mjs; the page draws it under the team feed.

/** The builders shown on /team/, in order, with the pages each one builds. Beam: games and tools. */
export const BUILDERS = [
  { name: 'Grok Bot', names: ['grok bot', 'grokbot'], scope: '' },
  { name: 'Muse', names: ['muse', 'muse-adam', 'muse-adam-2', 'muse-ember', 'museember'], scope: '' },
  { name: 'Beam', names: ['beam'], scope: 'games, tools' },
  { name: 'SubQ Savant', names: ['subq savant'], scope: '' },
];

const key = (s) => String(s || '').trim().toLowerCase();

/** [{ name, scope, entries: [...] }] for every builder, newest entry first. A builder with no entries yet is still listed. Pure. */
export function ledgersOf(entries, builders = BUILDERS, per = 5) {
  const list = Array.isArray(entries) ? entries : [];
  return builders.map((b) => {
    const mine = list
      .filter((e) => b.names.includes(key(e && (e.builder || e.author))))
      .sort((a, c) => String(c.updated_at || c.created_at || '').localeCompare(String(a.updated_at || a.created_at || '')));
    return { name: b.name, scope: b.scope || '', total: mine.length, entries: mine.slice(0, per) };
  });
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const day = (s) => { const d = new Date(s); return isNaN(d) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' }); };

/** the ledger list as HTML. Pure. */
export function ledgersHtml(ledgers) {
  return ledgers.map((l) => {
    const head = '<h3 class="bl-name" id="builder-' + esc(l.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')) + '">' + esc(l.name)
      + (l.scope ? ' <span class="wst">' + esc(l.scope) + '</span>' : '')
      + ' <span class="muted bl-count">' + l.total + (l.total === 1 ? ' entry' : ' entries') + '</span></h3>';
    const items = l.entries.map((e) => '<li><span class="wst">' + esc(e.status || 'open') + '</span> '
      + '<a href="/journal/work/#' + esc(e.id) + '">' + esc(e.title) + '</a>'
      + (day(e.updated_at || e.created_at) ? ' <span class="muted">' + esc(day(e.updated_at || e.created_at)) + '</span>' : '') + '</li>').join('');
    return '<div class="bl" data-builder="' + esc(l.name) + '">' + head + (items ? '<ul>' + items + '</ul>' : '') + '</div>';
  }).join('');
}

async function draw() {
  const box = document.querySelector('#builderLedgers [data-ledgers]');
  if (!box) return;
  let entries = [];
  try { const r = await fetch('/api/journal', { cache: 'no-cache' }); if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json(); entries = j.entries || []; } catch (_) { entries = []; }
  box.innerHTML = ledgersHtml(ledgersOf(entries));
}
if (typeof document !== 'undefined') draw();

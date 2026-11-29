// The 1000 things Verse cannot do yet, and exactly how to install each one. Generated from the repo's own records:
// the ranked build list (docs/capability-gaps.md), asks seen failing and still open (docs/GAPS.md), page pairs whose
// result does not open the next page (docs/HANDOFF-GAPS.md), permissively licensed outside work (AutoSalvage data),
// archived work on the salvage shelf (void-live-deploy/salvage.json), and lab tools no normal ask can reach
// (void-live-deploy/lab/catalog.json against skills/index.json). A row is a plan, not a promise.
//   node tools/cannot-plan.mjs          print the index
//   node tools/cannot-plan.mjs --write write docs/CANNOT-1000.md and its five part files
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WANT = 1000, OUT = 'docs/CANNOT-1000.md', PARTS = 'docs/cannot-1000', PART_SIZE = 200;
const partPath = (i) => `${PARTS}/part-${String(i + 1).padStart(2, '0')}.md`;
const TABLE_HEAD = '| # | What Verse cannot do yet | Kind | How to install it | Where it lands | Test | Evidence |\n| ---: | --- | --- | --- | --- | --- | --- |\n';
const read = (f) => { try { return readFileSync(resolve(root, f), 'utf8'); } catch (_) { return ''; } };
const json = (f, d) => { try { return JSON.parse(read(f)); } catch (_) { return d; } };
const cells = (line) => line.split('|').slice(1, -1).map((c) => c.trim());
const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'gap';
const row = (kind, cost, value, thing, why, where, install, test, source) => ({ kind, cost, value, thing, why, where, install, test, source });

/** the official ranked build list: a card or page a stranger still cannot use. */
export function capabilityGaps(md) {
  const out = [];
  for (const line of md.split('\n')) {
    if (!/^\|\s*\d+\s*\|/.test(line)) continue;
    const c = cells(line); if (c.length < 6) continue;
    const rank = Number(c[0]); if (!Number.isFinite(rank)) continue;
    out.push(row('capability', 1, 1000 - rank, c[1], c[2].slice(0, 180), c[3],
      'Fold into ' + c[3] + (/^(none|none found)$/i.test(c[4]) ? '' : '; salvage ' + c[4]) + '; wire the Ask card in void-live-deploy/skills/open-tool.js; add tools/' + slug(c[1]) + '.test.mjs; verify the ask live at /?q=' + encodeURIComponent(c[1].toLowerCase()),
      'tools/' + slug(c[1]) + '.test.mjs', 'docs/capability-gaps.md#' + rank));
  }
  return out;
}

/** an ask a person actually typed and saw fail, still open. */
export function openGaps(md) {
  const out = [];
  for (const line of md.split('\n')) {
    if (!/^\|\s*\d+\s*\|/.test(line)) continue;
    const c = cells(line); if (c.length < 5 || !/^open\b/i.test(c[4])) continue;
    out.push(row('gap', 2, 500 - Number(c[0]), c[1], c[2].slice(0, 180), 'the existing card or page for this ask',
      'Build the "Done when" in place: ' + c[3].slice(0, 140) + '; add a case to tools/gaps-batch*.test.mjs; retype the ask at /?q=' + encodeURIComponent(c[1].toLowerCase()) + ' and move the row to verified live',
      'tools/gaps-batch*.test.mjs', 'docs/GAPS.md#' + c[0]));
  }
  return out;
}

/** a page pair whose result does not yet open the next page filled in. */
export function handoffGaps(md) {
  const out = [];
  for (const line of md.split('\n')) {
    const m = /^\|\s*(\/[^|]+?\/)\s*\|\s*(\/[^|]+?\/)\s*\|\s*([^|]+?)\s*\|\s*(\d+)\s*\|/.exec(line); if (!m) continue;
    const types = m[3].split(/,\s*/).map((t) => t.trim()).filter(Boolean).join(',');
    out.push(row('handoff', 3, Number(m[4]), 'carry ' + types + ' from ' + m[1] + ' into ' + m[2], 'a result on ' + m[1] + ' has no quiet way to open ' + m[2] + ' filled in', m[2],
      'Declare content="out: ' + types + '" on ' + m[1] + ' and content="in: ' + types + '" on ' + m[2] + ' (meta name="verse-handoff"); add a ' + slug(types) + 'Link builder in void-live-deploy/lib/handoff.js; call mountStrip/mountPill on ' + m[2] + '; add a case to tools/handoff.test.mjs; run node tools/handoff-scan.mjs --write until the pair leaves the gap table',
      'tools/handoff.test.mjs', 'docs/HANDOFF-GAPS.md ' + m[1] + ' -> ' + m[2]));
  }
  return out;
}

/** permissively licensed outside work that was found for a named gap, but never installed. */
export function outsideFinds(outside = [], finds = []) {
  const out = [];
  for (const s of outside) out.push(row('outside', 4, 40, 'bring ' + s.id + ' into Verse for ' + s.gap, s.what + ' (' + s.license + ')', s.target || 'a card or a library',
    'Follow docs/playbooks/salvage-bots.md: keep the ' + s.license + ' notice in a versioned vendor folder, rewrite the useful part in Verse\'s own code, add ' + slug(s.id) + '.test.mjs, and add the source and license to domains/autosalvage.outside.json + domains/autosalvage.unified.json so /credits/ names it',
    'tools/' + slug(s.id) + '.test.mjs', 'domains/autosalvage.outside.json ' + s.id));
  for (const f of finds) out.push(row('outside', 4, Number(f.stars) || 0, 'bring ' + f.name + ' into Verse for ' + f.gap, f.license + ', ' + (f.stars || 0) + ' stars; proposed on the #ideas board', f.where || 'the named page',
    'Verify the ' + f.license + ' licence and keep its notice; rewrite the useful piece into ' + (f.where || 'the named page') + ' with a test at tools/' + slug(f.name) + '.test.mjs; add the source, license and use to the AutoSalvage data so /credits/ names it; verify live',
    'tools/' + slug(f.name) + '.test.mjs', 'resources/salvage-github.json ' + f.name));
  return out;
}

/** archived work already judged salvageable but not yet brought into a live page. */
export function salvageable(salvage) {
  return (salvage.pieces || []).filter((p) => p.status === 'salvageable').map((p) =>
    row('salvage', 5, Number(p.value) || 0, 'salvage ' + p.id + ' into a live Verse ' + (p.target || 'tool'), (p.why || 'archived work with a reusable piece').slice(0, 180), p.target || 'the matching family',
      'Follow docs/playbooks/salvage-bots.md: search the live pages and open pull requests first, then rewrite the reusable piece into Verse\'s own code on a branch from main, add tools/' + slug(p.id) + '.test.mjs, open an automerge pull request, and verify the job live. Keep this row on docs/SALVAGE.md until it lands',
      'tools/' + slug(p.id) + '.test.mjs', 'void-live-deploy/salvage.json ' + p.id));
}

/** a lab tool that works but no normal ask can reach: it is in catalog.json, not in skills/index.json. */
export function labTools(catalog, skills) {
  const indexed = new Set((skills || []).map((s) => String(s).toLowerCase()));
  return (catalog || []).filter((x) => !indexed.has(String(x.slug).toLowerCase()) && !indexed.has(String(x.slug).replace(/^f\d+-/, '').toLowerCase()))
    .map((x) => row('lab', 6, (x.grade === 'tool' ? 100 : 0) + (x.status === 'works' ? 50 : 0) + (x.num ? 1000 - x.num : 0),
      'make ' + (x.title || x.slug) + ' reachable from a normal ask', (x.blurb || '').slice(0, 180), '/lab/' + x.slug + '/',
      'Promote /lab/' + x.slug + '/ into a card in its family (or a tab on the family page), add the ask words to void-live-deploy/skills/open-tool.js and an order file under void-live-deploy/skills/order/, add tools/' + slug(x.slug) + '.test.mjs, then verify the ask live and redirect the lab address if the card replaces it',
      'tools/' + slug(x.slug) + '.test.mjs', 'void-live-deploy/lab/catalog.json ' + x.slug));
}

/** harvest, dedupe, rank by installation cost then value, emit exactly WANT rows. */
export function plan(sources = {}, want = WANT) {
  const pool = [
    ...capabilityGaps(sources.capability || ''), ...openGaps(sources.gaps || ''), ...handoffGaps(sources.handoffs || ''),
    ...outsideFinds(json('domains/autosalvage.outside.json', {}).sources || [], json('resources/salvage-github.json', {}).finds || []),
    ...salvageable(json('void-live-deploy/salvage.json', {})),
    ...labTools(json('void-live-deploy/lab/catalog.json', []), json('void-live-deploy/skills/index.json', [])),
  ];
  pool.sort((a, b) => a.cost - b.cost || b.value - a.value || a.thing.localeCompare(b.thing));
  const seen = new Set(), rows = [];
  for (const p of pool) {
    const key = p.thing.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (seen.has(key)) continue;
    seen.add(key); rows.push(p);
    if (rows.length === want) break;
  }
  return rows;
}

const esc = (s) => String(s || '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
const rowLine = (r, i) => '| ' + (i + 1) + ' | ' + esc(r.thing) + ' | ' + r.kind + ' | ' + esc(r.install) + ' | ' + esc(r.where) + ' | ' + esc(r.test) + ' | ' + esc(r.source) + ' |';
const mixOf = (counts) => Object.entries(counts).filter(([, n]) => n).map(([k, n]) => n + ' ' + k).join(', ');
const GENERATED = 'Generated by `node tools/cannot-plan.mjs --write`. Do not edit by hand.';

/** A short index; the rows live in five files so each can pass the pull-request line cap. */
export function indexDocument(counts) {
  const links = Array.from({ length: Math.ceil(WANT / PART_SIZE) }, (_, i) => '- [Part ' + (i + 1) + '](' + partPath(i).replace(/^docs\//, '') + ')').join('\n');
  return `# ${WANT} things Verse cannot do yet, and how to install each one

${GENERATED} Every row comes from this repo's own records: the ranked build list, asks people typed and saw fail,
page pairs with no next step, permissively licensed outside finds, the salvage shelf, and lab tools with no ask card.
Nothing is guessed.

**${WANT} items** (${mixOf(counts)}), split into parts so each can land alone. Install in the order shown: smallest
first, then highest value. A row is done only when a stranger can type the ask or press the pill and get the thing,
not an article.

${links}
`;
}

/** Five self-contained tables, numbered across all parts. */
export function partDocuments(rows, counts) {
  const chunks = [];
  for (let i = 0; i < rows.length; i += PART_SIZE) chunks.push(rows.slice(i, i + PART_SIZE));
  return chunks.map((chunk, i) => `# ${WANT} things Verse cannot do yet — part ${i + 1} of ${chunks.length}

${GENERATED} Every row comes from one of this repo's own records.

**${chunk.length} items** (${mixOf(counts)} across all parts). Install in the order shown: smallest first, then highest
value. A row is done only when a stranger can type the ask or press the pill and get the thing, not an article.

${TABLE_HEAD}${chunk.map((r, j) => rowLine(r, i * PART_SIZE + j)).join('\n')}
`);
}

function main() {
  const args = process.argv.slice(2);
  const sources = { capability: read('docs/capability-gaps.md'), gaps: read('docs/GAPS.md'), handoffs: read('docs/HANDOFF-GAPS.md') };
  const rows = plan(sources);
  const counts = rows.reduce((o, r) => (o[r.kind] = (o[r.kind] || 0) + 1, o), {});
  if (!args.includes('--write')) { process.stdout.write(indexDocument(counts)); }
  else {
    mkdirSync(resolve(root, PARTS), { recursive: true });
    partDocuments(rows, counts).forEach((text, i) => writeFileSync(resolve(root, partPath(i)), text));
    writeFileSync(resolve(root, OUT), indexDocument(counts));
  }
  console.error('cannot-plan: ' + rows.length + ' items (' + Object.entries(counts).map(([k, n]) => k + ' ' + n).join(', ') + ')');
}
if (process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href) main();

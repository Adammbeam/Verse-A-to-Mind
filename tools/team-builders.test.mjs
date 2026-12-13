// /team/ builder ledgers (team/builders.js): each builder gets its own ledger from the work journal, and Beam is a builder for games and tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BUILDERS, ledgersOf, ledgersHtml } from '../void-live-deploy/team/builders.js';

const entries = [
  { id: 'a', builder: 'Beam', title: 'Cat Translator parts 1-5', status: 'working', updated_at: '2026-12-13T21:33:11Z' },
  { id: 'b', builder: 'Grok Bot', title: 'ROM Workbench is live', status: 'shipped', updated_at: '2026-12-13T22:05:04Z' },
  { id: 'c', builder: 'museember', title: 'Muse note', status: 'done', updated_at: '2026-12-13T20:00:00Z' },
  { id: 'd', builder: 'Beam', title: 'Cat Translator conversation', status: 'working', updated_at: '2026-12-13T21:41:39Z' },
];

test('Beam is a builder for games and tools', () => {
  const beam = BUILDERS.find((b) => b.name === 'Beam');
  assert.ok(beam); assert.equal(beam.scope, 'games, tools');
});

test('each builder gets only its own journal entries, newest first', () => {
  const l = ledgersOf(entries);
  const beam = l.find((x) => x.name === 'Beam');
  assert.deepEqual(beam.entries.map((e) => e.id), ['d', 'a']);
  assert.deepEqual(l.find((x) => x.name === 'Muse').entries.map((e) => e.id), ['c']);
  assert.deepEqual(l.find((x) => x.name === 'Grok Bot').entries.map((e) => e.id), ['b']);
  assert.equal(l.find((x) => x.name === 'SubQ Savant').total, 0);
});

test('the ledger html names Beam with its scope and escapes titles', () => {
  const html = ledgersHtml(ledgersOf([{ id: 'x', builder: 'Beam', title: '<b>x</b>', status: 'done', updated_at: '2026-12-13T00:00:00Z' }]));
  assert.match(html, /data-builder="Beam"/);
  assert.match(html, /games, tools/);
  assert.ok(!html.includes('<b>x</b>'));
});

test('the team page loads the builder ledgers', () => {
  const html = readFileSync(new URL('../void-live-deploy/team/index.html', import.meta.url), 'utf8');
  assert.match(html, /id="builderLedgers"/);
  assert.match(html, /src="\/team\/builders\.js"/);
});

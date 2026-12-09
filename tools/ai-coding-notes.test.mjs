// The 2026-12-09 coding-tool notes stay verbatim, and the brain can recall them from the intake.
// Run: node --test tools/ai-coding-notes.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verify, read } from './intake.mjs';
import { lessonsOf } from './knowledge-build.mjs';
import { recall } from '../void-live-deploy/lib/brain-recall.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DOC = 'docs/research/2026-12-09-ai-coding-tools-and-multi-agent.md';
const INTAKE = 'domains/inputs/ai-coding-tools/records.jsonl';
const HEADS = [
  'Three Categories of AI Coding Tools',
  'Same-Task Comparison: Sort Ideas by Score',
  'Unrelated Clips: Happy One and Firecrawl',
  'Multi-Agent System Design',
];

test('the research note keeps each section, and the tools list names the two clips without a key', () => {
  const text = readFileSync(resolve(root, DOC), 'utf8');
  for (const h of HEADS) assert.ok(text.includes('## ' + h), h);
  assert.match(text, /many readers, one writer, and a trusted checker/);
  assert.match(text, /plain-English changes, show a live preview/);
  assert.match(text, /105 credits vs 320 for Seedance 2\.5/);
  assert.match(text, /who is the one writer per piece/);
  const tools = readFileSync(resolve(root, 'domains/void.existing-tools.md'), 'utf8');
  assert.match(tools, /\| Happy One \|/);
  assert.match(tools, /\| Firecrawl \|/);
  assert.match(tools, /not wired, no key/);
});

test('four video lessons are chained, and a question about one writer finds the design lesson', () => {
  const v = verify(resolve(root, INTAKE));
  assert.equal(v.ok, true, v.why);
  assert.equal(v.n, 4);
  const rows = read(resolve(root, INTAKE));
  assert.deepEqual(rows.map((r) => r.title), HEADS);
  for (const r of rows) {
    assert.equal(r.from, 'video');
    assert.equal(r.text_file, DOC);
    assert.ok(r.learned.length <= 240);
  }
  const { lessons, skipped } = lessonsOf(rows.map((r, i) => ({ ...r, _file: 'ai-coding-tools', _line: i + 1 })));
  assert.equal(skipped.length, 0);
  assert.equal(lessons.length, 4);
  const hit = recall('who is the one writer when several agents work', lessons);
  assert.ok(hit.some((k) => /one writer/.test(k.learned)));
});

// The 2026-12-09 video notes stay verbatim in docs/research, and the same eight videos are intake lessons the brain can recall.
// Run: node --test tools/ai-education-notes.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verify, read } from './intake.mjs';
import { lessonsOf } from './knowledge-build.mjs';
import { recall } from '../void-live-deploy/lib/brain-recall.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DOC = 'docs/research/2026-12-09-ai-education-videos.md';
const INTAKE = 'domains/inputs/ai-education-videos/records.jsonl';
const HEADS = [
  'Agentic Payments Platforms',
  '90-Day Python Plan for AI Engineers',
  'General Python Learning Path',
  'AI Agent Frameworks Compared',
  'Production AI Agents with Agent Span',
  'MCP Servers and Authentication',
  'Hermes Agent 1.0.0 Release',
  'Hermes Redesign Terminology',
];

test('the research note has one section per video, with the words that were saved', () => {
  const text = readFileSync(resolve(root, DOC), 'utf8');
  for (const h of HEADS) assert.ok(text.includes('## ' + h), h);
  assert.match(text, /shared payment tokens that hide customer credentials/);
  assert.match(text, /Days 1-30: core Python in the browser/);
  assert.match(text, /one completed project beats five half-finished ones/);
  assert.match(text, /notes:read and notes:write/);
  assert.match(text, /New inbox for routine results/);
  assert.match(text, /cron jobs to routines/);
});

test('the intake chain holds eight video lessons and the brain can recall one', () => {
  const v = verify(resolve(root, INTAKE));
  assert.equal(v.ok, true, v.why);
  assert.equal(v.n, 8);
  const rows = read(resolve(root, INTAKE));
  assert.deepEqual(rows.map((r) => r.title), HEADS);
  for (const r of rows) {
    assert.equal(r.from, 'video');
    assert.equal(r.verbatim, true);
    assert.equal(r.text_file, DOC);
    assert.ok(r.learned && r.learned.length <= 240);
  }
  const { lessons, skipped } = lessonsOf(rows.map((r, i) => ({ ...r, _file: 'ai-education-videos', _line: i + 1 })));
  assert.equal(skipped.length, 0);
  assert.equal(lessons.length, 8);
  const hit = recall('how should a remote MCP server authenticate an agent', lessons);
  assert.ok(hit.some((k) => /notes:read/.test(k.learned)), 'the MCP lesson is the one recalled');
});

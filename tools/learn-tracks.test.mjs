// The learn page and its data tell the same 90-day course, the general path, and the framework comparison.
// Run: node --test tools/learn-tracks.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TRACKS, weeksOf } from '../void-live-deploy/lib/learn-tracks.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(resolve(root, 'void-live-deploy/learn/index.html'), 'utf8');

test('the 90-day track is three phases of four weeks, with both projects, and the page shows every week', () => {
  const weeks = weeksOf();
  assert.equal(weeks.length, 12);
  assert.deepEqual(weeks.map((w) => w.week), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  const course = TRACKS.find((t) => t.id === 'python-ai-90');
  assert.equal(course.phases[0].skip, 'classes, decorators, generators');
  assert.match(course.phases[1].project, /RAG over your own notes/);
  assert.match(course.phases[2].project, /public link/);
  assert.match(course.advice, /tutor/);
  for (const w of weeks) assert.ok(html.includes(w.topic), w.topic);
  assert.ok(html.includes('Python Programming Fundamentals'));
  assert.ok(html.includes('Associate AI Engineer for Developers'));
});

test('the general path and the three frameworks are on the page', () => {
  const path = TRACKS.find((t) => t.id === 'python-path');
  assert.equal(path.points.length, 4);
  assert.match(path.points.join(' '), /one completed project beats five half-finished ones/i);
  const fw = TRACKS.find((t) => t.id === 'agent-frameworks');
  assert.deepEqual(fw.frameworks.map((f) => f.name), ['CrewAI', 'OpenAI Agents SDK', 'LangGraph']);
  assert.match(fw.setup, /function schema/);
  for (const name of ['CrewAI', 'OpenAI Agents SDK', 'LangGraph', 'dunder methods', 'person in the loop']) assert.ok(html.includes(name), name);
});

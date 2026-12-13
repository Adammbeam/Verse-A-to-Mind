// Regression test for mwpojhky: /progress/ must not fetch owner-only /tower.ideas.json for non-owners (prevents 404).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script, createContext } from 'node:vm';

const code = readFileSync(new URL('../void-live-deploy/progress/ideas.js', import.meta.url), 'utf8');

test('/progress/ideas.js skips /tower.ideas.json when visitor is not owner', async () => {
  const seen = [];
  const box = { hidden: true, querySelector: () => ({ innerHTML: '' }) };
  const ctx = createContext({
    document: { getElementById: () => box },
    fetch: async (url) => {
      seen.push(url);
      if (url === '/api/team?me') return { ok: true, json: async () => ({ ok: true, me: null }) };
      throw new Error('unexpected fetch: ' + url);
    },
  });
  new Script(code).runInContext(ctx);
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(seen, ['/api/team?me']);
  assert.equal(box.hidden, true);
});

test('/progress/ideas.js loads /tower.ideas.json when signed in as owner', async () => {
  const seen = [];
  const inner = { innerHTML: '' };
  const box = { hidden: true, querySelector: () => inner };
  const ctx = createContext({
    document: { getElementById: () => box },
    fetch: async (url) => {
      seen.push(url);
      if (url === '/api/team?me') return { ok: true, json: async () => ({ ok: true, me: { kind: 'owner' } }) };
      if (url === '/tower.ideas.json') return { ok: true, json: async () => ({ day: '2026-12-02', inventory: { total: 10, counts: { skills: 10 } }, generated: 5, top: [{ slug: 'a', pitch: 'Idea A', total: 9, gen: 'v1' }], picks: [], history: {}, cost: { cents: 0 }, costLog: [], tricks: [], engines: [] }) };
      throw new Error('unexpected fetch: ' + url);
    },
  });
  new Script(code).runInContext(ctx);
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(seen, ['/api/team?me', '/tower.ideas.json']);
  assert.equal(box.hidden, false);
  assert.match(inner.innerHTML, /Idea A/);
});

// /api/answer must read the two card asks the same way the page does: "play sudoku" -> skill:sudoku,
// "currency converter" -> skill:open-tool. The page opens those skills; the API used to send both to a model answer.
// Run: node --test tools/answer-skill-route.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SKILLS, exemplars, decide, resetRouter, skillLine } from '../void-live-deploy/lib/router.js';
import { isPlayRefusal } from '../void-live-deploy/lib/no-answer.js';
import { onRequestPost } from '../void-live-deploy/functions/api/answer.js';

const WANTS = { 'play sudoku': 'sudoku', 'currency converter': 'open-tool' };

// a deterministic stand-in for Workers AI embeddings: identical text gives an identical unit vector,
// different text shares almost nothing. Enough to drive decide() and the whole /api/answer reply here.
const DIMS = 256;
const vec = (text) => {
  const v = new Array(DIMS).fill(0.001);
  for (const w of String(text).toLowerCase().match(/[a-z0-9]+/g) || []) {
    let h = 0; for (const c of w) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    v[h % DIMS] += 1;
  }
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
};
const AI = { run: async (model, input) => (input && Array.isArray(input.text) ? { response: input.text.map(vec) } : { response: 'a test answer' }) };
const db = { batch: async () => [], prepare: () => ({ bind: () => ({ all: async () => ({ results: [] }), first: async () => null, run: async () => ({}) }), all: async () => ({ results: [] }), first: async () => null, run: async () => ({}) }) };

test('the router lists the skills the page opens for these asks', () => {
  for (const [ask, skill] of Object.entries(WANTS)) {
    assert.ok(SKILLS[skill].examples.includes(ask), skill + ' has the exact ask: ' + ask);
    assert.ok(exemplars().some((e) => e.kind === 'skill' && e.skill === skill && e.text === ask), ask + ' is a skill exemplar');
  }
});

test('decide() reads each ask as its own skill, not a question or another skill', () => {
  const ex = exemplars(), vecs = ex.map((e) => vec(e.text));
  for (const [ask, skill] of Object.entries(WANTS)) {
    const r = decide(vec(ask), ex, vecs, ask);
    assert.equal(r.kind, 'skill', ask + ' routes to a skill');
    assert.equal(r.skill, skill, ask + ' routes to ' + skill);
  }
});

test('/api/answer keeps the skill route when the prose answer comes from the D1 cache', async () => {
  const cachedDb = { batch: async () => [], prepare: (sql) => ({
    bind: () => ({ first: async () => (/FROM void_answers/.test(sql) ? { answer: 'A puzzle for you.', sources: '[]', at: new Date().toISOString() } : null), all: async () => ({ results: [] }), run: async () => ({}) }),
    first: async () => null, all: async () => ({ results: [] }), run: async () => ({}),
  }) };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('{}', { status: 404 });
  try {
    for (const [ask, skill] of Object.entries(WANTS)) {
      const out = await (await onRequestPost({
        request: new Request('https://a-to-mind.com/api/answer', { method: 'POST', body: JSON.stringify({ ask }) }),
        env: { AI, DB: cachedDb }, waitUntil: () => {},
      })).json();
      assert.equal(out.source, 'cache:d1', ask + ' came from the answer cache');
      assert.equal(out.route, 'skill', ask + ': ' + JSON.stringify(out));
      assert.equal(out.skill, skill, ask + ': ' + JSON.stringify(out));
    }
  } finally { globalThis.fetch = realFetch; }
});

test('a cached "I cannot play" refusal is seen for what it is, and the card skills have their fixed lines', () => {
  assert.equal(isPlayRefusal('I cannot play a game with you, as I can only generate text.'), true);
  assert.equal(isPlayRefusal("I can't play chess with you."), true);
  assert.equal(isPlayRefusal('A puzzle for you.'), false);
  assert.equal(isPlayRefusal('I cannot find information about that.'), false, 'a sources refusal is isNoAnswer territory, not this');
  assert.match(skillLine('sudoku'), /^Sudoku: a 9 by 9 puzzle/);
  assert.match(skillLine('sudoku'), /Open it on a-to-mind\.com to play\.$/);
  assert.match(skillLine('open-tool'), /currency converter/);
  assert.equal(skillLine('clock'), '');
});

test('/api/answer serves the sudoku skill line, not the cached refusal, for "play sudoku" (ask-18997)', async () => {
  const refusalDb = { batch: async () => [], prepare: (sql) => ({
    bind: () => ({ first: async () => (/FROM void_answers/.test(sql) ? { answer: 'I cannot play a game with you, as I can only generate text.', sources: '[]', at: new Date().toISOString() } : null), all: async () => ({ results: [] }), run: async () => ({}) }),
    first: async () => null, all: async () => ({ results: [] }), run: async () => ({}),
  }) };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('{}', { status: 404 });
  try {
    const out = await (await onRequestPost({
      request: new Request('https://a-to-mind.com/api/answer', { method: 'POST', body: JSON.stringify({ ask: 'play sudoku' }) }),
      env: { AI, DB: refusalDb }, waitUntil: () => {},
    })).json();
    assert.equal(out.route, 'skill', JSON.stringify(out));
    assert.equal(out.skill, 'sudoku', JSON.stringify(out));
    assert.match(out.answer, /^Sudoku:/);
    assert.doesNotMatch(out.answer, /I cannot play/i);
    assert.notEqual(out.source, 'cache:d1', 'the refusal row was not served');
  } finally { globalThis.fetch = realFetch; }
});

test('"how do you solve sudoku" is a near miss, not a card ask: a good cached answer still serves as itself', async () => {
  assert.equal(Object.values(SKILLS).length > 0, true);
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('{}', { status: 404 });
  try {
    const goodDb = { batch: async () => [], prepare: (sql) => ({
      bind: () => ({ first: async () => (/FROM void_answers/.test(sql) ? { answer: 'Fill each row so every digit appears once.', sources: '[]', at: new Date().toISOString() } : null), all: async () => ({ results: [] }), run: async () => ({}) }),
      first: async () => null, all: async () => ({ results: [] }), run: async () => ({}),
    }) };
    const out = await (await onRequestPost({
      request: new Request('https://a-to-mind.com/api/answer', { method: 'POST', body: JSON.stringify({ ask: 'how do you solve sudoku' }) }),
      env: { AI, DB: goodDb }, waitUntil: () => {},
    })).json();
    assert.equal(out.source, 'cache:d1', JSON.stringify(out));
    assert.match(out.answer, /every digit appears once/);
    assert.notEqual(out.skill, 'sudoku', 'a how-to ask is not relabelled as the card skill: ' + JSON.stringify(out));
  } finally { globalThis.fetch = realFetch; }
});

test('/api/answer replies with route:skill and the skill name for both asks', async () => {
  resetRouter();
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('{}', { status: 404 }); // no Wikipedia detour, no network
  try {
    const post = async (ask) => (await onRequestPost({
      request: new Request('https://a-to-mind.com/api/answer', { method: 'POST', body: JSON.stringify({ ask }) }),
      env: { AI, DB: db }, waitUntil: () => {},
    })).json();
    for (const [ask, skill] of Object.entries(WANTS)) {
      const out = await post(ask);
      assert.equal(out.route, 'skill', ask + ': ' + JSON.stringify(out));
      assert.equal(out.skill, skill, ask + ': ' + JSON.stringify(out));
    }
  } finally { globalThis.fetch = realFetch; resetRouter(); }
});

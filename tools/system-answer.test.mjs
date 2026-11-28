// A system problem is the system card from /api/answer, before the answer cache and before the model.
// Run: node --test tools/system-answer.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRequestPost } from '../void-live-deploy/functions/api/answer.js';
import { kindOf, presentSystem } from '../void-live-deploy/lib/system-intent.js';
import { resetBuild } from '../void-live-deploy/lib/answer-edge.js';

const ASKS = [
  'I need a client onboarding system that runs itself.',
  'Turn weekly client reports into something I never have to think about.',
  'I keep forgetting invoices.',
  'Build me a way to track project delivery.',
  'Our support process is chaos.',
];
const REWORD = {
  onboarding: 'New clients should get set up without me chasing every step.',
  reports: 'Weekly updates for customers should write themselves.',
  invoices: 'Unpaid bills slip my mind.',
  delivery: 'Milestones slip and I only notice too late.',
  support: 'Support is a mess.',
};
const NAMED = {
  onboarding: ['Client onboarding', 'Capture the new client'],
  reports: ['Weekly client reports', 'Gather the week'],
  invoices: ['Invoice reminders', 'List what is unpaid'],
  delivery: ['Project delivery tracker', 'List the milestones'],
  support: ['Support process', 'Inbound Tickets'],
};
const APOLOGY = /^(?:i(?:\s+am|'m)\s+sorry|sorry|i\s+apologi[sz]e|my\s+apologies)\b/i;
const CACHED = 'Chaos theory is the study of dynamical systems that are highly sensitive to initial conditions.';
const PARAPHRASE = 'I would say that you need a system that can automatically onboard clients without human intervention.';

function leadOk(answer) {
  const lead = String(answer).split(/<article\b/i)[0].trim();
  if (!lead) return;
  const lines = lead.split(/\n/).map((s) => s.trim()).filter(Boolean);
  assert.equal(lines.length, 1, 'one acknowledgement line: ' + lead);
  assert.doesNotMatch(lines[0], APOLOGY);
}

function dbOf(onAnswers) {
  return {
    prepare: (sql) => ({
      bind: () => ({
        first: async () => (onAnswers(sql)),
        all: async () => ({ results: [] }),
        run: async () => ({}),
      }),
      first: async () => null,
      all: async () => ({ results: [] }),
      run: async () => ({}),
    }),
    batch: async () => [],
  };
}

async function post(ask, env) {
  const res = await onRequestPost({
    request: new Request('https://a-to-mind.com/api/answer', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ask }) }),
    env,
    waitUntil: () => {},
  });
  return res.json();
}

test('one acknowledgement line may lead a system card, and an apology opener may not', () => {
  const article = '<article data-system="support"><h2>Support process</h2></article>';
  assert.equal(presentSystem(article), article);
  assert.equal(presentSystem('Here is a system for that.\n' + article), 'Here is a system for that.\n' + article);
  assert.equal(presentSystem("I'm sorry this is a mess.\n" + article), article);
  assert.equal(presentSystem('Sorry, this is hard.\nAnd another line.\n' + article), article);
  assert.equal(presentSystem('Here is a system for that.\nA second line.\n' + article), 'Here is a system for that.\n' + article);
  assert.equal(presentSystem("I'm sorry."), '');
});

test('answer.js returns the system card before the cache lookup and the model', () => {
  const src = readFileSync(new URL('../void-live-deploy/functions/api/answer.js', import.meta.url), 'utf8');
  const card = src.indexOf('systemAnswer(ask)');
  const cache = src.indexOf('void_answers WHERE id');
  const model = src.indexOf('return modelAnswer(');
  assert.ok(card > 0 && card < cache && card < model, 'system card, then cache, then model');
});

test('the five official asks and one rewording each take the system route and a named card', async () => {
  const doc = readFileSync(new URL('../docs/appearance-benchmark.md', import.meta.url), 'utf8');
  let models = 0;
  const env = {
    AI: { run: async () => { models += 1; return { response: "I'm sorry this is hard. " + CACHED }; } },
    DB: dbOf(() => null),
  };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('no network for a system ask'); };
  try {
    const says = [];
    for (const ask of ASKS) {
      assert.ok(doc.includes(ask), ask);
      const kind = kindOf(ask);
      assert.ok(NAMED[kind], ask);
      says.push([ask, kind], [REWORD[kind], kind]);
    }
    for (const [ask, kind] of says) {
      const out = await post(ask, env);
      assert.equal(out.route, 'system', ask + ' ' + JSON.stringify(out));
      assert.equal(out.skill, 'system-design', ask);
      assert.match(out.answer, new RegExp('<h2>' + NAMED[kind][0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '</h2>'), ask);
      assert.match(out.answer, new RegExp(NAMED[kind][1]), ask);
      assert.match(out.answer, new RegExp('data-system="' + kind + '"'), ask);
      assert.doesNotMatch(String(out.answer).replace(/<[^>]+>/g, ' ').trim(), APOLOGY, ask);
      leadOk(out.answer);
    }
    assert.equal(models, 0, 'the model is not called');
  } finally { globalThis.fetch = realFetch; }
});

test('a cached entry for the same ask does not win', async () => {
  resetBuild();
  let models = 0, cacheReads = 0, edgeMatches = 0;
  const prev = globalThis.caches;
  const stale = JSON.stringify({ answer: PARAPHRASE, sources: [], at: new Date().toISOString(), route: 'simple', source: 'workers-ai-chat' });
  globalThis.caches = {
    default: {
      match: async () => { edgeMatches += 1; return new Response(stale, { headers: { 'content-type': 'application/json' } }); },
      put: async () => {},
    },
  };
  const env = {
    AI: { run: async () => { models += 1; return { response: "I'm sorry your process feels chaotic. " + CACHED }; } },
    ASSETS: { fetch: async () => Response.json({ id: 'c12c3b902abc' }) },
    DB: dbOf((sql) => {
      if (!/void_answers/.test(sql)) return null;
      cacheReads += 1;
      return { answer: CACHED, sources: '[]', at: new Date().toISOString() };
    }),
  };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('no network for a system ask'); };
  try {
    const support = await post('Our support process is chaos.', env);
    assert.equal(support.route, 'system');
    assert.equal(support.skill, 'system-design');
    assert.match(support.answer, /<h2>Support process<\/h2>/);
    assert.match(support.answer, /Inbound Tickets/);
    assert.doesNotMatch(support.answer, /Chaos theory/);
    assert.doesNotMatch(support.answer, /I'm sorry|I am sorry|I apologize/i);
    const onboard = await post('I need a client onboarding system that runs itself.', env);
    assert.equal(onboard.route, 'system');
    assert.match(onboard.answer, /<h2>Client onboarding<\/h2>/);
    assert.doesNotMatch(onboard.answer, /without human intervention/);
    assert.equal(models, 0, 'the model is not called');
    assert.equal(cacheReads, 0, 'the D1 answer cache is not read');
    assert.equal(edgeMatches, 0, 'the edge answer cache is not read');
  } finally {
    globalThis.fetch = realFetch;
    if (prev === undefined) delete globalThis.caches;
    else globalThis.caches = prev;
    resetBuild();
  }
});

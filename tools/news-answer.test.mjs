// /api/answer answers "news today", "latest news" and section headlines from the news page's own feeds (lib/news-answer.js) before the
// cache and the model, which used to describe a newspaper called News Today; the publishers' headlines are linked, a dead feed is said
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newsOf, headlines, newsAnswer } from '../void-live-deploy/lib/news-answer.js';
import { onRequestPost } from '../void-live-deploy/functions/api/answer.js';

const NOW = new Date('2026-12-02T18:00:00Z');
const STORIES = [
  { title: 'Rubio warns Ukraine war risks spreading', link: 'https://www.bbc.co.uk/news/articles/a1', src: 'bbc' },
  { title: 'German embassy damaged in Kyiv', link: 'https://www.theguardian.com/world/a2', src: 'gdn' },
  { title: 'A story with no safe link', link: 'http://example.com/x', src: 'npr' },
  { title: 'Markets steady ahead of rate decision.', link: 'https://www.npr.org/a3', src: 'npr' },
];

test('the headline asks it takes, and the ones it leaves to the rest of the engine', () => {
  for (const a of ['news today', 'latest news', 'top headlines', "what's in the news", 'please news today']) assert.equal(newsOf(a), 'top', a);
  assert.equal(newsOf('business news'), 'business'); assert.equal(newsOf('science news today'), 'science');
  for (const a of ['tech news', 'news about spacex', 'headline', 'the news is wrong', 'what is a headline', 'News Today newspaper', '']) assert.equal(newsOf(a), null, a);
});

test('the words are the publishers\' own headlines, numbered, with the source named and every one linked', () => {
  const h = headlines('top', STORIES);
  assert.equal(h.answer, 'Top stories now: 1. Rubio warns Ukraine war risks spreading (BBC News). 2. German embassy damaged in Kyiv (The Guardian). 3. Markets steady ahead of rate decision (NPR). More on the news page.');
  assert.deepEqual(h.sources.map((s) => s.url), ['https://www.bbc.co.uk/news/articles/a1', 'https://www.theguardian.com/world/a2', 'https://www.npr.org/a3']);
  assert.match(headlines('business', STORIES).answer, /^Business headlines now: /);
  assert.equal(headlines('top', []), null);
});

test('the reply reads the asked section and links the news page; a dead feed is said, never invented', async () => {
  const asked = [];
  const a = await newsAnswer('business news', async (sec) => { asked.push(sec); return { ok: true, stories: STORIES }; }, { now: NOW });
  assert.deepEqual(asked, ['business']); assert.equal(a.skill, 'news'); assert.equal(a.page, '/news/?sec=business'); assert.equal(a.at, NOW.toISOString());
  assert.equal((await newsAnswer('news today', async () => ({ ok: true, stories: STORIES }))).page, '/news/');
  const down = await newsAnswer('news today', async () => ({ ok: false, say: 'None of the news feeds answered just now.' }));
  assert.equal(down.answer, null); assert.equal(down.note, 'None of the news feeds answered just now.');
  const thrown = await newsAnswer('latest news', async () => { throw new Error('boom'); });
  assert.equal(thrown.answer, null); assert.match(thrown.note, /didn't answer/);
  assert.equal(await newsAnswer('what is a headline', async () => { throw new Error('not asked'); }), null);
});

test('/api/answer takes "news today" end to end through the news route, before the cache and the model', async () => {
  const realFetch = globalThis.fetch, calls = [];
  const rss = '<?xml version="1.0"?><rss><channel><item><title>Rubio warns Ukraine war risks spreading</title><link>https://www.bbc.co.uk/news/articles/a1</link><pubDate>Wed, 02 Dec 2026 17:00:00 GMT</pubDate><description>Summit talk.</description></item></channel></rss>';
  globalThis.fetch = async (u) => { calls.push(String(u)); return /bbc/.test(String(u)) ? new Response(rss, { headers: { 'content-type': 'application/rss+xml' } }) : new Response('', { status: 500 }); };
  try {
    const r = await (await onRequestPost({ request: new Request('https://a-to-mind.com/api/answer', { method: 'POST', body: JSON.stringify({ ask: 'news today' }) }), env: {}, waitUntil: () => {} })).json();
    assert.equal(r.skill, 'news'); assert.match(r.answer, /^Top stories now: 1\. Rubio warns Ukraine war risks spreading \(BBC News\)\./);
    assert.equal(r.sources[0].url, 'https://www.bbc.co.uk/news/articles/a1');
    assert.ok(calls.some((u) => /bbc/.test(u)), 'the news page feeds were read');
  } finally { globalThis.fetch = realFetch; }
});

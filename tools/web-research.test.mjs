// Web research tests (lib/web-research.js): search (Wikipedia, Wikidata, RSS), extract (Readability + SSRF guard),
// map (robots.txt + sitemap.xml + fallback links), crawl (bounded same-origin BFS). Run: node --test tools/web-research.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webSearch, webExtract, webMap, webCrawl, parseRobots, parseFeed, parseSitemap } from '../void-live-deploy/lib/web-research.js';

const htmlRes = (html, status = 200) => new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8' } });
const xmlRes = (xml, status = 200) => new Response(xml, { status, headers: { 'content-type': 'application/xml; charset=utf-8' } });
const jsonRes = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json' } });

test('webSearch queries Wikipedia, Wikidata, and optional RSS feeds with no paid keys', async () => {
  const fetchFn = async (url) => {
    if (url.includes('en.wikipedia.org/w/api.php')) return jsonRes({ query: { search: [{ title: 'Black hole', snippet: 'A <span>region</span> of spacetime.' }] } });
    if (url.includes('www.wikidata.org/w/api.php')) return jsonRes({ search: [{ id: 'Q589', label: 'black hole', description: 'region of spacetime where gravity is extreme' }] });
    if (url.includes('feeds.nasa.gov/rss.xml')) return xmlRes('<rss><channel><item><title>Black hole jet observed</title><link>https://feeds.nasa.gov/jet</link><description>New radio observations.</description></item></channel></rss>');
    return new Response('', { status: 404 });
  };
  const r = await webSearch('black hole', { feeds: ['https://feeds.nasa.gov/rss.xml'], limit: 5, fetchFn });
  assert.equal(r.ok, true);
  assert.deepEqual(r.sources, ['wikipedia', 'wikidata', 'rss']);
  assert.equal(r.results.length, 3);
  assert.equal(r.results[0].url, 'https://en.wikipedia.org/wiki/Black_hole');
  assert.equal(r.results[1].url, 'https://www.wikidata.org/wiki/Q589');
  assert.equal(r.results[2].source, 'rss');
  const short = await webSearch('a', { fetchFn });
  assert.equal(short.ok, false);
});

test('webExtract converts public HTML to clean markdown and blocks SSRF and bot challenges', async () => {
  const fetchFn = async (url) => {
    if (url === 'https://docs.python.org/3/') return htmlRes('<html><head><title>Python Docs</title><style>body{}</style></head><body><h1>Welcome</h1><p>Python is a programming language.</p><a href="/3/tutorial/">Tutorial</a><script>evil()</script></body></html>');
    if (url === 'https://blocked.org/') return htmlRes('<html><title>Just a moment...</title><body>Checking your browser before accessing...</body></html>');
    return new Response('', { status: 404 });
  };
  const ok = await webExtract('https://docs.python.org/3/', { fetchFn });
  assert.equal(ok.ok, true);
  assert.match(ok.markdown, /^# Python Docs[\s\S]*## Welcome[\s\S]*Python is a programming language/);
  assert.ok(!ok.markdown.includes('evil()'));
  assert.equal(ok.links[0].url, 'https://docs.python.org/3/tutorial/');

  const ssrf1 = await webExtract('http://127.0.0.1/admin', { fetchFn });
  assert.equal(ssrf1.ok, false);
  const ssrf2 = await webExtract('http://169.254.169.254/latest/meta-data/', { fetchFn });
  assert.equal(ssrf2.ok, false);
  const ssrf3 = await webExtract('https://a-to-mind.com/api/health', { fetchFn });
  assert.equal(ssrf3.ok, false);

  const challenge = await webExtract('https://blocked.org/', { fetchFn });
  assert.equal(challenge.ok, false);
  assert.match(challenge.error, /bot check|challenge/i);
});

test('webMap reads robots.txt and sitemap.xml, filters disallowed paths, and falls back to root links', async () => {
  const fetchFn = async (url) => {
    if (url === 'https://site.org/robots.txt') return new Response('User-agent: *\nDisallow: /private/\nSitemap: https://site.org/sitemap.xml\n', { status: 200 });
    if (url === 'https://site.org/sitemap.xml') return xmlRes('<urlset><url><loc>https://site.org/guide</loc></url><url><loc>https://site.org/private/secret</loc></url><url><loc>https://other.org/offsite</loc></url></urlset>');
    return new Response('', { status: 404 });
  };
  const m = await webMap('https://site.org/', { fetchFn });
  assert.equal(m.ok, true);
  assert.equal(m.source, 'sitemap');
  assert.deepEqual(m.urls, ['https://site.org/guide']);
  assert.deepEqual(m.disallowed, ['/private/']);
});

test('webCrawl does bounded same-origin BFS and respects robots.txt Disallow', async () => {
  const fetchFn = async (url) => {
    if (url === 'https://docs.org/robots.txt') return new Response('User-agent: *\nDisallow: /admin\n', { status: 200 });
    if (url === 'https://docs.org/') return htmlRes('<html><title>Home</title><body><p>Welcome home page.</p><a href="/about">About</a><a href="/admin">Admin</a><a href="https://elsewhere.org/">Offsite</a></body></html>');
    if (url === 'https://docs.org/about') return htmlRes('<html><title>About</title><body><p>About this site.</p></body></html>');
    return new Response('', { status: 404 });
  };
  const c = await webCrawl('https://docs.org/', { maxPages: 5, maxDepth: 1, fetchFn });
  assert.equal(c.ok, true);
  assert.deepEqual(c.pages.map((p) => p.url), ['https://docs.org/', 'https://docs.org/about']);
  assert.equal(c.skipped.some((s) => s.url === 'https://docs.org/admin' && /robots\.txt/.test(s.reason)), true);
});

test('parsers handle robots, feeds, and sitemap indexes cleanly', () => {
  assert.deepEqual(parseRobots('User-agent: *\nDisallow: /tmp\nSitemap: https://a.org/s.xml'), { disallow: ['/tmp'], sitemaps: ['https://a.org/s.xml'] });
  assert.equal(parseFeed('<feed><entry><title>Hello</title><link href="https://a.org/1"/><summary>World</summary></entry></feed>').length, 1);
  assert.deepEqual(parseSitemap('<sitemapindex><sitemap><loc>https://a.org/s1.xml</loc></sitemap></sitemapindex>').childSitemaps, ['https://a.org/s1.xml']);
});

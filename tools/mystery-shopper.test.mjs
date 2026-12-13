// The stranger walk (lib/mystery-shopper.js): GET only, no cookie, no payment, ranked findings, owner page stays owner-only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { judgeVisit, checkoutSeen, walkPaths, GAMES, runShopper, pack, newBreaks, jobsOf, applyShopper, shopperHtml, SHOP_EVERY, SLOW_MS } from '../void-live-deploy/lib/mystery-shopper.js';
import { ROUTINES } from '../void-live-deploy/lib/verse-routines.js';
import { ownerOnlyPath } from '../void-live-deploy/lib/owner-gate.js';
import { onRequest } from '../void-live-deploy/functions/_middleware.js';
import { onRequestGet as shopperApi } from '../void-live-deploy/functions/api/shopper.js';

const html = (body) => '<!doctype html><title>Verse</title><meta name="viewport" content="width=device-width,initial-scale=1"><body>' + body + '</body>';

test('a visit is judged as broken, hard to use, or fine', () => {
  assert.equal(judgeVisit({ path: '/games/pong/', width: 'phone', status: 404, ms: 10, html: 'missing' })[0].rank, 'broken');
  assert.equal(judgeVisit({ path: '/slow/', width: 'desktop', status: 200, ms: SLOW_MS + 1, html: html('<p>This page has enough words to read and a real title.</p>') })[0].tag, 'slow');
  assert.ok(judgeVisit({ path: '/x/', width: 'phone', status: 200, ms: 10, html: '<title>Hi</title><p>short</p>' }).some((f) => f.tag === 'viewport'));
  assert.ok(judgeVisit({ path: '/', width: 'desktop', status: 200, ms: 10, html: html('<p>Uncaught TypeError on the page for everyone to see here.</p>') }).some((f) => f.tag === 'js'));
  assert.equal(judgeVisit({ path: '/', width: 'desktop', status: 200, ms: 10, html: html('<input id="input">'), gate: 'uni' })[0].rank, 'broken');
  assert.equal(judgeVisit({ path: '/', width: 'phone', status: 200, ms: 20, html: html('<input id="input">') }).length, 0);
  assert.equal(judgeVisit({ path: '/team/', width: 'desktop', status: 200, ms: 10, html: html('<p>Sign in on the stage with your passkey, then come back.</p>') })[0].tag, 'locked');
  assert.equal(judgeVisit({ path: '/shopper/', width: 'desktop', status: 404, ms: 10, html: '<title>Not found</title>Not found' })[0].keep, true);
  assert.equal(judgeVisit({ path: '/shopper/', width: 'desktop', status: 404, ms: 10, html: '<title>Not found</title>Not found' }, 'member').length, 0);
  assert.ok(judgeVisit({ path: '/x/', width: 'desktop', status: 200, ms: 10, html: html('<img src="/a.png"><button style="height:20px"></button><meta name="viewport" content="width=device-width, maximum-scale=1">') }).some((f) => f.tag === 'alt' || f.tag === 'zoom' || f.tag === 'name' || f.tag === 'tap'));
  assert.equal(checkoutSeen('<button id="pay">Checkout</button>'), true);
  const paths = walkPaths('<a href="/log/">Log</a>', '<a href="/credits/">Credits</a>', 'see /games/brand-new/ too');
  for (const g of ['/games/star-tap/', '/games/memory-pairs/', '/games/number-climb/', '/games/color-match/', '/games/stack-tower/', '/games/maze-dash/', '/games/pong/']) assert.ok(paths.includes(g), g);
  assert.ok(paths.includes('/log/') && paths.includes('/credits/') && paths.includes('/games/brand-new/'));
  assert.equal(paths.filter((p) => GAMES.includes(p)).length, GAMES.length);
});

test('the walk is a stranger: both widths, no cookie, no payment, pong that 404s is a break', async () => {
  const calls = [];
  const pages = {
    '/': html('<input id="input"><nav><a href="/store/">Store</a><a href="/arcade/">Games</a><a href="/tools/">Tools</a><a href="/credits/">Credits</a><a href="/gone/">Gone</a></nav><script src="/app.js"></script>'),
    '/store/': html('<h1>Store</h1><button id="pay">Checkout</button><form id="lookup"><label for="le">Email</label><input id="le"></form>'),
    '/store/receipt/': html('<h1>Receipt</h1><form><label>Email</label><input></form>'),
    '/arcade/': html('<h1>Arcade</h1><p>Pick a game and play it here.</p>'),
  };
  const fetchFn = async (url, init = {}) => {
    calls.push({ url, method: init.method || 'GET', cookie: init.headers && init.headers.cookie, ua: (init.headers && init.headers['user-agent']) || '' });
    assert.equal(init.method || 'GET', 'GET');
    const path = new URL(url).pathname;
    if (path === '/sitemap.xml') return new Response('<urlset></urlset>', { status: 200 });
    if (path === '/api/health') return new Response('{"ok":true}');
    if (path === '/api/store/catalog') return new Response('{"products":[{"id":"mini"}]}');
    if (path === '/app.js') return new Response('export {}', { status: 200 });
    if (path === '/games/pong/' || path === '/gone/') return new Response('not found', { status: 404 });
    return new Response(pages[path] || html('<h1>Page</h1><p>Enough words for a stranger to know what this page is for.</p>'), { status: 200 });
  };
  const report = await runShopper(fetchFn, 'https://a-to-mind.com', 0);
  assert.ok(calls.some((c) => c.ua.includes('iPhone')) && calls.some((c) => c.ua.includes('Windows')));
  assert.ok(calls.every((c) => !c.cookie));
  for (const g of ['/games/star-tap/', '/games/memory-pairs/', '/games/number-climb/', '/games/color-match/', '/games/stack-tower/', '/games/maze-dash/', '/games/pong/', '/gone/']) assert.ok(calls.some((c) => c.url.endsWith(g)), g);
  assert.ok(report.findings.some((f) => f.rank === 'broken' && f.why.includes('/games/pong/')));
  assert.equal(report.findings.some((f) => /start checkout/.test(f.why)), false);
  assert.ok(report.score < 100 && report.score >= 0);
  assert.equal(report.findings[0].rank, 'broken');
  assert.equal(report.paid, false);
  const again = pack({ trend: [{ at: '2026-01-01T00:00:00.000Z', score: 70 }], findings: report.findings }, report, Date.parse('2026-06-01T00:00:00Z'));
  assert.equal(again.trend.at(-1).score, report.score);
  assert.equal(newBreaks({ findings: report.findings }, report.findings).length, 0);
  assert.ok(jobsOf(report.findings, 1, 'stranger')[0].target.startsWith('shopper:stranger:broken:'));
});

test('a new break is filed and said once, and the page escapes what it shows', async () => {
  const said = [];
  const alerts = [];
  const store = new Map();
  const env = { DB: { prepare: (sql) => ({ args: [], bind(...a) { this.args = a; return this; }, async run() { if (sql.includes("VALUES ('shopper:latest'")) store.set('shopper:latest', this.args[0]); return { meta: { changes: sql.includes('void_queue') ? 1 : 0 } }; }, async first() { if (sql.includes('shopper:latest')) { const v = store.get('shopper:latest'); return v ? { v } : null; } return null; }, async all() { return { results: [] }; } }) } };
  const fetchFn = async (url) => {
    const path = new URL(url).pathname;
    if (path === '/api/health') return new Response('{"ok":true}');
    if (path === '/api/store/catalog') return new Response('{"products":[{"id":"mini"}]}');
    if (path === '/sitemap.xml') return new Response('<urlset></urlset>');
    if (path === '/games/pong/') return new Response('no', { status: 404 });
    if (path === '/') return new Response(html('<input id="input"><a href="/store/">S</a><a href="/arcade/">A</a><a href="/tools/">T</a>'));
    if (path === '/store/') return new Response(html('<button id="pay">Checkout</button><form><label>E</label><input></form>'));
    return new Response(html('<h1>Ok</h1><p>Enough words for a stranger to know what this page is for.</p>'));
  };
  const deps = { fetch: fetchFn, site: 'https://a-to-mind.com', say: async () => said.push('chat'), alert: async (_e, note) => alerts.push(note) };
  const fileJob = async (_env, job) => job.target.startsWith('shopper:');
  const first = await applyShopper(env, 0, deps, fileJob);
  assert.ok(first.filed > 0 && first.breaks > 0);
  assert.equal(said.length, 0);
  assert.equal(alerts[0].title, 'A stranger hit a new break');
  assert.equal(alerts[0].url, '/shopper/');
  said.length = 0;
  const second = await applyShopper(env, 0, deps, fileJob);
  assert.equal(second.breaks, 0);
  assert.equal(said.length, 0);
  assert.equal(alerts.length, 1);
  const page = shopperHtml({ score: 80, at: '2026-06-01T00:00:00.000Z', passed: 8, checked: 10, trend: [{ score: 70 }, { score: 80 }], findings: [{ rank: 'broken', build: '<script>alert(1)</script>' }] });
  assert.ok(page.includes('80%') && page.includes('&lt;script&gt;') && !page.includes('<script>alert'));
});

test('the shopper page and its data answer only the owner, and the walk runs a few times a day', async () => {
  const shop = ROUTINES.find((r) => r.id === 'shopper');
  assert.equal(shop.every, SHOP_EVERY);
  assert.ok(24 * 60 * 60 * 1000 / shop.every >= 3);
  for (const p of ['/', '/store/', '/api/health', '/versus/', '/shopping/']) assert.equal(ownerOnlyPath(p), false, p);
  for (const p of ['/shopper', '/shopper/', '/shopper/x', '/api/shopper']) assert.equal(ownerOnlyPath(p), true, p);
  const env = { ASSETS: { fetch: async () => new Response('') } };
  for (const path of ['/shopper/', '/api/shopper']) {
    const res = await onRequest({ request: new Request('https://a-to-mind.com' + path), env, next: async () => new Response('secret-report') });
    assert.equal(res.status, 404, path);
    assert.equal(await res.text(), 'Not found');
  }
  const post = await onRequest({ request: new Request('https://a-to-mind.com/api/shopper', { method: 'POST', body: '{}' }), env, next: async () => new Response('posted') });
  assert.equal(post.status, 404);
  const api = await shopperApi({ request: new Request('https://a-to-mind.com/api/shopper'), env: {} });
  assert.equal(api.status, 404);
});

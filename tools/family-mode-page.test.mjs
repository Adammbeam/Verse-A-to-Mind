// The family mode swap serves the mode document itself (?mode=url on /base64/), so a fetch without JavaScript gets the
// URL encoder page, not the Base64 page; ?mode=decode and unknown modes stay the base page; the Uni gate still gates it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest as gate } from '../void-live-deploy/functions/_middleware.js';
import { resetLive } from '../void-live-deploy/lib/page-pass.js';

const html = (body, status = 200, headers = { 'content-type': 'text/html' }) => () => Promise.resolve(new Response(body, { status, headers }));
const assets = (files) => ({ fetch: (req) => { const hit = files[new URL(req.url).pathname]; return Promise.resolve(hit ? hit() : new Response('no such asset', { status: 404, headers: { 'content-type': 'text/plain' } })); } });
const MODES = { '/base64/modes/url.html': html('<title>URL encode and decode</title>') };
const withMode = (path, env = {}) => { resetLive(); return gate({ request: new Request('https://a-to-mind.com' + path), env: { ASSETS: assets(MODES), ...env }, next: html('BASE PAGE') }); };

test('?mode=url answers the mode document itself, not the base page', async () => {
  const res = await withMode('/base64/?mode=url');
  assert.equal(res.status, 200);
  assert.match(await res.text(), /URL encode and decode/);
  assert.equal(res.headers.get('cache-control'), 'private, no-store');
  assert.equal((await withMode('/base64/?mode=url&t=hello%20world')).status, 200);
  assert.equal((await withMode('/base64?mode=url')).status, 200);
});

test('?mode=decode and unknown modes stay the base page: only a real mode document swaps', async () => {
  assert.equal(await (await withMode('/base64/?mode=decode')).text(), 'BASE PAGE');
  assert.equal(await (await withMode('/base64/?mode=nope')).text(), 'BASE PAGE');
  assert.equal(await (await withMode('/base64/')).text(), 'BASE PAGE');
});

test('a mode value that is not a word is never read as a path', async () => {
  assert.equal(await (await withMode('/base64/?mode=' + encodeURIComponent('../../etc/passwd'))).text(), 'BASE PAGE');
  assert.equal(await (await withMode('/base64/?mode=..%2f..')).text(), 'BASE PAGE');
});

test('the mode document is gated like the page it stands in for: a stranger without a pass still sees the Uni screen', async () => {
  const KEY = 'sk_test_examplekey123456'; // secret-scan: ok
  const real = globalThis.fetch; globalThis.fetch = async () => Response.json({ data: [{ id: 'price_keep', unit_amount: 2000, recurring: { interval: 'month' } }] });
  try {
    const res = await gate({ request: new Request('https://a-to-mind.com/base64/?mode=url'), env: { ASSETS: assets(MODES), STRIPE_SECRET_KEY: KEY, SALT: 'salt' }, next: html('BASE PAGE') });
    assert.equal(res.status, 200);
    assert.match(await res.text(), /UniVerse/);
  } finally { globalThis.fetch = real; resetLive(); }
});

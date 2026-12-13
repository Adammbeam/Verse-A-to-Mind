// Verse's own store (lib/store.js, functions/api/store/[[path]].js): tokens, license keys, Stripe signatures, the adapter
// falling back to Gumroad without keys, and the routes end to end with a fake env.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { STORE_PRODUCTS, ADAPTERS, providerOf, signToken, verifyToken, licenseKey, LICENSE_Verse_RE, verifyStripe, buyAnswer, publicCatalog } from '../void-live-deploy/lib/store.js';
import { onRequest } from '../void-live-deploy/functions/api/store/[[path]].js';
import { storeAsk } from '../void-live-deploy/skills/store.js';

const K = 'test-signing-key';
// catalog: every live product has a Gumroad fallback or is free; ids unique; the old dkmcjk permalink is kept as an alias
assert.equal(new Set(STORE_PRODUCTS.map((p) => p.id)).size, STORE_PRODUCTS.length);
for (const p of STORE_PRODUCTS) assert.ok(p.soon || p.cents > 0 || p.gumroad, p.id + ' has no price or checkout');
assert.ok(STORE_PRODUCTS.find((p) => p.id === 'code-review-pro').alt.includes('dkmcjk'));
assert.ok(publicCatalog().every((p) => typeof p.files === 'number'), 'file keys never leave the server');
// provider: Gumroad until both Stripe keys exist, then Stripe on its own; explicit gumroad still wins
assert.equal(providerOf({}).provider, 'gumroad');
assert.equal(providerOf({ STORE_PROVIDER: 'stripe', STRIPE_SECRET_KEY: 'x' }).provider, 'gumroad');
assert.equal(providerOf({ STORE_PROVIDER: 'stripe', STRIPE_SECRET_KEY: 'x', STRIPE_WEBHOOK_SECRET: 'y' }).provider, 'stripe');
assert.equal(providerOf({ STRIPE_SECRET_KEY: 'x', STRIPE_WEBHOOK_SECRET: 'y' }).provider, 'stripe', 'keys alone switch cart checkout on');
assert.equal(providerOf({ STORE_PROVIDER: 'gumroad', STRIPE_SECRET_KEY: 'x', STRIPE_WEBHOOK_SECRET: 'y' }).provider, 'gumroad', 'explicit gumroad holds');
// Keep-It-Running is a monthly plan everywhere the catalog speaks
const kir = publicCatalog().find((p) => p.id === 'keep-it-running');
assert.equal(kir.every, 'month'); assert.equal(kir.price, '$49 a month'); assert.equal(kir.kind, 'service', 'intake path stays');
// tokens
const tok = await signToken(K, { o: 'free_1', p: 'chess-set-glb', f: 0, e: Date.now() + 60e3 });
assert.equal((await verifyToken(K, tok)).p, 'chess-set-glb');
assert.equal(await verifyToken('other', tok), null, 'wrong key');
assert.equal(await verifyToken(K, tok.slice(0, -2) + 'AA'), null, 'tampered');
assert.equal(await verifyToken(K, await signToken(K, { o: 'x', p: 'y', f: 0, e: Date.now() - 1 })), null, 'expired');
// license keys: format, stable per order+product, different across orders
const L = await licenseKey(K, 'ord_1', 'chess-set-glb');
assert.match(L, LICENSE_Verse_RE); assert.equal(L, await licenseKey(K, 'ord_1', 'chess-set-glb')); assert.notEqual(L, await licenseKey(K, 'ord_2', 'chess-set-glb'));
// Stripe signatures
const body = '{"id":"evt_1"}', t = Math.floor(Date.now() / 1000), sig = createHmac('sha256', 'whsec').update(t + '.' + body).digest('hex');
assert.equal(await verifyStripe('whsec', `t=${t},v1=${sig}`, body), true);
assert.equal(await verifyStripe('whsec', `t=${t},v1=${sig}`, body + ' '), false);
assert.equal(await verifyStripe('whsec', `t=${t - 1000},v1=${sig}`, body), false, 'too old');
// Verse answers "what can I buy"
for (const a of ['tip', 'buy', 'pricing', 'support void']) assert.ok(storeAsk(a), a);
assert.ok(!storeAsk('20% tip on 45') && !storeAsk('buy milk'));
assert.ok(buyAnswer().rows.length === 8 && buyAnswer().rows.every((r) => /utm_source=a-to-mind/.test(r.url)));
assert.ok(storeAsk('what can I buy?') && storeAsk('open the store') && !storeAsk('grocery store near me') && !storeAsk('what can i buy with bitcoin'));

// routes
const env = { SALT: K, ASSETS: { fetch: async () => new Response('glTF', { status: 200 }) } };
const call = async (path, init = {}) => { const r = await onRequest({ request: new Request('https://a-to-mind.com/api/store/' + path, init), env, params: { path: path.split('?')[0].split('/') } }); return { s: r.status, j: r.headers.get('content-type')?.includes('json') ? await r.json() : await r.text(), r }; };
let x = await call('status'); assert.equal(x.j.provider, 'gumroad'); assert.equal(x.j.stripe_keys, false); assert.ok(!JSON.stringify(x.j).includes(K), 'no secret values');
x = await call('checkout', { method: 'POST', body: JSON.stringify({ items: ['one-time-fix', 'void-monthly', 'voidquest-minis'] }) });
assert.equal(x.s, 400); assert.match(x.j.error, /subscriptions check out separately/, 'a subscription never mixes into the one-off cart session (cart-one-checkout)');
x = await call('checkout', { method: 'POST', body: JSON.stringify({ items: ['one-time-fix'] }) });
assert.equal(x.j.mode, 'gumroad'); assert.deepEqual(x.j.urls.map((u) => u.split('?')[0]), ['https://moonbeam846.gumroad.com/l/eozcma']); assert.ok(x.j.urls.every((u) => u.includes('utm_medium=checkout')));
{ // one session for the whole one-off cart at the right total; a subscription alone is a subscription session (cart-one-checkout)
  const sent = [], origFetch = globalThis.fetch;
  globalThis.fetch = async (_u, init) => { sent.push(new URLSearchParams(init.body)); return Response.json({ url: 'https://checkout.stripe.com/c/pay/cs_cart' }); };
  try {
    const envStripe = { ...env, STORE_PROVIDER: 'stripe', STRIPE_SECRET_KEY: 'sk_test', STRIPE_WEBHOOK_SECRET: 'whsec' }; // secret-scan: ok
    const callS = async (body) => { const r = await onRequest({ request: new Request('https://a-to-mind.com/api/store/checkout', { method: 'POST', body: JSON.stringify(body) }), env: envStripe, params: { path: ['checkout'] } }); return { s: r.status, j: await r.json() }; };
    let y = await callS({ items: ['one-time-fix', 'chess-set-glb'], qty: { 'one-time-fix': 2 } });
    assert.equal(y.j.mode, 'stripe'); assert.equal(sent.at(-1).get('mode'), 'payment');
    assert.equal(sent.at(-1).get('line_items[0][quantity]'), '2'); assert.equal(sent.at(-1).get('line_items[1][quantity]'), '1');
    assert.equal(sent.at(-1).get('metadata[items]'), 'one-time-fix,chess-set-glb');
    const total = [0, 1].reduce((a, i) => a + (+sent.at(-1).get(`line_items[${i}][price_data][unit_amount]`)) * (+sent.at(-1).get(`line_items[${i}][quantity]`)), 0);
    assert.equal(total, 2500 * 2 + 500, 'one session at the cart total');
    y = await callS({ items: ['void-monthly'] });
    assert.equal(y.j.mode, 'stripe'); assert.equal(sent.at(-1).get('mode'), 'subscription'); assert.equal(sent.at(-1).get('line_items[0][price_data][recurring][interval]'), 'month');
    y = await callS({ items: ['first-automation-setup'], intake: { businessType: 'Studio', tool: 'Zapier', contact: 'a@b.co' } });
    assert.equal(y.j.mode, 'stripe'); assert.match(sent.at(-1).get('metadata[intake]'), /Zapier/); assert.match(sent.at(-1).get('metadata[intake]'), /Studio/, 'the intake rides the session metadata to the order note (service-one-door-intake)');
    // every tool the form offers is one the server knows: the page's options and the checkout's map must not drift
    const offered = [...readFileSync(new URL('../void-live-deploy/store/index.html', import.meta.url), 'utf8').matchAll(/<option>([^<]+)<\/option>/g)].map((m) => m[1]);
    assert.deepEqual(offered, ['Zapier', 'Make', 'n8n', 'custom', 'other'], 'the service intake offers the automation tools people use');
    for (const tool of offered) {
      const z = await callS({ items: ['first-automation-setup'], intake: { businessType: 'Studio', tool, contact: 'a@b.co' } });
      assert.equal(z.j.mode, 'stripe', tool + ' is a tool the form offers and the server knows');
      assert.match(sent.at(-1).get('metadata[intake]'), new RegExp(tool), tool + ' rides the order note');
    }
    y = await callS({ items: ['first-automation-setup'], intake: { businessType: 'Studio', tool: 'carrier pigeon', contact: 'a@b.co' } });
    assert.equal(y.s, 400); assert.match(y.j.error, /intake/);
    y = await callS({ items: ['first-automation-setup'], intake: { businessType: '', tool: 'Zapier', contact: 'not-a-contact' } });
    assert.equal(y.s, 400, 'a service checkout without a usable intake is refused');
  } finally { globalThis.fetch = origFetch; }
}
x = await call('free', { method: 'POST', body: JSON.stringify({ id: 'chess-set-glb' }) });
assert.equal(x.s, 400, 'paid items are never free');
x = await call('download?t=' + tok); assert.equal(x.s, 200); assert.match(x.r.headers.get('content-disposition'), /attachment/);
x = await call('download?t=bogus.token'); assert.equal(x.s, 403);
x = await call('free', { method: 'POST', body: JSON.stringify({ id: 'void-monthly' }) }); assert.equal(x.s, 400, 'paid items are never free');
x = await call('webhook/stripe', { method: 'POST', body, headers: { 'stripe-signature': 't=1,v1=00' } }); assert.equal(x.s, 400);
{
  const sent = [];
  const res = await ADAPTERS.stripe.checkout(
    [{ id: 'p1', name: 'Item 1', cents: 1200, qty: 3 }, { id: 'p2', name: 'Item 2', cents: 500 }],
    {
      env: { STRIPE_SECRET_KEY: 'sk_test' },
      origin: 'https://a-to-mind.com',
      fetchImpl: async (_u, init) => { sent.push(new URLSearchParams(init.body)); return Response.json({ url: 'https://checkout.stripe.com/c/pay/cs_qty' }); },
    }
  );
  assert.equal(res.mode, 'stripe');
  assert.equal(sent[0].get('line_items[0][quantity]'), '3');
  assert.equal(sent[0].get('line_items[1][quantity]'), '1');

  const warns = [];
  const origWarn = console.warn;
  console.warn = (...a) => warns.push(a.join(' '));
  try {
    const fb = await ADAPTERS.stripe.checkout(
      [{ id: 'one-time-fix', name: 'Fix', cents: 2500, gumroad: 'eozcma' }],
      {
        env: { STRIPE_SECRET_KEY: 'sk_test' },
        origin: 'https://a-to-mind.com',
        fetchImpl: async () => Response.json({ error: { message: 'bad key' } }, { status: 401 }),
      }
    );
    assert.equal(fb.mode, 'gumroad');
    assert.ok(fb.urls.length === 1 && warns.some((w) => w.includes('stripe checkout failed') && w.includes('401') && w.includes('bad key')));
  } finally { console.warn = origWarn; }
}
console.log('store: ok (' + STORE_PRODUCTS.length + ' products, tokens, licenses, stripe signatures, gumroad fallback, routes)');

// ---- the shopping floor (lib/store.js): a cart a person can read, the money in one place, a delivery told as steps
import { cartLines, cartTotals, usdCents, cartUrl, catalogCsv, searchProducts, kindsOf, sortProducts, DELIVERY_STEPS, deliveryDone } from '../void-live-deploy/lib/store.js';
const CAT = [
  { id: 'a', name: 'Alpha Monthly', cents: 4900, kind: 'membership', every: 'month', published: '2026-10-01' },
  { id: 'b', name: 'Beta Review Pro', cents: 1000, kind: 'license', published: '2026-10-02' },
  { id: 'c', name: 'Gamma Kit', cents: 0, kind: 'download' },
  { id: 'd', name: 'Delta Sessions', cents: 2500, kind: 'service', soon: true },
];
assert.deepEqual(cartLines(CAT, 'a,b:2').map((l) => [l.id, l.qty]), [['a', 1], ['b', 2]]);
assert.equal(cartLines(CAT, 'nope:3,c:1,d:1,b:11,b').length, 1, 'unknown ids, free items, soon items and 11-as-a-count are dropped');
assert.equal(cartLines(CAT, 'b:3,b:2')[0].qty, 5, 'the same product twice adds up, still capped at 9');
assert.equal(cartTotals(cartLines(CAT, 'a,b:2')).total, 6900);
assert.equal(usdCents(6900), '$69.00');
assert.equal(cartUrl(cartLines(CAT, 'a,b:2')), '/store/?cart=a%2Cb%3A2');
assert.equal(cartUrl([]), '/store/');
assert.equal(searchProducts(CAT, 'review pro').length, 1);
assert.equal(searchProducts(CAT, '').length, 4);
assert.equal(searchProducts(CAT, 'zzz').length, 0, 'a search that matches nothing is an empty result, not an error');
assert.deepEqual(kindsOf(CAT).map(([k, n]) => k + ':' + n), ['download:1', 'license:1', 'membership:1', 'service:1']);
assert.equal(sortProducts(CAT, 'price-asc')[0].id, 'c');
assert.equal(sortProducts(CAT, 'price-desc')[0].id, 'a');
assert.equal(sortProducts(CAT, 'newest')[0].id, 'b');
assert.match(catalogCsv(CAT), /^id,name,kind,cents,price,every,availability/);
assert.match(catalogCsv(CAT), /"a","Alpha Monthly","membership","4900","49\.00","month","available now"/);
assert.match(catalogCsv(CAT), /"d","Delta Sessions","service","2500","25\.00","","coming soon"/);
assert.equal(DELIVERY_STEPS.length, 5);
const demoOrder = { code: 'ABCD1234', status: 'paid', items: [{ license: 'Verse-AAAA-BBBB', downloads: [{ url: '/x' }] }] };
assert.equal(deliveryDone(demoOrder)['License key issued'], true);
assert.equal(deliveryDone(demoOrder)['Signed downloads ready: links last 24 hours, re-open them any time'], true);
assert.equal(deliveryDone({ code: 'ABCD1234', items: [] })['Ordered'], false);
console.log('store floor: cart, totals, csv, delivery steps ok');

// the payment page sends buyers to /store/receipt/: it is the same page as /store/, so a receipt never runs an older cart
// (an old copy there read carts as plain ids and showed them empty) and gets every store fix; a receipt link fills the code only
{ // /store/receipt/ is the store page, with copy, save and a code-only receipt link
  const a = readFileSync(new URL('../void-live-deploy/store/index.html', import.meta.url), 'utf8');
  const b = readFileSync(new URL('../void-live-deploy/store/receipt/index.html', import.meta.url), 'utf8');
  assert.equal(b, a, 'copy store/index.html to store/receipt/index.html after editing it');
  for (const s of ['id="rcopy"', 'id="rsave"', "q.get('code')", 'for="le"', 'for="lc"', 'aria-live="polite"']) assert.ok(a.includes(s), s);
  assert.ok(!/q\.get\('email'\)/.test(a), 'a link never carries the email');
}

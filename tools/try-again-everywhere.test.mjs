// Tests for ask-19596: one transient retry (400ms on 5xx/network errors) and plain failure cards with Try again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { failureCardHtml, fetchWithRetry, isTransientFailure, renderFailureCard, RETRY_DELAY_MS } from '../void-live-deploy/lib/empty-state.js';
import { onRequestGet } from '../void-live-deploy/functions/api/productsearch.js';
import defineSkill from '../void-live-deploy/skills/define.js';
import newsSkill from '../void-live-deploy/skills/news.js';

const esc = (x) => String(x == null ? '' : x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function mockCardEnv() {
  const listeners = new Map();
  const btn = { addEventListener: (ev, fn) => listeners.set(ev, fn) };
  const el = {
    innerHTML: '',
    dataset: {},
    classList: { add() {} },
    querySelector: (sel) => (sel === '[data-try-again]' && /data-try-again/.test(el.innerHTML) ? btn : null),
  };
  const api = {
    esc,
    _pageStill: () => true,
    say() {},
    showPage: (fn) => { fn(el); return el; },
  };
  return { el, api, clickRetry: async () => { const fn = listeners.get('click'); assert.ok(fn, 'Try again handler attached'); return fn(); } };
}

test('fetchWithRetry retries once on 5xx or network error after delay and never retries 4xx', async () => {
  assert.equal(RETRY_DELAY_MS, 400);
  assert.equal(isTransientFailure({ status: 503 }), true);
  assert.equal(isTransientFailure(new Error('net')), true);
  assert.equal(isTransientFailure({ status: 404 }), false);

  const slept = [];
  let n503 = 0;
  const r503 = await fetchWithRetry('https://x.test/a', {}, {
    fetchFn: async () => (++n503 === 1 ? { ok: false, status: 503 } : { ok: true, status: 200 }),
    delayMs: 400,
    sleep: async (ms) => slept.push(ms),
  });
  assert.equal(r503.status, 200);
  assert.equal(n503, 2);
  assert.deepEqual(slept, [400]);

  let nNet = 0;
  const rNet = await fetchWithRetry('https://x.test/b', {}, {
    fetchFn: async () => { if (++nNet === 1) throw new Error('ECONNRESET'); return { ok: true, status: 200 }; },
    delayMs: 10,
    sleep: async () => {},
  });
  assert.equal(rNet.status, 200);
  assert.equal(nNet, 2);

  let n404 = 0;
  const r404 = await fetchWithRetry('https://x.test/c', {}, {
    fetchFn: async () => (++n404, { ok: false, status: 404 }),
    sleep: async () => { throw new Error('should not sleep on 404'); },
  });
  assert.equal(r404.status, 404);
  assert.equal(n404, 1);
});

test('failureCardHtml escapes output and renderFailureCard wires Try again', () => {
  const html = failureCardHtml('<script>', 'bad&thing', esc);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /Could not load bad&amp;thing/);
  assert.match(html, /Try again/);

  const { el, clickRetry } = mockCardEnv();
  let retried = 0;
  renderFailureCard(el, { title: 'Weather', what: 'the weather service', esc, onRetry: () => { retried++; } });
  clickRetry();
  assert.equal(retried, 1);
});

test('productsearch retries once on transient failure and returns plain 503 if still down', async () => {
  let tries = 0;
  const okRes = await onRequestGet({ request: new Request('https://a-to-mind.com/api/productsearch?q=void') }, {
    get: async () => { if (++tries === 1) throw new Error('transient'); return { products: [{ name: 'Void Pro', slug: 'void-pro' }] }; },
    delayMs: 0,
  });
  assert.equal(tries, 2);
  assert.equal(okRes.status, 200);
  assert.equal((await okRes.json()).products[0].slug, 'void-pro');

  const failRes = await onRequestGet({ request: new Request('https://a-to-mind.com/api/productsearch?q=void') }, {
    get: async () => { throw new Error('down'); },
    delayMs: 0,
  });
  assert.equal(failRes.status, 503);
  const failJson = await failRes.json();
  assert.equal(failJson.ok, false);
  assert.match(failJson.error, /Try again/);
});

test('skills define and news show Could not load ... Try again when failing and re-run cleanly when clicked', async () => {
  let down = true;
  const fakeFetch = async () => {
    if (down) throw new Error('offline');
    return { ok: true, status: 200, json: async () => ({ en: [{ partOfSpeech: 'noun', definitions: [{ definition: 'A fortunate discovery.' }] }] }) };
  };
  const { el, api, clickRetry } = mockCardEnv();
  const realFetch = globalThis.fetch;
  globalThis.fetch = fakeFetch;
  try {
    const res1 = await defineSkill.run('define serendipity', { ...api, fetch: fakeFetch });
    assert.equal(res1, 'none');
    assert.match(el.innerHTML, /Could not load the dictionary/);
    assert.match(el.innerHTML, /Try again/);

    down = false;
    await clickRetry();
    assert.match(el.innerHTML, /A fortunate discovery\./);

    const nEnv = mockCardEnv();
    const nFail = async () => { throw new Error('offline'); };
    const nRes = await newsSkill.run('tech news', { ...nEnv.api, fetch: nFail });
    assert.equal(nRes, 'none');
    assert.match(nEnv.el.innerHTML, /Could not load the tech news feed/);
    assert.match(nEnv.el.innerHTML, /Try again/);
  } finally {
    globalThis.fetch = realFetch;
  }
});

// A sale used to become work through the old ping. That route is closed. The helpers that read a
// permalink still name the service, so a stored sale can be understood, and they never carry an address.
// Run: node --test tools/sale-jobs.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost } from '../void-live-deploy/functions/api/gumroad.js';
import { domainOf, serviceFor } from '../void-live-deploy/lib/sale-jobs.js';

test('the old sale ping does not queue a job', async () => {
  const r = await onRequestPost({ env: {}, request: new Request('https://a-to-mind.com/api/gumroad?k=ping-key-for-tests', { method: 'POST', body: 'sale_id=s-1&resource_name=sale' }) });
  assert.equal(r.status, 410);
  assert.equal((await r.json()).error, 'checkout unavailable');
});

test('the helpers read a permalink and never need an address', () => {
  assert.equal(domainOf('Buyer@Acme.COM'), 'acme.com');
  assert.equal(domainOf('not-an-email'), 'unknown'); assert.equal(domainOf(''), 'unknown');
  assert.equal(serviceFor({ product_permalink: 'https://moonbeam846.gumroad.com/l/eozcma?layout=profile' }).id, 'one-time-fix');
  assert.equal(serviceFor({ permalink: 'keep-it-running-membership' }).id, 'keep-it-running');
  assert.equal(serviceFor({ product_permalink: 'https://moonbeam846.gumroad.com/l/yinmj' }), null, 'the membership has no send list');
});

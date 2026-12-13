// "Shop this list": the store list, its order and its search links (lib/shop-stores.js).
// Run: node --test tools/shop-stores.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHOPS, TOP_CHIPS, orderShops, cleanTaps } from '../void-live-deploy/lib/shop-stores.js';

const keys = (list) => list.map((s) => s[0]);

test('default order with no history is the published market-share ranking', () => {
  assert.deepEqual(keys(orderShops({})), ['walmart', 'costco', 'amazon', 'wholefoods', 'kroger', 'sams', 'albertsons', 'safeway', 'target', 'publix', 'aldi', 'heb', 'dollargeneral', 'traderjoes', 'meijer', 'instacart', 'walgreens', 'cvs', 'wegmans']);
  assert.deepEqual(keys(orderShops(null)), keys(orderShops({})));
});

test('history wins: tapped stores come first, most taps first, ties and untapped stores keep the default order', () => {
  const o = keys(orderShops({ publix: 3, kroger: 1 }));
  assert.deepEqual(o.slice(0, 3), ['publix', 'kroger', 'walmart']);
  assert.equal(o.length, SHOPS.length);
  assert.deepEqual(keys(orderShops({ aldi: 2, target: 2 })).slice(0, 2), ['target', 'aldi']); // tie: default order
  assert.equal(orderShops({ cvs: 1 })[0][0], 'cvs');
});

test('tap counts are cleaned: unknown stores, zero and junk are ignored', () => {
  assert.deepEqual(cleanTaps({ walmart: 2.7, nope: 9, target: 0, aldi: 'x', kroger: -1 }), { walmart: 2 });
  assert.deepEqual(keys(orderShops({ nope: 50 })), keys(orderShops({})));
});

test('the store list is big and covers the major US grocery and household stores', () => {
  assert.ok(SHOPS.length >= 18, String(SHOPS.length));
  for (const k of ['walmart', 'amazon', 'costco', 'sams', 'kroger', 'target', 'publix', 'aldi', 'heb', 'albertsons', 'safeway', 'wholefoods', 'instacart', 'walgreens', 'cvs', 'dollargeneral', 'meijer', 'wegmans', 'traderjoes']) assert.ok(SHOPS.some((s) => s[0] === k), k);
  assert.ok(TOP_CHIPS >= 4 && TOP_CHIPS < SHOPS.length);
});

test('every store has an https search URL that carries the item', () => {
  const hosts = new Set();
  for (const [key, name, url] of SHOPS) {
    const u = new URL(url('whole milk'));
    assert.equal(u.protocol, 'https:', key);
    assert.ok(decodeURIComponent(u.href).includes('whole milk'), key + ' ' + u.href);
    assert.ok(name && !hosts.has(u.host), key);
    hosts.add(u.host);
    assert.ok(!url('a&b=c').includes('a&b=c'), key + ' encodes the item');
  }
});

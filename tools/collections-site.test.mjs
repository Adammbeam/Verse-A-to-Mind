// Tests for lib/collections.js (D1 collections CRUD, XSS-safe site builder, RDAP domain check) and /code/index.html.
// Run: node --test tools/collections-site.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { putItem, getItem, listItems, deleteItem, renderSiteHtml, checkDomain } from '../void-live-deploy/lib/collections.js';

function d1OverSqlite() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, args = []) => ({
    bind: (...b) => stmt(sql, b),
    run: async () => { db.prepare(sql).run(...args); return {}; },
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    first: async () => db.prepare(sql).get(...args) || null,
  });
  return { prepare: (sql) => stmt(sql) };
}

test('collections CRUD stores, reads, lists, and deletes items in D1 with strict id validation', async () => {
  const db = d1OverSqlite();
  assert.equal((await putItem(db, 'bad space', 'id1', {})).ok, false);
  const w = await putItem(db, 'posts', 'hello-1', { title: 'Hello' }, 1000);
  assert.equal(w.ok, true);
  const g = await getItem(db, 'posts', 'hello-1');
  assert.equal(g.ok, true);
  assert.equal(g.data.title, 'Hello');
  const l = await listItems(db, 'posts');
  assert.equal(l.items.length, 1);
  const d = await deleteItem(db, 'posts', 'hello-1');
  assert.equal(d.ok, true);
  assert.equal((await getItem(db, 'posts', 'hello-1')).ok, false);
});

test('renderSiteHtml escapes untrusted input and blocks javascript: URLs', () => {
  const html = renderSiteHtml({
    title: '<script>alert(1)</script>',
    blocks: [
      { type: 'hero', heading: 'Hi <b>there</b>', sub: 'Safe', ctaText: 'Click', ctaHref: 'javascript:alert(1)' },
      { type: 'features', heading: 'Why', items: [{ title: 'Fast', body: 'Runs locally' }] },
      { type: 'faq', items: [{ q: 'Free?', a: 'Yes' }] },
    ],
  });
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(!html.includes('javascript:alert(1)'));
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /href="#"/);
});

test('checkDomain queries RDAP for availability and /code/index.html renders all 3 tabs', async () => {
  const avail = await checkDomain('free-example.org', async () => new Response('', { status: 404 }));
  assert.deepEqual(avail, { ok: true, domain: 'free-example.org', available: true, source: 'RDAP' });
  const taken = await checkDomain('taken-example.org', async () => new Response('{}', { status: 200 }));
  assert.equal(taken.available, false);

  const page = readFileSync(new URL('../void-live-deploy/code/index.html', import.meta.url), 'utf8');
  assert.match(page, /panel-preview/);
  assert.match(page, /panel-builder/);
  assert.match(page, /panel-collections/);
});

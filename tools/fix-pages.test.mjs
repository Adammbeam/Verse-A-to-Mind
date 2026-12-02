// The fix pages (/fix/, tools/fix-pages.mjs): generated files and sitemap stay in sync with the generator,
// and the hub/page structure carries the required title, steps, sources, price hook, Gumroad buy link, and
// Ask Verse link. Cheap deterministic guard for the browser flake (flake:the-fix-pages-the-hub-lists-every).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FP = JSON.parse(fs.readFileSync(path.join(root, 'tools', 'fix-pages.json'), 'utf8'));
const read = (p) => fs.readFileSync(path.join(root, 'void-live-deploy', p), 'utf8');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

test('fix pages generator output and sitemap are up to date', () => {
  const r = spawnSync(process.execPath, [path.join(root, 'tools', 'fix-pages.mjs'), '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, (r.stdout || '') + (r.stderr || ''));
});

test('fix pages hub lists every error page', () => {
  const hub = read('fix/index.html');
  for (const p of FP) {
    assert.ok(hub.includes('/fix/' + p.slug + '/'), 'hub missing ' + p.slug);
  }
});

test('each fix page has title, steps, sources, price hook, Gumroad buy link, and Ask Verse link', () => {
  for (const p of FP) {
    const html = read(path.join('fix', p.slug, 'index.html'));
    assert.ok(html.includes('<h1>' + esc(p.title) + '</h1>'), p.slug + ': missing title');
    const ol = html.match(/<ol[\s\S]*?<\/ol>/);
    const lis = ol ? (ol[0].match(/<li>/g) || []).length : 0;
    assert.equal(lis, p.steps.length, p.slug + ': steps count');
    const srcs = (html.match(/<ul class="muted"[\s\S]*?<\/ul>/) || [''])[0];
    const srcLinks = (srcs.match(/<a href="https:\/\//g) || []).length;
    assert.equal(srcLinks, p.sources.length, p.slug + ': sources count');
    assert.ok(html.includes('id="fix-price"'), p.slug + ': missing price hook');
    assert.match(html, /id="fix-buy"[^>]*href="https:\/\/moonbeam846\.gumroad\.com\/l\/eozcma"/, p.slug + ': missing Gumroad buy link');
    assert.match(html, /data-fix="ask"[^>]*href="\/\?q=/, p.slug + ': missing Ask Verse link');
  }
});

test('fix pages browser check disables service worker and uses generous waits', () => {
  const src = fs.readFileSync(path.join(root, 'tools', 'test_void.mjs'), 'utf8');
  const start = src.indexOf('if (want("The fix pages (/fix/, tools/fix-pages.mjs): the hub lists every error page"))');
  assert.ok(start >= 0, 'fix pages browser check not found in tools/test_void.mjs');
  const end = src.indexOf("check('the fix pages: the hub lists every error page; each loads with its steps, sources, live price and Gumroad link, fits a phone, and \"Ask Verse\" lands on the fixer'", start);
  assert.ok(end > start, 'fix pages browser check end not found');
  const block = src.slice(start, end);
  assert.match(block, /fresh\(\(\) => \{ delete Navigator\.prototype\.serviceWorker; \}\)/, 'fix pages browser check must disable service worker to avoid route-stub flakes');
  assert.match(block, /}, 10000\)/, 'fix pages browser check must allow at least 10s for live price render');
  assert.match(block, /waitForSelector\('\[data-fix="ask"\]', \{ state: 'visible', timeout: 10000 \}\)/, 'fix pages browser check must wait generously for Ask Verse link');
});

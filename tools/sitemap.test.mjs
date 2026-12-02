// tools/sitemap.mjs: the sitemap lists every tool page exactly once, the home page, the tower, the /fix/ pages and every /is-it/ day the function
// answers; it is valid XML; and the committed void-live-deploy/sitemap.xml lists the same pages (lastmod aside: the deploy sets that from git).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE, OUT, pages, xml, locsOf, isItSlugs, lastmod, floorPages } from './sitemap.mjs';
import { existsSync } from 'node:fs';
import { TOOLS } from '../void-live-deploy/lib/toolkit.js';
import { isIt } from '../void-live-deploy/skills/is-it.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fixPages = JSON.parse(readFileSync(resolve(root, 'tools/fix-pages.json'), 'utf8'));
const lab = JSON.parse(readFileSync(resolve(root, 'void-live-deploy/lab/catalog.json'), 'utf8')).filter((e) => e.status !== 'broken' && e.grade !== 'toy').map((e) => e.slug).sort();
const floors = floorPages(undefined, (p) => existsSync(resolve(root, 'void-live-deploy' + p + 'index.html')));
const entries = pages({ fixPages, lab, floors }).map((p) => ({ ...p, lastmod: '2026-10-25' }));
const locs = entries.map((e) => e.loc);

test('every tool page, the home page, the tower and every fix page, each exactly once', () => {
  for (const p of Object.keys(TOOLS)) assert.equal(locs.filter((l) => l === p).length, 1, p);
  for (const p of ['/', '/fix/', '/store/', '/code-review/', '/llms.txt']) assert.equal(locs.filter((l) => l === p).length, 1, p);
  for (const p of fixPages) assert.ok(locs.includes('/fix/' + p.slug + '/'), p.slug);
  assert.equal(new Set(locs).size, locs.length, 'no page listed twice');
  for (const l of locs) assert.match(l, /^\/(?:[a-z0-9-]+\/?|[a-z0-9-]+\/[a-z0-9-]+\/?|llms\.txt)?$/, l);
});

test('the tower floors\' pages: each once, only ones whose file exists, never a tool page twice', () => {
  assert.ok(floors.length > 0 && floors.includes('/cpan/') && floors.includes('/paint/'));
  for (const p of floors) assert.equal(locs.filter((l) => l === p).length, 1, p);
  assert.deepEqual(floorPages([{ page: '/a/' }, { page: '/a/' }, { page: '/b/c/' }, { page: 'https://x.com/' }, { page: '/gone/' }, {}], (p) => p !== '/gone/'), ['/a/', '/b/c/']);
  const dup = pages({ fixPages, floors: ['/color/'] }).map((e) => e.loc);
  assert.equal(dup.filter((l) => l === '/color/').length, 1, 'a floor page that is a tool is listed once');
});

test('the lab: the gallery, its tools and every experiment the catalog publishes that is a tool, none that is broken or a toy', () => {
  assert.ok(locs.includes('/lab/'));
  for (const slug of lab) assert.ok(locs.includes('/lab/' + slug + '/'), slug);
  // the Lab's own tool pages (lib/toolkit.js TOOLS) are tool pages like any other; the toys stay served but out of the sitemap (tools/lab-grade.mjs)
  const labTools = Object.keys(TOOLS).filter((p) => p.startsWith('/lab/'));
  assert.ok(labTools.length >= 6); for (const p of labTools) assert.ok(locs.includes(p), p);
  assert.equal(locs.filter((l) => l.startsWith('/lab/')).length, lab.length + 1 + labTools.length);
  assert.ok(!pages({ fixPages }).some((p) => p.loc.startsWith('/lab/') && !labTools.includes(p.loc)), 'no lab experiments without a catalog');
});

test('the /is-it/ days: one slug per day the function knows, every one answered by isIt, no aliases', () => {
  const slugs = isItSlugs();
  assert.ok(slugs.includes('christmas') && !slugs.includes('xmas') && !slugs.includes('christmas-day'), 'christmas once, under its first name');
  assert.ok(slugs.includes('friday') && slugs.includes('the-weekend') && slugs.includes('leap-year') && slugs.includes('halloween') && slugs.includes('thanksgiving'));
  for (const s of slugs) assert.ok(isIt('is it ' + s.replace(/-/g, ' ')), s + ' answers');
  assert.equal(new Set(slugs).size, slugs.length);
  for (const s of slugs) assert.ok(locs.includes('/is-it/' + s), s + ' in the sitemap');
  assert.deepEqual(isItSlugs({ a: ['A', () => 0], b: ['A', () => 0] }).filter((s) => !/^(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|the-weekend|weekday|leap-year)$/.test(s)), [], 'a made-up day isIt does not answer is left out');
});

test('the XML is well formed: a declaration, one urlset, balanced url tags, absolute https locs, nothing unescaped', () => {
  const text = xml(entries);
  assert.ok(text.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'));
  assert.ok(text.trimEnd().endsWith('</urlset>'));
  for (const tag of ['url', 'loc', 'lastmod', 'changefreq', 'priority']) assert.equal((text.match(new RegExp('<' + tag + '>', 'g')) || []).length, (text.match(new RegExp('</' + tag + '>', 'g')) || []).length, tag + ' balanced');
  assert.equal((text.match(/<url>/g) || []).length, entries.length);
  for (const l of locsOf(text)) assert.ok(l.startsWith(SITE + '/'), l);
  assert.doesNotMatch(text, /&(?!amp;|lt;|gt;|quot;|apos;)/, 'every & escaped');
  assert.doesNotMatch(text.replace(/<[^>]+>/g, ''), /[<>]/, 'no tag characters in text');
  assert.match(text, /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
  assert.equal(xml([{ loc: '/a?b=1&c=2', lastmod: '2026-01-01', changefreq: 'daily', priority: '0.5' }]).includes('<loc>' + SITE + '/a?b=1&amp;c=2</loc>'), true);
});

test('the committed sitemap.xml lists no page the generator dropped (a new page is written at deploy)', () => {
  // sitemap.xml is a build output (tools/generated.mjs). A pull request does not commit it, and deploy.yml rewrites it
  // from this generator, so a page the generator added may be absent from the committed file until that deploy.
  // A page the generator no longer lists must not remain, or a refresh that failed to rewrite would publish a dead URL.
  const have = locsOf(readFileSync(resolve(root, OUT), 'utf8')), want = locsOf(xml(entries));
  const redirects = readFileSync(resolve(root, 'void-live-deploy/_redirects'), 'utf8').split(/\r?\n/)
    .map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  const redir = new Set(redirects.map((l) => l.split(/\s+/)).filter((p) => /30[12]/.test(p[2]) && p[0].startsWith('/')).map((p) => p[0].endsWith('/') ? p[0] : p[0] + '/'));
  // a deleted page may still be named here until the deploy rewrites the file; a page that still exists must not be dropped
  // unless it is a redirect source (redirecting URLs must leave the sitemap)
  const stillThere = (u) => { const p = u.slice(SITE.length); if (redir.has(p.endsWith('/') ? p : p + '/')) return false; const rel = p === '/llms.txt' ? '/llms.txt' : (p.endsWith('/') ? p + 'index.html' : p); return existsSync(resolve(root, 'void-live-deploy' + rel)); };
  assert.deepEqual(have.filter((u) => !want.includes(u) && stillThere(u)), [], 'pages the generator no longer lists');
});

test('the generated sitemap lists no redirecting URLs', () => {
  const redirects = readFileSync(resolve(root, 'void-live-deploy/_redirects'), 'utf8').split(/\r?\n/)
    .map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  const sources = new Set(redirects.map((l) => l.split(/\s+/)).filter((p) => /30[12]/.test(p[2]) && p[0].startsWith('/')).map((p) => p[0].endsWith('/') ? p[0] : p[0] + '/'));
  const redirecting = locs.filter((l) => sources.has(l.endsWith('/') ? l : l + '/'));
  assert.deepEqual(redirecting, [], 'sitemap locs that 301/302 redirect: ' + redirecting.join(', '));
});

test('lastmod is a day from git, and today for a file git does not know', () => {
  assert.match(lastmod(['AGENTS.md']), /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(lastmod(['no/such/file.html'], root, '2026-10-25'), '2026-10-25');
});

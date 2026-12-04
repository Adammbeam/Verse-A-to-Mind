// Card #16711: three pages were built as copies of other sites. They are gone: each old address 301s to the Verse page
// that does the nearest job (_redirects), no Function or page still answers it, and nothing on the site links to it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
const site = join(repo, 'void-live-deploy');
const OLD = ['/our-motherfucking-version/', '/track-times/', '/rotate-letters/'];
const rules = readFileSync(join(site, '_redirects'), 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => l.split(/\s+/));
const rule = (from) => rules.find((r) => r[0] === from);

test('each old address, with and without its slash and below it, redirects 301 to a Verse page that exists', () => {
  for (const old of OLD) {
    const bare = old.slice(0, -1);
    for (const from of [bare, old, old + '*']) {
      const r = rule(from);
      assert.ok(r, from + ' has a redirect');
      assert.equal(r[2], '301', from + ' is permanent');
      const to = r[1].split(/[?#]/)[0];
      assert.ok(to.startsWith('/') && to.endsWith('/'), from + ' opens a Verse page: ' + r[1]);
      assert.ok(existsSync(join(site, to, 'index.html')), from + ' opens a page that exists: ' + to);
      assert.ok(!OLD.some((o) => r[1].startsWith(o)), from + ' does not open another old address');
    }
  }
});

test('no page or Function still answers an old address (a Function would win over the redirect)', () => {
  const routes = JSON.parse(readFileSync(join(site, '_routes.json'), 'utf8')).include;
  for (const old of OLD) {
    const name = old.slice(1, -1);
    assert.ok(!existsSync(join(site, name)), old + ' has no page directory');
    assert.ok(!existsSync(join(site, 'functions', name)), old + ' has no Function');
    assert.ok(!routes.some((r) => r === '/' + name || r.startsWith('/' + name + '/')), old + ' is not routed to Functions');
  }
});

// history and generated records keep the old names: the incident log, the design-loop measurements, deps.json (rewritten on deploy)
const SKIP_DIRS = new Set(['node_modules', 'vendor', '.git', 'incidents']);
const SKIP_FILES = new Set(['void-live-deploy/_redirects', 'void-live-deploy/design-loop.json', 'void-live-deploy/skills/deps.json', 'tools/copied-site-pages.test.mjs']);
const TEXT = /\.(html|js|mjs|json|txt|xml|css|md|webmanifest)$|^_[a-z]+$/;
function* files(dir) {
  for (const e of readdirSync(dir)) {
    if (SKIP_DIRS.has(e)) continue;
    const p = join(dir, e), s = statSync(p);
    if (s.isDirectory()) yield* files(p);
    else if (TEXT.test(e) && s.size < 4e6) yield p;
  }
}

test('no remaining file links to an old address (sitemap, llms.txt, tool lists, nav, pages, tests, docs)', () => {
  const found = [];
  const pats = OLD.map((o) => [o, new RegExp(o.slice(0, -1).replace(/[-/]/g, '\\$&') + '(?![\\w-])')]);
  for (const root of [site, join(repo, 'tools'), join(repo, 'docs')]) {
    for (const f of files(root)) {
      const rel = relative(repo, f).split('\\').join('/');
      if (SKIP_FILES.has(rel)) continue;
      const text = readFileSync(f, 'utf8');
      for (const [old, re] of pats) if (re.test(text)) found.push(rel + ' -> ' + old);
    }
  }
  assert.deepEqual(found, []);
});

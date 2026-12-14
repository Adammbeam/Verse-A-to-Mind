// The cheap smoke check for every page under /games/: it exists, it has somewhere to play, something to press, and every script it names is there.
// A page that only forwards to a merged game (Maze Dash to Comet Chase, Stack Tower to Starfall Stacks) must forward to a game page that exists.
// The real clicking-and-playing lives in tools/real-pages.mjs; this one is the one-second check that runs everywhere. node --test tools/arcade-smoke.test.mjs
// Beam wrote the first version (cr/beam/arcade-smoke) for the files as they stood; this one follows the forwarding pages and the scripts each page loads.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', 'void-live-deploy');
const games = readdirSync(path.join(root, 'games'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const pageOf = (game) => path.join(root, 'games', game, 'index.html');
const forwardOf = (html) => /<meta[^>]+http-equiv=["']refresh["'][^>]+url=(\/games\/[a-z0-9-]+|\/)(?:\/|\?)/i.exec(html)?.[1] || null;
// the page plus the local scripts it loads, so a game whose code is in app.js is judged by that code
function codeOf(game) {
  const html = readFileSync(pageOf(game), 'utf8'), scripts = [...html.matchAll(/<script[^>]+src=["'](\/[^"'?#]+)/gi)].map((m) => m[1]);
  return { html, scripts, all: html + scripts.filter((s) => existsSync(path.join(root, s))).map((s) => readFileSync(path.join(root, s), 'utf8')).join('\n') };
}

test('there are games to check', () => assert.ok(games.length >= 15, 'only ' + games.length + ' game folders'));
for (const game of games) {
  test('arcade smoke: ' + game + ' loads, or forwards to a game that does', () => {
    assert.ok(existsSync(pageOf(game)), 'missing index.html for ' + game);
    const html = readFileSync(pageOf(game), 'utf8');
    assert.ok(html.length > 100, 'index.html too small for ' + game);
    const to = forwardOf(html);
    if (to) { assert.ok(existsSync(path.join(root, to, 'index.html')) || to === '/', game + ' forwards to ' + to + ', which is not there'); return; }
    const { scripts } = codeOf(game);
    for (const s of scripts) assert.ok(existsSync(path.join(root, s)), game + ' loads ' + s + ', which is not there');
    assert.ok(/<canvas/i.test(html) || /id=["'](board|game|stage|cv|c|log|grid|field|arena|wrap)["']/i.test(html), game + ' has no canvas or board');
  });
  test('arcade smoke: ' + game + ' has something to press', () => {
    if (forwardOf(readFileSync(pageOf(game), 'utf8'))) return;
    const { all } = codeOf(game);
    assert.ok(/<button|<input|<a [^>]*class=["'][^"']*btn|keydown|pointerdown|touchstart|onclick|addEventListener\(['"]click/i.test(all), game + ' has no interactive control');
  });
}

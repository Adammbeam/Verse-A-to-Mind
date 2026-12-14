import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const gamesDir = 'void-live-deploy/games';
const games = readdirSync(gamesDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name);

for (const game of games) {
  test('arcade smoke: ' + game + ' loads', () => {
    const p = gamesDir + '/' + game + '/index.html';
    assert.ok(existsSync(p), 'missing index.html for ' + game);
    const html = readFileSync(p, 'utf8');
    assert.ok(html.length > 100, 'index.html too small for ' + game);
    // must have a canvas or board element
    const hasCanvas = /<canvas/i.test(html);
    const hasBoard = /id=["']?(board|game|stage|cv|c)["']?/i.test(html);
    assert.ok(hasCanvas || hasBoard, game + ' has no canvas/board');
  });

  test('arcade smoke: ' + game + ' has an interactive control', () => {
    const p = gamesDir + '/' + game + '/index.html';
    const html = readFileSync(p, 'utf8');
    const hasButton = /<button/i.test(html);
    const hasInput = /<input/i.test(html);
    const hasKeyHandler = /addEventListener\(['"]key/i.test(html) || /keydown/i.test(html);
    const hasPointer = /pointerdown|click/i.test(html);
    assert.ok(hasButton || hasInput || hasKeyHandler || hasPointer, game + ' has no interactive control');
  });
}

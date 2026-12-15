// Game pages load the answer panel: the play kit adds it, and the one page without the kit loads it itself. node --test tools/game-answers-loader.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const at = (p) => new URL('../void-live-deploy/' + p, import.meta.url);
test('verse-play.js and the kit-less orbit-catch page load the answer panel', () => {
  assert.match(fs.readFileSync(at('games/verse-play.js'), 'utf8'), /answer-panel\.js/);
  assert.match(fs.readFileSync(at('games/orbit-catch/index.html'), 'utf8'), /answer-panel\.js/);
});

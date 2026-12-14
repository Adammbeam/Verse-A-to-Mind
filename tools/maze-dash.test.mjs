// Maze Dash is the Dash mode of Comet Chase now: the old page sends people (and their bookmarks) there. node --test tools/maze-dash.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const html = fs.readFileSync(new URL('../void-live-deploy/games/maze-dash/index.html', import.meta.url), 'utf8');
test('maze-dash forwards to Comet Chase Dash, with a link and a way back to the arcade', () => {
  for (const s of ['/games/comet-chase/?mode=dash', 'http-equiv="refresh"', "location.replace('/games/comet-chase/?mode=dash'", 'href="/arcade/"', 'width=device-width']) assert.ok(html.includes(s), s);
});

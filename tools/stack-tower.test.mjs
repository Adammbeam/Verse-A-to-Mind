// Stack Tower is the Tower mode of Starfall Stacks now: the old page sends people (and their bookmarks) there. node --test tools/stack-tower.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const html = fs.readFileSync(new URL('../void-live-deploy/games/stack-tower/index.html', import.meta.url), 'utf8');
test('stack-tower forwards to Starfall Stacks Tower, with a link and a way back to the arcade', () => {
  for (const s of ['/games/starfall-stacks/?mode=tower', 'http-equiv="refresh"', "location.replace('/games/starfall-stacks/?mode=tower'", 'href="/arcade/"', 'width=device-width']) assert.ok(html.includes(s), s);
});

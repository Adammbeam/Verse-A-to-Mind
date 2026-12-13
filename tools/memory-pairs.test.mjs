// Memory Pairs: page carries the arcade basics. node --test tools/memory-pairs.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const html = fs.readFileSync(new URL('../void-live-deploy/games/memory-pairs/index.html', import.meta.url), 'utf8');
test('memory-pairs has how-to, start, back link, loading state, sound off by default', () => {
  for (const s of ['How to play', 'id="start"', 'href="/arcade/"', '← Arcade', 'id="loading"', 'Sound off', 'width=device-width']) assert.ok(html.includes(s), s);
});

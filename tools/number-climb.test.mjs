// Number Climb: page carries the arcade basics. node --test tools/number-climb.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const html = fs.readFileSync(new URL('../void-live-deploy/games/number-climb/index.html', import.meta.url), 'utf8');
test('number-climb has how-to, start, back link, loading state, sound off by default', () => {
  for (const s of ['How to play', 'id="start"', 'href="/arcade/"', '← Arcade', 'id="loading"', 'Sound off', 'width=device-width']) assert.ok(html.includes(s), s);
});

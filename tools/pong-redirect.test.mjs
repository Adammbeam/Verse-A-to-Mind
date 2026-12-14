// Verse Pong is the Duel mode of Verse Breaker now: the old page sends people (and bookmarks) there, and the duel rules hold. node --test tools/pong-redirect.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
test('pong forwards to Verse Breaker Duel, with a link and a way back to the arcade', () => {
  const html = read('void-live-deploy/games/pong/index.html');
  for (const s of ['/games/void-breaker/?mode=duel', 'http-equiv="refresh"', "location.replace('/games/void-breaker/?mode=duel'", 'href="/arcade/"', 'width=device-width']) assert.ok(html.includes(s), s);
});
test('the Duel mode keeps the old Pong best rally and the arcade lists one paddle game', async () => {
  const app = read('void-live-deploy/games/void-breaker/app.js'), html = read('void-live-deploy/games/void-breaker/index.html'), { GAMES } = await import('../void-live-deploy/lib/arcade-list.js');
  assert.ok(app.includes("'a2m.pong.best.v1'") && app.includes('function duelStep') && app.includes('DUEL_TO = 7'));
  assert.ok(html.includes('id="duel"'));
  assert.ok(!GAMES.some((g) => g.id === 'pong') && GAMES.some((g) => g.id === 'void-breaker' && /Duel/.test(g.line)));
});

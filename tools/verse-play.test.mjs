// The Arcade play kit (void-live-deploy/games/verse-play.js): seeds, the daily key, HUD reading and the one state shape. node --test tools/verse-play.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import vm from 'node:vm';
const src = fs.readFileSync(new URL('../void-live-deploy/games/verse-play.js', import.meta.url), 'utf8');
const box = { window: {} }; box.window.window = box.window; vm.runInNewContext(src, box);
const K = box.window.verseGameCore;

test('off a game page it only hands over its pure parts and leaves Math.random alone', () => {
  assert.ok(K && typeof K.rng === 'function'); assert.equal(box.window.verseGame, undefined);
});
test('the same seed gives the same run, a different seed a different one, always in [0, 1)', () => {
  const a = K.rng(42), b = K.rng(42), c = K.rng(43), A = [], B = [], C = [];
  for (let i = 0; i < 200; i++) { A.push(a()); B.push(b()); C.push(c()); }
  assert.deepEqual(A, B); assert.notDeepEqual(A, C); assert.ok(A.every((x) => x >= 0 && x < 1));
  const mean = A.reduce((x, y) => x + y, 0) / A.length; assert.ok(mean > 0.4 && mean < 0.6, 'mean ' + mean);
});
test('the daily key is the UTC day, so everyone shares one challenge, and each game gets its own seed', () => {
  assert.equal(K.dayKey(new Date('2026-12-14T23:30:00-05:00')), '2026-12-15');
  assert.equal(K.dayKey(new Date('2026-12-14T12:00:00Z')), '2026-12-14');
  assert.equal(K.seedOf('verse-daily:snake:2026-12-14'), K.seedOf('verse-daily:snake:2026-12-14'));
  assert.notEqual(K.seedOf('verse-daily:snake:2026-12-14'), K.seedOf('verse-daily:pong:2026-12-14'));
  assert.notEqual(K.seedOf('verse-daily:snake:2026-12-14'), K.seedOf('verse-daily:snake:2026-12-15'));
});
test('HUD text reads into numbers: scores, lives as HP, maxima and two-word labels', () => {
  assert.deepEqual({ ...K.hudOf('Score 12\nBest 40\nLength 3') }, { score: 12, best: 40, length: 3 });
  assert.deepEqual({ ...K.hudOf('HP 20/20  Depth 1') }, { hp: 20, hpMax: 20, depth: 1 });
  assert.deepEqual({ ...K.hudOf('You 2 · Verse 5 · Best rally 7') }, { you: 2, verse: 5, bestRally: 7 });
  assert.deepEqual({ ...K.hudOf('') }, {});
});
test('every game state has the same top keys; the game\'s own extras sit under detail; the HUD fills gaps', () => {
  const base = { game: 'snake', title: 'Verse Snake', seed: 7, daily: '2026-12-14', mode: 'daily', t: 5 };
  const s = K.shapeOf(base, { score: 3, positions: { head: [1, 2] }, length: 4 }, { best: 9, lives: 2 });
  for (const k of ['game', 'title', 'kit', 'seed', 'daily', 'mode', 't', 'score', 'best', 'lives', 'level', 'turn', 'over', 'paused', 'phase', 'positions', 'hud', 'detail']) assert.ok(k in s, k);
  assert.equal(s.score, 3); assert.equal(s.best, 9); assert.equal(s.lives, 2); assert.equal(s.level, null); assert.deepEqual({ ...s.detail }, { length: 4 });
  const h = K.shapeOf(base, null, { hp: 5, depth: 3 }); assert.equal(h.lives, 5); assert.equal(h.level, 3); assert.equal(h.score, null);
});
test('every Arcade game page loads the kit in its head, before the game runs', () => {
  const dir = new URL('../void-live-deploy/games/', import.meta.url);
  const games = ['baseball', 'bowling', 'comet-chase', 'dim-void', 'jrpg', 'kaypro', 'orbit-arena', 'patience', 'bulbglow', 'ridge-duel', 'quick-hands', 'merge-void', 'null-sweep', 'roguelike', 'rom-workbench', 'snake', 'starcode', 'starfall-stacks', 'voidquest', 'void-breaker', 'sky-guard', 'verse', 'skyway', 'void-breaker/courts', 'adventure'];
  for (const g of games) { const html = fs.readFileSync(new URL(g + '/index.html', dir), 'utf8'); const i = html.search(/<script src="\/games\/verse-play\.js"( data-exact)?><\/script>/); assert.ok(i > 0 && i < html.indexOf('</head>'), g); }
});
test('real-time games that replay exactly opt in with data-exact, and the kit keeps the browser clock for itself', () => {
  const dir = new URL('../void-live-deploy/games/', import.meta.url);
  for (const g of ['snake', 'comet-chase', 'void-breaker', 'voidquest', 'starfall-stacks', 'sky-guard', 'verse', 'skyway', 'void-breaker/courts']) assert.match(fs.readFileSync(new URL(g + '/index.html', dir), 'utf8'), /verse-play\.js" data-exact>/, g);
  assert.doesNotMatch(src.replace(/var n(ST|SI|CT|RAF|CAF|Perf) = [^;]*;/, ''), /[^.\w]setTimeout\(|[^.\w]requestAnimationFrame\(/);
});

// The answer panel model, the beaten checklist rules, and the timeline page. node --test tools/game-answers-ui.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import vm from 'node:vm';
const at = (p) => new URL('../void-live-deploy/' + p, import.meta.url);
const data = JSON.parse(fs.readFileSync(at('games/answers.json'), 'utf8'));
const box = { module: { exports: {} } }; vm.runInNewContext(fs.readFileSync(at('games/answer-panel.js'), 'utf8'), box);
const core = box.module.exports;
test('the panel model gives all four parts for every game and never invents a number', () => {
  assert.equal(core.slugOf('/games/climb/'), 'climb'); assert.equal(core.slugOf('/arcade/'), null);
  for (const slug of Object.keys(data.games)) {
    const m = core.model(data, slug); assert.ok(m, slug);
    assert.ok(Array.isArray(m.answers) && Array.isArray(m.flaws) && Array.isArray(m.lengths), slug);
    assert.equal(typeof m.replay, 'boolean');
  }
  const b = core.model(data, 'bulbglow'); assert.ok(b.answers.some((a) => a.level === 'Lamplight Crosses' && a.rival.startsWith('Bertie')));
  const o = core.model(data, 'orbit-arena'); assert.ok(o.lengths.some((l) => /Spacewar/.test(l.rival) && l.original === 'not yet measured'));
  const bb = core.model(data, 'baseball'); assert.ok(bb.flaws.some((f) => f.next && /Little League/.test(f.rival)), 'a next original shows its sourced limitation');
  assert.equal(core.model(data, 'nope'), null);
});
test('the beaten checklist: a tick needs a checker and a date, three dated stranger tests, and a game change after a tick means recheck', () => {
  const ITEMS = ['length', 'looks', 'controls', 'multiplayer', 'fullscreen', 'flaw', 'sound'];
  const all = Object.fromEntries(ITEMS.map((i) => [i, 'yes'])), dates = Object.fromEntries(ITEMS.map((i) => [i, '2026-12-14']));
  const tests = { grokBotPhone: '2026-12-14', atom: '2026-12-14', newVisitor: '2026-12-14' };
  const g = { checks: all, checkDates: dates, checkedBy: 'checker', strangerTest: tests, lastChanged: '2026-12-14' };
  assert.equal(core.beatenOf(g).state, 'beaten');
  assert.equal(core.beatenOf({ ...g, checkedBy: null }).state, 'not-yet', 'a builder tick does not count');
  assert.equal(core.beatenOf({ ...g, checkDates: {} }).done, 0, 'an undated tick does not count');
  assert.equal(core.beatenOf({ ...g, strangerTest: { ...tests, newVisitor: null } }).state, 'awaiting');
  assert.equal(core.beatenOf({ ...g, strangerTest: { ...tests, newVisitor: null } }).testsDone, 2);
  const changed = core.beatenOf({ ...g, lastChanged: '2026-12-15' });
  assert.equal(changed.state, 'recheck'); assert.equal(changed.recheck, 10); assert.match(core.tickText(changed.items[0], changed.lastChanged), /recheck \(ticked 2026-12-14, game changed 2026-12-15\)/);
  assert.equal(core.beatenOf({ ...g, lastChanged: null }).state, 'recheck', 'no change date, no trust');
  const na = core.beatenOf({ ...g, checks: { ...all, multiplayer: 'n/a' } }); assert.equal(na.total, 6); assert.equal(na.state, 'beaten');
});
test('the timeline page reads the data file and the arcade page links to it', () => {
  const tl = fs.readFileSync(at('games/timeline/index.html'), 'utf8'); assert.match(tl, /answers\.json/); assert.match(tl, /<h1>Game timeline<\/h1>/); assert.match(tl, /answer-panel\.js/); assert.match(tl, /1941 electro-mechanical/); assert.doesNotMatch(tl, /starting in 1947/);
  assert.match(tl, /status !== 'live'/, 'Up next is derived from statuses');
  assert.match(fs.readFileSync(at('arcade/index.html'), 'utf8'), /href="\/games\/timeline\/"/);
});

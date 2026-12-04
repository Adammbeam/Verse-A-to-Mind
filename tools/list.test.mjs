// The list's words (skills/list.js, moved out of void.html in cleanup step 6, the last built-in): making one with seeds,
// adding, ticking, taking an item off, clearing and removing, and the plain asks the skill takes before the page.
// Run: node --test tools/list.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanText, normalizeItems, seedsOf, wantsCreate, addOf, checkOf, removeOf, wantsRemove, wantsClear, plainList } from '../void-live-deploy/skills/list.js';

test('list: making one, and the items it starts with', () => {
  for (const a of ['list', 'todo list', 'make a list', 'list: eggs, milk', 'a shopping list with eggs, milk and bread', 'grocery list', 'list groceries', 'start a new todo list', 'make me a todo list', 'make me a to-do list', 'create me a list']) assert.ok(wantsCreate(a.toLowerCase(), a), a);
  for (const a of ['clear the list', 'remove the list', 'check off milk', 'add item eggs']) assert.ok(!wantsCreate(a, a), a);
  assert.deepEqual(seedsOf('list: eggs, milk ,'), ['eggs', 'milk']);
  assert.deepEqual(seedsOf('a shopping list with eggs, milk and bread'), ['eggs', 'milk', 'bread']);
  assert.deepEqual(seedsOf('make a list'), []);
});

test('list: adding (and what a bare "add" leaves to the stage), ticking and taking off', () => {
  assert.equal(addOf('add peanut butter to the list'), 'peanut butter');
  assert.equal(addOf('put eggs on my shopping list.'), 'eggs');
  assert.equal(addOf('add item rice'), 'rice');
  assert.equal(addOf('make a list and add tea'), 'tea');
  assert.equal(addOf('add milk'), 'milk');
  for (const a of ['add a clock', 'add stars', 'add the timer', 'add 5 and 6']) assert.equal(addOf(a), '', a);
  assert.equal(addOf('add glitter', (w) => w === 'glitter'), '', 'words that name a stage thing are not an item');
  // a length of time is the timer's (#2326: "add one minute" made a list card holding "one minute"); a named list still takes it
  for (const a of ['add one minute', 'add thirty seconds', 'add two hours']) assert.equal(addOf(a), '', a);
  assert.equal(addOf('add one minute to the list'), 'one minute');
  assert.equal(checkOf('check off milk'), 'milk');
  assert.equal(checkOf('cross off eggs on the shopping list'), 'eggs');
  assert.equal(checkOf('mark bread as bought'), 'bread');
  assert.equal(removeOf('remove bread from the list'), 'bread');
  assert.equal(removeOf('remove the list'), '');
  assert.ok(wantsRemove('remove the list') && wantsRemove('delete list') && !wantsRemove('remove bread from the list'));
  assert.ok(wantsClear('clear the list') && wantsClear('empty list') && !wantsClear('clear the stage'));
});

test('list: stored items come back clean, and the skill takes only a list by itself before the page', () => {
  const items = normalizeItems(['  eggs, ', { id: 'i1', text: 'milk!', done: 1 }, { text: '' }, null]);
  assert.deepEqual(items.map((i) => [i.text, i.done]), [['eggs', false], ['milk', true]]);
  assert.equal(items[1].id, 'i1'); assert.match(items[0].id, /^item_/);
  assert.equal(cleanText(': rice.'), 'rice');
  for (const a of ['list', 'make a list', 'todo list', 'create a new list', 'open list please']) assert.ok(plainList(a), a);
  for (const a of ['list my routines', 'list: eggs', 'a shopping list with eggs', 'what is a linked list', 'add milk to the list']) assert.ok(!plainList(a), a);
});

// a list's own items may say check, remove, clear, done or complete: only the words before "list with" / "list:" decide that
// the ask is not a new list (a dated plan's "check it" step, or a garden plan's "Remove weeds", left the plan with no checklist)
test('items that say check, remove, clear or complete still make the list; the ask itself saying so still does not', () => {
  for (const a of ['make a list with work out the steps (tue 13), do the main part (thu 15), check it (sat 17), learn guitar (tue 20)',
    'make a list with Remove weeds, Clear a bed, Water daily', 'list: check the oil, empty the trash, complete the form'])
    assert.ok(wantsCreate(a.toLowerCase(), a), a);
  assert.deepEqual(seedsOf('make a list with Remove weeds, Clear a bed, Water daily'), ['Remove weeds', 'Clear a bed', 'Water daily']);
  for (const a of ['clear the list', 'remove the list', 'check off milk', 'add item eggs', 'mark milk as done', 'empty the list', 'delete the list']) assert.ok(!wantsCreate(a, a), a);
});

// "remove the list" with no list went on down the slow path (void.html handle: the skills, then an article fallback); while it ran,
// "make a list" put up a new list, and the late ask removed it and its goal (the list card and list goal browser checks, red on main).
// The early list block knows there is no list ("no list" from the skill, or none found without it) and says so at once (#2382).
test('"clear the list" or "remove the list" with no list says so at once and stops, so a later ask keeps its list', async () => {
  const fs = await import('node:fs'), page = fs.readFileSync(new URL('../void.html', import.meta.url), 'utf8');
  const start = page.indexOf('    async function handle(raw) {'), body = page.slice(start);
  const early = body.indexOf('if (listClear || listRemove) {'), stop = body.indexOf("if (none) { say('there is no list on the stage'); loopLog({ domain: 'void.surface', ask: typed, score: 'pass', note: 'no-list' }); return; }");
  const firstAwait = body.indexOf('await ');
  assert.ok(start > 0 && early > 0 && stop > early, 'the early list block answers "no list" itself');
  assert.ok(stop < firstAwait, 'and before any await, so no newer ask can run first');
  assert.ok(body.slice(early, stop).includes("none = d === 'no list'") && body.slice(early, stop).includes('} else none = true;'), 'both ways of finding no list stop there');
  for (const a of ['clear the list', 'empty list', 'remove the list', 'delete list', 'get rid of the list', 'hide the list.']) assert.ok(wantsRemove(a) || wantsClear(a), a);
});

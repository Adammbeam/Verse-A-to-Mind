// Ask gives usable results right away: birthday card saying Happy Birthday, instant grocery list without questions,
// and an immediately playable canvas game instead of code.
// Run: node --test tools/ask-usable-results.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { birthdayAsk, cardMessage } from '../void-live-deploy/lib/birthday-card.js';
import poster from '../void-live-deploy/skills/poster.js';
import list, { GROCERY_DEFAULTS, groceryAsk } from '../void-live-deploy/skills/list.js';
import instantGame, { instantGameOf } from '../void-live-deploy/skills/instant-game.js';
import games from '../void-live-deploy/skills/games.js';

const stage = () => {
  const things = {}, said = [];
  let sel = null;
  return {
    things,
    said,
    api: {
      stage: { clientWidth: 800, clientHeight: 600 },
      things: () => things,
      select: (id) => { sel = id; },
      selected: () => sel,
      save() {},
      render() {},
      say: (m) => said.push(m),
      targetKind: () => '',
    },
  };
};

test('birthday card: matches card asks on poster, always produces a Happy Birthday card without questions', async () => {
  for (const a of ['make a birthday card', 'make me a birthday card', 'birthday card for Sarah', 'make a happy birthday card for Mom turning 50']) {
    assert.ok(poster.match(a.toLowerCase(), a), a);
  }
  for (const m of ['when is my birthday', 'birthday countdown', 'how do you say happy birthday in spanish', 'plan a birthday party', 'what is a birthday card']) {
    assert.equal(birthdayAsk(m), null, m);
  }
  const parsed = birthdayAsk('make a happy birthday card for Mom turning 50');
  assert.equal(parsed.to, 'Mom');
  assert.equal(parsed.age, '50');
  const msg = cardMessage(parsed);
  assert.match(msg.title, /Happy 50th Birthday, Mom!/);
  let html = '';
  const r = await poster.run('birthday card for Sarah', {
    esc: (s) => String(s),
    showPage(fn) { const el = { dataset: {}, innerHTML: '' }; fn(el); html = el.innerHTML; return el; },
  });
  assert.equal(r, 'poster');
  assert.match(html, /Happy Birthday, Sarah!/);
  assert.match(html, /Download PNG/);
});

test('grocery list: matches phrasing variants and seeds an instant tickable grocery list without questions', async () => {
  for (const a of ['make me a grocery list', 'make a grocery list', 'grocery list for the week', 'give me a grocery list']) {
    assert.equal(list.match(a.toLowerCase(), a), true, a);
    assert.equal(groceryAsk(a.toLowerCase(), a), true, a);
  }
  assert.equal(groceryAsk('grocery store near me', 'grocery store near me'), false);
  assert.equal(groceryAsk('grocery list template', 'grocery list template'), false);
  const s = stage();
  const res = await list.run('make me a grocery list', { stage: s.api });
  assert.equal(res, 'list');
  const card = Object.values(s.things)[0];
  assert.equal(card.title, 'Grocery list');
  assert.deepEqual(card.items.map((i) => i.text), GROCERY_DEFAULTS);
});

test('instant game: builds an immediately playable canvas game inside games family instead of outputting code', () => {
  for (const a of instantGame.examples) assert.equal(games.part(a.toLowerCase(), a), 'instant-game', a);
  for (const m of instantGame.nearMisses) assert.equal(instantGame.match(m.toLowerCase(), m), false, m);
  assert.equal(instantGameOf('make me a simple game'), true);
  let html = '';
  const r = games.run('make me a game', {
    showPage(fn) { const el = { dataset: {}, innerHTML: '' }; fn(el); html = el.innerHTML; return el; },
  });
  assert.equal(r, 'instant-game');
  assert.match(html, /Star Catcher/);
  assert.match(html, /<canvas class="ig-cv"/);
});

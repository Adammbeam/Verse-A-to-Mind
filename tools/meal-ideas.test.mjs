// Meal asks that used to leave the stage blank: "what should i eat for dinner" was a whisper that faded,
// and "dinner ideas" was looked up as a short topic. The card lists real dishes and links /recipes/.
// A skill that matches and returns 'none' without a card does not keep the ask.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mealAsk, mealOf, ideasFor, mealCard, skillKept } from '../void-live-deploy/lib/meal-ideas.js';
import { dishOf } from '../void-live-deploy/skills/recipe.js';
import { eatOf } from '../void-live-deploy/skills/eat.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const BLANK = [
  'what should i eat for dinner',
  'what should i eat for dinner?',
  'what should i have for dinner',
  'what should i eat for lunch',
  'what should i eat',
  'What should I eat for dinner',
  'dinner ideas',
];

test('the asks that left a blank stage are meal ideas, and a misspelled one is not', () => {
  for (const a of BLANK) {
    const hit = mealAsk(a);
    assert.ok(hit, a);
    assert.ok(['dinner', 'lunch', 'breakfast', 'any'].includes(hit.meal), a);
  }
  assert.equal(mealAsk('what should i eat for dinner').meal, 'dinner');
  assert.equal(mealAsk('what should i eat for lunch').meal, 'lunch');
  assert.equal(mealAsk('what should i eat').meal, 'any');
  assert.equal(mealAsk('dinner ideas').meal, 'dinner');
  assert.equal(mealAsk('what shuold i make for diner tonight'), null);
  assert.equal(mealOf('ideas for breakfast'), 'breakfast');
});

test('a meal card names a few dishes, a recipe ask, and the recipes page', () => {
  for (const a of BLANK) {
    const hit = mealAsk(a);
    const html = mealCard(esc, hit);
    const ideas = ideasFor(hit.meal);
    assert.ok(ideas.length >= 3, a);
    assert.match(html, /<h2>(?:Dinner ideas|Lunch ideas|Breakfast ideas|Something to eat)<\/h2>/, a);
    assert.match(html, /href="\/recipes\/"/, a);
    for (const idea of ideas) {
      assert.match(html, new RegExp('data-ask="' + idea.ask + '"'), a + ' ' + idea.ask);
      assert.ok(dishOf(idea.ask), idea.ask + ' is a recipe ask');
      assert.equal(eatOf(a), null, a + ' is not a restaurant order');
    }
    assert.ok(!html.includes('<script'), a);
  }
  const nasty = mealCard(esc, { meal: 'dinner' });
  assert.ok(!nasty.includes('<script'));
  assert.match(mealCard((s) => esc(s) + '', { meal: 'nope' }), /Something to eat/);
});

test('calorie, diet, wear, and restaurant asks stay with their own skills', () => {
  for (const a of [
    'how many calories should i eat a day',
    'what should i eat to lose weight',
    'what should i wear',
    'what should i do now',
    'what should i get at lovebird',
    'recipe for pancakes',
    'what do I want for dinner',
    'order food from lovebird in lakeland',
    "i'm hungry",
    'what should i make with chicken',
  ]) assert.equal(mealAsk(a), null, a);
});

test('a skill that draws no card does not keep the ask; one that drew a card, or answered, does', () => {
  assert.equal(skillKept('none', false), false);
  assert.equal(skillKept('none', true), true);
  assert.equal(skillKept('recipe', false), true);
  assert.equal(skillKept('eat', true), true);
});

test('the home page shows the card and does not whisper the meal away', () => {
  const page = readFileSync(new URL('../void.html', import.meta.url), 'utf8');
  assert.equal(page, readFileSync(new URL('../void-live-deploy/void.html', import.meta.url), 'utf8'));
  assert.equal(page, readFileSync(new URL('../void-live-deploy/index.html', import.meta.url), 'utf8'));
  assert.match(page, /import\('\/lib\/meal-ideas\.js'\)/);
  assert.match(page, /M\.mealCard\(esc, hit\)/);
  assert.match(page, /src === 'none' && !showed/);
  assert.equal(skillKept('none', false), false);
  const talk = page.slice(page.indexOf('function smallTalk'), page.indexOf('function srAnnounce'));
  assert.ok(!/what\\s\+should\\s\+i\\s\+\(\?:eat/.test(talk), 'smallTalk no longer claims a meal ask');
  assert.ok(!talk.includes('DINNERS'), 'the fading dinner whisper is gone');
});

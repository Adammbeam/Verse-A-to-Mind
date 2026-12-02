// Regression test for cartoon skill 2D toon dog phrasing and card caption (mwth6opq).
// Run: node --test tools/cartoon-dog.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import cartoon, { cartoonOf, cartoonTake } from '../void-live-deploy/skills/cartoon.js';

test('cartoonOf resolves 2d toon dog variants and ignores near-misses', () => {
  for (const ask of [
    'make a 2d toon dog pls',
    'make a 2d toon dog pls pls',
    'yo make a 2d toon dog pls',
    'hey draw a 2d toon dog please',
    '2d toon dog',
    'a 2d toon dog',
    'toon dog',
  ]) {
    assert.deepEqual(cartoonOf(ask), { subject: 'dog' }, ask);
    assert.ok(cartoon.match(ask.toLowerCase(), ask), ask);
  }
  for (const miss of ['what is a cartoon', 'cartoon network', 'toon network', '2d toon', 'toon', 'draw a red square', 'who are you']) {
    assert.equal(cartoonOf(miss), null, miss);
  }
});

test('cartoonTake gives dog a descriptive 2D cartoon caption and keeps hard-subject takes', () => {
  const dog = cartoonTake('dog');
  assert.equal(dog.ok, true);
  assert.equal(dog.name, 'Cartoon dog');
  assert.equal(dog.emoji, '🐶');
  assert.match(dog.line, /2D cartoon dog/i);
  assert.match(dog.line, /Let it walk/);
  assert.match(cartoonTake('plague').line, /banana/);
  assert.equal(cartoonTake('').ok, false);
  assert.equal(cartoonTake('').line, '');
});

test('cartoon.run summons a populated 2D cartoon dog card and suite passes', async () => {
  const summoned = [], said = [];
  const res = await cartoon.run('make a 2d toon dog pls', {
    summon: (kind, data) => summoned.push({ kind, data }),
    say: (msg) => said.push(msg),
  });
  assert.equal(res, 'cartoon');
  assert.equal(summoned.length, 1);
  assert.equal(summoned[0].kind, 'cartoon');
  assert.equal(summoned[0].data.subject, 'dog');
  assert.equal(summoned[0].data.emoji, '🐶');
  assert.ok(summoned[0].data.line.length > 40);
  assert.match(said[0], /cartoon dog/i);
  assert.equal(cartoon.suite().ok, true);
});

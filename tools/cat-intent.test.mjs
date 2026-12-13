import test from 'node:test';
import assert from 'node:assert/strict';
import { catIntentOf } from '../void-live-deploy/lib/cat-intent.js';

const prompts = [
  'cat translator',
  'translate my cat meowing',
  'what is my cat saying',
  "what does my cat's meow mean",
  'why is my cat purring',
  'my cat is hissing, what does it mean',
  'kitten translator',
  'understand my cat',
  'cat meow translator',
  'talk to my cat'
];
for (const p of prompts) {
  test('matches: ' + p, () => {
    assert.equal(catIntentOf(p), true, p);
  });
}

const guards = [
  'what is cat in German',
  'translate hello to Spanish',
  'draw a cat',
  'buy cheapest',
  'tip calculation',
  'join avengers'
];
for (const g of guards) {
  test('does not match: ' + g, () => {
    assert.equal(catIntentOf(g), false, g);
  });
}

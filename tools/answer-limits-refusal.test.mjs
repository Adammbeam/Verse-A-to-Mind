// A refusal for a thing the page does itself is a limits line, so it is asked again, cut, and never cached or served: the live answer
// cache kept "I cannot draw images" and "I cannot start a timer" and served them to the API while the page drew the fox and ran the
// timer (found by OpenHands2's first-time visitor pass, 2026-11-26). Pure. Run: node --test tools/answer-limits-refusal.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { talksLimits, dropLimits } from '../void-live-deploy/lib/note-ask.js';

test('the draw and timer refusals the cache kept are limits lines', () => {
  for (const line of [
    'I cannot draw images, as I generate text only.',
    'I cannot draw a picture of a fox, as I am a program that generates text.',
    "I cannot start a timer. This would be a step for you to take using your device's clock or timer application.",
    "I'm unable to set a timer for you.",
    'I cannot paint a picture of the sea.',
  ]) assert.equal(talksLimits(line), true, line);
});

test('a sentence about something else that cannot happen keeps its place', () => {
  for (const fine of ['I cannot make it to the store before noon.', 'I cannot start the car in the cold.', 'You cannot draw water from an empty well.', 'The timer on the oven cannot be set from here.'])
    assert.equal(talksLimits(fine), false, fine);
});

test('the refusal is cut from a mixed answer and leaves nothing on its own', () => {
  assert.equal(dropLimits('I cannot draw images, as I generate text only.'), '');
  assert.equal(dropLimits('A red fox is a red fox. I cannot draw images, as I generate text only.'), 'A red fox is a red fox.');
});

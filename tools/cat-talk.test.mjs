import test from 'node:test';
import assert from 'node:assert/strict';
import { intentOf, humanToCat, INTENT_NAMES, stepsAreFriendly } from '../void-live-deploy/lib/cat-talk.js';

const CASES = [['hello kitty', 'greeting'], ["come here", 'call'], ["dinner time, are you hungry", 'food'], ['do you want to play with the mouse', 'play'], ['good boy, I love you', 'calm'], ['no, get off the table', 'stop'], ['bye, see you later', 'goodbye'], ['where are you?', 'ask']];

test('phrases map to the intended intent', () => { for (const [text, want] of CASES) assert.equal(intentOf(text), want, text); });

test('every intent plays only friendly feline signals, never a hiss, growl or yowl', () => {
  for (const [text] of CASES) assert.ok(stepsAreFriendly(humanToCat(text).steps), text);
  assert.ok(humanToCat('GET OFF NOW!!! STOP').steps.every((s) => s.k !== 'hiss' && s.k !== 'growl'));
});

test('the same phrase always gives the same sound; a rising voice lifts the meow, a falling one lowers it', () => {
  assert.equal(JSON.stringify(humanToCat('come here')), JSON.stringify(humanToCat('come here')));
  const mid = humanToCat('come here', 0).steps[1].a, up = humanToCat('come here', 5).steps[1].a, down = humanToCat('come here', -5).steps[1].a;
  assert.ok(up > mid && down < mid);
});

test('unknown phrases get a greeting, or a question meow when the voice rises', () => {
  assert.equal(intentOf('blah'), 'greeting'); assert.equal(intentOf('blah', 4), 'ask');
  assert.equal(INTENT_NAMES.length, 8);
});

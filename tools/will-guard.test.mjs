import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickWant, skippedNote, triesOf, targetOf } from '../void-live-deploy/lib/will-guard.js';

test('will guard: one set-aside does not stop want; two in 14d skip to next', () => {
  const rows1 = [{ target: targetOf('Answer tide questions'), state: 'set aside' }];
  assert.equal(triesOf(rows1, 'Answer tide questions'), 1);
  const wants = [
    { title: 'Answer tide questions', why: 'asked about tides' },
    { title: 'Answer moon questions', why: 'asked about the moon' },
  ];
  const one = pickWant(wants, rows1);
  assert.equal(one.want.title, 'Answer tide questions');
  assert.deepEqual(one.skipped, []);

  const rows2 = [
    { target: targetOf('Answer tide questions'), state: 'set aside' },
    { target: targetOf('Answer tide questions'), state: 'failed' },
  ];
  const two = pickWant(wants, rows2);
  assert.equal(two.want.title, 'Answer moon questions');
  assert.deepEqual(two.skipped, [{ title: 'Answer tide questions', tries: 2 }]);
  const note = skippedNote(two.skipped);
  assert.match(note, /1 want above it waits/);
  assert.match(note, /set aside or failed 2 times in 14 days/);
});

test('will guard: all wants exhausted returns null want with skipped', () => {
  const wants = [{ title: 'Answer tide questions', why: 'asked about tides' }];
  const rows = [
    { target: targetOf('Answer tide questions'), state: 'set aside' },
    { target: targetOf('Answer tide questions'), state: 'declined' },
  ];
  const r = pickWant(wants, rows);
  assert.equal(r.want, null);
  assert.equal(r.skipped.length, 1);
  assert.equal(r.skipped[0].tries, 2);
});

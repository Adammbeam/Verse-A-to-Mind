import { test } from 'node:test';
import assert from 'node:assert/strict';
import { noteUse } from '../void-live-deploy/skills/make.js';

function fakeStore(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}

test('noteUse counts one use per browser per day and sends {kind:"used",id}', () => {
  const sent = [];
  const store = fakeStore();
  const send = (b) => sent.push(b);
  const now = new Date('2026-11-28T12:00:00Z');
  assert.equal(noteUse('attention-7', { store, send, now }), true);
  assert.equal(noteUse('attention-7', { store, send, now }), false);
  assert.deepEqual(sent, [{ kind: 'used', id: 'attention-7' }]);
});

test('noteUse sends again on a different day but not twice same day', () => {
  const sent = [];
  const store = fakeStore();
  const send = (b) => sent.push(b);
  assert.equal(noteUse('attention-7', { store, send, now: new Date('2026-11-28T12:00:00Z') }), true);
  assert.equal(noteUse('attention-7', { store, send, now: new Date('2026-11-28T18:00:00Z') }), false);
  assert.equal(noteUse('attention-7', { store, send, now: new Date('2026-11-29T01:00:00Z') }), true);
  assert.deepEqual(sent, [{ kind: 'used', id: 'attention-7' }, { kind: 'used', id: 'attention-7' }]);
});

test('noteUse does not send for the owner browser', () => {
  const sent = [];
  const store = fakeStore({ 'a2m.void.owner.v1': '1' });
  assert.equal(noteUse('attention-7', { store, send: (b) => sent.push(b), now: new Date('2026-11-28T12:00:00Z') }), false);
  assert.deepEqual(sent, []);
});

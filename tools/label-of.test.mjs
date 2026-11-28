import { test } from 'node:test';
import assert from 'node:assert/strict';
import { labelOf } from '../void-live-deploy/skills/label.js';

test('labelOf parses label, free label, arrow, remove commands', () => {
  assert.deepEqual(labelOf('label the clock kitchen'), { op: 'label', ref: { kind: 'clock' }, text: 'kitchen' });
  assert.deepEqual(labelOf('label the note groceries'), { op: 'label', ref: { kind: 'sticky' }, text: 'groceries' });
  assert.deepEqual(labelOf('draw an arrow from kitchen to the timer'), { op: 'arrow', from: { name: 'kitchen' }, to: { kind: 'timer' } });
  assert.deepEqual(labelOf('add a label that says to do'), { op: 'free', text: 'to do' });
  const conn = labelOf('connect the label to the note');
  assert.equal(conn.op, 'arrow');
  assert.equal(conn.to.kind, 'sticky');
  assert.equal(labelOf('remove the arrows').op, 'unarrow');
  assert.equal(labelOf('remove the labels').op, 'unlabel');
});

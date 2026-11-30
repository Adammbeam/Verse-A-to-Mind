// Automerge is an intent, not permission: the label stays put, but the bot does not land a head until
// Verse check is green on that head and the pit crew's human hold is gone. Run: node --test tools/automerge-gate.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { automergeGate, HUMAN_HOLD, REQUIRED_AUTO_CHECKS } from './merge-gate.mjs';

const ok = (id = 1) => ({ id, name: 'Verse check', status: 'completed', conclusion: 'success' });

test('a green required check on this head lets the bot merge', () => {
  assert.deepEqual(automergeGate({ labels: [{ name: 'automerge' }], checks: [ok()] }).state, 'merge');
  assert.deepEqual(REQUIRED_AUTO_CHECKS, ['Verse check']);
});

test('a human hold stops every merge, even with a green check', () => {
  const v = automergeGate({ labels: ['automerge', HUMAN_HOLD], checks: [ok()] });
  assert.equal(v.state, 'stop');
  assert.match(v.why, /pitcrew:needs-human/);
});

test('a missing, pending or red required check keeps automerge inert', () => {
  assert.match(automergeGate({ checks: [] }).why, /has not reported/);
  assert.match(automergeGate({ checks: [{ ...ok(), status: 'in_progress', conclusion: null }] }).why, /is in_progress/);
  assert.match(automergeGate({ checks: [{ ...ok(), conclusion: 'failure' }] }).why, /is failure/);
  const old = { ...ok(1), conclusion: 'failure' }, fresh = ok(2);
  assert.equal(automergeGate({ checks: [old, fresh] }).state, 'merge', 'the newest run on the head counts');
});

test('the bot reads the gate before it labels and before it merges', () => {
  const src = readFileSync(new URL('./automerge.mjs', import.meta.url), 'utf8');
  assert.match(src, /import \{ automergeGate \} from '\.\/merge-gate\.mjs'/);
  assert.equal((src.match(/automergeGate\(\{/g) || []).length, 2, 'once for --label, once in the sweep');
  assert.match(src, /if \(auto\.state !== 'merge'\) \{ console\.log\(`#\$\{p\.number\}: automerge inert/);
});

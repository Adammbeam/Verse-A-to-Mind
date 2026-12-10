import test from 'node:test';
import assert from 'node:assert/strict';
import arch from '../void-live-deploy/skills/architecture-diagram.js';
import win from '../void-live-deploy/skills/failed-payment-winback.js';

test('architecture diagram routes its examples and not a flowchart', () => {
  assert.equal(arch.suite().ok, true);
  for (const ex of arch.examples) assert.equal(arch.match(ex.toLowerCase(), ex), true, ex);
  for (const nm of arch.nearMisses) assert.equal(arch.match(nm.toLowerCase(), nm), false, nm);
});

test('failed-payment win-back routes its examples and not a bare payment ask', () => {
  assert.equal(win.suite().ok, true);
  for (const ex of win.examples) assert.equal(win.match(ex.toLowerCase(), ex), true, ex);
  for (const nm of win.nearMisses) assert.equal(win.match(nm.toLowerCase(), nm), false, nm);
});

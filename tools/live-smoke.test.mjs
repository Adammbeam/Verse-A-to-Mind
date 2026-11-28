import test from 'node:test';
import assert from 'node:assert/strict';
import { ROUTES, LEAKED_STATE, luminance, isDark, summarize } from './live-smoke.mjs';

test('the fast smoke covers the five deploy-critical routes', () => {
  assert.deepEqual(ROUTES, ['/', '/api/health', '/team/', '/autopilot/', '/color/']);
});
test('dark-stage and leaked-state checks read computed colors and exact state text', () => {
  assert.ok(isDark('rgb(5, 6, 10)'));
  assert.equal(isDark('rgb(255, 255, 255)'), false);
  assert.equal(luminance('transparent'), null);
  assert.equal(LEAKED_STATE.test('{"mode":"full","isActive":true,"isUserDisabled":false} calming the field'), true);
  assert.equal(LEAKED_STATE.test('calming the field'), false);
});
test('the summary counts failures without hiding their details', () => {
  const rows = [{ ok: true }, { ok: false, name: 'broken' }];
  assert.deepEqual(summarize(rows), { total: 2, passed: 1, failed: 1, failures: [rows[1]] });
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { ROUTES, LEAKED_STATE, DEEP_ASKS, luminance, isDark, summarize, baseUrl, networkFailure, badDocument } from './live-smoke.mjs';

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
test('targets are http(s) roots without trailing slashes', () => {
  assert.equal(baseUrl('https://example.com/'), 'https://example.com');
  assert.equal(baseUrl('http://127.0.0.1:8787/base/'), 'http://127.0.0.1:8787/base');
  assert.throws(() => baseUrl('file:///tmp/site'), /http/);
});
test('aborted in-flight requests are normal navigation noise; other failures are hard failures', () => {
  assert.equal(networkFailure({ failure: () => ({ errorText: 'net::ERR_FAILED' }) }), true);
  assert.equal(networkFailure({ failure: () => ({ errorText: 'net::ERR_ABORTED' }) }), false);
  assert.equal(networkFailure({ failure: () => null }), false);
});
test('bad documents fail even when the request did not throw', () => {
  assert.equal(badDocument({ request: () => ({ resourceType: () => 'document' }), status: () => 404 }), true);
  assert.equal(badDocument({ request: () => ({ resourceType: () => 'script' }), status: () => 404 }), false);
});
test('deep covers composed audio, real recordings, sky and a working calculator', () => {
  for (const ask of ['make me a happy tune', 'play bohemian rhapsody', 'show me the sky', 'dismiss the sky', 'make a calculator', 'calculator 2+2']) assert.ok(DEEP_ASKS.some((row) => row.includes(ask)), ask);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../tools/test_void.mjs', import.meta.url), 'utf8');
const start = src.indexOf('base64 page: /base64/ encodes and decodes as you type, keeps emoji exact');
const end = src.indexOf('  // the tower\'s passwordsgenerator.net floor: /password/ makes passwords the gate can read as text', start);
const block = src.slice(start, end);

test('base64 page browser check waits for rendered values instead of fixed sleeps', () => {
  assert.ok(start >= 0 && end > start, 'base64 page browser check block should exist in tools/test_void.mjs');
  assert.match(block, /waitForFunction\(\(\) => document\.getElementById\('b64'\)\?\.value === 'aGVsbG8='/, 'should wait for query-param encode to render');
  assert.match(block, /waitForFunction\(\(\) => document\.getElementById\('b64'\)\?\.value === 'Y2Fmw6kg8J\+OiQ=='/, 'should wait for typed text encode to render');
  assert.match(block, /waitForFunction\(\(\) => document\.getElementById\('b64'\)\?\.getAttribute\('aria-invalid'\) === 'true'/, 'should wait for invalid base64 state');
  assert.match(block, /waitForFunction\(\(\) => document\.getElementById\('text'\)\?\.value === '😀'/, 'should wait for base64 decode to render');
  assert.match(block, /waitForFunction\(\(\) => document\.getElementById\('fileout'\)\?\.value === 'data:image\/png;base64,iVBORw=='/, 'should wait for file data URL render');
  assert.doesNotMatch(block, /waitForTimeout\(200\)/, 'fixed 200ms sleep makes the base64 page check flaky under load');
});

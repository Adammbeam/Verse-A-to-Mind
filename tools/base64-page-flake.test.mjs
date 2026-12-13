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
  assert.ok(block.includes(String.raw`getAttribute('aria-invalid') === 'true' && /["“]\*["”] at character 5/.test(document.getElementById('note')?.textContent || '')`), 'should wait for the invalid note text as well as the attribute (either quote style), not read the note right after it');
  assert.match(block, /waitForFunction\(\(\) => document\.getElementById\('text'\)\?\.value === '😀'/, 'should wait for base64 decode to render');
  assert.match(block, /waitForFunction\(\(\) => document\.getElementById\('b64'\)\?\.value === '8J\+YgA=='/, 'should wait for the standard-alphabet encode of the filled text before switching alphabet and padding');
  assert.match(block, /waitForFunction\(\(\) => document\.getElementById\('fileout'\)\?\.value === 'data:image\/png;base64,iVBORw=='/, 'should wait for file data URL render');
  assert.doesNotMatch(block, /waitForTimeout\(/, 'any fixed sleep makes the base64 page check flaky under load');
});

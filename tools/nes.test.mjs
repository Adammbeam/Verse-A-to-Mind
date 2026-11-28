import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const page = fs.readFileSync(path.join(root, 'void-live-deploy/nes/index.html'), 'utf8');

test('/nes/ loads jsnes with sample ROM, credit, and no commercial ROM', () => {
  assert.match(page, /jsnes/i);
  assert.match(page, /bfirsh\/jsnes/);
  assert.match(page, /Apache-2\.0/);
  assert.match(page, /verse-sample\.nes/);
  assert.match(page, /No commercial ROMs are included/);
  assert.match(page, /<canvas[^>]*id="screen"/);
  assert.match(page, /type="file"[^>]*accept="\.nes"/);
  assert.match(page, /buttonDown|BUTTON_A/);
});

test('sample NES ROM is a small valid iNES file made for Verse', () => {
  const rom = fs.readFileSync(path.join(root, 'void-live-deploy/nes/verse-sample.nes'));
  assert.equal(rom[0], 0x4e); // N
  assert.equal(rom[1], 0x45); // E
  assert.equal(rom[2], 0x53); // S
  assert.equal(rom[3], 0x1a);
  assert.equal(rom.length, 24592); // 16 + 16384 + 8192
  assert.ok(rom.length < 100000);
});

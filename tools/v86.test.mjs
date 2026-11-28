import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const page = fs.readFileSync(path.join(root, 'void-live-deploy/lab/v86/index.html'), 'utf8');

test('/lab/v86/ lazy-loads v86, shows credit, and boots a free image', () => {
  assert.match(page, /copy\/v86/);
  assert.match(page, /BSD-2-Clause/);
  assert.match(page, /libv86\.js/);
  assert.match(page, /verse-boot\.img/);
  assert.match(page, /No copyrighted OS/);
  assert.match(page, /Boot free demo image/);
  assert.match(page, /lazy-load|lazy loads/i);
  assert.match(page, /wasm_path/);
});

test('v86 demo boot image is a free 1.44MB floppy with boot signature', () => {
  const img = fs.readFileSync(path.join(root, 'void-live-deploy/lab/v86/verse-boot.img'));
  assert.equal(img.length, 1474560);
  assert.equal(img[510], 0x55);
  assert.equal(img[511], 0xaa);
  assert.match(img.subarray(0, 512).toString('latin1'), /Verse v86 demo/);
});

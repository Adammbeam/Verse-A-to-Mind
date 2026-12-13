import test from 'node:test';
import assert from 'node:assert/strict';
import { applyIps, createIps, validatePatch, applyBps, patchContainsRomBytes } from '../void-live-deploy/lib/rom-workbench/patch.js';
test('IPS parse/apply round trips', () => {
  const orig = new Uint8Array([1,2,3,4,5,6,7,8]);
  const mod = new Uint8Array([1,2,9,4,5,6,7,8]);
  const patch = createIps(orig, mod);
  const v = validatePatch(patch);
  assert.equal(v.format, 'ips');
  assert.equal(v.ok, true);
  const out = applyIps(orig, patch);
  assert.deepEqual(Array.from(out), Array.from(mod));
  // RLE record path
  const orig2 = new Uint8Array(10).fill(0);
  const mod2 = new Uint8Array(10).fill(7);
  const patch2 = createIps(orig2, mod2);
  const out2 = applyIps(orig2, patch2);
  assert.deepEqual(Array.from(out2), Array.from(mod2));
});

test('IPS handles truncation and grow', () => {
  const orig = new Uint8Array([1,2,3,4]);
  // manually build ips that grows
  const patch = new Uint8Array([
    0x50,0x41,0x54,0x43,0x48,
    0x00,0x00,0x00, // offset 0
    0x00,0x04,      // size 4
    10,11,12,13,   // data
    0x45,0x4f,0x46,
    0x00,0x00,0x06  // truncation size 6
  ]);
  const out = applyIps(orig, patch);
  assert.equal(out.length, 6);
  assert.deepEqual(Array.from(out.subarray(0,4)), [10,11,12,13]);
});

test('BPS detection and apply', () => {
  // build a minimal BPS patch: source size 4, target size 4, no metadata, one TargetRead action
  // action cmd: (length-1)<<2 | 1  => length 4 => (3)<<2|1 = 13
  const bytes = [];
  bytes.push(0x42,0x50,0x53,0x31); // BPS1
  // varint 4
  bytes.push(4, 4); // source size, target size (single byte varints ok for <128)
  bytes.push(0); // metadata size 0
  bytes.push(13); // cmd: target read 4
  bytes.push(9,9,9,9); // target data
  // 3 crc32 (12 bytes) - zeros acceptable for our lenient apply
  for (let i=0;i<12;i++) bytes.push(0);
  const patch = new Uint8Array(bytes);
  const v = validatePatch(patch);
  assert.equal(v.format, 'bps');
  assert.equal(v.ok, true);
  const src = new Uint8Array([1,2,3,4]);
  const out = applyBps(src, patch);
  assert.deepEqual(Array.from(out), [9,9,9,9]);
  assert.equal(patchContainsRomBytes(patch, src), false);
});

test('patch validation rejects unknown', () => {
  const v = validatePatch(new Uint8Array([1,2,3]));
  assert.equal(v.ok, false);
  assert.equal(v.format, 'unknown');
});

test('patchContainsRomBytes detects full-ROM leak', () => {
  const rom = new Uint8Array([1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17]);
  const leaky = new Uint8Array(rom.length + 5);
  leaky.set(rom, 0);
  assert.equal(patchContainsRomBytes(leaky, rom), true);
  const clean = new Uint8Array([0xaa, 0xbb, 0xcc]);
  assert.equal(patchContainsRomBytes(clean, rom), false);
});

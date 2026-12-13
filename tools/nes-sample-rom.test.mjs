import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const rom = readFileSync(resolve(root, 'void-live-deploy/nes/verse-sample.nes'));

test('the sample ROM on disk is what tools/nes-sample-rom.mjs builds', () => {
  assert.equal(spawnSync('node', ['tools/nes-sample-rom.mjs', '--check'], { cwd: root }).status, 0);
  assert.equal(rom.subarray(0, 4).toString('latin1'), 'NES\x1a');
});

test('jsnes runs the sample ROM for 90 frames, in colour, and the picture moves', () => {
  const ctx = { self: {}, console };
  ctx.self = ctx;
  vm.runInNewContext(readFileSync(resolve(root, 'void-live-deploy/nes/vendor/jsnes.min.js'), 'utf8'), ctx);
  const errors = [];
  const frames = [];
  const nes = new ctx.jsnes.NES({ onFrame: (fb) => frames.push(Uint32Array.from(fb)), onAudioSample() {}, onStatusUpdate() {}, onError: (e) => errors.push(e) });
  nes.loadROM(rom.toString('binary'));
  for (let i = 0; i < 90; i++) nes.frame();
  assert.deepEqual(errors, []);
  assert.equal(frames.length, 90);
  const colours = new Set(frames[89]);
  assert.ok(colours.size >= 10, 'colours ' + colours.size);
  let moved = 0;
  for (let i = 0; i < frames[10].length; i++) if (frames[10][i] !== frames[89][i]) moved++;
  assert.ok(moved > 2000, 'pixels that changed ' + moved);
});

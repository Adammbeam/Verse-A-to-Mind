import test from 'node:test';
import assert from 'node:assert/strict';
import { validateManifest, createManifest, checkZeroRomBytes, manifestHasRomBytes } from '../void-live-deploy/lib/rom-workbench/versepack.js';
import { RamWatcher, findAddresses } from '../void-live-deploy/lib/rom-workbench/ram-watcher.js';
test('versepack manifest validation', () => {
  const m = createManifest({
    name: 'HD Pack',
    style: 'claymation',
    targetHash: 'a'.repeat(64),
    patches: [{ format: 'ips', data: btoa('PATCH') }],
    shaders: ['claymation'],
    palette: { primary: '#ff00ff' },
    previewImage: 'data:image/png;base64,AAAA'
  });
  const v = validateManifest(m);
  assert.equal(v.ok, true, JSON.stringify(v.errors));
  // bad
  const bad = { versepack: '1.0', name: '', style: 'x', targetHash: 'zzz', patches: 'nope', shaders: [] };
  const vb = validateManifest(bad);
  assert.equal(vb.ok, false);
  assert.ok(vb.errors.length >= 3);
});

test('versepack zero ROM bytes check', () => {
  const rom = new Uint8Array([10,20,30,40,50,60,70,80,90,100,110,120,130,140,150,160,170]);
  const clean = createManifest({
    name: 'P',
    style: 'neon',
    targetHash: 'b'.repeat(64),
    patches: [{ format: 'ips', data: btoa('PATCH') }],
    shaders: ['neon']
  });
  assert.equal(checkZeroRomBytes(clean, rom), true);
  // leaky: patch data contains ROM prefix
  const b64 = btoa(String.fromCharCode(...rom.slice(0, 16)));
  const leaky = createManifest({
    name: 'P2',
    style: 'neon',
    targetHash: 'b'.repeat(64),
    patches: [{ format: 'ips', data: b64 }],
    shaders: ['neon']
  });
  assert.equal(checkZeroRomBytes(leaky, rom), false);
  assert.ok(manifestHasRomBytes(leaky, rom).length > 0);
});

test('RAM watcher find/freeze/tweak/tick', () => {
  const mem = new Uint8Array([5, 3, 5, 7, 5]);
  const w = new RamWatcher(mem);
  assert.deepEqual(w.find(5), [0,2,4]);
  assert.deepEqual(w.find(3), [1]);
  w.freeze(2, 9);
  assert.equal(w.read(2), 9);
  // tick restores frozen value after external overwrite attempt
  mem[2] = 1;
  w.tick();
  assert.equal(mem[2], 9);
  assert.equal(w.write(2, 1), false); // frozen ignores writes
  assert.equal(w.tweak(1, 42), 42);
  assert.equal(w.read(1), 42);
  w.unfreeze(2);
  assert.equal(w.write(2, 1), true);
  assert.equal(findAddresses(mem, 5).length >= 1, true);
});

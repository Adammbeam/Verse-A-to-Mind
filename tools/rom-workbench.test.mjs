import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { listCores, getCore, validateRom, CoreAdapter } from '../void-live-deploy/lib/rom-workbench/core-adapter.js';
import { selectBackend, listShaders, getShader, isShaderAvailable, selectShaderBackend, WEBSR_PRESETS, fsrPasses, shaderTier, isPaidShader, isShaderRunnable } from '../void-live-deploy/lib/rom-workbench/shader-fallback.js';
import { parseIps, applyIps, createIps, validatePatch, applyBps, parseBps, patchContainsRomBytes } from '../void-live-deploy/lib/rom-workbench/patch.js';
import { validateManifest, createManifest, checkZeroRomBytes, manifestHasRomBytes } from '../void-live-deploy/lib/rom-workbench/versepack.js';
import { RamWatcher, findAddresses } from '../void-live-deploy/lib/rom-workbench/ram-watcher.js';
import { createShelfItem, validateShelfItem, MemoryShelfStore } from '../void-live-deploy/lib/rom-workbench/rom-shelf.js';

test('core adapter lists ready 2D cores and planned 3D cores', () => {
  const all = listCores();
  assert.ok(all.length >= 9);
  const ready = listCores({ readyOnly: true });
  assert.equal(ready.length, 6);
  assert.ok(ready.every((c) => c.status === 'ready'));
  const planned = listCores().filter((c) => c.status === 'planned');
  assert.ok(planned.map((c) => c.id).includes('ps1'));
  assert.ok(planned.map((c) => c.id).includes('n64'));
  assert.ok(planned.map((c) => c.id).includes('dreamcast'));
  assert.equal(getCore('gba').system, 'Game Boy Advance');
  assert.equal(getCore('nope'), null);
});

test('core adapter validates ROMs by extension and size', () => {
  assert.equal(validateRom({ name: 'mario.nes', size: 40976, coreId: 'nes' }).ok, true);
  assert.equal(validateRom({ name: 'mario.smc', size: 1024, coreId: 'nes' }).ok, false);
  assert.equal(validateRom({ name: 'x.nes', size: 0, coreId: 'nes' }).ok, false);
  assert.equal(validateRom({ name: 'x.nes', size: 100, coreId: 'ps1' }).ok, false); // planned
  // auto-detect core from extension
  assert.equal(validateRom({ name: 'a.gba', size: 100 }).core, 'gba');
});

test('core adapter load/unload and speed', async () => {
  const a = new CoreAdapter('nes');
  const r = await a.loadRom({ name: 't.nes', size: 10, bytes: new Uint8Array(10) });
  assert.equal(r.core, 'nes');
  assert.equal(a.loaded, true);
  assert.equal(a.setSpeed(2), 2);
  assert.throws(() => a.setSpeed(0), /invalid speed/);
  a.unload();
  assert.equal(a.loaded, false);
});

test('real-world shader has free base and paid premium tier', () => {
  assert.equal(shaderTier('real-world'), 'free');
  assert.equal(shaderTier('real-world-premium'), 'paid');
  assert.equal(isPaidShader('real-world'), false);
  assert.equal(isPaidShader('real-world-premium'), true);
  assert.equal(isShaderRunnable('real-world-premium', 'webgpu', { premiumUnlocked: false }), false);
  assert.equal(isShaderRunnable('real-world-premium', 'webgpu', { premiumUnlocked: true }), true);
  assert.equal(isShaderRunnable('real-world', 'webgpu', {}), true);
});

test('shader backend selection prefers webgpu then webgl2 then none', () => {
  assert.equal(selectBackend({ webgpuAvailable: true, webgl2Available: true }), 'webgpu');
  assert.equal(selectBackend({ webgpuAvailable: false, webgl2Available: true }), 'webgl2');
  assert.equal(selectBackend({ webgpuAvailable: false, webgl2Available: false }), 'none');
  const shaders = listShaders({ backend: 'webgl2' });
  assert.ok(shaders.find((s) => s.id === 'claymation'));
  assert.ok(!shaders.find((s) => s.id === 'pbr'));
  assert.equal(getShader('fsr').name.includes('FSR'), true);
  assert.equal(isShaderAvailable('pbr', 'webgpu'), true);
  assert.equal(isShaderAvailable('pbr', 'webgl2'), false);
  assert.equal(selectShaderBackend('pbr', 'webgl2'), null);
  assert.equal(selectShaderBackend('crt', 'webgl2'), 'webgl2');
  assert.deepEqual(WEBSR_PRESETS, ['real-life', '3d', 'animation']);
  assert.deepEqual(fsrPasses(), ['EASU', 'RCAS']);
});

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

test('ROM shelf create/validate and memory store round trips', async () => {
  const bytes = new Uint8Array([1, 2, 3, 4]);
  const item = createShelfItem({ name: 'demo.nes', coreId: 'nes', size: 4, bytes, shader: 'neon', websr: 'off' });
  assert.equal(validateShelfItem(item).ok, true);
  const bad = { ...item, bytes: [1, 2] };
  assert.equal(validateShelfItem(bad).ok, false);
  const store = new MemoryShelfStore();
  await store.put(item);
  const list = await store.list();
  assert.equal(list.length, 1);
  assert.equal(list[0].name, 'demo.nes');
  const got = await store.get(item.id);
  assert.deepEqual(Array.from(got.bytes), [1, 2, 3, 4]);
  await store.rename(item.id, 'renamed.nes');
  assert.equal((await store.get(item.id)).name, 'renamed.nes');
  await store.updatePreset(item.id, { shader: 'crt', websr: '3d' });
  const updated = await store.get(item.id);
  assert.equal(updated.shader, 'crt');
  assert.equal(updated.websr, '3d');
  await store.delete(item.id);
  assert.equal((await store.list()).length, 0);
});

// helper for sync test style
function awaitish(fn) { return fn(); }

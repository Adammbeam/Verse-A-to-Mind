import test from 'node:test';
import assert from 'node:assert/strict';
import { listCores, getCore, validateRom, CoreAdapter } from '../void-live-deploy/lib/rom-workbench/core-adapter.js';
import { selectBackend, listShaders, getShader, isShaderAvailable, selectShaderBackend, WEBSR_PRESETS, fsrPasses, shaderTier, isPaidShader, isShaderRunnable } from '../void-live-deploy/lib/rom-workbench/shader-fallback.js';
import { cutFor, isGated, hasMultiVerse, OWNER_KEY } from '../void-live-deploy/lib/rom-workbench/access.js';
test('only the NES core runs today; the rest are planned', () => {
  const all = listCores();
  assert.ok(all.length >= 9);
  const ready = listCores({ readyOnly: true });
  assert.deepEqual(ready.map((c) => c.id), ['nes']);
  assert.ok(ready.every((c) => c.status === 'ready'));
  const planned = listCores().filter((c) => c.status === 'planned');
  assert.ok(planned.map((c) => c.id).includes('snes'));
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
  assert.equal(validateRom({ name: 'a.nes', size: 100 }).core, 'nes');
  assert.equal(validateRom({ name: 'a.gba', size: 100 }).reason, 'core not yet available: gba');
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

test('states and speed go through the attached core', async () => {
  const a = new CoreAdapter('nes');
  await a.loadRom({ name: 't.nes', size: 10, bytes: new Uint8Array(10) });
  assert.throws(() => a.saveState(), /no core attached/);
  const rt = { saved: null, speed: 1, saveState() { return { n: 7 }; }, loadState(x) { this.saved = x; } };
  a.attach(rt);
  const st = a.saveState();
  assert.deepEqual(st, { core: 'nes', state: { n: 7 } });
  a.loadState(st);
  assert.deepEqual(rt.saved, { n: 7 });
  a.setSpeed(3);
  assert.equal(rt.speed, 3);
});

test('MultiVerse shaders show the right half to everyone else, the whole screen to members and the owner', async () => {
  assert.deepEqual(['real-life', 'claymation', 'crt', 'original'].map(isGated), [true, true, false, false]);
  assert.equal(cutFor({ shader: 'real-life', member: false, compare: false }), 0.5);
  assert.equal(cutFor({ shader: 'real-life', member: true, compare: false }), 0);
  assert.equal(cutFor({ shader: 'crt', member: false, compare: false }), 0);
  assert.equal(cutFor({ shader: 'crt', member: false, compare: true }), 0.5);
  const store = (o) => ({ getItem: (k) => (k in o ? o[k] : null) });
  assert.equal(await hasMultiVerse(store({ [OWNER_KEY]: '1' }), () => { throw new Error('no network for the owner'); }), true);
  assert.equal(await hasMultiVerse(store({}), () => { throw new Error('no network for a stranger'); }), false);
  const me = JSON.stringify({ token: 'x' });
  const reply = (j) => async () => ({ ok: true, json: async () => j });
  assert.equal(await hasMultiVerse(store({ 'a2m.void.me.v1': me }), reply({ signedIn: true, tier: 'paid' })), true);
  assert.equal(await hasMultiVerse(store({ 'a2m.void.me.v1': me }), reply({ signedIn: true, tier: 'free' })), false);
  assert.equal(await hasMultiVerse(store({ 'a2m.void.me.v1': me }), async () => { throw new Error('offline'); }), false);
});

import { validateRom, CoreAdapter } from '../../lib/rom-workbench/core-adapter.js';
import { PROGRAMS, ORDER } from '../../lib/rom-workbench/shaders.js';
import { hasMultiVerse, isGated, cutFor } from '../../lib/rom-workbench/access.js';
import { validatePatch, applyIps, applyBps } from '../../lib/rom-workbench/patch.js';
import { createManifest, validateManifest, checkZeroRomBytes } from '../../lib/rom-workbench/versepack.js';
import { RamWatcher } from '../../lib/rom-workbench/ram-watcher.js';
import { ShelfStore, createShelfItem } from '../../lib/rom-workbench/rom-shelf.js';
import { Renderer } from '../../lib/rom-workbench/render.js';
import { loadJsnes, NesCore } from '../../lib/rom-workbench/nes-core.js';
import { Governor, isPhone } from '../../lib/rom-workbench/governor.js';

const $ = (id) => document.getElementById(id);
const say = (t) => { $('msg').textContent = t; };
const renderer = new Renderer($('c'));
const shelf = new ShelfStore();
const state = { running: true, compare: false, member: false, adapter: null, core: null, ram: null, rom: null, name: '', saved: null, hits: [] };

renderer.init();
// a phone starts Real-Life at 3x; the governor lowers the size, then hands over to Real-Life Lite, if frames run slow
const governor = new Governor({ start: isPhone() ? 3 : 4 });
renderer.setScale(governor.scale);
let lastTs = 0;
for (const id of ORDER) {
  const o = document.createElement('option');
  o.value = id; o.textContent = PROGRAMS[id].name;
  $('shader').appendChild(o);
}
const params = new URLSearchParams(location.search);
if (PROGRAMS[params.get('shader')]) $('shader').value = params.get('shader');

function sync() {
  const id = $('shader').value;
  renderer.setShader(id);
  renderer.setCut(cutFor({ shader: id, member: state.member, compare: state.compare }));
  $('upgrade').hidden = !(isGated(id) && !state.member);
}
$('shader').addEventListener('change', sync);
hasMultiVerse().then((m) => { state.member = m; sync(); });

async function boot() {
  try {
    const jsnes = await loadJsnes();
    state.core = new NesCore(jsnes, { onFrame: (px) => renderer.setFrame(px), onError: (e) => say(String(e)) });
    if (params.has('sample')) await loadSample();
  } catch (e) { say(e.message); }
}

async function start(name, bytes, { keep = true } = {}) {
  const v = validateRom({ name, size: bytes.length });
  if (!v.ok) { say(name + ': ' + v.reason); return; }
  if (!state.core) { say('the core is still loading'); return; }
  state.adapter = new CoreAdapter(v.core).attach(state.core);
  await state.adapter.loadRom({ name, size: bytes.length, bytes });
  try { state.core.load(bytes); } catch (e) { say(name + ': ' + e.message); return; }
  state.rom = bytes; state.name = name; state.hits = [];
  state.ram = new RamWatcher(state.core.pullRam());
  state.running = true; $('pause').setAttribute('aria-pressed', 'false');
  if (keep) {
    try { await shelf.put(createShelfItem({ name, coreId: v.core, size: bytes.length, bytes, shader: $('shader').value, websr: 'off' })); } catch (e) { console.warn('shelf', e); }
    await drawShelf();
  }
  say(name);
}

async function loadSample() {
  const res = await fetch('/nes/verse-sample.nes');
  if (!res.ok) { say('the sample did not load'); return; }
  await start('verse-sample.nes', new Uint8Array(await res.arrayBuffer()));
}
const loadFile = (f) => f.arrayBuffer().then((b) => start(f.name, new Uint8Array(b)));
$('rom').addEventListener('change', (e) => { if (e.target.files[0]) loadFile(e.target.files[0]); });
$('sample').addEventListener('click', () => loadSample());
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0]); });

const press = (id, on) => { const b = $(id); b.setAttribute('aria-pressed', String(on)); };
$('pause').addEventListener('click', () => { state.running = !state.running; press('pause', !state.running); });
$('reset').addEventListener('click', () => { if (state.core) state.core.reset(); });
$('turbo').addEventListener('click', () => {
  if (!state.adapter) return;
  const on = state.core.speed === 1;
  state.adapter.setSpeed(on ? 3 : 1);
  press('turbo', on);
});
$('compare').addEventListener('click', () => { state.compare = !state.compare; press('compare', state.compare); sync(); });
$('save').addEventListener('click', () => { if (!state.adapter) { say('load a ROM first'); return; } state.saved = state.adapter.saveState(); say('state saved'); });
$('load').addEventListener('click', () => { if (!state.saved) { say('no saved state'); return; } state.adapter.loadState(state.saved); say('state loaded'); });
const toggle = (btn, el) => { el.hidden = !el.hidden; press(btn, !el.hidden); };
$('shelfToggle').addEventListener('click', () => toggle('shelfToggle', $('shelf')));
$('benchToggle').addEventListener('click', () => toggle('benchToggle', $('bench')));
$('corner').addEventListener('click', () => { const on = !document.body.classList.contains('corner'); document.body.classList.toggle('corner', on); press('corner', on); });
$('fullscreen').addEventListener('click', () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch((e) => say(e.message)); });

const KEYS = { ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT', KeyZ: 'A', KeyX: 'B', Enter: 'START', ShiftLeft: 'SELECT', ShiftRight: 'SELECT' };
for (const down of [true, false]) {
  window.addEventListener(down ? 'keydown' : 'keyup', (e) => {
    if (!state.core || !KEYS[e.code] || /INPUT|SELECT/.test(e.target.tagName)) return;
    e.preventDefault(); state.core.button(KEYS[e.code], down);
  });
}

// patches: IPS and BPS go onto the ROM in memory, the original stays on the shelf
$('patch').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f || !state.rom) { say('load a ROM first'); return; }
  const bytes = new Uint8Array(await f.arrayBuffer());
  const v = validatePatch(bytes);
  if (!v.ok) { say(f.name + ': ' + (v.reason || 'not a patch')); return; }
  try {
    const out = v.format === 'bps' ? applyBps(state.rom, bytes) : applyIps(state.rom, bytes);
    await start(state.name.replace(/(\.nes)?$/i, '') + ' (patched).nes', out, { keep: false });
  } catch (err) { say(f.name + ': ' + err.message); }
});

$('export').addEventListener('click', async () => {
  if (!state.rom) { say('load a ROM first'); return; }
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', state.rom)), (b) => b.toString(16).padStart(2, '0')).join('');
  const manifest = createManifest({ name: state.name + ' pack', style: $('shader').value, targetHash: hash, patches: [], shaders: [$('shader').value], palette: { backend: renderer.backend } });
  const v = validateManifest(manifest);
  if (!v.ok) { say('export invalid: ' + v.errors.join(', ')); return; }
  if (!checkZeroRomBytes(manifest, state.rom)) { say('export blocked: ROM bytes in the pack'); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' }));
  a.download = 'rom-workbench.versepack.json';
  a.click();
  URL.revokeObjectURL(a.href);
  say('exported');
});

// RAM watcher: find a value in the NES's 2 KB, set it, hold it
function drawRam() {
  const body = $('ramBody');
  body.textContent = '';
  for (const a of state.hits.slice(0, 12)) {
    const row = document.createElement('div'); row.className = 'row';
    const lab = document.createElement('span'); lab.textContent = '$' + a.toString(16).padStart(4, '0') + ' = ' + state.ram.read(a);
    lab.dataset.addr = String(a);
    const inp = document.createElement('input'); inp.type = 'number'; inp.min = '0'; inp.max = '255'; inp.value = String(state.ram.read(a));
    const set = document.createElement('button'); set.type = 'button'; set.textContent = 'Set';
    set.addEventListener('click', () => { state.ram.tweak(a, Number(inp.value)); state.core.nes.cpu.mem[a] = state.ram.read(a); drawRam(); });
    const fr = document.createElement('button'); fr.type = 'button'; fr.textContent = state.ram.isFrozen(a) ? 'Release' : 'Freeze'; fr.setAttribute('aria-pressed', String(state.ram.isFrozen(a)));
    fr.addEventListener('click', () => { if (state.ram.isFrozen(a)) state.ram.unfreeze(a); else state.ram.freeze(a, Number(inp.value)); drawRam(); });
    row.append(lab, inp, set, fr);
    body.appendChild(row);
  }
  if (state.hits.length > 12) { const m = document.createElement('div'); m.textContent = state.hits.length + ' matches, first 12'; body.appendChild(m); }
}
$('ramFind').addEventListener('click', () => {
  if (!state.ram) { say('load a ROM first'); return; }
  state.core.pullRam();
  state.hits = state.ram.find(Number($('ramValue').value));
  drawRam();
});

async function drawShelf() {
  const body = $('shelfBody');
  body.textContent = '';
  const items = await shelf.list();
  items.sort((a, b) => String(b.lastPlayed || '').localeCompare(String(a.lastPlayed || '')));
  for (const it of items) {
    const row = document.createElement('div'); row.className = 'shelfItem'; row.textContent = it.name;
    row.addEventListener('click', async () => { await start(it.name, it.bytes, { keep: false }); await shelf.touch(it.id); await drawShelf(); });
    const del = document.createElement('button'); del.type = 'button'; del.textContent = 'x'; del.setAttribute('aria-label', 'Remove ' + it.name);
    del.addEventListener('click', async (e) => { e.stopPropagation(); await shelf.delete(it.id); await drawShelf(); });
    row.appendChild(del);
    body.appendChild(row);
  }
}

function loop(ts) {
  const photo = PROGRAMS[renderer.shaderId] && PROGRAMS[renderer.shaderId].pipeline && !renderer.lite && renderer.mode === 'photo';
  const step = photo && lastTs ? governor.push(ts - lastTs) : null;
  lastTs = ts;
  if (step === 'down') renderer.setScale(governor.scale);
  if (step === 'lite') renderer.lite = true;
  const c = state.core;
  if (c && c.loaded && state.running) {
    c.pullRam();
    state.ram.tick();
    c.pushRam(state.ram.frozen.keys());
    c.frame();
    if (c.frames % 20 === 0 && state.hits.length && !$('bench').hidden) drawRam();
  }
  renderer.draw(ts / 1000);
  requestAnimationFrame(loop);
}
window.romWorkbench = { renderer, state, canvas: $('c') };
drawShelf();
boot();
requestAnimationFrame(loop);

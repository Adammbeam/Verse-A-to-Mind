import { listCores, validateRom, CoreAdapter } from '../../lib/rom-workbench/core-adapter.js';
import { selectBackend, listShaders } from '../../lib/rom-workbench/shader-fallback.js';
import { validatePatch, patchContainsRomBytes } from '../../lib/rom-workbench/patch.js';
import { createManifest, validateManifest, checkZeroRomBytes } from '../../lib/rom-workbench/versepack.js';
import { RamWatcher } from '../../lib/rom-workbench/ram-watcher.js';
import { ShelfStore, createShelfItem } from '../../lib/rom-workbench/rom-shelf.js';

const $ = (id) => document.getElementById(id);
const canvas = $('c');
const ctx = canvas.getContext('2d');

let adapter = null;
let memory = new Uint8Array(256);
let ram = new RamWatcher(memory);
const shelf = new ShelfStore();
let playCorner = false;
let backend = 'webgl2';
let running = true;
let speed = 1;
let state = null;
let frame = 0;

function resize() {
  canvas.width = canvas.clientWidth || 640;
  canvas.height = canvas.clientHeight || 360;
}
window.addEventListener('resize', resize);
resize();

// populate cores
const coreSel = $('core');
listCores({ readyOnly: true }).forEach((c) => {
  const o = document.createElement('option');
  o.value = c.id; o.textContent = c.system + ' — ' + c.name;
  coreSel.appendChild(o);
});

// populate shaders
const shaderSel = $('shader');
listShaders().forEach((s) => {
  const o = document.createElement('option');
  o.value = s.id; o.textContent = s.name;
  shaderSel.appendChild(o);
});

// backend detection
(async () => {
  let webgpu = false;
  try { if (navigator.gpu) { const a = await navigator.gpu.requestAdapter(); webgpu = !!a; } } catch (e) { webgpu = false; }
  const webgl2 = !!canvas.getContext('webgl2');
  backend = selectBackend({ webgpuAvailable: webgpu, webgl2Available: webgl2 });
  const msg = $('msg');
  msg.textContent = 'Backend: ' + backend + (backend === 'none' ? ' (no GPU)' : '');
})();

function loadRomFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    const bytes = new Uint8Array(reader.result);
    const coreId = coreSel.value;
    const v = validateRom({ name: file.name, size: bytes.length, coreId });
    if (!v.ok) { $('msg').textContent = 'ROM rejected: ' + v.reason; return; }
    adapter = new CoreAdapter(coreId);
    adapter.loadRom({ name: file.name, size: bytes.length, bytes }).then(async () => {
      const m = new Uint8Array(256);
      m.set(bytes.subarray(0, 256));
      memory = m;
      ram = new RamWatcher(memory);
      const item = createShelfItem({ name: file.name, coreId: coreSel.value, size: bytes.length, bytes, shader: shaderSel.value, websr: $('websr').value });
      try { await shelf.put(item); } catch (e) { /* ignore */ }
      await renderShelf();
      $('msg').textContent = 'Loaded ' + file.name + ' (' + bytes.length + ' bytes) into memory';
    });
  };
  reader.readAsArrayBuffer(file);
}

$('rom').addEventListener('change', (e) => {
  if (e.target.files && e.target.files[0]) loadRomFile(e.target.files[0]);
});

// drag and drop
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault();
  const f = e.dataTransfer.files && e.dataTransfer.files[0];
  if (f) loadRomFile(f);
});

$('demoNes').addEventListener('click', async () => {
  try {
    const res = await fetch('/nes/verse-sample.nes');
    if (!res.ok) throw new Error('sample not found');
    const buf = await res.arrayBuffer();
    const bytes = new Uint8Array(buf);
    const demoName = 'verse-sample.nes';
    const v = validateRom({ name: demoName, size: bytes.length, coreId: 'nes' });
    if (!v.ok) { $('msg').textContent = 'sample rejected: ' + v.reason; return; }
    adapter = new CoreAdapter('nes');
    await adapter.loadRom({ name: demoName, size: bytes.length, bytes });
    const m = new Uint8Array(256); m.set(bytes.subarray(0, 256));
    memory = m; ram = new RamWatcher(memory);
    const item = createShelfItem({ name: demoName, coreId: 'nes', size: bytes.length, bytes, shader: shaderSel.value, websr: $('websr').value });
    try { await shelf.put(item); } catch (e) {}
    await renderShelf();
    $('msg').textContent = 'NES sample loaded from /nes/';
  } catch (e) { $('msg').textContent = 'sample load failed: ' + e.message; }
});

$('demo').addEventListener('click', () => {
  // synthetic demo ROM (no copyrighted bytes)
  const bytes = new Uint8Array(256);
  for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 37 + 13) & 0xff;
  const name = 'demo-homebrew.bin';
  // use nes core with .nes? need .nes extension; rename
  const demoName = 'demo-homebrew.nes';
  const v = validateRom({ name: demoName, size: bytes.length, coreId: 'nes' });
  if (!v.ok) { $('msg').textContent = 'demo rejected: ' + v.reason; return; }
  adapter = new CoreAdapter('nes');
  adapter.loadRom({ name: demoName, size: bytes.length, bytes }).then(async () => {
    const m = new Uint8Array(256); m.set(bytes); memory = m;
    ram = new RamWatcher(memory);
    const item = createShelfItem({ name: demoName, coreId: 'nes', size: bytes.length, bytes, shader: shaderSel.value, websr: $('websr').value });
    try { await shelf.put(item); } catch (e) {}
    await renderShelf();
    $('msg').textContent = 'Demo ROM loaded (synthetic, CC0)';
  });
});

$('play').addEventListener('click', () => { running = true; });
$('pause').addEventListener('click', () => { running = false; });
$('save').addEventListener('click', () => {
  if (!adapter || !adapter.loaded) { $('msg').textContent = 'load a ROM first'; return; }
  state = adapter.saveState();
  $('msg').textContent = 'state saved';
});
$('load').addEventListener('click', () => {
  if (!adapter || !state) { $('msg').textContent = 'nothing to load'; return; }
  adapter.loadState(state);
  $('msg').textContent = 'state loaded';
});
$('rewind').addEventListener('click', () => { $('msg').textContent = 'rewind requested'; });
$('turbo').addEventListener('click', () => {
  speed = speed === 1 ? 2 : 1;
  if (adapter) { try { adapter.setSpeed(speed); } catch (e) {} }
  $('msg').textContent = 'turbo ' + (speed > 1 ? 'on' : 'off');
});
$('restyle').addEventListener('click', () => {
  // pause-and-restyle snapshot: capture current canvas
  const snap = canvas.toDataURL('image/png');
  $('msg').textContent = 'frame captured for restyle';
});

$('export').addEventListener('click', () => {
  const manifest = createManifest({
    name: 'ROM Workbench Pack',
    style: shaderSel.value,
    targetHash: '0'.repeat(64),
    patches: [],
    shaders: [shaderSel.value],
    palette: { backend },
    previewImage: ''
  });
  const v = validateManifest(manifest);
  if (!v.ok) { $('msg').textContent = 'export invalid: ' + v.errors.join(', '); return; }
  if (!checkZeroRomBytes(manifest, memory)) { $('msg').textContent = 'export blocked: ROM bytes detected'; return; }
  const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'rom-workbench.versepack.json';
  a.click();
  URL.revokeObjectURL(url);
  $('msg').textContent = 'exported .versepack';
});

async function renderShelf() {
  const body = $('shelfBody');
  body.innerHTML = '';
  const items = await shelf.list();
  items.sort((a, b) => (b.lastPlayed || '').localeCompare(a.lastPlayed || ''));
  for (const it of items) {
    const row = document.createElement('div');
    row.className = 'shelfItem';
    row.textContent = it.name + ' [' + it.coreId + ']';
    row.addEventListener('click', async () => {
      const v = validateRom({ name: it.name, size: it.size, coreId: it.coreId });
      if (!v.ok) { $('msg').textContent = 'shelf load rejected: ' + v.reason; return; }
      adapter = new CoreAdapter(it.coreId);
      await adapter.loadRom({ name: it.name, size: it.size, bytes: it.bytes });
      const m = new Uint8Array(256); m.set(it.bytes.subarray(0, 256));
      memory = m; ram = new RamWatcher(memory);
      shaderSel.value = it.shader;
      $('websr').value = it.websr;
      await shelf.touch(it.id);
      await renderShelf();
      $('msg').textContent = 'Loaded from shelf: ' + it.name;
      if (!playCorner) togglePlayCorner();
    });
    const del = document.createElement('button');
    del.textContent = 'x';
    del.addEventListener('click', async (e) => {
      e.stopPropagation();
      await shelf.delete(it.id);
      await renderShelf();
    });
    row.appendChild(del);
    body.appendChild(row);
  }
}

function togglePlayCorner() {
  playCorner = !playCorner;
  document.getElementById('stage').classList.toggle('playcorner', playCorner);
  document.getElementById('shelf').classList.toggle('playcorner', playCorner);
  $('msg').textContent = playCorner ? 'Play Corner' : 'Workbench';
}

$('playcorner').addEventListener('click', togglePlayCorner);
$('workbenchToggle').addEventListener('click', () => {
  document.getElementById('workbench').classList.toggle('open');
});
$('fullscreen').addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen().catch(() => {});
});
$('mute').addEventListener('click', () => { $('msg').textContent = 'mute toggled'; });

// RAM watcher UI refresh
function renderRam() {
  const body = $('ramBody');
  const vals = [];
  for (let i = 0; i < Math.min(memory.length, 64); i++) vals.push(memory[i].toString(16).padStart(2, '0'));
  body.textContent = vals.join(' ');
  // find example: search for first byte
  const found = ram.find(memory[0]);
  const info = document.createElement('div');
  info.textContent = 'find(' + memory[0] + '): ' + found.slice(0, 8).join(',') + (found.length > 8 ? '...' : '');
  body.appendChild(info);
}

renderShelf();

// render loop
function loop() {
  if (running) {
    frame++;
    ctx.fillStyle = '#07060f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // demo rendering: grid + moving bar colored by shader selection
    const t = frame / 60;
    ctx.strokeStyle = '#7aa7ff';
    ctx.lineWidth = 1;
    for (let x = 0; x < canvas.width; x += 16) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke(); }
    for (let y = 0; y < canvas.height; y += 16) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke(); }
    ctx.fillStyle = '#4fe3e3';
    ctx.fillRect((t * 120) % canvas.width, canvas.height / 2 - 8, 60, 16);
    ctx.fillStyle = '#e8e6f5';
    ctx.font = '12px monospace';
    ctx.fillText('shader: ' + shaderSel.value + '  backend: ' + backend + '  speed: ' + speed + 'x', 8, 14);
  }
  ram.tick();
  if (frame % 30 === 0) renderRam();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

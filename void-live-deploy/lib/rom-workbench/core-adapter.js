// verse-rom-workbench: Libretro / RetroArch WebAssembly core adapter.
// Pure logic (no DOM). The browser adapter wraps a core instance; this module
// describes the supported cores, their capabilities, and ROM validation.
// Never host or upload copyrighted commercial ROMs/BIOS: cores run in the
// user's browser from a drag-and-dropped file in memory only.

export const CORES = [
  { id: 'nes', name: 'jsnes', system: 'NES', extensions: ['.nes'], status: 'ready', dimensions: '2d', runtime: 'jsnes' },
  { id: 'snes', name: 'Snes9x', system: 'SNES', extensions: ['.sfc', '.smc'], status: 'planned', dimensions: '2d' },
  { id: 'gb', name: 'Gambatte', system: 'Game Boy', extensions: ['.gb'], status: 'planned', dimensions: '2d' },
  { id: 'gbc', name: 'Gambatte', system: 'Game Boy Color', extensions: ['.gbc'], status: 'planned', dimensions: '2d' },
  { id: 'gba', name: 'mGBA', system: 'Game Boy Advance', extensions: ['.gba'], status: 'planned', dimensions: '2d' },
  { id: 'genesis', name: 'Genesis Plus GX', system: 'Sega Genesis', extensions: ['.md', '.gen', '.bin'], status: 'planned', dimensions: '2d' },
  { id: 'ps1', name: 'pcsx_rearmed', system: 'PlayStation', extensions: ['.bin', '.cue', '.chd', '.pbp'], status: 'planned', dimensions: '3d' },
  { id: 'n64', name: 'Mupen64Plus-Next', system: 'Nintendo 64', extensions: ['.z64', '.n64', '.v64'], status: 'planned', dimensions: '3d' },
  { id: 'dreamcast', name: 'Flycast', system: 'Dreamcast', extensions: ['.cdi', '.gdi', '.chd'], status: 'planned', dimensions: '3d' }
];

const MAX_ROM_BYTES = 512 * 1024 * 1024; // 512 MiB hard cap for in-memory loads

export function listCores({ readyOnly = false, dimensions } = {}) {
  return CORES.filter((c) => {
    if (readyOnly && c.status !== 'ready') return false;
    if (dimensions && c.dimensions !== dimensions) return false;
    return true;
  }).map((c) => ({ ...c }));
}

export function getCore(id) {
  const c = CORES.find((x) => x.id === id);
  return c ? { ...c } : null;
}

export function coreForExtension(ext) {
  const lower = String(ext || '').toLowerCase();
  return CORES.find((c) => c.extensions.includes(lower)) || null;
}

export function validateRom({ name, size, coreId } = {}) {
  if (!name || typeof name !== 'string') return { ok: false, reason: 'missing name' };
  if (typeof size !== 'number' || !Number.isFinite(size) || size <= 0) return { ok: false, reason: 'invalid size' };
  if (size > MAX_ROM_BYTES) return { ok: false, reason: 'rom too large' };
  const core = coreId ? getCore(coreId) : coreForExtension(extOf(name));
  if (!core) return { ok: false, reason: 'no core for file' };
  const ext = extOf(name);
  if (!core.extensions.includes(ext)) return { ok: false, reason: 'extension not supported by core' };
  if (core.status !== 'ready') return { ok: false, reason: 'core not yet available: ' + core.id };
  return { ok: true, reason: 'ok', core: core.id };
}

function extOf(name) {
  const i = name.lastIndexOf('.');
  return i >= 0 ? name.slice(i).toLowerCase() : '';
}

export class CoreAdapter {
  constructor(coreId) {
    this.core = getCore(coreId);
    if (!this.core) throw new Error('unknown core: ' + coreId);
    this.loaded = false;
    this.romName = null;
    this.romSize = 0;
  }
  async loadRom(file) {
    // file: { name, size, bytes: Uint8Array } (browser memory only)
    const v = validateRom({ name: file.name, size: file.size, coreId: this.core.id });
    if (!v.ok) throw new Error(v.reason);
    this.romName = file.name;
    this.romSize = file.size;
    this.loaded = true;
    return { core: this.core.id, name: file.name, size: file.size };
  }
  unload() {
    this.loaded = false;
    this.romName = null;
    this.romSize = 0;
  }
  // the running core (lib/rom-workbench/nes-core.js for NES): states and speed go through it
  attach(runtime) {
    this.runtime = runtime;
    return this;
  }
  saveState() {
    if (!this.loaded) throw new Error('no rom loaded');
    if (!this.runtime) throw new Error('no core attached');
    return { core: this.core.id, state: this.runtime.saveState() };
  }
  loadState(state) {
    if (!state || state.core !== this.core.id) throw new Error('state/core mismatch');
    if (!this.runtime) throw new Error('no core attached');
    this.runtime.loadState(state.state);
    return true;
  }
  setSpeed(multiplier) {
    const m = Number(multiplier);
    if (!Number.isFinite(m) || m <= 0 || m > 8) throw new Error('invalid speed');
    this.speed = m;
    if (this.runtime) this.runtime.speed = m;
    return m;
  }
}

export const MAX_ROM_BYTES_EXPORT = MAX_ROM_BYTES;

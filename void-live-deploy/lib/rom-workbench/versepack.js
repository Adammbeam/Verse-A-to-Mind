// verse-rom-workbench: .versepack manifest schema, validation, and zero-ROM-byte checks.

const HEX64 = /^[0-9a-f]{64}$/i;
const B64 = /^[A-Za-z0-9+\/]+=*$/;

export const VERSEPACK_VERSION = '1.0';

export function validateManifest(m) {
  const errors = [];
  if (!m || typeof m !== 'object') return { ok: false, errors: ['not an object'] };
  if (m.versepack !== VERSEPACK_VERSION) errors.push('bad or missing versepack version');
  if (typeof m.name !== 'string' || m.name.length === 0) errors.push('name required');
  if (typeof m.style !== 'string' || m.style.length === 0) errors.push('style required');
  if (typeof m.targetHash !== 'string' || !HEX64.test(m.targetHash)) errors.push('targetHash must be sha256 hex');
  if (!Array.isArray(m.patches)) errors.push('patches must be array');
  else {
    m.patches.forEach((pp, idx) => {
      if (!pp || typeof pp !== 'object') { errors.push('patch ' + idx + ' invalid'); return; }
      if (pp.format !== 'ips' && pp.format !== 'bps') errors.push('patch ' + idx + ' bad format');
      if (typeof pp.data !== 'string' || !B64.test(pp.data)) errors.push('patch ' + idx + ' data must be base64');
    });
  }
  if (!Array.isArray(m.shaders)) errors.push('shaders must be array');
  else m.shaders.forEach((s, idx) => { if (typeof s !== 'string') errors.push('shader ' + idx + ' invalid'); });
  if (m.palette !== undefined && (typeof m.palette !== 'object' || m.palette === null)) errors.push('palette must be object');
  if (m.previewImage !== undefined && typeof m.previewImage !== 'string') errors.push('previewImage must be string');
  if (m.createdAt !== undefined && typeof m.createdAt !== 'string') errors.push('createdAt must be string');
  return { ok: errors.length === 0, errors };
}

export function createManifest({ name, style, targetHash, patches = [], shaders = [], palette, previewImage, createdAt } = {}) {
  const m = {
    versepack: VERSEPACK_VERSION,
    name,
    style,
    targetHash,
    patches,
    shaders
  };
  if (palette !== undefined) m.palette = palette;
  if (previewImage !== undefined) m.previewImage = previewImage;
  m.createdAt = createdAt || new Date().toISOString();
  return m;
}

export function manifestHasRomBytes(manifest, romBytes) {
  // Returns list of offending field paths containing ROM byte runs.
  const rom = romBytes instanceof Uint8Array ? romBytes : new Uint8Array(romBytes || []);
  const offenders = [];
  if (rom.length === 0) return offenders;
  const needle = rom.slice(0, Math.min(16, rom.length));
  const haystack = JSON.stringify(manifest);
  // decode base64 patch data and check
  if (Array.isArray(manifest.patches)) {
    manifest.patches.forEach((pp, idx) => {
      if (typeof pp.data === 'string') {
        try {
          const bin = atob(pp.data);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          // check contiguous run
          outer: for (let i = 0; i + needle.length <= bytes.length; i++) {
            for (let j = 0; j < needle.length; j++) if (bytes[i + j] !== needle[j]) continue outer;
            offenders.push('patches[' + idx + '].data');
            break;
          }
        } catch (e) { /* ignore */ }
      }
    });
  }
  // check serialized manifest for needle in raw text (covers previewImage etc.)
  try {
    const raw = new Uint8Array(haystack.length);
    for (let i = 0; i < haystack.length; i++) raw[i] = haystack.charCodeAt(i) & 0xff;
    outer2: for (let i = 0; i + needle.length <= raw.length; i++) {
      for (let j = 0; j < needle.length; j++) if (raw[i + j] !== needle[j]) continue outer2;
      offenders.push('manifest');
      break;
    }
  } catch (e) { /* ignore */ }
  return offenders;
}

export function checkZeroRomBytes(manifest, romBytes) {
  return manifestHasRomBytes(manifest, romBytes).length === 0;
}

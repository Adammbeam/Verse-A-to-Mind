// verse-rom-workbench: .ips / .bps patch parsing, application and validation.
// Patches contain only deltas, never full ROM bytes.

function isBytes(x) { return x instanceof Uint8Array; }
function toArray(x) { return x instanceof Uint8Array ? x : new Uint8Array(x); }

export function parseIps(patchBytes) {
  const p = toArray(patchBytes);
  if (p.length < 8) throw new Error('ips too short');
  if (!(p[0] === 0x50 && p[1] === 0x41 && p[2] === 0x54 && p[3] === 0x43 && p[4] === 0x48)) throw new Error('ips bad header');
  let i = 5;
  const records = [];
  let truncation = null;
  while (i < p.length) {
    if (p[i] === 0x45 && p[i + 1] === 0x4f && p[i + 2] === 0x46) {
      i += 3;
      if (i + 3 <= p.length) {
        truncation = (p[i] << 16) | (p[i + 1] << 8) | p[i + 2];
        i += 3;
      }
      break;
    }
    if (i + 5 > p.length) throw new Error('ips truncated record');
    const offset = (p[i] << 16) | (p[i + 1] << 8) | p[i + 2];
    i += 3;
    const size = (p[i] << 8) | p[i + 1];
    i += 2;
    if (size === 0) {
      if (i + 3 > p.length) throw new Error('ips bad rle');
      const count = (p[i] << 8) | p[i + 1];
      i += 2;
      const byte = p[i];
      i += 1;
      const data = new Uint8Array(count).fill(byte);
      records.push({ offset, data });
    } else {
      if (i + size > p.length) throw new Error('ips bad data');
      const data = p.slice(i, i + size);
      i += size;
      records.push({ offset, data });
    }
  }
  return { records, truncation };
}

export function applyIps(romBytes, patchBytes) {
  const rom = toArray(romBytes);
  const { records, truncation } = parseIps(patchBytes);
  let size = rom.length;
  for (const r of records) size = Math.max(size, r.offset + r.data.length);
  if (truncation !== null) size = truncation;
  const out = new Uint8Array(size);
  out.set(rom.subarray(0, Math.min(rom.length, size)));
  for (const r of records) {
    if (r.offset + r.data.length > size) throw new Error('ips write out of range');
    out.set(r.data, r.offset);
  }
  return out;
}

export function createIps(originalBytes, modifiedBytes) {
  const a = toArray(originalBytes);
  const b = toArray(modifiedBytes);
  const chunks = [];
  // header
  chunks.push(new Uint8Array([0x50, 0x41, 0x54, 0x43, 0x48])); // PATCH
  let i = 0;
  const n = Math.max(a.length, b.length);
  // collect changed runs
  const runs = [];
  let start = -1;
  for (let k = 0; k <= n; k++) {
    const same = k < a.length && k < b.length && a[k] === b[k];
    const inRange = k < b.length;
    if (!same && inRange) {
      if (start === -1) start = k;
    } else {
      if (start !== -1) { runs.push([start, k]); start = -1; }
    }
  }
  for (const [s, e] of runs) {
    const len = e - s;
    // offset 3 bytes
    chunks.push(new Uint8Array([(s >> 16) & 0xff, (s >> 8) & 0xff, s & 0xff]));
    if (len <= 0xffff) {
      chunks.push(new Uint8Array([(len >> 8) & 0xff, len & 0xff]));
      chunks.push(b.slice(s, e));
    } else {
      // split not needed for small tests; write as multiple records
      let off = s;
      let rem = len;
      while (rem > 0) {
        const take = Math.min(rem, 0xffff);
        chunks.push(new Uint8Array([(off >> 16) & 0xff, (off >> 8) & 0xff, off & 0xff]));
        chunks.push(new Uint8Array([(take >> 8) & 0xff, take & 0xff]));
        chunks.push(b.slice(off, off + take));
        off += take; rem -= take;
      }
      continue;
    }
  }
  // EOF
  chunks.push(new Uint8Array([0x45, 0x4f, 0x46]));
  if (b.length !== a.length) {
    chunks.push(new Uint8Array([(b.length >> 16) & 0xff, (b.length >> 8) & 0xff, b.length & 0xff]));
  }
  // concat
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

// ---- BPS ----
function readVarint(data, i) {
  let result = 0, shift = 0, b;
  const start = i;
  do {
    if (i >= data.length) throw new Error('bps varint overflow');
    b = data[i++];
    result |= (b & 0x7f) << shift;
    shift += 7;
  } while (b & 0x80);
  return { value: result, index: i };
}
function readSignedVarint(data, i) {
  const r = readVarint(data, i);
  const v = (r.value & 1) ? -(r.value >> 1) : (r.value >> 1);
  return { value: v, index: r.index };
}

export function parseBps(patchBytes) {
  const p = toArray(patchBytes);
  if (p.length < 4) throw new Error('bps too short');
  if (!(p[0] === 0x42 && p[1] === 0x50 && p[2] === 0x53 && p[3] === 0x31)) throw new Error('bps bad header');
  let i = 4;
  const src = readVarint(p, i); i = src.index;
  const tgt = readVarint(p, i); i = tgt.index;
  const meta = readVarint(p, i); i = meta.index;
  const metadata = p.slice(i, i + meta.value); i += meta.value;
  return { sourceSize: src.value, targetSize: tgt.value, metadata, patchOffset: i, raw: p };
}

export function applyBps(sourceBytes, patchBytes) {
  const src = toArray(sourceBytes);
  const { sourceSize, targetSize, patchOffset, raw } = parseBps(patchBytes);
  if (sourceSize !== src.length) throw new Error('bps source size mismatch');
  const out = new Uint8Array(targetSize);
  let srcPos = 0, outPos = 0;
  let i = patchOffset;
  // patch data runs until the last 12 bytes (3 crc32)
  const dataEnd = raw.length - 12;
  while (outPos < targetSize && i < dataEnd) {
    const cmd = readVarint(raw, i); i = cmd.index;
    const action = cmd.value & 3;
    const length = (cmd.value >> 2) + 1;
    if (action === 0) { // SourceRead
      for (let k = 0; k < length && outPos < targetSize; k++) {
        out[outPos++] = src[srcPos++];
      }
    } else if (action === 1) { // TargetRead
      for (let k = 0; k < length && outPos < targetSize && i < dataEnd; k++) {
        out[outPos++] = raw[i++];
      }
    } else if (action === 2) { // SourceCopy
      const off = readSignedVarint(raw, i); i = off.index;
      srcPos += off.value;
      for (let k = 0; k < length && outPos < targetSize; k++) {
        out[outPos++] = src[srcPos++];
      }
    } else { // TargetCopy
      const off = readSignedVarint(raw, i); i = off.index;
      let copyPos = outPos + off.value;
      for (let k = 0; k < length && outPos < targetSize; k++) {
        out[outPos++] = out[copyPos++];
      }
    }
  }
  return out;
}

export function validatePatch(patchBytes) {
  const p = toArray(patchBytes);
  if (p.length >= 5 && p[0] === 0x50 && p[1] === 0x41 && p[2] === 0x54 && p[3] === 0x43 && p[4] === 0x48) {
    try { parseIps(p); return { format: 'ips', ok: true, reason: 'ok' }; } catch (e) { return { format: 'ips', ok: false, reason: e.message }; }
  }
  if (p.length >= 4 && p[0] === 0x42 && p[1] === 0x50 && p[2] === 0x53 && p[3] === 0x31) {
    try { parseBps(p); return { format: 'bps', ok: true, reason: 'ok' }; } catch (e) { return { format: 'bps', ok: false, reason: e.message }; }
  }
  return { format: 'unknown', ok: false, reason: 'not ips or bps' };
}

export function patchContainsRomBytes(patchBytes, romBytes) {
  // A patch should never contain a full copy of the ROM. Heuristic: if the
  // patch is larger than the ROM, or contains the ROM's first 16 bytes as a
  // contiguous run, treat as leak.
  const p = toArray(patchBytes);
  const r = toArray(romBytes);
  if (r.length === 0) return false;
  if (p.length >= r.length && r.length > 16) return true;
  // search for first 16 bytes of ROM inside patch
  const needle = r.slice(0, Math.min(16, r.length));
  outer: for (let i = 0; i + needle.length <= p.length; i++) {
    for (let j = 0; j < needle.length; j++) if (p[i + j] !== needle[j]) continue outer;
    return true;
  }
  return false;
}

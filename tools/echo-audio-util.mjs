// tools/echo-audio-util.mjs: test helpers (node only). decodeFile() uses the ffmpeg on the machine to turn any audio file into a mono Float32Array at the rate given.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const CACHE = path.join(HERE, '.cache', 'echo-eval');
export function decodeFile(file, rate, seconds = 0) {
  const args = ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(rate), ...(seconds ? ['-t', String(seconds)] : []), '-f', 'f32le', '-'];
  const r = spawnSync('ffmpeg', args, { maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error('ffmpeg failed on ' + file + ': ' + String(r.stderr).slice(0, 200));
  const b = r.stdout; return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
}
export function evalSet() { return JSON.parse(fs.readFileSync(path.join(HERE, 'echo-eval-set.json'), 'utf8')); }
export function clipPath(c) { const p = path.join(CACHE, c.id + '.mp3'); if (!fs.existsSync(p)) throw new Error('missing ' + p + ': run  node tools/echo-eval-fetch.mjs  first'); return p; }

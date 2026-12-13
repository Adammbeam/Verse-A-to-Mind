// guard-source's parse check, without paying for a file twice (owner, 2026-12-12: "can you build it to be better and faster?").
// "Does this file parse" is a function of its bytes and the node that reads it, so a file whose content hash passed before does not need a new
// `node --check` process (about 30 ms each; 3,400 scripts took 100 s of a 108 s gate). Failures are never remembered. MERGE_GATE_FULL=1 ignores the memory.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';

export const sha1 = (text) => createHash('sha1').update(text).digest('hex');
const fileOf = (dir, node) => join(dir, 'parsed-ok-node' + String(node).split('.')[0] + '.json');

/** the content hashes known to parse (a Set), or an empty one. */
export function loadKnown(dir, node = process.versions.node) {
  if (!dir) return new Set();
  try { const j = JSON.parse(readFileSync(fileOf(dir, node), 'utf8')); return new Set(Array.isArray(j.ok) ? j.ok : []); } catch (_) { return new Set(); }
}
/** remember the hashes (written beside and renamed, so a half-written file is never read). Never throws. */
export function saveKnown(dir, known, node = process.versions.node) {
  if (!dir) return false;
  try {
    mkdirSync(dir, { recursive: true });
    const tmp = fileOf(dir, node) + '.' + process.pid + '.tmp';
    writeFileSync(tmp, JSON.stringify({ node: String(node), ok: [...known] }));
    renameSync(tmp, fileOf(dir, node));
    return true;
  } catch (_) { return false; }
}

/** `node --check` on module source, without blocking the event loop. -> null when it parses, else { line, msg }. */
export function parseWithNode(src) {
  return new Promise((done) => {
    const c = spawn(process.execPath, ['--check', '--input-type=module', '-'], { stdio: ['pipe', 'ignore', 'pipe'] });
    let err = ''; c.stderr.on('data', (d) => { err += d; });
    c.on('error', () => done({ line: 0, msg: 'could not start node' }));
    c.on('close', (code) => {
      if (code === 0) return done(null);
      const m = /\[stdin\]:(\d+)|:(\d+)\n/.exec(err);
      done({ line: m ? Number(m[1] || m[2]) : 0, msg: (err.split('\n').find((l) => /Error/.test(l)) || '').trim() });
    });
    c.stdin.on('error', () => {}); c.stdin.end(src);
  });
}

/**
 * Check every file. files: absolute paths; read(path) gives the text. -> { results: [{ file, error|null }] in file order, parsed, skipped }.
 * Files whose hash is known good are skipped; the rest run through parse() at most `concurrency` at a time (a number or a function read each time).
 */
export async function checkFiles(files, { read = (f) => readFileSync(f, 'utf8'), parse = parseWithNode, dir = '', full = false, concurrency = 4, node = process.versions.node } = {}) {
  const known = full ? new Set() : loadKnown(dir, node), seen = loadKnown(dir, node), results = new Array(files.length);
  let next = 0, parsed = 0, skipped = 0, running = 0;
  const limit = () => Math.max(1, Math.floor(typeof concurrency === 'function' ? concurrency() : concurrency));
  await new Promise((done) => {
    const pump = () => {
      while (running < limit() && next < files.length) {
        const i = next++, file = files[i];
        let src; try { src = read(file); } catch (e) { results[i] = { file, error: { line: 0, msg: 'unreadable: ' + e.message } }; continue; }
        const h = sha1(src);
        if (known.has(h)) { results[i] = { file, error: null }; skipped++; continue; }
        running++; parsed++;
        parse(src).then((error) => { results[i] = { file, error }; if (!error) seen.add(h); }, (e) => { results[i] = { file, error: { line: 0, msg: String(e && e.message || e) } }; }).finally(() => { running--; pump(); });
      }
      if (running === 0 && next >= files.length) done();
    };
    pump();
  });
  if (parsed) saveKnown(dir, seen, node);
  return { results, parsed, skipped };
}

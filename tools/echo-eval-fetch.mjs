// Downloads the Echo Rooms eval clips (tools/echo-eval-set.json: real Freesound recordings, CC0 or CC-BY only; each entry names its page, uploader and licence) into tools/.cache/echo-eval/
// and checks every file's SHA-256. A file that does not match is not kept and the run fails: the numbers from tools/echo-eval.mjs are only true for these exact files. The cache is never committed.
//   node tools/echo-eval-fetch.mjs
import fs from 'node:fs'; import { createHash } from 'node:crypto';
import { evalSet, CACHE } from './echo-audio-util.mjs';
const set = evalSet(); fs.mkdirSync(CACHE, { recursive: true });
let got = 0, had = 0, bad = 0;
const sha = (b) => createHash('sha256').update(b).digest('hex');
async function one(c) {
  const f = CACHE + '/' + c.id + '.mp3';
  if (fs.existsSync(f) && sha(fs.readFileSync(f)) === c.sha256) { had++; return; }
  for (let t = 0; t < 3; t++) {
    try { const r = await fetch(c.preview); // void-review: ok (a download, not a query)
      if (!r.ok) throw new Error('HTTP ' + r.status); const b = Buffer.from(await r.arrayBuffer()); if (sha(b) !== c.sha256) throw new Error('hash differs'); fs.writeFileSync(f, b); got++; return; }
    catch (e) { if (t === 2) { bad++; console.log('FAIL ' + c.id + ' ' + c.preview + ': ' + e.message); } else await new Promise((r) => setTimeout(r, 1500 * (t + 1))); }
  }
}
const q = [...set]; await Promise.all(Array.from({ length: 4 }, async () => { for (let c; (c = q.shift());) await one(c); }));
console.log('clips ' + set.length + ': downloaded ' + got + ', already there ' + had + ', failed ' + bad); process.exit(bad ? 1 : 0);

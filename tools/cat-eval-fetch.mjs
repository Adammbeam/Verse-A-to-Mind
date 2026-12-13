// cat-eval-fetch.mjs: download the real recordings listed in tools/cat-eval-set.json into tools/.cat-eval-clips/ (gitignored).
// node tools/cat-eval-fetch.mjs [--no-nc]     needs: node 20+, unzip, ffmpeg (for the eval). --no-nc skips the CC BY-NC CatMeows set.
// Expected last line: "fetched N, kept M, failed 0". Re-running skips files already there.
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const DIR = join(here, '.cat-eval-clips');
const set = JSON.parse(readFileSync(join(here, 'cat-eval-set.json'), 'utf8'));
const UA = { 'User-Agent': 'VerseCatEval/1.0 (https://a-to-mind.com; licensed-clip fetch)' };
const noNc = process.argv.includes('--no-nc');
mkdirSync(DIR, { recursive: true });

async function get(url, to) {
  if (existsSync(to) && statSync(to).size > 0) return 'kept';
  for (let a = 0; a < 5; a++) {
    const r = await fetch(url, { headers: UA }); // void-review: ok (one at a time on purpose: Wikimedia asks for polite, paced requests)
    if (r.ok) { writeFileSync(to, Buffer.from(await r.arrayBuffer())); return 'fetched'; }
    if (r.status !== 429 && r.status < 500) throw new Error(r.status + ' ' + url);
    await new Promise((ok) => setTimeout(ok, 5000 * (a + 1)));
  }
  throw new Error('gave up ' + url);
}

const n = { fetched: 0, kept: 0, failed: 0 };
for (const c of set.clips) {
  const ext = extname(new URL(c.url).pathname) || '.bin';
  try { n[await get(c.url, join(DIR, c.id + ext))]++; } catch (e) { n.failed++; console.error('FAILED', c.id, e.message); }
  await new Promise((ok) => setTimeout(ok, 1200));
}
if (!noNc) {
  const zip = join(DIR, 'catmeows.zip');
  try { n[await get(set.catmeows.url, zip)]++; execFileSync('unzip', ['-q', '-o', zip, '-d', join(DIR, 'catmeows')]); }
  catch (e) { n.failed++; console.error('FAILED catmeows', e.message); }
}
console.log('fetched ' + n.fetched + ', kept ' + n.kept + ', failed ' + n.failed);
process.exit(n.failed ? 1 : 0);

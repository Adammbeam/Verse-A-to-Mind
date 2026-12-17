// node tools/drift-bench.mjs [--site https://a-to-mind.com] [--asks asks.txt] [--out drift-out/] [--max 5] [--calibrate]
// Telemetry drift bench ("Telephone"): real ask -> Verse card 1 (screenshot) ->
// blind agent guesses the ask from the signed-out screenshot -> Verse card 2 ->
// blind agent guesses again -> Verse card 3 -> score the drift between ask 1 and
// guess 2. Meaning, skill pick, internal leak and phone readability are scored
// separately; drift is tagged by round and cause. Auto-jobs are filed only on
// repeat cause, one job per cause, stamped with Verse version, screenshots
// attached. Runs against the live site signed-out so Verse answers for real.
//   --calibrate   run calibration cards first (known asks, very clear cards) to
//                 establish the guesser's baseline before judging Verse
// Posting to /api/drift stores entries in D1 (void_drift) for the drift map
// page; posting to /api/queue files jobs (owner token required).
import fs from 'node:fs';
import path from 'node:path';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { meaningMatch, scoreDrift, driftMap, jobLines } from './drift.mjs';

// Verse version stamp: read from /api/version at runtime so it always matches
// the live site (not hardcoded). Falls back to 'unknown' when unreachable.
let VERSE_VERSION = 'unknown';
async function loadVerseVersion(site) {
  try {
    const r = await fetch(site + '/api/version', { signal: AbortSignal.timeout(5000) });
    if (r.ok) { const j = await r.json().catch(() => ({})); VERSE_VERSION = String(j.version || j.ver || 'unknown'); }
  } catch (_) { /* keep 'unknown' */ }
}

// Calibration cards: known asks with very clear, unambiguous answers. Used to
// establish the guesser's baseline before judging Verse. If the guesser misses
// calibration, the cycle is noise: fix the guesser prompt or model, don't file
// jobs against Verse.
const CALIBRATION = [
  { ask: 'what time is it', expectSkill: 'clock' },
  { ask: 'make a 5 minute timer', expectSkill: 'timer' },
  { ask: 'draw a red circle', expectSkill: 'shape' },
];

// Pilot asks: money and stranger first, covering welcome dump, game routing,
// store clarity, vague usefulness and odd-ask stability in one run.
const PILOT_ASKS = [
  'what is this site',        // welcome dump
  'play chess',               // game routing
  'buy the $1 join',          // store clarity
  'help me move',             // vague usefulness
  'a clock but sad',          // odd-ask stability
];

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// pace between card-art renders so the bench doesn't hit /api/card-art 429
const PACE_MS = 2500;

function parseArgs(argv) {
  const o = { site: 'https://a-to-mind.com', asks: '', out: resolve(root, 'drift-out'), max: 5, calibrate: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--site') o.site = argv[++i];
    else if (a === '--asks') o.asks = argv[++i];
    else if (a === '--out') o.out = resolve(root, argv[++i]);
    else if (a === '--max') o.max = Math.max(1, Math.min(20, Number(argv[++i]) || 5));
    else if (a === '--calibrate') o.calibrate = true;
  }
  return o;
}

function loadAsks(o) {
  if (o.asks && existsSync(o.asks)) {
    return readFileSync(o.asks, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, o.max);
  }
  return PILOT_ASKS.slice(0, o.max);
}

function slug(ask) { return String(ask).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40); }

async function readCard(page) {
  return page.evaluate(() => {
    const el = document.querySelector('.vpage');
    if (!el) return null;
    const h2 = el.querySelector('h2');
    return {
      title: (h2 && h2.textContent) || '',
      skill: el.dataset && el.dataset.skill || '',
      text: (el.innerText || '').slice(0, 3000),
      htmlLen: el.innerHTML.length,
    };
  });
}

/** full-page screenshot saved to disk (the record). */
async function screenshotFull(page, file) {
  const buf = await page.screenshot({ fullPage: true });
  fs.writeFileSync(file, buf);
  return buf;
}

/** cropped screenshot for vision-guess: removes the top header strip where an
 * "ASKED <prompt>" or "For: ..." line could appear, so the vision model must
 * infer the ask from the card art and body alone, not OCR the prompt. Returns
 * a data URL. */
async function screenshotCrop(page, width, height) {
  const box = await page.evaluate(() => {
    const el = document.querySelector('.vpage');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });
  // crop from below the card header strip (roughly the top third where an
  // "ASKED"/"For:" echo header would live) down to the card bottom
  const cropY = box ? Math.floor(box.y + box.h * 0.30) : Math.floor(height * 0.20);
  const buf = await page.screenshot({
    clip: { x: 0, y: cropY, width: width, height: height - cropY },
  });
  return 'data:image/png;base64,' + buf.toString('base64');
}

async function pace() { await new Promise((r) => setTimeout(r, PACE_MS)); }

/** ask the live site's vision model what ask produced this card. Falls back to
 * a text-based guess from the card's visible text when the endpoint is not
 * deployed or cannot be reached. Returns { guess, visionStub }. */
async function visionGuess(site, dataUrl, cardText) {
  try {
    const r = await fetch(site + '/api/vision-guess', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ image: dataUrl }),
      signal: AbortSignal.timeout(20000),
    });
    if (r.ok) {
      const j = await r.json().catch(() => ({}));
      if (j.guess) return { guess: String(j.guess), visionStub: false };
    }
  } catch (_) { /* endpoint not deployed yet */ }
  const m = /^([^.!?\n]{5,90})/.exec(String(cardText || '').trim());
  return { guess: (m && m[1]) || 'could not tell from the picture', visionStub: true };
}

async function runRound(browser, site, ask, width, height, shotDir, tag) {
  const page = await browser.newPage();
  await page.setViewportSize({ width, height });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(site, { waitUntil: 'domcontentloaded', timeout: 30000 });
  try { await page.waitForFunction(() => document.documentElement.dataset.skills === 'ready', { timeout: 20000 }); } catch (_) {}
  await page.fill('#input', ask);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1500);
  for (let i = 0; i < 20 && !(await page.evaluate((q) => { try { const v = JSON.parse(localStorage.getItem('a2m.void.loop.v1') || '[]'); return Array.isArray(v) && v.some((e) => e && e.ask === q); } catch (_) { return true; } }, ask)); i++) await page.waitForTimeout(500);
  const card = await readCard(page);
  const shot = path.join(shotDir, tag + '-' + slug(ask) + '.png');
  await screenshotFull(page, shot); // full page for the record
  const dataUrl = await screenshotCrop(page, width, height); // cropped for vision-guess
  await page.close();
  await pace(); // pace card-art renders to avoid /api/card-art 429
  return { card, dataUrl, shot, errs };
}

function leakMarkers(text) {
  const t = String(text || '');
  return /\b(41k|welcome dump|internal|localhost|127\.0\.0\.1|void-loop|dataset\.skills\b)/i.test(t);
}

function phoneReadable(text) {
  const t = String(text || '');
  return t.length > 20 && t.length < 4000;
}

/** classify the cause of drift for this entry. Pure. */
function causeOf(entry) {
  const causes = [];
  if (!entry.score.skillMatch && entry.score.skillAsk && entry.score.skillGuess) causes.push('wrong-skill');
  if (entry.score.textLeak) causes.push('text-leak');
  if (entry.score.phoneReadable === false) causes.push('unreadable-phone');
  if (entry.score.meaning < 5) causes.push('low-meaning');
  if (entry.visionStub2) causes.push('vision-stub');
  return causes.length ? causes.join('+') : 'clean';
}

/** group entries by cause; only causes appearing 2+ times are repeat causes. */
function repeatCauses(entries) {
  const byCause = {};
  for (const e of entries) { const c = causeOf(e); byCause[c] = byCause[c] || []; byCause[c].push(e); }
  return Object.entries(byCause).filter(([, es]) => es.length >= 2);
}

async function postDrift(site, entry) {
  try {
    await fetch(site + '/api/drift', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(entry),
    });
  } catch (_) { /* /api/drift not deployed yet; drift.json is the artifact */ }
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  await loadVerseVersion(o.site); // read /api/version at runtime
  const pilotAsks = loadAsks(o);
  const asks = o.calibrate ? [...CALIBRATION.map((c) => c.ask), ...pilotAsks] : pilotAsks;
  mkdirSync(o.out, { recursive: true });
  const shotDir = join(o.out, 'shots');
  mkdirSync(shotDir, { recursive: true });

  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const entries = [];
  try {
    for (let n = 0; n < asks.length; n++) {
      const ask = asks[n];
      const isCal = o.calibrate && n < CALIBRATION.length;
      console.log('[' + (n + 1) + '/' + asks.length + ']' + (isCal ? ' [cal]' : '') + ' ' + ask);
      // round 1: real ask -> card 1 (desktop)
      const r1 = await runRound(browser, o.site, ask, 1280, 800, shotDir, 'r1');
      const g1 = await visionGuess(o.site, r1.dataUrl, r1.card ? r1.card.text : '');
      // round 2: guess 1 -> card 2 (desktop)
      const r2 = await runRound(browser, o.site, g1.guess, 1280, 800, shotDir, 'r2');
      const g2 = await visionGuess(o.site, r2.dataUrl, r2.card ? r2.card.text : '');
      // round 3: guess 2 -> card 3 (phone width for readability check)
      const r3 = await runRound(browser, o.site, g2.guess, 390, 844, shotDir, 'r3');

      const text3 = r3.card ? r3.card.text : '';
      const score = scoreDrift(ask, g2.guess, {
        skillAsk: r1.card ? r1.card.skill : '',
        skillGuess: r3.card ? r3.card.skill : '',
        textLeak: leakMarkers(text3),
        phoneReadable: phoneReadable(text3),
      });
      const cause = causeOf({ score, visionStub2: g2.visionStub });
      const entry = {
        ask, round: 3, cause,
        guess1: g1.guess, guess2: g2.guess,
        skillAsk: r1.card ? r1.card.skill : '', skillGuess: r3.card ? r3.card.skill : '',
        meaning: score.meaning, skillMatch: score.skillMatch, textLeak: score.textLeak,
        phoneReadable: score.phoneReadable, drift: score.drift,
        shots: [r1.shot, r2.shot, r3.shot],
        visionStub1: g1.visionStub, visionStub2: g2.visionStub,
        calibration: isCal, verseVersion: VERSE_VERSION, at: new Date().toISOString(),
      };
      entries.push(entry);
      await postDrift(o.site, entry);
      console.log('   guess1: ' + g1.guess + ' | guess2: ' + g2.guess +
        ' | drift ' + score.drift + '/10 meaning ' + score.meaning + '/10 cause: ' + cause);
    }
  } finally {
    await browser.close().catch(() => {});
  }

  // Calibration check: if any calibration card drifted, the cycle is noise.
  if (o.calibrate) {
    const calDrifted = entries.filter((e) => e.calibration && e.drift > 3);
    if (calDrifted.length) {
      console.log('\nCALIBRATION FAILED: ' + calDrifted.length + ' calibration card(s) drifted >3:');
      for (const e of calDrifted) console.log('   ' + e.ask + ' -> guess: ' + e.guess2 + ' (drift ' + e.drift + ')');
      console.log('Fix the guesser prompt or model before filing jobs against Verse.');
    }
  }

  // Repeat-cause auto-jobs: one job per cause, not per ask.
  const repeats = repeatCauses(entries);
  let jobsFiled = 0;
  if (repeats.length) {
    console.log('\nRepeat causes (auto-jobs, one per cause):');
    for (const [cause, es] of repeats) {
      console.log('   ' + cause + ': ' + es.length + ' asks (' + es.map((e) => e.ask).join(', ') + ')');
      const job = {
        ask: 'drift: repeat cause "' + cause + '" (' + es.length + ' asks)',
        target: 'drift:' + cause.replace(/[^a-z0-9]+/g, '-'),
        note: 'Verse ' + VERSE_VERSION + ' drift bench: cause "' + cause + '" repeated ' + es.length + 'x. ' +
          'Asks: ' + es.map((e) => e.ask).join('; ') + '. Screenshots: ' +
          es.flatMap((e) => e.shots).join(', ') + '.',
      };
      try {
        const token = process.env.VOID_MISSES_TOKEN;
        if (token) {
          await fetch(o.site + '/api/queue', {
            method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
            body: JSON.stringify(job),
          });
          console.log('   job filed to /api/queue: ' + job.target);
          jobsFiled++;
        } else {
          console.log('   (no VOID_MISSES_TOKEN: job written locally, not filed)');
        }
      } catch (e) { console.log('   could not file job: ' + e.message); }
    }
  } else {
    console.log('\nNo repeat causes: no auto-jobs filed.');
  }

  const driftJson = { site: o.site, verseVersion: VERSE_VERSION, asks: asks.length, at: new Date().toISOString(), entries };
  writeFileSync(join(o.out, 'drift.json'), JSON.stringify(driftJson, null, 2));
  writeFileSync(join(o.out, 'drift-map.md'), '# Drift map\nask skill x guess skill, average drift (0..10)\n\n' +
    driftMap(entries.map((e) => ({ ...e, skillAsk: e.skillAsk, skillGuess: e.skillGuess }))) + '\n');
  writeFileSync(join(o.out, 'job.md'), '# Drift-test job\n' + jobLines(entries) + '\n');

  const avg = entries.length ? Math.round((entries.reduce((s, e) => s + e.score.drift, 0) / entries.length) * 10) / 10 : 0;
  console.log('\ndrift bench done: ' + entries.length + ' asks, average drift ' + avg + '/10, jobs filed: ' + jobsFiled);
  console.log('output: ' + o.out);
  process.exit(avg > 5 ? 1 : 0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(process.argv[1])) main().catch((e) => { console.error(e && e.stack || e); process.exit(1); });

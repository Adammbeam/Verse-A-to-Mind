// Read-only live QA for Verse. Fast by default; --deep adds voice, physics, media, and page interactivity.
// Usage: node tools/live-smoke.mjs [--site https://a-to-mind.com] [--deep] [--json report.json]
import { existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROUTES = ['/', '/api/health', '/team/', '/autopilot/', '/color/'];
export const LEAKED_STATE = /\{\s*"mode"\s*:\s*"full"[\s\S]*?"isUserDisabled"/i;
export const DEEP_ASKS = ['play music', 'make me a happy tune', 'play bohemian rhapsody by queen', 'show me the sky', 'dismiss the sky', 'make a calculator', 'calculator 2+2'];
const arg = (name, fallback = '') => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : fallback; };
const has = (name) => process.argv.includes(name);

export function baseUrl(raw) {
  const url = new URL(raw);
  if (!/^https?:$/.test(url.protocol)) throw new Error('site must be http(s)');
  return url.href.replace(/\/+$/, '');
}
export function networkFailure(request) {
  const failure = request.failure();
  return !!failure && failure.errorText !== 'net::ERR_ABORTED';
}
export function badDocument(response) {
  return response.request().resourceType() === 'document' && response.status() >= 400;
}

export function luminance(css) {
  const m = String(css || '').match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
  if (!m) return null;
  const c = (v) => { v = Number(v) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * c(m[1]) + 0.7152 * c(m[2]) + 0.0722 * c(m[3]);
}
export const isDark = (css) => luminance(css) !== null && luminance(css) < 0.2;
export function browserPath() {
  return [process.env.VOID_TEST_BROWSER, process.env.CHROME_PATH,
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    '/usr/bin/google-chrome', '/opt/pw-browsers/chromium'].find((p) => p && existsSync(p));
}
export function summarize(results) {
  const failed = results.filter((r) => !r.ok);
  return { total: results.length, passed: results.length - failed.length, failed: failed.length, failures: failed };
}

function recorder(page, label, errors, failed) {
  const noise = /Failed to load resource|net::ERR_|valid digest|integrity|Strict MIME type checking|JavaScript-or-Wasm|favicon|third-party cookie/i;
  page.on('pageerror', (e) => errors.push(label + ': ' + String(e.message || e)));
  page.on('console', (m) => { if (m.type() === 'error' && !noise.test(m.text())) errors.push(label + ': ' + m.text()); });
  page.on('requestfailed', (r) => { if (networkFailure(r) && r.url().startsWith(locationOrigin)) failed.push(label + ': ' + r.url()); });
  page.on('response', (r) => { if (r.url().startsWith(locationOrigin) && r.status() >= 400 && (badDocument(r) || r.request().resourceType() !== 'image')) failed.push(label + ': HTTP ' + r.status() + ' ' + r.url()); });
}

async function blockWrites(context) {
  await context.route('**/*', (route) => {
    const request = route.request(), url = new URL(request.url());
    if (url.pathname === '/api/visit' || (request.method() !== 'GET' && url.pathname !== '/api/answer')) return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
}

async function denySpeech(context) {
  await context.addInitScript(() => {
    class DeniedSpeechRecognition {
      start() { setTimeout(() => { this.onerror && this.onerror({ error: 'not-allowed' }); this.onend && this.onend(); }, 0); }
      stop() { this.onend && this.onend(); }
    }
    window.SpeechRecognition = DeniedSpeechRecognition;
    window.webkitSpeechRecognition = DeniedSpeechRecognition;
  });
}
async function addFouc(page) {
  await page.addInitScript(() => {
    window.__qaFouc = [];
    const sample = () => {
      if (document.body) {
        const bg = (el) => el ? getComputedStyle(el).backgroundColor : '';
        const body = bg(document.body), html = bg(document.documentElement);
        const nums = [body, html].map((c) => { const m = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(c || ''); return m ? (Number(m[1]) + Number(m[2]) + Number(m[3])) / 3 : null; }).filter((n) => n !== null);
        if (nums.some((n) => n > 180)) window.__qaFouc.push({ body, html });
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
}
let locationOrigin = '';
const check = (results, layer, name, ok, detail = '') => results.push({ layer, name, ok: !!ok, detail });
const ask = async (page, text) => { await page.locator('#input').fill(text); await page.locator('#go').click(); await page.waitForTimeout(900); };

async function core(context, site, results) {
  for (const route of ROUTES) {
    const page = await context.newPage(), errors = [], failed = [];
    await addFouc(page); recorder(page, 'live', errors, failed);
    const response = await page.goto(site + route, { waitUntil: 'load', timeout: 30000 });
    await page.waitForTimeout(500);
    const state = await page.evaluate(() => {
      const bg = (el) => el ? getComputedStyle(el).backgroundColor : '';
      const text = document.body ? document.body.innerText.slice(0, 4000) : '';
      const away = document.querySelector('#away-note');
      return { status: performance.getEntriesByType('navigation')[0]?.responseStatus || null, bodyBg: bg(document.body), htmlBg: bg(document.documentElement), text,
        leaked: /\{\s*"mode"\s*:\s*"full"[\s\S]*?"isUserDisabled"/i.test(text), overflow: document.documentElement.scrollWidth > innerWidth,
        awayOpacity: away ? +getComputedStyle(away).opacity : 0, fouc: window.__qaFouc || [] };
    });
    check(results, 'smoke', route + ' loads clean', response && response.status() === 200 && errors.length === 0 && failed.length === 0,
      JSON.stringify({ status: response && response.status(), errors, failed }));
    if (route === '/') check(results, 'smoke', 'homepage stays dark and uncluttered', isDark(state.bodyBg) && !state.overflow && !state.leaked && state.awayOpacity < 0.1 && state.fouc.length === 0, JSON.stringify(state));
    await page.close();
  }
}

async function inputs(page, context, results, errors) {
  await page.goto(locationOrigin + '/?qa=smoke', { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.skills === 'ready', null, { timeout: 20000 });
  errors.length = 0;
  await ask(page, 'set a timer for 5 minutes');
  await page.locator('.thing.timer').waitFor();
  let stage = await page.locator('#stage').innerText();
  check(results, 'input', 'text ask creates the requested timer', /Countdown set for 5:00/.test(stage), stage.slice(0, 300));
  await ask(page, 'pause it');
  await page.waitForFunction(() => /paused/i.test(document.querySelector('.thing.timer')?.innerText || ''), null, { timeout: 5000 });
  stage = await page.locator('#stage').innerText();
  check(results, 'input', 'follow-up changes the current card', /PAUSED/.test(stage), stage.slice(0, 300));
  const before = await page.locator('#stage .thing').count();
  await ask(page, '');
  const after = await page.locator('#stage .thing').count();
  check(results, 'input', 'empty submit is a no-op', before === after && errors.length === 0, JSON.stringify({ before, after, errors }));
  await page.evaluate(() => { const i = document.querySelector('#input'), b = document.querySelector('#go'); i.value = 'flip a coin'; i.dispatchEvent(new Event('input', { bubbles: true })); b.click(); b.click(); });
  await page.waitForTimeout(1200);
  const cards = await page.locator('.vpage.on').count();
  check(results, 'input', 'rapid double-submit creates one answer', cards === 1, JSON.stringify({ cards, errors }));
  await page.locator('#local-toggle').click();
  await page.waitForTimeout(700);
  const localOn = await page.locator('#local-toggle').getAttribute('aria-pressed');
  errors.length = 0;
  await context.setOffline(true);
  await ask(page, 'what is 2 plus 2');
  await page.waitForTimeout(2500);
  const localMessage = ((await page.locator('#whisper').innerText()) + ' ' + (await page.locator('.vpage.on').allInnerTexts()).join(' ')).trim();
  await context.setOffline(false);
  if (localOn === 'true') await page.locator('#local-toggle').click();
  check(results, 'input', 'on-device mode works or fails with a clear offline message', (localOn === 'true' || /on-device|on device/i.test(localMessage)) && /on-device|on device|not ready|couldn't|could not load|offline|download|local model/i.test(localMessage) && errors.length === 0, JSON.stringify({ localOn, localMessage: localMessage.slice(0, 400), errors }));
  await page.setViewportSize({ width: 390, height: 844 });
  await ask(page, 'make a sticky note called QA');
  const fit = await page.evaluate(() => {
    const nodes = [...document.querySelectorAll('.vpage.on, #stage .thing')];
    return { overflow: document.documentElement.scrollWidth > innerWidth, width: innerWidth, boxes: nodes.map((n) => { const r = n.getBoundingClientRect(); return { left: r.left, right: r.right, width: r.width }; }) };
  });
  check(results, 'input', 'answer cards fit a phone viewport', !fit.overflow && fit.boxes.every((b) => b.left >= -1 && b.right <= fit.width + 1), JSON.stringify(fit));
  await page.setViewportSize({ width: 1280, height: 800 });
}

async function deep(page, context, browser, results, errors) {
  const until = async (fn, timeout = 15000) => {
    try { await page.waitForFunction(fn, null, { timeout }); return true; } catch (_) { return false; }
  };
  await context.grantPermissions(['microphone'], { origin: locationOrigin });
  await page.locator('#mic').click();
  await page.waitForTimeout(500);
  await page.locator('#mic').click();
  await page.waitForTimeout(200);
  check(results, 'deep', 'voice input starts and stops without an uncaught error', errors.length === 0, JSON.stringify(errors));

  const deniedContext = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  await blockWrites(deniedContext);
  await denySpeech(deniedContext);
  const deniedPage = await deniedContext.newPage(), deniedErrors = [], deniedFailed = [];
  recorder(deniedPage, 'mic denied', deniedErrors, deniedFailed);
  let deniedMessage = '';
  try {
    await deniedPage.goto(locationOrigin + '/?qa=smoke', { waitUntil: 'load' });
    await deniedPage.waitForFunction(() => document.documentElement.dataset.skills === 'ready', null, { timeout: 20000 });
    await deniedPage.locator('#mic').click();
    await deniedPage.waitForFunction(() => /microphone is off/i.test(document.querySelector('#whisper')?.textContent || ''), null, { timeout: 5000 });
    deniedMessage = await deniedPage.locator('#whisper').innerText();
  } catch (error) { deniedMessage = error.message; }
  await deniedContext.close();
  check(results, 'deep', 'microphone denial stays clear and does not throw', /microphone is off/i.test(deniedMessage) && !deniedErrors.length && !deniedFailed.length, JSON.stringify({ deniedMessage, deniedErrors, deniedFailed }));

  for (let i = 1; i <= 5; i++) await ask(page, 'make a sticky note called QA' + i);
  const things = await page.locator('#stage .thing').count();
  const first = page.locator('#stage .thing').first();
  if (things) {
    const box = await first.boundingBox();
    if (box) { await page.mouse.move(box.x + box.width / 2, box.y + 20); await page.mouse.down(); await page.mouse.move(box.x + box.width / 2 + 120, box.y + 80, { steps: 8 }); await page.mouse.up(); }
  }
  const physics = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth > innerWidth, things: document.querySelectorAll('#stage .thing').length }));
  check(results, 'deep', 'stage handles multiple objects and dragging', things >= 5 && !physics.overflow, JSON.stringify({ things, physics, errors }));

  await ask(page, 'make me a happy tune');
  let composed = false, composedDetail = '';
  try {
    await page.locator('.mu-play').waitFor({ timeout: 15000 });
    await page.locator('.mu-play').click();
    composed = await until(() => document.querySelector('.mu-play')?.textContent === 'Stop', 30000);
  } catch (error) { composedDetail = error.message; }
  let composedStopped = false;
  if (composed) { await page.locator('.mu-play').click(); composedStopped = await until(() => document.querySelector('.mu-play')?.textContent === 'Play', 5000); }
  check(results, 'deep', 'composed music starts and stops', composed && composedStopped, composedDetail || (composed && composedStopped ? '' : 'the Play control did not change to Stop and back to Play'));

  await ask(page, 'play music');
  let preview = false, previewDetail = '';
  try {
    await page.waitForSelector('.vpage.on .mv-row a[data-ask]', { timeout: 15000 });
    await page.locator('.vpage.on .mv-row a[data-ask]').first().click();
    await page.waitForSelector('.vpage.on .md-preview', { timeout: 15000 });
    await page.locator('.vpage.on .md-preview').click();
    preview = await until(() => [...document.querySelectorAll('audio')].some((a) => !a.paused && a.readyState >= 3 && !a.error));
  } catch (error) { previewDetail = error.message; }
  const audio = await page.evaluate(() => ({ count: document.querySelectorAll('audio').length, playing: [...document.querySelectorAll('audio')].some((a) => !a.paused && a.readyState >= 3 && !a.error), text: document.querySelector('.vpage.on')?.innerText.slice(0, 400) || '' }));
  if (audio.playing) await page.locator('audio').first().evaluate((a) => a.pause());
  const paused = await page.locator('audio').first().evaluate((a) => a.paused).catch(() => false);
  check(results, 'deep', 'music preview plays and pauses cleanly', preview && audio.count > 0 && audio.playing && paused && errors.length === 0, JSON.stringify({ audio, paused, previewDetail, errors }));

  await ask(page, 'play bohemian rhapsody by queen', 2500);
  let recording = false, recordingDetail = '';
  try {
    await page.locator('.hear-audio').waitFor({ timeout: 20000 });
    await page.locator('.hear-play').click();
    recording = await until(() => { const a = document.querySelector('.hear-audio'); return !!a && !a.paused && a.currentTime > 0; });
  } catch (error) { recordingDetail = error.message; }
  let recordingPaused = false;
  if (recording) { await page.locator('.hear-audio').evaluate((a) => a.pause()); recordingPaused = await until(() => document.querySelector('.hear-audio')?.paused, 5000); }
  check(results, 'deep', 'named recording preview plays and pauses', recording && recordingPaused, recordingDetail || (recording && recordingPaused ? '' : 'the recording did not advance and pause'));

  await ask(page, 'show me the sky');
  const skyOpened = await until(() => document.documentElement.classList.contains('has-world'), 10000);
  check(results, 'deep', 'sky world opens', skyOpened, skyOpened ? '' : 'has-world did not turn on');
  await ask(page, 'dismiss the sky');
  const skyClosed = await until(() => !document.documentElement.classList.contains('has-world'), 10000);
  check(results, 'deep', 'sky world closes', skyClosed, skyClosed ? '' : 'has-world did not turn off');

  await ask(page, 'make a calculator');
  let calculator = false, calculatorDetail = '';
  try { await page.locator('.calc-card').waitFor({ timeout: 15000 }); calculator = await page.locator('.calc-card').count() === 1; } catch (error) { calculatorDetail = error.message; }
  check(results, 'deep', 'calculator appears', calculator, calculatorDetail || (calculator ? '' : 'expected one calculator'));
  await ask(page, 'calculator 2+2');
  const calculated = await until(() => /^4$/.test(document.querySelector('.calc-result')?.textContent.trim() || ''), 5000);
  check(results, 'deep', 'calculator updates its result', calculated, calculated ? '' : 'the calculator result did not become 4');

  await page.goto(locationOrigin + '/base64/', { waitUntil: 'load' });
  await page.locator('#text').fill('hello');
  const encoded = await page.locator('#b64').inputValue();
  await page.locator('#b64').fill('d29ybGQ=');
  const decoded = await page.locator('#text').inputValue();
  const isolated = await page.evaluate(() => ({ dark: getComputedStyle(document.body).backgroundColor, overflow: document.documentElement.scrollWidth > innerWidth, askBar: !!document.querySelector('#input[aria-label="Ask Verse"]') }));
  check(results, 'deep', 'generated tool page is interactive and isolated', encoded === 'aGVsbG8=' && decoded === 'world' && isDark(isolated.dark) && !isolated.overflow && !isolated.askBar, JSON.stringify({ encoded, decoded, isolated, errors }));
  check(results, 'deep', 'deep run has no page errors', !errors.length, errors.join(' | '));
}

async function rollbackPreflight(site, results) {
  const health = await fetch(site + '/api/health?smoke=' + Date.now()).then((r) => r.json()).catch(() => null);
  const build = await fetch(site + '/build.json?smoke=' + Date.now()).then((r) => r.json()).catch(() => null);
  check(results, 'rollback', 'health and build identity are readable', !!health?.ok && !!build?.id, JSON.stringify({ health, build }));
}

export async function run({ site = 'https://a-to-mind.com', deep: deepMode = false } = {}) {
  site = baseUrl(site); locationOrigin = site;
  const { chromium } = await import('playwright-core');
  const exe = browserPath();
  const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), headless: true, args: ['--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  await blockWrites(context);
  const page = await context.newPage(), errors = [], failed = [], results = [];
  await addFouc(page);
  recorder(page, 'live', errors, failed);
  try {
    await core(context, site, results);
    await inputs(page, context, results, errors);
    if (deepMode) await deep(page, context, browser, results, errors);
    await rollbackPreflight(site, results);
  } finally { await browser.close(); }
  return { at: new Date().toISOString(), site, mode: deepMode ? 'deep' : 'fast', ...summarize(results), results };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run({ site: arg('--site', 'https://a-to-mind.com'), deep: has('--deep') }).then((report) => {
    const out = arg('--json'); if (out) writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
    for (const r of report.results) console.log((r.ok ? 'PASS ' : 'FAIL ') + r.layer + ': ' + r.name + (r.detail ? ' — ' + r.detail : ''));
    console.log(JSON.stringify(summarize(report.results)));
    process.exit(report.failed ? 1 : 0);
  }).catch((error) => { console.error(error.stack || error); process.exit(1); });
}

#!/usr/bin/env node
// Local browser skill (Playwright), queued through tools/heavy.mjs so only one browser runs at a time on a machine.
// Supports navigate, observe (interactive elements), act (click/fill/wait), extract (title + text), and screenshot.
// Refuses private/metadata URLs unless allowLocalhost: true is explicitly passed for local dev testing.
// Usage: node tools/verse-browser.mjs <url> [--screenshot out.png] [--allow-localhost]
// Tests: tools/verse-browser.test.mjs.
import { fileURLToPath } from 'node:url';
import { acquire } from './heavy.mjs';
import { checkUrl } from '../void-live-deploy/lib/translate-web.js';

const DEFAULT_TIMEOUT = 15000;
const MAX_ACTIONS = 20;
const MAX_TEXT = 16000;
const LOCALHOST_RE = /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d{1,5})?(?:\/|$)/i;

export function validateBrowserUrl(raw, { allowLocalhost = false } = {}) {
  const s = String(raw || '').trim();
  if (!s) throw new Error('Give a URL to open.');
  if (allowLocalhost && LOCALHOST_RE.test(s)) return new URL(s);
  return checkUrl(s);
}

async function defaultLaunch() {
  const pw = await import('playwright');
  return pw.chromium.launch({ headless: true });
}

export async function runBrowserTask({
  url,
  actions = [],
  screenshotPath = '',
  extractSelector = 'body',
  allowLocalhost = false,
  timeoutMs = DEFAULT_TIMEOUT,
  launchFn = defaultLaunch,
  acquireFn = acquire,
} = {}) {
  let target;
  try { target = validateBrowserUrl(url, { allowLocalhost }); }
  catch (e) { return { ok: false, error: e.message }; }

  const steps = Array.isArray(actions) ? actions.slice(0, MAX_ACTIONS) : [];
  const msLimit = Math.max(1000, Math.min(60000, Number(timeoutMs) || DEFAULT_TIMEOUT));
  const release = await acquireFn('verse-browser ' + target.hostname);
  let browser = null;
  try {
    browser = await launchFn();
    const page = await browser.newPage();
    page.setDefaultTimeout(msLimit);
    await page.goto(target.href, { waitUntil: 'domcontentloaded', timeout: msLimit });

    const trace = [];
    let observed = [];
    for (const step of steps) {
      if (!step || typeof step !== 'object') continue;
      if (step.type === 'click' && step.selector) {
        await page.click(String(step.selector));
        trace.push({ type: 'click', selector: String(step.selector), ok: true });
      } else if (step.type === 'fill' && step.selector) {
        await page.fill(String(step.selector), String(step.value || ''));
        trace.push({ type: 'fill', selector: String(step.selector), ok: true });
      } else if (step.type === 'wait' && step.selector) {
        await page.waitForSelector(String(step.selector), { timeout: msLimit });
        trace.push({ type: 'wait', selector: String(step.selector), ok: true });
      } else if (step.type === 'observe') {
        observed = await page.evaluate(() => {
          const nodes = [...document.querySelectorAll('a[href], button, input, textarea, select')].slice(0, 60);
          return nodes.map((el, idx) => ({
            index: idx + 1,
            tag: el.tagName.toLowerCase(),
            id: el.id || '',
            name: el.getAttribute('name') || '',
            text: (el.innerText || el.getAttribute('aria-label') || el.getAttribute('placeholder') || '').trim().slice(0, 80),
          }));
        });
        trace.push({ type: 'observe', count: observed.length, ok: true });
      }
    }

    const title = await page.title();
    const finalUrl = page.url();
    const rawText = await page.evaluate((sel) => {
      const el = document.querySelector(sel) || document.body;
      return (el && el.innerText ? el.innerText : '').trim();
    }, String(extractSelector || 'body'));
    const text = String(rawText || '').slice(0, MAX_TEXT);
    if (screenshotPath) await page.screenshot({ path: String(screenshotPath), fullPage: false });

    return { ok: true, url: finalUrl, title, text, truncated: String(rawText || '').length > MAX_TEXT, observed, trace, screenshot: screenshotPath || null };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e).slice(0, 240) };
  } finally {
    if (browser) try { await browser.close(); } catch (_) { /* ignore */ }
    release();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const url = args.find((a) => !a.startsWith('--'));
  const ssIdx = args.indexOf('--screenshot');
  const screenshotPath = ssIdx >= 0 ? args[ssIdx + 1] : '';
  const allowLocalhost = args.includes('--allow-localhost');
  if (!url) { console.error('Usage: node tools/verse-browser.mjs <url> [--screenshot out.png] [--allow-localhost]'); process.exit(2); }
  const res = await runBrowserTask({ url, actions: [{ type: 'observe' }], screenshotPath, allowLocalhost });
  console.log(JSON.stringify(res, null, 2));
  process.exit(res.ok ? 0 : 1);
}

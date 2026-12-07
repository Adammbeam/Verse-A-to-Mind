// Tests for tools/verse-browser.mjs (URL validation, heavy.mjs lock queuing, actions, observe, extract, cleanup).
// Uses an injected mock browser so no real Chromium process launches during fast local tests.
// Run: node --test tools/verse-browser.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateBrowserUrl, runBrowserTask } from './verse-browser.mjs';

test('validateBrowserUrl blocks private/metadata hosts by default and allows localhost only when opted in', () => {
  assert.equal(validateBrowserUrl('https://docs.python.org/3/').hostname, 'docs.python.org');
  assert.throws(() => validateBrowserUrl('http://169.254.169.254/latest/meta-data/'));
  assert.throws(() => validateBrowserUrl('http://localhost:8788/'));
  assert.equal(validateBrowserUrl('http://localhost:8788/', { allowLocalhost: true }).port, '8788');
});

test('runBrowserTask acquires and releases heavy lock, executes actions, extracts text, and closes browser', async () => {
  const events = [];
  const fakePage = {
    setDefaultTimeout: (ms) => events.push(['timeout', ms]),
    goto: async (u) => events.push(['goto', u]),
    fill: async (sel, val) => events.push(['fill', sel, val]),
    click: async (sel) => events.push(['click', sel]),
    waitForSelector: async (sel) => events.push(['wait', sel]),
    evaluate: async (fn, arg) => (arg ? 'Hello from page' : [{ index: 1, tag: 'button', id: 'go', name: '', text: 'Go' }]),
    title: async () => 'Test Page',
    url: () => 'https://docs.python.org/3/',
    screenshot: async (o) => events.push(['screenshot', o.path]),
  };
  const fakeBrowser = { newPage: async () => fakePage, close: async () => events.push(['close']) };
  const acquireFn = async (label) => { events.push(['acquire', label]); return () => events.push(['release']); };

  const res = await runBrowserTask({
    url: 'https://docs.python.org/3/',
    actions: [{ type: 'fill', selector: '#q', value: 'async' }, { type: 'click', selector: '#go' }, { type: 'observe' }],
    screenshotPath: 'out.png',
    launchFn: async () => fakeBrowser,
    acquireFn,
  });

  assert.equal(res.ok, true);
  assert.equal(res.title, 'Test Page');
  assert.equal(res.text, 'Hello from page');
  assert.equal(res.observed.length, 1);
  assert.equal(res.screenshot, 'out.png');
  assert.equal(events[0][0], 'acquire');
  assert.deepEqual(events.slice(-2), [['close'], ['release']]);
});

test('runBrowserTask always releases heavy lock and closes browser on failure', async () => {
  const events = [];
  const fakePage = { setDefaultTimeout: () => {}, goto: async () => { throw new Error('navigation failed'); } };
  const fakeBrowser = { newPage: async () => fakePage, close: async () => events.push('close') };
  const acquireFn = async () => { events.push('acquire'); return () => events.push('release'); };

  const res = await runBrowserTask({ url: 'https://docs.python.org/3/', launchFn: async () => fakeBrowser, acquireFn });
  assert.equal(res.ok, false);
  assert.match(res.error, /navigation failed/);
  assert.deepEqual(events, ['acquire', 'close', 'release']);
});

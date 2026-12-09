// The screen stays awake only while Verse is busy and the choice is on.
// Run: node --test tools/screen-awake.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wantAwake, busyOf, shouldHold, readFlags, AWAKE_KEY } from '../void-live-deploy/lib/screen-awake.js';
import { mountScreenAwake } from '../void-live-deploy/keep-screen.js';

test('the choice defaults on, and the lock is held only while busy and visible', () => {
  assert.equal(AWAKE_KEY, 'a2m.void.awake.v1');
  assert.equal(wantAwake(null), true);
  assert.equal(wantAwake(''), true);
  assert.equal(wantAwake('1'), true);
  assert.equal(wantAwake('0'), false);
  const flags = readFlags({ className: 'void-thinking', path: '/', working: false, task: false });
  assert.equal(busyOf(flags), true);
  assert.equal(busyOf(readFlags({ path: '/games/snake/' })), true);
  assert.equal(busyOf(readFlags({ className: 'verse-playing' })), true);
  assert.equal(busyOf(readFlags({ path: '/learn/', task: true })), true);
  assert.equal(busyOf(readFlags({ path: '/' })), false);
  assert.equal(shouldHold({ want: true, busy: true, hidden: false }), true);
  assert.equal(shouldHold({ want: false, busy: true }), false);
  assert.equal(shouldHold({ want: true, busy: true, hidden: true }), false);
  assert.equal(shouldHold({ supported: false, want: true, busy: true }), false);
});

test('the toggle is hidden without the API, and a busy page asks for a screen lock', async () => {
  const bare = fakeDoc('verse-playing');
  mountScreenAwake(bare.doc, {});
  assert.equal(bare.els.length, 0);
  const requests = [];
  const nav = { wakeLock: { request: async (kind) => { requests.push(kind); return { addEventListener() {}, release: async () => { requests.push('release'); } }; } } };
  const page = fakeDoc('');
  const store = { getItem: () => null, setItem(k, v) { store[k] = v; } };
  globalThis.localStorage = store;
  mountScreenAwake(page.doc, nav);
  assert.equal(page.btn.textContent, 'Keep screen awake');
  assert.equal(page.btn['aria-pressed'], 'true');
  await tick();
  assert.deepEqual(requests, [], 'an idle page does not take the lock');
  page.doc.documentElement.className = 'void-thinking';
  page.btn.onclick();
  page.btn.onclick();
  await tick();
  assert.equal(requests[0], 'screen');
  page.btn.onclick();
  await tick();
  assert.equal(store[AWAKE_KEY], '0');
  assert.equal(page.btn.textContent, 'Screen may sleep');
  delete globalThis.localStorage;
});

function tick() { return new Promise((r) => setTimeout(r, 0)); }
function fakeDoc(className) {
  const btn = { style: {}, setAttribute(k, v) { btn[k] = v; }, addEventListener(n, fn) { btn['on' + n] = fn; }, remove() {} };
  const doc = {
    hidden: false,
    documentElement: { className },
    body: { appendChild(el) { doc.els.push(el); } },
    els: [],
    getElementById: () => null,
    createElement: () => btn,
    querySelector: () => null,
    addEventListener() {},
  };
  return { doc, btn, els: doc.els };
}

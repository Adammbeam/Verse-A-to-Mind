// The screen stays awake only while Verse is busy and the choice is on.
// Run: node --test tools/screen-awake.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wantAwake, busyOf, shouldHold, readFlags, AWAKE_KEY } from '../void-live-deploy/screen-awake.js';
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

test('there is no button, and a typed choice holds the lock only while the page is busy', async () => {
  const bare = fakeDoc('verse-playing');
  mountScreenAwake(bare.doc, {});
  assert.equal(bare.els.length, 0);
  const requests = [];
  const nav = { wakeLock: { request: async (kind) => { requests.push(kind); return { addEventListener() {}, release: async () => { requests.push('release'); } }; } } };
  const page = fakeDoc('');
  const store = { getItem: () => null, setItem(k, v) { store[k] = v; } };
  globalThis.localStorage = store;
  mountScreenAwake(page.doc, nav);
  assert.equal(page.els.length, 0, 'the ask bar has no awake button');
  await tick();
  assert.deepEqual(requests, [], 'an idle page does not take the lock');
  page.doc.documentElement.className = 'void-thinking';
  page.doc.fire('verse:screen-awake', 'on');
  await tick();
  assert.equal(requests[0], 'screen');
  page.doc.fire('verse:screen-awake', 'off');
  await tick();
  assert.equal(store[AWAKE_KEY], '0');
  delete globalThis.localStorage;
});

test('MutationObserver bursts coalesce into one sync and stop() cancels pending timer', async () => {
  const prevMO = globalThis.MutationObserver;
  const callbacks = [];
  globalThis.MutationObserver = class { constructor(cb) { callbacks.push(cb); } observe() {} disconnect() {} };
  const requests = [];
  const nav = { wakeLock: { request: async (kind) => { requests.push(kind); return { addEventListener() {}, release: async () => {} }; } } };
  const page = fakeDoc('');
  globalThis.localStorage = { getItem: () => null, setItem() {} };
  try {
    const handle = mountScreenAwake(page.doc, nav);
    await tick();
    assert.equal(requests.length, 0);
    page.doc.documentElement.className = 'void-thinking';
    for (let i = 0; i < 5; i++) callbacks[0]();
    assert.equal(requests.length, 0, 'debounced: does not run synchronously on burst');
    await new Promise((r) => setTimeout(r, 140));
    assert.equal(requests.length, 1, 'coalesces rapid MutationObserver bursts into one sync');
    page.doc.documentElement.className = '';
    callbacks[0]();
    handle.stop();
    await new Promise((r) => setTimeout(r, 140));
    assert.equal(requests.length, 1, 'stop() cancels pending debounced timer');
  } finally {
    if (prevMO === undefined) delete globalThis.MutationObserver; else globalThis.MutationObserver = prevMO;
    delete globalThis.localStorage;
  }
});

function tick() { return new Promise((r) => setTimeout(r, 0)); }
function fakeDoc(className) {
  const listeners = {};
  const doc = {
    hidden: false,
    documentElement: { className },
    body: { appendChild(el) { doc.els.push(el); } },
    els: [],
    getElementById: () => null,
    createElement: () => ({}),
    querySelector: () => null,
    addEventListener(name, fn) { (listeners[name] || (listeners[name] = [])).push(fn); },
    removeEventListener() {},
    fire(name, detail) { for (const fn of listeners[name] || []) fn({ detail }); },
  };
  return { doc, els: doc.els };
}

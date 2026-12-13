// ask-19598: Copy copies the highlighted text inside a card first, or the whole card when nothing is highlighted;
// copy image uses the async clipboard image API with a download fallback. Run: node --test tools/copy-selection.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { selectedCardText, copyImageOrSave, bar } from '../void-live-deploy/lib/card-share.js';

test('selectedCardText returns only highlighted text inside the card, else empty', () => {
  const insideA = { id: 'a' }, insideB = { id: 'b' }, outside = { id: 'out' };
  const card = { contains: (n) => n === insideA || n === insideB };

  assert.equal(
    selectedCardText(card, { isCollapsed: false, anchorNode: insideA, focusNode: insideB, toString: () => '  one chosen sentence.  ' }),
    'one chosen sentence.',
  );
  assert.equal(selectedCardText(card, { isCollapsed: true, anchorNode: insideA, focusNode: insideA, toString: () => 'ignored' }), '');
  assert.equal(selectedCardText(card, { isCollapsed: false, anchorNode: outside, focusNode: insideA, toString: () => 'outside start' }), '');
  assert.equal(selectedCardText(card, { isCollapsed: false, anchorNode: insideA, focusNode: outside, toString: () => 'crosses outside' }), '');
  assert.equal(selectedCardText(card, null), '');
});

test('copyImageOrSave puts the image on the clipboard when supported, else falls back to saving the file', async () => {
  const blob = new Blob(['png-bytes'], { type: 'image/png' });
  const saved = [];
  let written = null;
  globalThis.ClipboardItem = class { constructor(items) { this.items = items; } };
  try {
    const clipOk = { write: async (items) => { written = items; } };
    assert.equal(await copyImageOrSave(blob, 'shot.png', clipOk, (b, n) => saved.push({ b, n })), 'image copied');
    assert.equal(written.length, 1);
    assert.equal(written[0].items['image/png'], blob);
    assert.equal(saved.length, 0);

    const clipFail = { write: async () => { throw new Error('denied'); } };
    assert.equal(await copyImageOrSave(blob, 'shot.png', clipFail, (b, n) => saved.push({ b, n })), 'saved');
    assert.deepEqual(saved, [{ b: blob, n: 'shot.png' }]);

    assert.equal(await copyImageOrSave(blob, 'shot2.png', {}, (b, n) => saved.push({ b, n })), 'saved');
    assert.equal(saved[1].n, 'shot2.png');
  } finally {
    delete globalThis.ClipboardItem;
  }
});

test('bar wires selection-first copy on copy card / copy text and adds copy image when the card has a picture', async () => {
  const mkNode = (tag) => {
    const listeners = {};
    const node = {
      tagName: tag.toUpperCase(),
      className: '',
      dataset: {},
      children: [],
      textContent: '',
      style: {},
      attributes: {},
      classList: { contains: () => false },
      setAttribute: (k, v) => { node.attributes[k] = String(v); },
      getAttribute: (k) => node.attributes[k] || null,
      addEventListener: (ev, fn) => { (listeners[ev] ||= []).push(fn); },
      trigger: async (ev) => {
        for (const fn of listeners[ev] || []) await fn({ stopPropagation() {}, preventDefault() {} });
      },
      appendChild: (c) => { node.children.push(c); return c; },
      insertBefore: (c) => { node.children.unshift(c); return c; },
      remove: () => {},
      querySelectorAll: () => [],
      querySelector: (sel) => {
        if (sel === 'h2') return { textContent: 'Card Title', remove() {} };
        if (sel === '.vc-art img.vc-forge-img, img.vc-art-photo, img.p5-shot, img[data-copy-image]') return { src: 'data:image/png;base64,iVBORw0KGgo=' };
        return null;
      },
      cloneNode: () => ({
        children: [{ nodeType: 1, tagName: 'P', childNodes: [{ nodeType: 3, nodeValue: 'First sentence. Second sentence.' }] }],
        querySelector: (s) => (s === 'h2' ? { textContent: 'Card Title', remove() {} } : null),
        querySelectorAll: () => [],
      }),
      contains: (n) => n === insideNode,
    };
    return node;
  };
  const insideNode = { id: 'inside' };
  const buttons = [];
  const prevDoc = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const prevWin = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const prevNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const prevLoc = Object.getOwnPropertyDescriptor(globalThis, 'location');
  const define = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  const restore = (k, d) => (d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k]);
  const copied = [];
  let currentSel = { isCollapsed: false, anchorNode: insideNode, focusNode: insideNode, toString: () => 'Second sentence.' };

  define('document', {
    createElement: (tag) => {
      const n = mkNode(tag);
      if (tag === 'button') buttons.push(n);
      return n;
    },
  });
  define('window', { getSelection: () => currentSel });
  define('navigator', { clipboard: { writeText: async (t) => copied.push(t) } });
  define('location', { origin: 'https://a-to-mind.com', search: '' });
  try {
    const root = mkNode('div');
    bar(root);
    const copyTextBtn = buttons.find((b) => b.textContent === 'copy text');
    const copyCardBtn = buttons.find((b) => b.textContent === 'copy card');
    const copyImageBtn = buttons.find((b) => b.textContent === 'copy image');
    assert.ok(copyTextBtn, 'copy text button exists');
    assert.ok(copyCardBtn, 'copy card button exists');
    assert.ok(copyImageBtn, 'copy image button added when picture is present');

    await copyTextBtn.trigger('click');
    await copyCardBtn.trigger('click');
    assert.deepEqual(copied, ['Second sentence.', 'Second sentence.'], 'selection inside card wins over full card');

    currentSel = { isCollapsed: true, anchorNode: insideNode, focusNode: insideNode, toString: () => '' };
    await copyTextBtn.trigger('click');
    assert.equal(copied[2], 'Card Title\n\nFirst sentence. Second sentence.', 'no selection falls back to full card text');
  } finally {
    restore('document', prevDoc);
    restore('window', prevWin);
    restore('navigator', prevNav);
    restore('location', prevLoc);
  }
});

test('skills/stage-image provides a Copy image button wired through copyImageOrSave', () => {
  const src = readFileSync(new URL('../void-live-deploy/skills/stage-image.js', import.meta.url), 'utf8');
  assert.match(src, /copyImageOrSave/);
  assert.match(src, />Copy image</);
  assert.match(src, /button\.p5-copy/);
});

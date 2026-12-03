// Phone nav: resting scroll lands on a word, the current page stays in view, fades match the ends.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { restingScroll, fadeEdges, edgeMask, scrollBehavior, NAV_FADE } from '../void-live-deploy/verse-shell.js';

const shell = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../void-live-deploy/verse-shell.js'), 'utf8');
const row = [{ left: 0, right: 70 }, { left: 80, right: 160 }, { left: 170, right: 260 }];
const onWord = (s, items, fade = NAV_FADE) => s <= 0.5 || items.some((it) => Math.abs(it.left - s) <= 0.5 || Math.abs(it.left - fade - s) <= 0.5);
const shows = (s, it, w) => it.left >= s - 0.5 && it.right <= s + w + 0.5;

test('a mid-word scroll rests on a word start and keeps the current page fully visible', () => {
  const width = 180;
  const scrolled = restingScroll({ scrollLeft: 40, clientWidth: width, scrollWidth: 260, items: row, current: 0 });
  assert.equal(scrolled, 0);
  assert.equal(onWord(scrolled, row), true);
  assert.equal(shows(scrolled, row[0], width), true);
  const later = restingScroll({ scrollLeft: 0, clientWidth: width, scrollWidth: 260, items: row, current: 2 });
  assert.equal(later, 80);
  assert.equal(onWord(later, row), true);
  assert.equal(shows(later, row[2], width), true);
  const mid = restingScroll({
    scrollLeft: 40, clientWidth: 120, scrollWidth: 300, current: 1,
    items: [{ left: 0, right: 70 }, { left: 80, right: 150 }, { left: 160, right: 230 }, { left: 240, right: 300 }],
  });
  assert.equal(onWord(mid, [{ left: 0, right: 70 }, { left: 80, right: 150 }, { left: 160, right: 230 }, { left: 240, right: 300 }]), true);
  assert.ok(mid > 0 && mid < 180);
});

test('fade classes match the start, the middle, and the end', () => {
  assert.deepEqual([fadeEdges({ scrollLeft: 0, clientWidth: 200, scrollWidth: 480 }).moreLeft, fadeEdges({ scrollLeft: 0, clientWidth: 200, scrollWidth: 480 }).moreRight], [false, true]);
  const middle = fadeEdges({ scrollLeft: 120, clientWidth: 200, scrollWidth: 480 });
  assert.equal(middle.moreLeft && middle.moreRight, true);
  const end = fadeEdges({ scrollLeft: 280, clientWidth: 200, scrollWidth: 480 });
  assert.equal(end.moreLeft, true);
  assert.equal(end.moreRight, false);
  assert.equal(fadeEdges({ scrollLeft: 0, clientWidth: 500, scrollWidth: 400 }).moreRight, false);
  assert.equal(fadeEdges().moreLeft, false);
});

test('a word cut by the right edge is covered, and reduced motion does not smooth', () => {
  const items = [{ left: 0, right: 80 }, { left: 90, right: 170 }, { left: 180, right: 280 }];
  const mask = edgeMask({ scrollLeft: 0, clientWidth: 200, scrollWidth: 280, items });
  assert.equal(mask.moreLeft, false);
  assert.equal(mask.moreRight, true);
  assert.equal(mask.softLeft, 0);
  assert.equal(mask.softRight, NAV_FADE);
  assert.ok(200 - mask.cutRight - mask.softRight <= 192);
  assert.equal(scrollBehavior(true), 'auto');
  assert.equal(scrollBehavior(false), 'smooth');
  assert.match(shell, /prefers-reduced-motion:\s*reduce/);
  assert.match(shell, /scroll-behavior:\s*auto/);
  assert.doesNotMatch(shell.split('prefers-reduced-motion: reduce')[1], /scroll-behavior:\s*smooth/);
});

test('the phone rule hides the scrollbar, snaps to words, and fades the continuing edge', () => {
  for (const re of [/id = 'vs-nav-phone'/, /scrollbar-width:\s*none/, /::-webkit-scrollbar \{ display:\s*none/, /scroll-snap-type:\s*x proximity/, /scroll-snap-align:\s*start/, /scroll-padding-inline:\s*var\(--vs-fade\)/, /vs-more-left/, /vs-more-right/, /mask-image:/, /gap:\s*12px/, /flex:\s*none/, /pathname === '\/'\) return/, /\{ passive: true \}/, /requestAnimationFrame/]) {
    assert.match(shell, re);
  }
});

// Unit tests for site-polish-arcade (items #11-#14): HUD level only, diagonal launch angle, responsive desktop/phone playfield, normalized __game().paddle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fieldSpec, launchAngle, normalizedPaddle } from '../void-live-deploy/games/void-breaker/rules.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(resolve(root, p), 'utf8');

test('arcade polish: LEVEL banner removed from playfield canvas; #level highlighted in HUD', () => {
  const app = read('void-live-deploy/games/void-breaker/app.js');
  const html = read('void-live-deploy/games/void-breaker/index.html');
  assert.doesNotMatch(app, /S\.bannerT|S\.banner/);
  assert.match(html, /#level\.bump/);
});

test('arcade polish: opening launch angle is strictly diagonal across all seeds', () => {
  for (let i = 0; i <= 50; i++) {
    const a = launchAngle(() => i / 50);
    assert.ok(Math.abs(a) >= 0.41 && Math.abs(a) <= 0.67, `angle ${a} out of safe diagonal band`);
  }
});

test('arcade polish: desktop uses wide aspect (W > H) and phone fills tall field with 8+ dense rows', () => {
  const d = fieldSpec(1280, 720);
  assert.equal(d.wide, true);
  assert.ok(d.W > d.H && d.COLS >= 12);
  const p = fieldSpec(390, 844);
  assert.equal(p.wide, false);
  assert.ok(p.rows0 >= 8 && p.BH >= 24);
});

test('arcade polish: normalizedPaddle returns 180 at center and < 180 left across both widths', () => {
  assert.equal(normalizedPaddle(360, 720), 180);
  assert.equal(normalizedPaddle(180, 360), 180);
  assert.ok(normalizedPaddle(300, 720) < 180);
  assert.ok(normalizedPaddle(140, 360) < 180);
});

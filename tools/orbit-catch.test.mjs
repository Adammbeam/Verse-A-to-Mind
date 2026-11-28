import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const page = fs.readFileSync(path.join(root, 'void-live-deploy/games/orbit-catch/index.html'), 'utf8');

test('/games/orbit-catch/ is a complete Phaser session with credit and 390px viewport', () => {
  const script = page.indexOf('<script src="/vendor/phaser-3.80.1/phaser.min.js"></script>');
  const game = page.indexOf('new Phaser.Game');
  assert.ok(script > -1 && game > script, 'the local Phaser build loads before the game, with no async');
  assert.doesNotMatch(page.slice(script, script + 80), /\basync\b|\bdefer\b/);
  assert.doesNotMatch(page, /cdn\.jsdelivr\.net/);
  assert.match(page, /Phaser/i);
  assert.match(page, /MIT/);
  assert.match(page, /390/);
  assert.match(page, /start|Tap or press Enter/i);
  assert.match(page, /Score/);
  assert.match(page, /Game over/);
  assert.match(page, /play again|restart/i);
  assert.match(page, /pointerupoutside/);
  assert.match(page, /overlap\(player, stars, \(_, s\) => \{\s*if \(!started \|\| over\) return;/);
});

test('a rock\'s vertices sit in the same 0..28 box as its Arcade body', () => {
  const nums = page.match(/polygon\(x, -20, \[([^\]]+)\]/)[1].split(',').map(Number);
  const xs = nums.filter((_, i) => i % 2 === 0);
  const ys = nums.filter((_, i) => i % 2 === 1);
  assert.deepEqual([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], [0, 28, 0, 28]);
});

test('Phaser 3.80.1 is vendored with its MIT notice and credited on /credits/', () => {
  const lib = fs.readFileSync(path.join(root, 'void-live-deploy/vendor/phaser-3.80.1/phaser.min.js'), 'utf8');
  const license = fs.readFileSync(path.join(root, 'void-live-deploy/vendor/phaser-3.80.1/LICENSE'), 'utf8');
  assert.match(lib, /Richard Davey, Phaser Studio Inc\./);
  assert.match(lib, /MIT License/);
  assert.match(license, /MIT License/);
  const salvage = JSON.parse(fs.readFileSync(path.join(root, 'void-live-deploy/salvage.json'), 'utf8'));
  const credit = salvage.credits.find((c) => c.name === 'photonstorm/phaser');
  assert.ok(credit, 'Phaser is on /credits/');
  assert.equal(credit.license, 'MIT');
  assert.equal(credit.link, 'https://github.com/photonstorm/phaser');
  assert.match(credit.used, /\/games\/orbit-catch\//);
});

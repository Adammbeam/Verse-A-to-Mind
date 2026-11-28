import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const page = fs.readFileSync(path.join(root, 'void-live-deploy/games/orbit-catch/index.html'), 'utf8');

test('/games/orbit-catch/ is a complete Phaser session with credit and 390px viewport', () => {
  assert.match(page, /phaser@3\./);
  assert.match(page, /Phaser/i);
  assert.match(page, /MIT/);
  assert.match(page, /390/);
  assert.match(page, /start|Tap or press Enter/i);
  assert.match(page, /Score/);
  assert.match(page, /Game over/);
  assert.match(page, /play again|restart/i);
  assert.match(page, /new Phaser\.Game/);
});

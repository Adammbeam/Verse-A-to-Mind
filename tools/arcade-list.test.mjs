// /arcade/ lists each game once, marked vs Verse or solo, with a one-line description.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GAMES, MORE, labelOf, listProblems } from '../void-live-deploy/lib/arcade-list.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(resolve(root, p), 'utf8');

test('every game is listed once, as vs Verse or solo, and the old duplicate shelves are gone', () => {
  assert.deepEqual(listProblems(), []);
  const names = GAMES.map((g) => g.name.toLowerCase());
  assert.equal(new Set(names).size, names.length);
  assert.equal(GAMES.find((g) => g.id === 'pong'), undefined); assert.equal(GAMES.filter((g) => g.id === 'quick-hands').length, 1);
  assert.equal(labelOf(GAMES.find((g) => g.id === 'snake')), 'Verse Snake · solo');
  assert.equal(GAMES.filter((g) => g.name === 'Verse Breaker').length, 1);
  assert.equal(GAMES.filter((g) => g.name === 'Dim the Verse').length, 1);
  assert.equal(GAMES.filter((g) => g.name === 'Debris Field').length, 1);
  const page = read('void-live-deploy/arcade/index.html');
  const app = read('void-live-deploy/arcade/app.js');
  assert.doesNotMatch(page, /Full-screen editions/);
  assert.doesNotMatch(app, /Being rebuilt/);
  assert.match(page, /id="find"/);
  assert.match(app, /className = 'blurb'/);
  assert.match(page, /overflow-x: clip/);
  assert.ok(MORE.every((m) => m.where && m.line));
});

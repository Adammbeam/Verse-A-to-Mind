// A link to a stage game has to replace the board already saved on this device.
// The rules live in void.html (the stage). This pulls them out and runs them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const page = readFileSync(resolve(root, 'void.html'), 'utf8');
const start = page.indexOf('const GAME_KINDS = new Set');
const end = page.indexOf('let openedGameAsk');
const api = new Function(page.slice(start, end) + '\nreturn { GAME_KINDS, gameAsk, dropStageGames };')();

test('the three home pages match, and a game link shows a loader and a way back to the arcade', () => {
  assert.equal(readFileSync(resolve(root, 'void-live-deploy/void.html'), 'utf8'), page);
  assert.equal(readFileSync(resolve(root, 'void-live-deploy/index.html'), 'utf8'), page);
  assert.match(page, /id = 'arcade-back'/);
  assert.match(page, /Loading the game…/);
  assert.match(page, /if \(openedGameAsk\) \{ dropStageGames\(\)/);
  assert.match(page, /if \(GAME_KINDS\.has\(kind\)\) dropStageGames\(\)/);
});

test('a play ask is a game, and a question about the same game is not', () => {
  for (const a of ['dim the verse', 'play connect 4', 'four in a row', 'tic tac toe', 'play tic tac toe', 'noughts and crosses', 'play go']) {
    assert.equal(api.gameAsk(a), true, a);
  }
  for (const a of ['who invented tic tac toe', 'how do I play chess', 'what is pong', 'arcade games', '']) {
    assert.equal(api.gameAsk(a), false, a);
  }
});

test('opening a game drops the saved board and leaves everything else', () => {
  const bag = { dim: { id: 'dim', kind: 'dim-void' }, note: { id: 'note', kind: 'note' }, clock: { id: 'clock', kind: 'clock' } };
  assert.equal(api.dropStageGames(bag), 1);
  assert.equal(bag.dim, undefined);
  assert.equal(bag.note.kind, 'note');
  assert.equal(bag.clock.kind, 'clock');
  assert.ok(api.GAME_KINDS.has('connect4') && api.GAME_KINDS.has('tictactoe') && api.GAME_KINDS.has('dim-void'));
});

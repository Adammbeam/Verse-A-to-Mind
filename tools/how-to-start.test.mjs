// Every listed game has a short how-to, and a probe link does not wait for Start.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HOW, shouldWait } from '../void-live-deploy/lib/how-to-start.js';

const IDS = ['null-sweep', 'merge-void', 'snake', 'pong', 'dim-void', 'jrpg', 'roguelike', 'void-breaker', 'adventure', 'orbit-catch', 'connect4', 'tictactoe', 'debris-field', 'gap-glide'];

test('each game opens with a short how-to and the probe link skips the wait', () => {
  for (const id of IDS) {
    const spec = HOW[id];
    assert.ok(spec && spec.title && spec.lines.length >= 2 && spec.lines.length <= 4, id);
    for (const line of spec.lines) assert.ok(line.length > 8 && line.length < 90, id + ': ' + line);
  }
  assert.equal(shouldWait(''), true);
  assert.equal(shouldWait('?play=snake'), true);
  assert.equal(shouldWait('?probe=1'), false);
  assert.equal(shouldWait('?play=pong&probe'), false);
});

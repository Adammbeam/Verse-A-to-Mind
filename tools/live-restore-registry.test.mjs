// Live copies of star-registry.js, runner-box.js, self-update-pack.js, and github-free-gate.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hashOf, projectStar } from '../void-live-deploy/lib/star-registry.js';
import { boxReady, startCommand } from '../void-live-deploy/lib/runner-box.js';
import { nextWave } from '../void-live-deploy/lib/self-update-pack.js';
import { scanText } from '../void-live-deploy/lib/github-free-gate.js';

test('live star registry, runner box, pack, and gate', () => {
  assert.equal(hashOf('news'), hashOf('news'));
  assert.deepEqual(projectStar({ x: 0, y: 0, z: 0 }, 100, 50), { x: 50, y: 25 });
  assert.equal(boxReady([]).ready, false);
  assert.equal(startCommand(), 'node tools/verse-runner.mjs --watch');
  assert.equal(nextWave([]).wave, 0);
  assert.equal(nextWave(['land-queue']).name, 'landing-infra');
  assert.equal(scanText('plain words').ok, true);
  assert.equal(scanText('see github.com/example').ok, false);
});

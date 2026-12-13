// Typed ask-bar commands. Run: node --test tools/bar-commands.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { awakeCommand, deviceCommand } from '../void-live-deploy/lib/bar-commands.js';

test('screen awake is its own command and a longer sentence is not', () => {
  assert.equal(awakeCommand('keep screen awake'), 'on');
  assert.equal(awakeCommand('Screen awake off.'), 'off');
  assert.equal(awakeCommand('keep the screen awake please'), null);
  assert.equal(deviceCommand('keep screen awake'), null);
});

test('on device switches where the answer is made, and nothing else', () => {
  assert.equal(deviceCommand('on device'), 'on');
  assert.equal(deviceCommand('use on-device'), 'on');
  assert.equal(deviceCommand('answer on this device'), 'on');
  assert.equal(deviceCommand('cloud'), 'off');
  assert.equal(deviceCommand('answer through a-to-mind.com'), 'off');
  assert.equal(deviceCommand('what is on device storage'), null);
  assert.equal(awakeCommand('on device'), null);
});

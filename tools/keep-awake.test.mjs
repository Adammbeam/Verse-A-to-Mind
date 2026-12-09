// The runner blocks idle sleep only while a job runs, and never asks the display to stay on.
// Run: node --test tools/keep-awake.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keepAwakeEnabled, awakeCommand, createAwake, ES_CONTINUOUS, ES_SYSTEM_REQUIRED } from './keep-awake.mjs';

test('awake is on unless the switch says off', () => {
  assert.equal(keepAwakeEnabled({}), true);
  assert.equal(keepAwakeEnabled({ VERSE_KEEP_AWAKE: '1' }), true);
  assert.equal(keepAwakeEnabled({ VERSE_KEEP_AWAKE: '0' }), false);
  assert.equal(keepAwakeEnabled({ VERSE_KEEP_AWAKE: 'false' }), false);
  assert.equal(keepAwakeEnabled({ VERSE_KEEP_AWAKE: 'off' }), false);
});

test('each platform holds idle sleep only, and the child watches the runner pid', () => {
  const hold = (ES_CONTINUOUS | ES_SYSTEM_REQUIRED) >>> 0;
  const win = awakeCommand('win32', 42);
  assert.equal(win.cmd, 'powershell.exe');
  assert.ok(win.args.includes('-NoProfile') && win.args.includes('-NonInteractive'));
  const script = win.args.join(' ');
  assert.match(script, /SetThreadExecutionState/);
  assert.match(script, new RegExp(String(hold)));
  assert.doesNotMatch(script, /DISPLAY|0x80000002|npx/i);
  assert.match(script, /Get-Process -Id 42/);
  const mac = awakeCommand('darwin', 7);
  assert.deepEqual(mac, { cmd: 'caffeinate', args: ['-i', '-w', '7'] });
  const linux = awakeCommand('linux', 9);
  assert.equal(linux.cmd, 'systemd-inhibit');
  assert.ok(linux.args.includes('--what=idle'));
  assert.equal(linux.args.includes('--what=sleep'), false);
  assert.match(linux.args.join(' '), /kill -0 9/);
});

test('start logs once and spawns once; stop kills the child; off spawns nothing', () => {
  const kids = [];
  const spawnImpl = () => { const c = { on() {}, kill() { c.killed = true; } }; kids.push(c); return c; };
  const lines = [];
  const on = createAwake({ say: (s) => lines.push(s), env: {}, platform: 'linux', pid: 3, spawnImpl });
  on.start(); on.start();
  assert.equal(kids.length, 1);
  assert.deepEqual(lines, ['keep awake: on']);
  on.stop(); on.stop();
  assert.equal(kids[0].killed, true);
  assert.deepEqual(lines, ['keep awake: on', 'keep awake: off']);
  const off = [];
  const shut = createAwake({ say: (s) => off.push(s), env: { VERSE_KEEP_AWAKE: '0' }, spawnImpl });
  shut.start(); shut.start();
  assert.equal(kids.length, 1);
  assert.deepEqual(off, ['keep awake: off']);
});

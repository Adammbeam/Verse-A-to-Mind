import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nextChange } from './verse-runner.mjs';
import {
  BOOT_MS, CONTAINER_ENV, INACTIVITY_MS, REQUIRED_SECRETS, SEAT,
  containerEnv, decideTick, landOnce, missingSecrets, pendingChange, publicLog, seatBusy, startOptions,
} from './runner-offbox.mjs';

const env = { VOID_OWNER_TOKEN: 'owner-key', CLOUDFLARE_API_TOKEN: 'cf-token', CLOUDFLARE_ACCOUNT_ID: 'cf-account' }; // secret-scan: ok
const cr = (name, sha) => ({ name: 'refs/heads/' + name, sha });

test('pendingChange matches verse-runner nextChange', () => {
  const samples = [
    { changes: [], checks: [] },
    { changes: [cr('cr/b', 'b'), cr('cr/a', 'a')], checks: [] },
    { changes: [cr('cr/a', 'a'), cr('cr/b', 'b')], checks: [{ ref: 'refs/heads/cr/a', sha: 'a', at: 1, state: 'green' }] },
    { changes: [cr('cr/a', 'a')], checks: [{ ref: 'refs/heads/cr/a', sha: 'a', at: 1, state: 'red' }, { ref: 'refs/heads/cr/a', sha: 'a', at: 2, state: 'running' }] },
  ];
  for (const s of samples) {
    assert.deepEqual(pendingChange(s), nextChange(s));
    assert.deepEqual(pendingChange(s, 'cr/b'), nextChange(s, 'cr/b'));
  }
});

test('missing secrets are names only', () => {
  assert.deepEqual(missingSecrets({}), REQUIRED_SECRETS);
  assert.deepEqual(missingSecrets({ VOID_OWNER_TOKEN: 'owner-key' }), ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID']); // secret-scan: ok
  assert.deepEqual(missingSecrets(env), []);
  const why = decideTick({ status: { changes: [cr('cr/a', 'a'.repeat(40))], checks: [] }, env: {} }).why;
  assert.match(why, /VOID_OWNER_TOKEN/);
  assert.equal(why.includes('owner-key'), false);
});

test('one queued ref starts; a busy seat does not', () => {
  const status = { changes: [cr('cr/b', 'b'.repeat(40)), cr('cr/a', 'a'.repeat(40))], checks: [] };
  const go = decideTick({ status, running: false, env });
  assert.equal(go.start, true);
  assert.equal(go.ref, 'refs/heads/cr/a');
  const busy = decideTick({ status, running: true, env });
  assert.equal(busy.start, false);
  assert.match(busy.why, /already landing/);
  assert.equal(decideTick({ status: { changes: [], checks: [] }, env }).start, false);
  const log = publicLog(go);
  assert.match(log, /start cr\/a/);
  assert.equal(log.includes('owner-key'), false);
  assert.equal(log.includes('cf-token'), false);
});

test('seat boot window and container env allowlist', () => {
  assert.equal(seatBusy({ running: true, now: 10 }), true);
  assert.equal(seatBusy({ until: 100, now: 99 }), true);
  assert.equal(seatBusy({ until: 100, now: 100 }), false);
  assert.ok(BOOT_MS > 0 && BOOT_MS < INACTIVITY_MS);
  assert.ok(INACTIVITY_MS <= 6 * 60 * 60 * 1000);
  const passed = containerEnv({ ...env, GITHUB_MIRROR_TOKEN: '', LEAK: 'nope', CODE_URL: 'https://example.test/verse.git' });
  assert.deepEqual(Object.keys(passed).sort(), ['CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN', 'CODE_URL', 'VOID_OWNER_TOKEN']);
  for (const name of Object.keys(passed)) assert.ok(CONTAINER_ENV.includes(name));
  assert.deepEqual(startOptions(), { enableInternet: true });
  assert.equal(SEAT, 'verse-runner');
});

test('landOnce starts one container and skips while it is landing', async () => {
  const status = { changes: [cr('cr/seat/one', 'c'.repeat(40))], checks: [] };
  let running = false, starts = 0, handed = null;
  const tick = () => landOnce({
    env: { ...env, LEAK: 'nope' },
    running,
    readStatus: async () => status,
    start: async (got) => { starts++; handed = got; running = true; },
  });
  const first = await tick();
  const second = await tick();
  assert.equal(first.started, true);
  assert.equal(first.ref, 'refs/heads/cr/seat/one');
  assert.equal(second.start, false);
  assert.equal(starts, 1);
  assert.equal(handed.LEAK, undefined);
  assert.equal(handed.VOID_OWNER_TOKEN, 'owner-key');
  assert.equal(publicLog(first).includes('owner-key'), false);
  assert.equal(publicLog(second).includes('nope'), false);
});

test('the seat image runs verse-runner once and does not print a secret', () => {
  const root = new URL('../runner-offbox/', import.meta.url);
  const docker = readFileSync(new URL('Dockerfile', root), 'utf8');
  const entry = readFileSync(new URL('entrypoint.sh', root), 'utf8');
  const seat = readFileSync(new URL('offbox.js', root), 'utf8');
  assert.match(docker, /^FROM node:22-bookworm-slim\b/m);
  assert.doesNotMatch(docker, /:latest/);
  assert.match(entry, /node tools\/verse-runner\.mjs/);
  assert.doesNotMatch(entry, /\becho\b/);
  assert.match(seat, /getByName\(SEAT\)/);
  assert.match(seat, /landOnce/);
  assert.doesNotMatch(seat, /VOID_OWNER_TOKEN\s*[:=]\s*['"][^'"]+['"]/);
  assert.doesNotMatch(seat, /console\.log\([^)]*VOID_OWNER_TOKEN/);
});

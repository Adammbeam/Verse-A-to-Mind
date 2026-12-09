// A runner refuses a blank Cloudflare token and never echoes the value.
// Run: node --test tools/runner-token-guard.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runnerSecrets, refuseEmptySecret, guardProblems } from './runner-token-guard.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('blank tokens are refused and the reason does not contain the value', () => {
  const blank = runnerSecrets({ CLOUDFLARE_API_TOKEN: '   ', CLOUDFLARE_ACCOUNT_ID: 'account-example' });
  assert.equal(blank.ok, false);
  assert.doesNotMatch(blank.why, /account-example/);
  assert.equal(refuseEmptySecret('CLOUDFLARE_API_TOKEN', ' \n ').ok, false);
  assert.equal(refuseEmptySecret('CLOUDFLARE_API_TOKEN', ' \n ').why, 'CLOUDFLARE_API_TOKEN is empty');
  const ok = runnerSecrets({ CLOUDFLARE_API_TOKEN: 'tok-example', CLOUDFLARE_ACCOUNT_ID: 'acct-example' });
  assert.equal(ok.ok, true);
  assert.equal(ok.token, 'tok-example');
});

test('the runner source goes through the guard', () => {
  const src = readFileSync(resolve(root, 'tools/verse-runner.mjs'), 'utf8');
  assert.deepEqual(guardProblems(src), []);
  assert.ok(guardProblems("headers: { authorization: 'Bearer ' + process.env.CLOUDFLARE_API_TOKEN }").length > 0);
  assert.ok(guardProblems('CLOUDFLARE_API_TOKEN: ""').length > 0);
});

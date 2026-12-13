// Live copies of vault.js, mcp-scopes.js, and web-research.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { requestFor, scrub } from '../void-live-deploy/lib/vault.js';
import { toolAllowed, defaultScopes } from '../void-live-deploy/lib/mcp-scopes.js';
import { parseRobots, isDisallowed } from '../void-live-deploy/lib/web-research.js';

test('live vault, scopes, and web research', () => {
  assert.equal(requestFor('verify', 'acct').path, '/accounts/acct/tokens/verify');
  assert.equal(requestFor('nope', 'acct'), null);
  assert.ok(!scrub('cfut_abcdefghijklmnopqrstuvwxyz').includes('cfut_'));
  assert.deepEqual(defaultScopes(), ['read']);
  assert.equal(toolAllowed({ name: 'ask', annotations: { readOnlyHint: true } }, ['read']), true);
  assert.equal(toolAllowed({ name: 'pay', annotations: { readOnlyHint: false } }, ['read']), false);
  const robots = parseRobots('User-agent: *\nDisallow: /private\n');
  assert.equal(isDisallowed('/private/x', robots.disallow), true);
  assert.equal(isDisallowed('/public', robots.disallow), false);
});

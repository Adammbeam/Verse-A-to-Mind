// Per-key MCP scopes (lib/mcp-scopes.js): a key can be minted read-only, or with write, and tools/list
// and tools/call honour that without a tighter step-by-step from the caller.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseScopes, defaultScopes, toolAllowed, toolsFor, SCOPE } from '../void-live-deploy/lib/mcp-scopes.js';

const RO = { name: 'ask_void', annotations: { readOnlyHint: true } };
const W = { name: 'team_post', annotations: { readOnlyHint: false } };
const bare = { name: 'legacy' }; // no annotations: treat as write, so a read key cannot call it

test('parseScopes keeps unique known values and drops the rest', () => {
  assert.deepEqual(parseScopes(['read', 'WRITE', 'read', 'admin', '']), [SCOPE.read, SCOPE.write]);
  assert.deepEqual(parseScopes('read, write'), [SCOPE.read, SCOPE.write]);
  assert.deepEqual(parseScopes(null), []);
  assert.deepEqual(defaultScopes(), [SCOPE.read]);
});

test('a read key can call read-only tools and is refused write tools', () => {
  assert.equal(toolAllowed(RO, ['read']), true);
  assert.equal(toolAllowed(W, ['read']), false);
  assert.equal(toolAllowed(bare, ['read']), false);
  assert.equal(toolAllowed(W, ['write']), true);
  assert.equal(toolAllowed(RO, ['write']), true, 'write includes the read-only tools');
  assert.equal(toolAllowed(RO, []), false);
  assert.equal(toolAllowed(null, ['read']), false);
});

test('toolsFor lists only what the key may call', () => {
  const all = [RO, W, bare];
  assert.deepEqual(toolsFor(all, ['read']).map((t) => t.name), ['ask_void']);
  assert.deepEqual(toolsFor(all, ['write']).map((t) => t.name), ['ask_void', 'team_post', 'legacy']);
  assert.deepEqual(toolsFor(all, defaultScopes()).map((t) => t.name), ['ask_void']);
});

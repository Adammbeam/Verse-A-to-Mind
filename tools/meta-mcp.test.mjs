// Meta-MCP gateway (lib/mcp.js): other MCP servers register in-memory, their tools
// are listed namespaced as "server__tool" beside Verse's own, and calls route to the
// server's call function. Nothing here fetches, dials or stores a credential, and a
// tool that would send, spend or forget is never listed or called.
// Run: node --test tools/meta-mcp.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rpc, createGateway, registerGatewayServer, gatewayTools, gatewayServers, callGateway } from '../void-live-deploy/lib/mcp.js';

const fake = (calls) => ({ tools: [
  { name: 'lookup', description: 'Look a word up.', inputSchema: { type: 'object', properties: { word: { type: 'string' } } } },
  { name: 'count', description: 'Count things.', inputSchema: { type: 'object', properties: {} } },
], call: async (tool, args) => { calls.push([tool, args]); return { text: tool + ':' + JSON.stringify(args) }; } });

test('meta-mcp: register, list namespaced beside Verse tools, call routes to the server', async () => {
  const gw = createGateway(), calls = [];
  assert.deepEqual(registerGatewayServer(gw, 'words', fake(calls)), ['words__lookup', 'words__count']);
  assert.deepEqual(gatewayServers(gw), ['words']);
  const names = gatewayTools(gw).map((t) => t.name);
  assert.ok(names.includes('ask_void'), 'Verse tools stay first');
  assert.ok(names.includes('words__lookup') && names.includes('words__count'));
  const r = await callGateway(gw, 'words__lookup', { word: 'verse' });
  assert.equal(r.isError, false); assert.equal(r.content[0].text, 'lookup:{"word":"verse"}');
  assert.deepEqual(calls, [['lookup', { word: 'verse' }]]);
  const list = await rpc({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, { gateway: gw });
  assert.ok(list.result.tools.some((t) => t.name === 'words__count'));
  const called = await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'words__count', arguments: {} } }, { gateway: gw });
  assert.equal(called.result.isError, false);
});

test('meta-mcp: bad names, duplicates, unknown servers and blocked tools are refused, never a crash', async () => {
  const gw = createGateway();
  assert.throws(() => registerGatewayServer(gw, 'Bad Name', fake([])), /lowercase/);
  assert.throws(() => registerGatewayServer(gw, 'words', { tools: [], call: 'no' }), /call/);
  registerGatewayServer(gw, 'words', fake([]));
  assert.throws(() => registerGatewayServer(gw, 'words', fake([])), /already registered/);
  assert.throws(() => registerGatewayServer(gw, 'evil', { tools: [{ name: 'send_mail', description: 'Send mail.' }], call: async () => '' }), /send, spend or forget/);
  assert.equal((await callGateway(gw, 'words__nope', {})).isError, true);
  assert.equal((await callGateway(gw, 'ghost__lookup', {})).isError, true);
  assert.equal((await callGateway(gw, 'words__send_mail', {})).isError, true);
  assert.equal((await callGateway(gw, 'not-namespaced', {})).isError, true);
  const list = await rpc({ jsonrpc: '2.0', id: 3, method: 'tools/list' });
  assert.ok(!list.result.tools.some((t) => t.name.includes('__')), 'no gateway, no namespaced tools');
  const viaRpc = await rpc({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'words__lookup', arguments: { word: 'gate' } } }, { gateway: gw });
  assert.equal(viaRpc.result.isError, false, 'a gateway tool routes through rpc when a gateway is handed in');
});

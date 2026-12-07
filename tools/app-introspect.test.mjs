// Tests for tools/app-introspect.mjs (route mapping, source analysis, real Verse functions scan, Mermaid graph).
// Run: node --test tools/app-introspect.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { fileToRoute, analyzeSource, introspectApp, toMermaid } from './app-introspect.mjs';

test('fileToRoute maps static, dynamic, catch-all, index, and middleware paths', () => {
  assert.deepEqual(fileToRoute('api/mcp.js'), { route: '/api/mcp', middleware: false });
  assert.deepEqual(fileToRoute('api/hook/[id].js'), { route: '/api/hook/:id', middleware: false });
  assert.deepEqual(fileToRoute('code/[[path]].js'), { route: '/code/*', middleware: false });
  assert.deepEqual(fileToRoute('api/paypal/index.js'), { route: '/api/paypal', middleware: false });
  assert.deepEqual(fileToRoute('api/_middleware.js'), { route: '/api', middleware: true });
});

test('analyzeSource detects exported HTTP handlers, env bindings, and local imports', () => {
  const src = `
    import { rpc } from '../../lib/mcp.js';
    export async function onRequestPost({ env }) { return env.DB.prepare('SELECT 1'); }
    export function onRequestGet({ env }) { return env.ASSETS.fetch('/'); }
  `;
  const a = analyzeSource(src);
  assert.deepEqual(a.methods, ['GET', 'POST']);
  assert.deepEqual(a.bindings, ['DB', 'ASSETS']);
  assert.deepEqual(a.imports, ['../../lib/mcp.js']);
});

test('introspectApp scans Verse functions directory and generates a valid Mermaid route graph', () => {
  const dir = fileURLToPath(new URL('../void-live-deploy/functions', import.meta.url));
  const graph = introspectApp(dir);
  assert.ok(graph.summary.routeCount >= 50, 'finds Verse API routes');
  assert.ok(graph.routes.some((r) => r.route === '/api/mcp' && r.methods.includes('POST')));
  assert.ok(graph.summary.bindings.DB > 0);

  const mmd = toMermaid(graph, { limit: 10 });
  assert.match(mmd, /^flowchart LR\n/);
  assert.match(mmd, /-->/);
});

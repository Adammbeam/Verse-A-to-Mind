#!/usr/bin/env node
// App introspector and route graph for Cloudflare Pages Functions (void-live-deploy/functions/**).
// Lists every HTTP route, exported methods, local lib imports, and Cloudflare bindings (DB, AI, FILMS, MISSES, ASSETS, SHARE, EMAIL),
// and renders a Mermaid dependency graph. Pure & read-only.
// Usage: node tools/app-introspect.mjs [--mermaid] [--limit 30]
// Tests: tools/app-introspect.test.mjs.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const KNOWN_BINDINGS = ['DB', 'AI', 'FILMS', 'FILES', 'CODE', 'MISSES', 'ASSETS', 'SHARE', 'EMAIL'];
const METHODS = [
  ['GET', /\bexport\s+(?:async\s+)?(?:function|const)\s+onRequestGet\b/],
  ['POST', /\bexport\s+(?:async\s+)?(?:function|const)\s+onRequestPost\b/],
  ['PUT', /\bexport\s+(?:async\s+)?(?:function|const)\s+onRequestPut\b/],
  ['PATCH', /\bexport\s+(?:async\s+)?(?:function|const)\s+onRequestPatch\b/],
  ['DELETE', /\bexport\s+(?:async\s+)?(?:function|const)\s+onRequestDelete\b/],
  ['ALL', /\bexport\s+(?:async\s+)?(?:function|const)\s+onRequest\b/],
];

export function fileToRoute(relPath) {
  const norm = String(relPath || '').replace(/\\/g, '/').replace(/\.m?js$/i, '');
  const parts = norm.split('/').filter(Boolean);
  if (parts[parts.length - 1] === '_middleware') return { route: '/' + parts.slice(0, -1).join('/'), middleware: true };
  if (parts[parts.length - 1] === 'index') parts.pop();
  const mapped = parts.map((p) => (/^\[\[.+\]\]$/.test(p) ? '*' : /^\[.+\]$/.test(p) ? ':' + p.slice(1, -1) : p));
  return { route: '/' + mapped.join('/'), middleware: false };
}

export function analyzeSource(source) {
  const src = String(source || '');
  const methods = METHODS.filter(([, re]) => re.test(src)).map(([m]) => m);
  const bindings = KNOWN_BINDINGS.filter((b) => new RegExp('\\benv\\s*\\.\\s*' + b + '\\b').test(src));
  const imports = [];
  for (const m of src.matchAll(/\bfrom\s+['"](\.[^'"]+)['"]/g)) {
    const spec = m[1];
    if (!imports.includes(spec)) imports.push(spec);
  }
  return { methods, bindings, imports };
}

function walkJs(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walkJs(full, out);
    else if (/\.m?js$/i.test(name)) out.push(full);
  }
  return out;
}

export function introspectApp(functionsDir) {
  const files = walkJs(functionsDir).sort();
  const routes = [];
  const bindingCounts = Object.fromEntries(KNOWN_BINDINGS.map((b) => [b, 0]));
  for (const full of files) {
    const rel = relative(functionsDir, full).replace(/\\/g, '/');
    const { route, middleware } = fileToRoute(rel);
    const info = analyzeSource(readFileSync(full, 'utf8'));
    for (const b of info.bindings) bindingCounts[b] = (bindingCounts[b] || 0) + 1;
    routes.push({ file: rel, route, middleware, ...info });
  }
  const activeBindings = Object.fromEntries(Object.entries(bindingCounts).filter(([, n]) => n > 0));
  return {
    summary: {
      totalFiles: routes.length,
      routeCount: routes.filter((r) => !r.middleware).length,
      middlewareCount: routes.filter((r) => r.middleware).length,
      bindings: activeBindings,
    },
    routes,
  };
}

const nodeId = (prefix, s) => prefix + '_' + String(s).replace(/[^a-zA-Z0-9]/g, '_');

export function toMermaid(graph, { limit = 30 } = {}) {
  const lines = ['flowchart LR'];
  const list = (graph && Array.isArray(graph.routes) ? graph.routes : []).filter((r) => !r.middleware).slice(0, Math.max(1, Number(limit) || 30));
  const seen = new Set();
  for (const r of list) {
    const rId = nodeId('R', r.route);
    const label = r.route + (r.methods.length ? ' [' + r.methods.join(',') + ']' : '');
    if (!seen.has(rId)) { lines.push('  ' + rId + '["' + label + '"]'); seen.add(rId); }
    for (const b of r.bindings) {
      const bId = nodeId('B', b);
      if (!seen.has(bId)) { lines.push('  ' + bId + '[("' + b + '")]'); seen.add(bId); }
      lines.push('  ' + rId + ' --> ' + bId);
    }
    for (const imp of r.imports.slice(0, 3)) {
      const base = posix.basename(imp);
      const lId = nodeId('L', base);
      if (!seen.has(lId)) { lines.push('  ' + lId + '["' + base + '"]'); seen.add(lId); }
      lines.push('  ' + rId + ' --> ' + lId);
    }
  }
  return lines.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const dir = fileURLToPath(new URL('../void-live-deploy/functions', import.meta.url));
  const graph = introspectApp(dir);
  if (args.includes('--mermaid')) {
    const limIdx = args.indexOf('--limit');
    console.log(toMermaid(graph, { limit: limIdx >= 0 ? Number(args[limIdx + 1]) : 30 }));
  } else {
    console.log(JSON.stringify(graph.summary, null, 2));
  }
}

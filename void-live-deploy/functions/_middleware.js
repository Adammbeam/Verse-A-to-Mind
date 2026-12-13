// Full pages (a trailing slash or an html file) answer with Uni unless the visitor is the owner, on Multi, or holds a Uni pass.
// Home, APIs, assets, legal pages, checkout and health checks are not gated. A Stripe key Stripe will not accept leaves every page open.
import { gatedPath, liveState, passage, screen, gateHeaders, parseRedirects, redirectTo } from '../lib/page-pass.js';
import { ownerOnlyPath, ownerGate } from '../lib/owner-gate.js';
import { movedTo } from '../lib/versus-moved.js';
import { navRedirect } from '../lib/verse-shell.js';

export const PAGES_HOST = 'a-to-mind.pages.dev';
let redirects = null;
async function table(env, request) {
  if (redirects) return redirects;
  if (!env || !env.ASSETS) return new Map();
  try {
    const res = await env.ASSETS.fetch(new Request(new URL('/_redirects', request.url)));
    if (res && res.ok) redirects = parseRedirects(await res.text());
  } catch (_) { redirects = new Map(); }
  return redirects;
}
function opened(res) {
  const headers = new Headers(res.headers);
  headers.set('cache-control', 'private, no-store');
  headers.set('x-verse-gate', 'open');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

export async function onRequest(ctx) {
  const { request, env, next } = ctx;
  const url = new URL(request.url);
  // the project's own pages.dev address serves the same site: send it to the real domain, so there is one address and one gate
  if (url.hostname === PAGES_HOST && /^(GET|HEAD)$/.test(request.method)) return new Response(null, { status: 301, headers: { location: 'https://a-to-mind.com' + url.pathname + url.search, 'cache-control': 'no-store' } });
  const moved = /^(GET|HEAD)$/.test(request.method) && movedTo(url.pathname, url.search); // old addresses that moved into Versus: the query stays (lib/versus-moved.js)
  if (moved) return new Response(null, { status: moved.status, headers: { location: new URL(moved.to, url.origin).href, 'cache-control': 'no-store' } });
  const alias = /^(GET|HEAD)$/.test(request.method) && navRedirect(url.pathname, url.search); // header aliases such as /dashboard/ and /agents/, even when a later _redirects rule is not applied
  if (alias) return new Response(null, { status: alias.status, headers: { location: new URL(alias.to, url.origin).href, 'cache-control': 'no-store' } });
  if (ownerOnlyPath(url.pathname)) { // files that name the sites Versus is measured against: the owner only (lib/owner-gate.js)
    if (!/^(GET|HEAD)$/.test(request.method) || !(await ownerGate(request, env))) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
    const res = await next(), headers = new Headers(res.headers);
    headers.set('cache-control', 'private, no-store');
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
  }
  if (!/^(GET|HEAD)$/.test(request.method) || !gatedPath(url.pathname)) return next();
  const hop = redirectTo(await table(env, request), url.pathname, url.search);
  if (hop) return new Response(null, { status: hop.status, headers: { location: new URL(hop.to, url.origin).href } });
  const live = await liveState(env);
  if (!live.on) return next();
  if (await passage(request, env)) return opened(await next());
  const probed = await next();
  if (probed.status === 404 || (probed.status >= 300 && probed.status < 400)) return probed;
  try { if (probed.body && probed.body.cancel) await probed.body.cancel(); } catch (_) {}
  if (request.method === 'HEAD') return new Response(null, { status: 200, headers: gateHeaders() });
  return new Response(screen(live, url.pathname + url.search), { status: 200, headers: gateHeaders() });
}

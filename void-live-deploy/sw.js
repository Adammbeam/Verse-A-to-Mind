// Verse's service worker: lets the installed app open offline. Network first, always,
// so every deploy shows up on the next load; the cache is only a fallback. /api is never touched.
const CACHE = 'void-shell-v2';
const SHELL = ['/', '/manifest.webmanifest', '/icon-192.png', '/icon.svg', '/skills/index.json', '/verse.css', '/verse-shell.js', '/verse-field.js'];
// the one-tool pages open offline too (owner, 2026-10-24: the tower gate measures offline): each page is kept under its own path, with the
// modules its generated modulepreload block names (tools/preload.mjs), fetched once at install
const TOOLS = ['/bots/', '/agent/', '/photos/', '/brain/', '/progress/', '/ledger/', '/autopilot/', '/stopwatch/', '/word-count/', '/color/', '/base64/', '/convert/', '/password/', '/random/', '/flip/', '/stl/', '/calculator/', '/vat/', '/time/', '/weather/', '/local/', '/translate/', '/recipes/', '/markets/', '/metronome/', '/arcade/', '/paint/', '/emojis/', '/emoji-combos/', '/tournaments/', '/prizes/', '/hosting/', '/identity/', '/cpan/', '/books/', '/podcasts/', '/scores/', '/fantasy/', '/calendar/', '/notes/', '/generators/', '/boards/', '/fanfic/', '/team/', '/learn-to-draw/', '/converter/', '/rap/', '/news/', '/journal/', '/image/', '/video/', '/pdf/', '/kanban/', '/g/', '/is-it/christmas', '/tools/', '/emojis/everywhere/', '/color/colour-picker-tool/'];
// any /is-it/<day> page (not its .rss or .json) is kept under its own path once visited
// the pages whose own module files (/generators/<page>/app.js, /image/app.js) are kept like /lib/ code: the page itself is shelled at install
// with every other kept page (see KEPT below), and its modules are kept the first time it loads under the worker
// the six music pages (2026-10-26) are kept the first time each is opened, with their app.js, for the same reason
// the flights pages (2026-10-26) are kept the first time each is opened, with their app.js and the airport list
// the jobs pages (2026-10-26) likewise, with their app.js and the listings snapshot
// Verse raps (2026-10-29, /rap/) likewise: its app.js and lib/rap.js and lib/rap-stage.js are kept, so a shared rap opens and performs offline
// the drawing course (2026-10-29, /learn-to-draw/) is a tool page too: its app.js and lib/drawing-drills.js are kept like the others, so the drills work offline
// Verse Brain full screen (2026-10-30, /brain/) likewise: its app.js kept like the others, and the brain code is kept as /skills/ and /lib/ are; what it learns stays on this device
// the fan-fiction archive (2026-10-29, owner: "all the pages are supposed to be able to work together") is a tool page like /boards/, its app.js kept like the others
// the file converter (2026-10-29, /converter/) likewise: its app.js kept like the others, so the converters work offline; no file is ever kept
// the team chat (2026-10-29, /team/) likewise: its app.js kept like the others; its messages are members-only and never kept (/api is not touched)
// the STL checker (2026-10-29, asked by Verse) likewise: its app.js and lib/stl-check.js are kept, so a file can be checked offline
// the research journal (2026-11-07, /journal/) likewise: its engine lib/journal.js is kept like the other /lib/ code, and the papers it read
// are kept by the page itself on this device, so an offline visit still shows the last papers it read
// the store (2026-10-26, owner: "need a /store page that beats amazons") likewise; its catalogue is kept by the page itself in localStorage, so an offline visit still shows every product and the cart
const LATER = ['/store/', '/jobs/', '/flights/', '/music/', '/piano/', '/tuner/', '/bpm/', '/chords/', '/generators/make/', '/generators/chat/', '/generators/story/', '/generators/forum/'];
// Every page the site keeps — TOOLS and LATER alike — is pre-cached as a THIN HTML SHELL at install (owner, 2026-10-26: the offline class
// deletion). A LATER page used to be kept only on its first open, so the gate's fresh context could lose the race and read 0 offline while
// the page passed here every time: two floors stalled on exactly that, and 33 pages carried the risk. The shells are HTML only, which is what
// makes this cheap (the 2026-10-25 install slowdown was MODULES); a page's modules are still kept the first time it loads under the worker.
const KEPT = TOOLS.concat(LATER);
const isTool = (p) => KEPT.includes(p) || /^\/is-it\/[a-z0-9-]+$/.test(p);
const pageCode = (p) => /^\/paint\/(?:app\.js|templates\/[a-z-]+\.json)$/.test(p) || /^\/(?:generators\/[a-z]+\/app|image\/(?:app|layers)|video\/app|photos\/app|scores\/(?:app|more|sports|reports|gfx)|(?:sports|fantasy)\/(?:app|boot)|(?:music|metronome|piano|tuner|bpm|chords)\/app|(?:pdf|kanban|flights|jobs|ledger|fanfic|team|learn-to-draw|converter|rap|stl|brain)(?:\/[a-z]+)?\/app)\.js$/.test(p) || p === '/flights/airports.json' || p === '/jobs/snapshot.json' || p === '/flights/routes.json';
// the install keeps each tool page itself and nothing more (2026-10-25: with 21 pages, fetching every page's modules at install took longer than the
// gate's wait, and Verse's own pages read 0 offline); a page's modules are kept the first time they load under the worker (the fetch handler below),
// and a page opened offline before that still shows itself from its own HTML
const keepTool = (c, t) => fetch(t).then((res) => (res.ok ? c.put(t, res) : null)).catch(() => {});
// A few pages at a time, not every kept page at once. The site tester loads the home three at a time and times the
// load event (1200 ms, tools/site-test.json). Install used to open all of TOOLS and LATER together (about 120
// fetches). Three testers doing that filled the link, and "how much do i need to save a month to have 1 million
// in 30 years at 7%" measured 1482 ms on the faster of two loads (issue #2296). The worker still activates only
// after every page is kept, so the offline gate (it waits on serviceWorker.ready) still sees them.
const PREFETCH_AT_ONCE = 8;
async function keepBatched(c, urls) {
  for (let i = 0; i < urls.length; i += PREFETCH_AT_ONCE) await Promise.all(urls.slice(i, i + PREFETCH_AT_ONCE).map((t) => keepTool(c, t)));
}
// the files a kept page fetches that are neither its HTML nor a modulepreload: /paint/ asks for its paintings by fetch and /emojis/
// imports the closed list directly, so neither arrives through keepWhole — and a page that shows itself but cannot draw is offline 0
// (the gate's own reading: paint measured 0 against an ideal of 1 until these were kept)
const EXTRA = ['/paint/app.js', '/paint/templates/index.json', '/paint/templates/wave.json', '/paint/templates/starry.json', '/lib/emoji.js'];

// a tool page and the modules it preloads: kept for the pages open when the worker takes over, so the page that installed it works offline
// on its very next load (2026-10-25: /color/ reloaded offline showed its shell with no colour, its modules never kept)
const keepWhole = (c, t) => fetch(t).then((res) => (res.ok ? res.clone().text().then((h) => c.put(t, res).then(() => c.addAll([...h.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map((m) => m[1])))) : null)).catch(() => {});
// 3D files (vendored three.js, models, textures) never change under the same name: a new version gets a new path.
// They are cache first, in their own cache that survives shell updates, so a chess set downloads once.
const CACHE_3D = 'void-3d-v2'; // v2: v1 could hold the page's HTML under a vendor path (below), so it is dropped on activate
// the scores page's own answers (owner, 2026-10-26: the offline reload must show the last scoreboard from the worker, not only from localStorage): network first,
// the last good JSON kept per address and served when the network is cut or answers an error; nothing else under /api/ is ever touched
const CACHE_SCORES = 'void-scores-v1';
const is3d = (p) => p.startsWith('/vendor/') || p.startsWith('/models/');

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    await c.addAll(SHELL).catch(() => {});
    await keepBatched(c, KEPT);
    await keepBatched(c, EXTRA);
  }).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== CACHE_3D && k !== CACHE_SCORES).map((k) => caches.delete(k)))).then(() => self.clients.claim())
    .then(() => self.clients.matchAll({ type: 'window' })).then((cs) => caches.open(CACHE).then((c) => Promise.all(cs.map((x) => new URL(x.url).pathname).filter(isTool).map((t) => keepWhole(c, t))))).catch(() => {}));
});
// The home page and the shell pages are open in other pull requests, so the nav is added here on the way to the
// browser (lib/verse-shell.js dressHtml is the same edit). A page that already has the shell script is left alone.
const DRESS = new Set(['/', '/team/', '/bots/', '/agent/', '/films/', '/treasury/', '/scoreboard/', '/security/', '/limits/', '/contribute/']);
function dress(res, path) {
  if (!res || res.status !== 200 || !/text\/html/.test(res.headers.get('content-type') || '')) return Promise.resolve(res);
  // the UniVerse screen is not the page: a nav drawn on it ran the shell once, and the owner's page swapped in after it had no bar (2026-11-20)
  if (res.headers.get('x-verse-gate') === 'uni') return Promise.resolve(res);
  const p = !path || path === '/' ? '/' : (path.endsWith('/') ? path : path + '/');
  if (!DRESS.has(p)) return Promise.resolve(res);
  return res.clone().text().then((html) => {
    if (!html || html.includes('/verse-shell.js') || !html.includes('</body>')) return res;
    let out = html.includes('/verse.css') ? html : html.replace('</head>', '<link rel="stylesheet" href="/verse.css">\n</head>');
    const field = p === '/' ? '<script type="module" src="/verse-field.js"></script>\n' : '';
    out = out.replace('</body>', '<script type="module" src="/verse-shell.js"></script>\n' + field + '</body>');
    const headers = new Headers(res.headers);
    headers.delete('content-length');
    return new Response(out, { status: res.status, statusText: res.statusText, headers });
  }).catch(() => res);
}
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method === 'GET' && url.origin === location.origin && url.pathname === '/api/scores') {
    e.respondWith(fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE_SCORES).then((c) => c.put(req, copy)).catch(() => {}); return res; } return caches.open(CACHE_SCORES).then((c) => c.match(req)).then((r) => r || res); })
      .catch(() => caches.open(CACHE_SCORES).then((c) => c.match(req)).then((r) => r || Response.error())));
    return;
  }
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  if (is3d(url.pathname)) {
    // a missing file comes back as the page's HTML with a 200 (the site's fallback), and a cache first copy of that would break
    // every 3D board for that browser for good (issue #1114): only a real file is kept, and a kept HTML copy is dropped and refetched
    const real = (res) => res && res.ok && res.status === 200 && !/text\/html/.test(res.headers.get('content-type') || '');
    e.respondWith(caches.open(CACHE_3D).then((c) => c.match(req).then((hit) => {
      if (real(hit)) return hit;
      if (hit) c.delete(req);
      return fetch(req).then((res) => { if (real(res)) c.put(req, res.clone()); return res; });
    })));
    return;
  }
  const nav = req.mode === 'navigate';
  const code = url.pathname.startsWith('/skills/') || url.pathname.startsWith('/lib/') || pageCode(url.pathname);
  // every other script of the site (a page's own app.js and what it imports, a /lab/ page's app.js) is asked again of the server too, for the
  // same 4-hour reason (2026-10-29: a returning browser ran an old /fanfic/app.js under a new page), and is never kept: offline it falls back
  // to whatever copy the browser's own cache holds. /visit.js keeps its day in the cache (_headers), and /vendor/ files never change.
  // The answer goes back marked no-cache: with the server's 4 hours on it, the tab's memory cache ran the old file on the next reload without
  // asking the worker at all (tools/fresh-scripts.test.mjs).
  const asked = (res) => { if (!res || !res.ok) return res; const h = new Headers(res.headers); h.set('cache-control', 'no-cache'); return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h }); };
  if (!nav && !code && /\.m?js$/.test(url.pathname) && url.pathname !== '/visit.js') {
    e.respondWith(fetch(new Request(req, { cache: 'no-cache' })).catch(() => fetch(new Request(req, { cache: 'force-cache' }))).then(asked).catch(() => Response.error()));
    return;
  }
  if (!nav && !code && !SHELL.includes(url.pathname)) return;
  // skill and card code is re-checked with the server on every load (owner, 2026-10-22: the films card still read "VERSE F   I   LMS"
  // hours after the fix): Cloudflare stretches .js browser caching to 4 hours whatever _headers says, so a plain fetch kept the old file.
  // An unchanged file costs a 304; a deploy reaches a returning visitor on the next load. Its answer goes back marked no-cache too, as above
  // (2026-10-30: a returning tab ran an old /metronome/app.js after a deploy, from its memory cache, until the tab was new).
  // the shell's own files (the mark, the app icon, the manifest, verse.css, the skills index) are asked again too (2026-11-06: after the new
  // mark shipped, a returning browser still drew the old oval from /icon.svg in its HTTP cache): an unchanged file costs a 304
  const again = code || (!nav && url.pathname !== '/' && SHELL.includes(url.pathname));
  e.respondWith(fetch(again ? new Request(req, { cache: 'no-cache' }) : req).then((r) => (again ? asked(r) : r)).then((res) => {
    // only the front page is the offline fallback for a navigation; /handoff or /surface never replaces it
    const tool = nav && isTool(url.pathname);
    if (res.ok && (!nav || tool || (url.pathname === '/' && /text\/html/.test(res.headers.get('content-type') || '')))) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(tool ? url.pathname : nav ? '/' : req, copy)); }
    return nav ? dress(res, url.pathname) : res;
  }).catch(() => (nav && isTool(url.pathname) ? caches.match(url.pathname).then((r) => r || caches.match('/')) : caches.match(nav ? '/' : req)).then((r) => (r ? dress(r, url.pathname) : Response.error()))));
});
// A build note for the installed app. The same worker already runs inside the Android app, so a push shows as Verse there.
self.addEventListener('push', (e) => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; } catch (_) {}
  const title = typeof data.title === 'string' && data.title ? data.title.slice(0, 80) : 'Verse';
  const body = typeof data.body === 'string' && data.body ? data.body.slice(0, 400) : 'A new build went live.';
  const url = typeof data.url === 'string' && data.url.startsWith('/') && !data.url.startsWith('//') && /^\/[a-z0-9/_?.=-]*$/i.test(data.url) ? data.url : '/updates/';
  const tag = typeof data.tag === 'string' && data.tag ? data.tag.slice(0, 80) : 'verse-build';
  e.waitUntil(self.registration.showNotification(title, { body, icon: '/icon-192.png', badge: '/icon-192.png', tag, renotify: true, data: { url } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/updates/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    for (const c of cs) { if (new URL(c.url).pathname === url && 'focus' in c) return c.focus(); }
    return self.clients.openWindow ? self.clients.openWindow(url) : undefined;
  }));
});

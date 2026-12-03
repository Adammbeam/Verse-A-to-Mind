// Visit beacon, fresh scripts, Verse Brain, and page-fade handling.
(function () {
  var d = document, w = navigator.serviceWorker;
  var swallow = function () {}, quiet = function (t) { if (!t) return; ['finished', 'ready', 'updateCallbackDone'].forEach(function (k) { var p = t[k]; if (p && p.catch) p.catch(swallow); }); };
  var skipFade = false;
  addEventListener('click', function (e) { var a = e.target && e.target.closest && e.target.closest('a[href]'); if (!a || a.target || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; try { var u = new URL(a.href, location.href); if (u.origin === location.origin && (u.searchParams.has('q') || u.searchParams.has('ask'))) skipFade = true; } catch (_) {} }, true);
  addEventListener('pageswap', function (e) { quiet(e.viewTransition); if (skipFade && e.viewTransition && e.viewTransition.skipTransition) { try { e.viewTransition.skipTransition(); } catch (_) {} } skipFade = false; });
  addEventListener('pagereveal', function (e) { quiet(e.viewTransition); skipFade = false; });
  addEventListener('unhandledrejection', function (e) { var m = e.reason && (e.reason.message || e.reason); if (typeof m === 'string' && /^Transition was (skipped|aborted)/.test(m)) e.preventDefault(); });
  var after = function (ms, f) {
    var run = function () { setTimeout(f, ms); }, loaded = function () { d.readyState == 'complete' ? run() : addEventListener('load', run, { once: true }); };
    d.prerendering ? d.addEventListener('prerenderingchange', loaded, { once: true }) : loaded();
  };
  // Who visits Verse: one count per page load (functions/api/visit.js). Only on a-to-mind.com.
  if (/(^|\.)a-to-mind\.com$/.test(location.hostname) && navigator.sendBeacon) after(0, function () {
    var r = ''; try { r = d.referrer ? new URL(d.referrer).hostname : ''; } catch (_) {}
    navigator.sendBeacon('/api/visit', JSON.stringify({ p: location.pathname, r: r, w: navigator.webdriver ? 1 : 0 }));
  });
  // No worker: 2s after load, re-fetch cached scripts (.js kept 4h). A first visit downloads each file once.
  if (!(w && w.controller)) after(2000, function () { var s = {}; performance.getEntriesByType('resource').forEach(function (e) {
    var u = new URL(e.name), p = u.pathname; if (u.origin != location.origin || !/\.m?js$/.test(p) || p == '/visit.js' || !p.indexOf('/vendor/') || s[p] || e.transferSize || !e.decodedBodySize) return;
    s[p] = 1; fetch(u.href, { cache: 'no-cache' }).catch(function () {}); }); }); // void-review: ok (offline)
  // Verse Brain on every page: lib/brain-everywhere.js (window.verseBrain), after load
  after(1500, function () { var s = d.createElement('script'); s.type = 'module'; s.src = '/lib/brain-everywhere.js'; d.head.appendChild(s); });
  // modes on the page that already covers the job (notes, photo details, weather)
  after(0, function () {
    var p = location.pathname, q = location.search;
    var photos = p.indexOf('/photos') === 0 && (p.indexOf('/photos/exif') === 0 || p.indexOf('/photos/details') === 0 || /(?:^|[?&])tab=info(?:&|$)/.test(q) || /(?:^|[?&])mode=provenance(?:&|$)/.test(q));
    if (p.indexOf('/notes') !== 0 && p.indexOf('/weather') !== 0 && !photos) return;
    var s = d.createElement('script'); s.type = 'module'; s.src = '/lib/watched-modes.js'; d.head.appendChild(s);
  });
})();

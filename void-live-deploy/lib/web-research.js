// Web research (search, extract, map, crawl) using free official APIs (Wikipedia, Wikidata, RSS/Atom, sitemaps)
// and Verse's existing SSRF-safe HTML extractor (lib/translate-web.js). No paid keys, no bot-block or captcha bypass.
// Tests: tools/web-research.test.mjs.
import { checkUrl, extract, fetchPage, TIMEOUT_MS, MAX_HOPS } from './translate-web.js';

const UA = 'Verse/1 (https://a-to-mind.com; polite read-only web research)';
const WIKI_API = 'https://en.wikipedia.org/w/api.php';
const WIKIDATA_API = 'https://www.wikidata.org/w/api.php';
const MAX_XML_BYTES = 512000;
const CHALLENGE_RE = /checking your browser|just a moment|attention required|verify you are human|captcha/i;

const stripTags = (s) => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

async function fetchTextSafe(rawUrl, { accept = 'application/xml,text/xml,text/plain;q=0.9', fetchFn = fetch } = {}) {
  let u = checkUrl(rawUrl);
  for (let hop = 0; ; hop++) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    let r;
    try { r = await fetchFn(u.href, { redirect: 'manual', signal: ctl.signal, headers: { accept, 'user-agent': UA } }); }
    catch (_) { clearTimeout(timer); return { ok: false, status: 0, reason: ctl.signal.aborted ? 'timeout' : 'unreachable', url: u.href }; }
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
      clearTimeout(timer);
      if (hop >= MAX_HOPS) return { ok: false, status: r.status, reason: 'too many redirects', url: u.href };
      try { u = checkUrl(new URL(r.headers.get('location'), u).href); } catch (e) { return { ok: false, status: 0, reason: e.message, url: u.href }; }
      continue;
    }
    try {
      if (r.status === 403 || r.status === 429 || r.status === 503) return { ok: false, status: r.status, reason: 'blocked or rate-limited (' + r.status + ')', url: u.href };
      if (!r.ok) return { ok: false, status: r.status, reason: 'http ' + r.status, url: u.href };
      const text = (await r.text()).slice(0, MAX_XML_BYTES);
      return { ok: true, status: r.status, url: u.href, text };
    } finally { clearTimeout(timer); }
  }
}

export function parseRobots(text) {
  const disallow = [], sitemaps = [];
  let inStar = false;
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) continue;
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line);
    if (!m) continue;
    const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === 'user-agent') inStar = v === '*' || /verse/i.test(v);
    else if (k === 'disallow' && inStar && v) disallow.push(v);
    else if (k === 'sitemap' && /^https?:\/\//i.test(v)) sitemaps.push(v);
  }
  return { disallow, sitemaps };
}

export function isDisallowed(pathname, rules) {
  const p = String(pathname || '/');
  return (rules || []).some((r) => r === '/' || (r && p.startsWith(r)));
}

export function parseFeed(xml, limit = 10) {
  const items = [], s = String(xml || '');
  const entryRe = /<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  for (const m of s.matchAll(entryRe)) {
    if (items.length >= limit) break;
    const body = m[2];
    const title = stripTags((/<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(body) || [])[1] || '');
    const linkTag = /<link\b[^>]*href=["']([^"']+)["'][^>]*\/?>/i.exec(body);
    const linkText = /<link\b[^>]*>([\s\S]*?)<\/link>/i.exec(body);
    const url = stripTags((linkTag && linkTag[1]) || (linkText && linkText[1]) || '');
    const snippet = stripTags((/<(?:description|summary|content)\b[^>]*>([\s\S]*?)<\/(?:description|summary|content)>/i.exec(body) || [])[1] || '').slice(0, 260);
    if (title && /^https?:\/\//i.test(url)) items.push({ title, url, snippet, source: 'rss' });
  }
  return items;
}

export function parseSitemap(xml, limit = 100) {
  const locs = [], childSitemaps = [], s = String(xml || '');
  const isIndex = /<sitemapindex\b/i.test(s);
  for (const m of s.matchAll(/<loc\b[^>]*>([\s\S]*?)<\/loc>/gi)) {
    const url = stripTags(m[1]);
    if (!/^https?:\/\//i.test(url)) continue;
    if (isIndex) { if (childSitemaps.length < 5) childSitemaps.push(url); }
    else { if (locs.length < limit) locs.push(url); }
  }
  return { locs, childSitemaps };
}

export function blocksToMarkdown(extracted, maxChars = 16000) {
  const out = [];
  if (extracted.title) out.push('# ' + extracted.title);
  for (const b of extracted.blocks || []) {
    out.push(b.h ? '#'.repeat(Math.min(6, b.h + 1)) + ' ' + b.text : b.text);
  }
  const full = out.join('\n\n');
  const truncated = full.length > maxChars || !!extracted.truncated;
  return { markdown: full.slice(0, maxChars), truncated };
}

export async function webSearch(query, { sources = ['wikipedia', 'wikidata'], feeds = [], limit = 8, fetchFn = fetch } = {}) {
  const q = String(query || '').trim().slice(0, 240);
  if (q.length < 2) return { ok: false, error: 'Give a search query of at least 2 characters.', results: [] };
  const cap = Math.max(1, Math.min(20, Number(limit) || 8));
  const results = [], used = [], qLower = q.toLowerCase();
  const terms = qLower.split(/\s+/).filter((t) => t.length > 1);

  if (sources.includes('wikipedia')) {
    const r = await fetchTextSafe(WIKI_API + '?action=query&list=search&format=json&srlimit=' + cap + '&srsearch=' + encodeURIComponent(q), { accept: 'application/json', fetchFn });
    if (r.ok) {
      used.push('wikipedia');
      try {
        const j = JSON.parse(r.text);
        for (const hit of (j && j.query && j.query.search) || []) {
          if (results.length >= cap) break;
          results.push({ title: String(hit.title || ''), url: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(String(hit.title || '').replace(/ /g, '_')), snippet: stripTags(hit.snippet || '').slice(0, 260), source: 'wikipedia' });
        }
      } catch (_) { /* ignore bad JSON */ }
    }
  }

  if (sources.includes('wikidata') && results.length < cap) {
    const left = cap - results.length;
    const r = await fetchTextSafe(WIKIDATA_API + '?action=wbsearchentities&language=en&format=json&limit=' + left + '&search=' + encodeURIComponent(q), { accept: 'application/json', fetchFn });
    if (r.ok) {
      used.push('wikidata');
      try {
        const j = JSON.parse(r.text);
        for (const hit of (j && j.search) || []) {
          if (results.length >= cap) break;
          if (!hit || !hit.id) continue;
          results.push({ title: String(hit.label || hit.id), url: 'https://www.wikidata.org/wiki/' + encodeURIComponent(String(hit.id)), snippet: String(hit.description || '').slice(0, 260), source: 'wikidata' });
        }
      } catch (_) { /* ignore bad JSON */ }
    }
  }

  for (const feedUrl of (Array.isArray(feeds) ? feeds.slice(0, 4) : [])) {
    if (results.length >= cap) break;
    let safe; try { safe = checkUrl(feedUrl); } catch (_) { continue; }
    const r = await fetchTextSafe(safe.href, { fetchFn });
    if (!r.ok) continue;
    used.push('rss');
    for (const item of parseFeed(r.text, 20)) {
      if (results.length >= cap) break;
      const hay = (item.title + ' ' + item.snippet).toLowerCase();
      if (!terms.length || terms.some((t) => hay.includes(t))) results.push(item);
    }
  }

  return { ok: true, query: q, sources: [...new Set(used)], results };
}

export async function webExtract(rawUrl, { maxChars = 16000, fetchFn = fetch } = {}) {
  let page;
  try { page = await fetchPage(rawUrl, fetchFn); }
  catch (e) { return { ok: false, error: e.message || 'could not fetch page' }; }
  if (CHALLENGE_RE.test(page.html.slice(0, 4000)) && page.html.length < 15000) {
    return { ok: false, error: 'page appears to be behind a bot check or challenge; stopped without bypassing' };
  }
  const ex = extract(page.html, page.url);
  const { markdown, truncated } = blocksToMarkdown(ex, Math.max(500, Math.min(40000, Number(maxChars) || 16000)));
  const words = markdown.split(/\s+/).filter(Boolean).length;
  return { ok: true, url: page.url, title: ex.title, lang: ex.lang, markdown, words, links: ex.links, truncated };
}

export async function webMap(rawUrl, { limit = 50, fetchFn = fetch } = {}) {
  let u; try { u = checkUrl(rawUrl); } catch (e) { return { ok: false, error: e.message, urls: [] }; }
  const cap = Math.max(1, Math.min(100, Number(limit) || 50));
  const origin = u.origin;
  const robotsRes = await fetchTextSafe(origin + '/robots.txt', { accept: 'text/plain', fetchFn });
  const robots = robotsRes.ok ? parseRobots(robotsRes.text) : { disallow: [], sitemaps: [] };
  const sitemapUrls = robots.sitemaps.length ? robots.sitemaps.slice(0, 3) : [origin + '/sitemap.xml'];
  const found = new Set();

  for (const sm of sitemapUrls) {
    if (found.size >= cap) break;
    const r = await fetchTextSafe(sm, { fetchFn });
    if (!r.ok) continue;
    const parsed = parseSitemap(r.text, cap);
    for (const loc of parsed.locs) {
      if (found.size >= cap) break;
      try { const lu = checkUrl(loc); if (lu.origin === origin && !isDisallowed(lu.pathname, robots.disallow)) found.add(lu.href); } catch (_) { /* skip */ }
    }
    for (const child of parsed.childSitemaps) {
      if (found.size >= cap) break;
      const cr = await fetchTextSafe(child, { fetchFn });
      if (!cr.ok) continue;
      for (const loc of parseSitemap(cr.text, cap).locs) {
        if (found.size >= cap) break;
        try { const lu = checkUrl(loc); if (lu.origin === origin && !isDisallowed(lu.pathname, robots.disallow)) found.add(lu.href); } catch (_) { /* skip */ }
      }
    }
  }

  let source = 'sitemap';
  if (!found.size) {
    source = 'links';
    const ex = await webExtract(u.href, { maxChars: 4000, fetchFn });
    if (!ex.ok) return { ok: false, error: ex.error, origin, urls: [] };
    found.add(ex.url);
    for (const l of ex.links || []) {
      if (found.size >= cap) break;
      try { const lu = checkUrl(l.url); if (lu.origin === origin && !isDisallowed(lu.pathname, robots.disallow)) found.add(lu.href); } catch (_) { /* skip */ }
    }
  }

  return { ok: true, origin, source, disallowed: robots.disallow, urls: [...found] };
}

export async function webCrawl(rawUrl, { maxPages = 5, maxDepth = 1, maxChars = 6000, fetchFn = fetch } = {}) {
  let start; try { start = checkUrl(rawUrl); } catch (e) { return { ok: false, error: e.message, pages: [] }; }
  const pageCap = Math.max(1, Math.min(10, Number(maxPages) || 5));
  const depthCap = Math.max(0, Math.min(2, Number.isFinite(Number(maxDepth)) ? Number(maxDepth) : 1));
  const robotsRes = await fetchTextSafe(start.origin + '/robots.txt', { accept: 'text/plain', fetchFn });
  const robots = robotsRes.ok ? parseRobots(robotsRes.text) : { disallow: [], sitemaps: [] };

  const queue = [{ url: start.href, depth: 0 }], seen = new Set([start.href]), pages = [], skipped = [];
  while (queue.length && pages.length < pageCap) {
    const cur = queue.shift();
    let cu; try { cu = new URL(cur.url); } catch (_) { continue; }
    if (isDisallowed(cu.pathname, robots.disallow)) { skipped.push({ url: cur.url, reason: 'disallowed by robots.txt' }); continue; }
    const res = await webExtract(cur.url, { maxChars, fetchFn });
    if (!res.ok) { skipped.push({ url: cur.url, reason: res.error }); continue; }
    pages.push({ url: res.url, depth: cur.depth, title: res.title, markdown: res.markdown, words: res.words, linksCount: res.links.length, truncated: res.truncated });
    if (cur.depth < depthCap) {
      for (const l of res.links || []) {
        if (seen.size >= pageCap * 4) break;
        try {
          const lu = checkUrl(l.url);
          if (lu.origin === start.origin && !seen.has(lu.href)) { seen.add(lu.href); queue.push({ url: lu.href, depth: cur.depth + 1 }); }
        } catch (_) { /* ignore non-public links */ }
      }
    }
  }
  return { ok: true, origin: start.origin, pages, skipped };
}

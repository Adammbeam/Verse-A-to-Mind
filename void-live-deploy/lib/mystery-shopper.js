// Stranger walk on the automations clock. GET only, no cookie, no payment. Ranked findings go on void_queue.
import { ownerOnlyPath } from './owner-gate.js';
import { alertOwner } from './build-notice.js';
import { ensureTables, newSession, newUserId } from './void-me.js';
import { ownerAccount } from './guard.js';
export const SHOP_EVERY = 6 * 60 * 60 * 1000;
export const SLOW_MS = 2500;
const SITE = 'https://a-to-mind.com';
export const GAMES = Object.freeze(['/games/adventure/', '/games/baseball/', '/games/bowling/', '/games/bulbglow/', '/games/climb/', '/games/speedway/', '/games/cubes/', '/games/parlor/', '/games/color-match/', '/games/comet-chase/', '/games/dim-void/', '/games/jrpg/', '/games/kaypro/', '/games/maze-dash/', '/games/memory-pairs/', '/games/merge-void/', '/games/null-sweep/', '/games/number-climb/', '/games/orbit-arena/', '/games/orbit-catch/', '/games/pong/', '/games/patience/', '/games/ridge-duel/', '/games/quick-hands/', '/games/roguelike/', '/games/sky-guard/', '/games/skyway/', '/games/snake/', '/games/stack-tower/', '/games/star-tap/', '/games/starcode/', '/games/starfall-stacks/', '/games/verse/', '/games/void-breaker/']);
const WIDTHS = Object.freeze([
  { id: 'desktop', ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 VerseShopper/1' },
  { id: 'phone', ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1 VerseShopper/1' },
]);
const LEAD = { broken: 'Fix this break a stranger hits: ', friction: 'Smooth this for a stranger: ', missing: 'Add what a stranger would expect: ' };
const PROBES = ['/team/', '/members/', '/updates/', '/vault/', '/admin/', '/shopper/'];
const APIS = ['/api/mine', '/api/review', '/api/build-updates'];
const ownerArea = (path) => ownerOnlyPath(path) || /^\/(updates|vault|admin)(\/|$)/.test(path) || path === '/api/build-updates';
const RANK = { broken: 0, friction: 1, missing: 2 };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const strip = (html) => String(html || '').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
export const checkoutSeen = (html) => /id=["']pay["']/.test(html) || /<button[^>]*>\s*checkout\s*<\/button>/i.test(html) || /<form[^>]*\baction=["'][^"']*checkout/i.test(html);
/** same-origin page paths from anchors. Pure. */
export function linksOf(html, base) {
  const out = [], origin = new URL(base).origin, re = /<a\b[^>]*\bhref\s*=\s*["']([^"'#]+)["']/gi;
  let m;
  while ((m = re.exec(html))) {
    let u; try { u = new URL(m[1], base); } catch (_) { continue; }
    if (u.origin !== origin || u.pathname === '/' || ownerOnlyPath(u.pathname) || u.pathname.startsWith('/api/')) continue;
    const p = u.pathname.endsWith('/') || /\.html$/i.test(u.pathname) ? u.pathname : '';
    if (p && !out.includes(p)) out.push(p);
  }
  return out;
}
export function formsOf(html) {
  const out = [], re = /<form\b([^>]*)>([\s\S]*?)<\/form>/gi;
  let m;
  while ((m = re.exec(html))) out.push({ action: (/action\s*=\s*["']([^"']*)["']/i.exec(m[1]) || [])[1] || '', method: ((/method\s*=\s*["']([^"']*)["']/i.exec(m[1]) || [])[1] || 'get').toLowerCase(), inputs: (m[2].match(/<(?:input|textarea|select)\b/gi) || []).length, labelled: /<label\b|aria-label=/i.test(m[2]) });
  return out;
}
/** every /games/<id>/ named in a page or a script. Pure. */
export function gamePaths(text) {
  const out = [];
  for (const m of String(text || '').matchAll(/\/games\/[a-z0-9-]+\/?/gi)) {
    const p = m[0].endsWith('/') ? m[0].toLowerCase() : m[0].toLowerCase() + '/';
    if (!out.includes(p)) out.push(p);
  }
  return out;
}
/** home, store, arcade, every public game, and every page linked from home or the arcade. Pure. */
export function walkPaths(homeHtml, arcadeHtml, extraHtml = '', base = SITE) {
  const linked = [...linksOf(homeHtml || '', base), ...linksOf(arcadeHtml || '', base)];
  const out = ['/', '/store/', '/store/receipt/', '/arcade/'];
  for (const p of [...GAMES, ...gamePaths((homeHtml || '') + '\n' + (arcadeHtml || '') + '\n' + (extraHtml || '')), ...linked]) {
    if (!p || !p.startsWith('/') || p.startsWith('//') || p.startsWith('/api/') || ownerOnlyPath(p)) continue;
    if (!out.includes(p)) out.push(p);
  }
  return out;
}
/** a lock is not a pass. Owner areas are reported and left locked. Pure. */
export function lockOf(v) {
  const html = String(v.html || ''), text = strip(html), title = (/<title[^>]*>([^<]*)</i.exec(html) || [])[1] || '';
  const owner = ownerArea(v.path);
  if (v.status === 401 || v.status === 403) return { kind: 'denied', owner, rank: 'broken' };
  if (v.gate === 'uni' || /name=["']verse-gate["'][^>]*content=["']uni["']/i.test(html)) return { kind: 'pass', owner, rank: v.path === '/' ? 'broken' : 'friction' };
  if (v.path !== '/' && /members only|sign in to continue|sign in (on |with |first)|not signed in|paste your member key/i.test(text.slice(0, 4000))) return { kind: 'signin', owner, rank: 'friction' };
  if (owner && (v.status === 404 || /^not (here|found)/i.test(title))) return { kind: 'owner', owner: true, rank: 'friction' };
  return null;
}
/** what one fetched page did wrong. Pure. A lock is never a pass. */
export function judgeVisit(v, who = 'stranger') {
  const out = [], add = (rank, tag, detail, keep) => out.push({ rank, tag, path: v.path, width: v.width, detail, keep: !!keep });
  if (!v.status) { add('broken', 'down', 'did not answer (' + (v.error || 'error') + ')'); return out; }
  const hit = lockOf(v);
  if (hit) {
    if (who === 'member' && hit.owner) return out;
    const word = hit.owner ? 'stays locked, owner area, left as it is' : 'a visitor would expect this open';
    add(hit.rank, 'locked', word + ' (' + hit.kind + ')', hit.owner);
    return out;
  }
  if (String(v.path || '').startsWith('/api/')) { if (v.status >= 400) add('broken', 'status', 'answered ' + v.status); return out; }
  if (v.status >= 400) { add('broken', 'status', 'answered ' + v.status); return out; }
  if (v.offsite) { add('friction', 'offsite', 'sends a stranger off the site'); return out; }
  if (v.gate === 'uni') add(v.path === '/' ? 'broken' : 'friction', 'gate', v.path === '/' ? 'shows the pass screen to a stranger' : 'shows the pass screen instead of the page');
  if (v.ms > SLOW_MS) add('friction', 'slow', 'took ' + v.ms + ' ms');
  const html = v.html || '', text = strip(html), title = (/<title[^>]*>([^<]*)</i.exec(html) || [])[1] || '';
  if (/not found|\b404\b/i.test(title) || /page not found|\b404 not found\b/i.test(text.slice(0, 500))) add('broken', 'notfound', 'reads as a not-found page');
  if (v.gate !== 'uni' && text.length < 40 && !/id=["']input["']/.test(html) && !/<canvas\b/i.test(html)) add('friction', 'empty', 'looks empty');
  if (!title.trim()) add('friction', 'title', 'has no title, so a stranger cannot tell what it is');
  if (v.width === 'phone' && !/<meta[^>]*name=["']viewport["']/i.test(html)) add('friction', 'viewport', 'has no viewport tag, so a phone may show a desktop page');
  for (const [tag, detail] of a11y(html)) add('friction', tag, detail);
  const err = text.match(/\b(?:Uncaught|SyntaxError|ReferenceError)\b/);
  if (err) add('broken', 'js', 'shows a script error (' + err[0] + ')');
  if (/\blorem ipsum\b|\bunder construction\b|\bTODO\b|\bFIXME\b/i.test(text)) add('friction', 'confusing', 'shows placeholder or unfinished text');
  return out;
}
const fold = (visits, who) => {
  const by = new Map();
  for (const v of visits) { if (!by.has(v.path)) by.set(v.path, []); by.get(v.path).push(v); }
  const findings = [], checks = [];
  for (const vs of by.values()) {
    const seen = new Map();
    for (const v of vs) {
      const items = judgeVisit(v, who);
      checks.push({ ok: items.length === 0 });
      for (const f of items) {
        const cur = seen.get(f.tag) || { ...f, widths: [] };
        cur.widths.push(v.width); seen.set(f.tag, cur);
      }
    }
    for (const f of seen.values()) findings.push({ rank: f.rank, tag: f.tag, keep: !!f.keep, path: f.path, why: f.path + ' (' + f.widths.join(', ') + '): ' + f.detail, build: (f.keep ? 'Reported only, left locked: ' : LEAD[f.rank]) + f.path + ': ' + f.detail });
  }
  return { findings, checks };
};
const gap = (rank, why) => ({ rank, why, build: LEAD[rank] + why });
/** cheap HTML checks. A missing alt, an unnamed control, a zoom lock, a short tap target. Pure. */
function a11y(html) {
  const h = String(html || '').slice(0, 250000), out = [];
  if (/<html\b/i.test(h) && !/<html\b[^>]*\blang=["'][a-z]/i.test(h)) out.push(['lang', 'the page has no language']);
  const vp = (/<meta\b[^>]*name=["']viewport["'][^>]*>/i.exec(h) || [''])[0];
  if (/user-scalable\s*=\s*["']?no|maximum-scale\s*=\s*["']?1(?:\.0)?(?:["'\s>]|$)/i.test(vp)) out.push(['zoom', 'the viewport blocks zoom']);
  if (/<img\b(?![^>]*\balt=)/i.test(h)) out.push(['alt', 'an image has no alt text']);
  if (nameless(h)) out.push(['name', 'a button or link has no accessible name']);
  if (formsOf(h).some((f) => f.inputs && !f.labelled)) out.push(['label', 'a form field has no label']);
  if (smallTap(h)) out.push(['tap', 'a tap target looks under 44px']);
  return out;
}
function nameless(html) {
  const re = /<(a|button)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
  let m, n = 0, i = 0;
  while ((m = re.exec(html)) && i++ < 40) {
    const named = /aria-label=["']\s*[^"']|aria-labelledby=["'][^"']+|title=["'][^"']+/i.test(m[2]) || /<img\b[^>]*\balt=["'][^"']+/i.test(m[3]) || strip(m[3]).length > 0;
    if (!named) n++;
  }
  return n;
}
async function waysIn(fetchFn, origin, width, homeHtml) {
  const code = async (path) => { try { return (await fetchFn(origin + path, { method: 'GET', redirect: 'manual', headers: { 'user-agent': width.ua, accept: '*/*' }, signal: AbortSignal.timeout(8000) })).status; } catch (_) { return 0; } };
  const miss = [];
  if ((await code('/rss/')) !== 200 && (await code('/feed.xml')) !== 200) miss.push('no RSS feed a visitor can follow');
  if ((await code('/feed.json')) !== 200) miss.push('no JSON feed a visitor can follow');
  if ((await code('/openapi.json')) !== 200 && !/openapi|\/docs\/api/i.test(homeHtml)) miss.push('no public API page a visitor can read');
  if (!/rel=["']manifest["']/i.test(homeHtml)) miss.push('no installable app prompt on the home page');
  return miss;
}
function smallTap(html) {
  const re = /<(?:a|button)\b[^>]*\bstyle=["']([^"']+)["']/gi;
  let m;
  while ((m = re.exec(html))) {
    const h = /(?:^|;)\s*(?:min-)?height:\s*(\d+)px/i.exec(m[1]), w = /(?:^|;)\s*(?:min-)?width:\s*(\d+)px/i.exec(m[1]);
    if ((h && +h[1] > 0 && +h[1] < 44) || (w && +w[1] > 0 && +w[1] < 44)) return 1;
  }
  return 0;
}
async function grab(fetchFn, url, width, origin, auth) {
  const t0 = Date.now();
  const headers = { 'user-agent': width.ua, accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8', 'cache-control': 'no-cache' };
  if (auth) headers.authorization = 'Bearer ' + auth;
  const init = { method: 'GET', redirect: 'manual', headers, signal: AbortSignal.timeout(8000) };
  try {
    let r = await fetchFn(url, init);
    if (r.status >= 300 && r.status < 400) {
      let next = null; try { next = new URL(r.headers.get('location') || '', url); } catch (_) { next = null; }
      if (!next || next.origin !== origin) return { status: r.status, ms: Date.now() - t0, html: '', gate: '', offsite: true };
      r = await fetchFn(next.href, init);
    }
    const html = r.status === 200 || r.status === 404 ? (await r.text()).slice(0, 900000) : '';
    return { status: r.status, ms: Date.now() - t0, html, gate: r.headers.get('x-verse-gate') || '', offsite: false };
  } catch (e) { return { status: 0, ms: Date.now() - t0, html: '', gate: '', offsite: false, error: String((e && e.name) || 'error') }; }
}
async function pool(items, n, fn) {
  const out = [];
  for (let i = 0; i < items.length; i += n) out.push(...await Promise.all(items.slice(i, i + n).map(fn)));
  return out;
}
/** the walk. fetchFn is injected; it is only ever called with GET and no cookie. auth is a member session, never an owner key. */
export async function runShopper(fetchFn, site = SITE, now = Date.now(), opt = {}) {
  const auth = (opt && opt.auth) || '', who = (opt && opt.who) || 'stranger';
  const origin = new URL(site).origin, desktop = WIDTHS[0], phone = WIDTHS[1];
  const open = (path, w) => grab(fetchFn, origin + path, w, origin, auth);
  const first = await pool(['/', '/arcade/'].flatMap((path) => WIDTHS.map((w) => ({ path, w }))), 4, async ({ path, w }) => ({ path, width: w.id, ...(await open(path, w)) }));
  const home = first.find((v) => v.path === '/' && v.width === 'desktop') || first.find((v) => v.path === '/');
  const arcade = first.find((v) => v.path === '/arcade/' && v.width === 'desktop') || first.find((v) => v.path === '/arcade/');
  const app = await open('/arcade/app.js', desktop);
  const paths = walkPaths(home && home.html, arcade && arcade.html, app.status === 200 ? app.html : '', origin);
  for (const p of PROBES) if (!paths.includes(p)) paths.push(p);
  const rest = paths.filter((p) => p !== '/' && p !== '/arcade/');
  const more = await pool(rest.flatMap((path) => WIDTHS.map((w) => ({ path, w }))), 6, async ({ path, w }) => ({ path, width: w.id, ...(await open(path, w)) }));
  const apis = await pool(APIS, 3, async (path) => ({ path, width: 'desktop', ...(await open(path, desktop)) }));
  const visits = [...first, ...more, ...apis];
  const store = visits.find((v) => v.path === '/store/' && v.status === 200) || visits.find((v) => v.path === '/store/');
  const linked = linksOf((home && home.html) || '', origin);
  const scriptHtml = visits.map((v) => v.html || '').join('\n');
  const scriptSrcs = [...new Set([...scriptHtml.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)].map((m) => { try { return new URL(m[1], origin); } catch (_) { return null; } }).filter((u) => u && u.origin === origin && !u.pathname.startsWith('/cdn-cgi/')).map((u) => u.pathname))].slice(0, 40);
  const scripts = await pool(scriptSrcs, 5, async (path) => ({ path, ...(await grab(fetchFn, origin + path, desktop, origin)) }));
  const health = await grab(fetchFn, origin + '/api/health', desktop, origin);
  const catalog = await grab(fetchFn, origin + '/api/store/catalog', desktop, origin);
  let mapStatus = 0; try { mapStatus = (await fetchFn(origin + '/sitemap.xml', { method: 'GET', redirect: 'manual', headers: { 'user-agent': desktop.ua, accept: 'application/xml', 'cache-control': 'no-cache' }, signal: AbortSignal.timeout(8000) })).status; } catch (_) { mapStatus = 0; }
  const folded = fold(visits, who);
  const findings = folded.findings.slice(), checks = folded.checks.slice();
  const fail = (rank, why) => { findings.push(gap(rank, why)); checks.push({ ok: false }); };
  const pass = () => checks.push({ ok: true });
  for (const s of scripts) { if (s.status !== 200) fail('broken', s.path + ': the script answered ' + (s.status || 'nothing')); else pass(); }
  if (health.status === 200 && /"ok"\s*:\s*true/.test(health.html)) pass(); else fail('broken', '/api/health: the health check answered ' + (health.status || 'nothing'));
  if (mapStatus === 200) pass(); else fail('friction', '/sitemap.xml: the site map answered ' + (mapStatus || 'nothing'));
  const homeAsk = !!(home && /id=["']input["']/.test(home.html));
  if (homeAsk) pass(); else fail('broken', 'the home page has no ask box');
  if (linked.length >= 3) pass(); else fail('friction', 'the home page offers ' + linked.length + ' links a stranger can follow');
  if (store && store.status === 200 && store.gate !== 'uni') pass(); else fail('broken', 'a stranger cannot open the store');
  if (store && checkoutSeen(store.html || '')) pass(); else fail('missing', 'a stranger finds no way to start checkout');
  if (visits.some((v) => v.path.startsWith('/games/') && v.status === 200 && v.gate !== 'uni')) pass(); else fail('missing', 'a stranger cannot open a game');
  const forms = visits.flatMap((v) => formsOf(v.html || ''));
  if (homeAsk || forms.length) pass(); else fail('missing', 'a stranger finds no form');
  let products = []; try { products = JSON.parse(catalog.html || '{}').products || []; } catch (_) { products = []; }
  if (catalog.status === 200 && products.length) pass(); else fail(catalog.status === 200 ? 'missing' : 'friction', catalog.status === 200 ? 'the store list has nothing a stranger can buy' : 'the store list did not answer');
  if (who === 'stranger') for (const why of await waysIn(fetchFn, origin, desktop, (home && home.html) || '')) fail('missing', why);
  findings.sort((a, b) => RANK[a.rank] - RANK[b.rank] || a.why.localeCompare(b.why));
  const passed = checks.filter((c) => c.ok).length;
  const pages = visits.reduce((m, v) => { const c = m.get(v.path) || { path: v.path, status: v.status, ms: v.ms }; c.status = Math.max(c.status, v.status); c.ms = Math.max(c.ms, v.ms); m.set(v.path, c); return m; }, new Map());
  const lockedRows = findings.filter((f) => f.tag === 'locked');
  const expect = [...new Set(lockedRows.filter((f) => !f.keep).map((f) => f.path))].slice(0, 12);
  return { who, score: checks.length ? Math.round(100 * passed / checks.length) : 0, passed, checked: checks.length, locked: new Set(lockedRows.map((f) => f.path)).size, expect, findings: findings.slice(0, 20), pages: [...pages.values()].slice(0, 40), paid: false, phone: phone.id };
}
/** a free visitor session in the existing void_sessions table. Reused user, new session each walk. Never an owner, never paid. */
export async function visitorToken(env, now) {
  try {
    if (!env || !env.DB) return '';
    await ensureTables(env);
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS void_team_crew (k TEXT PRIMARY KEY, v TEXT NOT NULL, at INTEGER NOT NULL)').run();
    const row = await env.DB.prepare("SELECT v FROM void_team_crew WHERE k = 'shopper:visitor'").first();
    let userId = '';
    try { userId = JSON.parse((row && row.v) || '{}').userId || ''; } catch (_) { userId = ''; }
    if (!userId) userId = newUserId();
    if (await ownerAccount(env, userId)) return '';
    await env.DB.prepare("INSERT INTO void_team_crew (k, v, at) VALUES ('shopper:visitor', ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, at = excluded.at").bind(JSON.stringify({ userId }), now).run();
    const s = await newSession(env, userId);
    await s.stmt.run();
    return s.token;
  } catch (_) { return ''; }
}
const slim = (part) => part ? { who: part.who, score: part.score, passed: part.passed, checked: part.checked, locked: part.locked || 0, expect: (part.expect || []).slice(0, 12), findings: (part.findings || []).slice(0, 12) } : null;
export function pack(prev, report, now) {
  const at = new Date(now).toISOString();
  const trend = (Array.isArray(prev && prev.trend) ? prev.trend : []).filter((t) => t && typeof t.score === 'number').slice(-13);
  trend.push({ at, score: report.score, member: report.member && report.member.score });
  const stored = { at, score: report.score, passed: report.passed, checked: report.checked, locked: report.locked || 0, expect: (report.expect || []).slice(0, 12), trend, findings: report.findings.slice(0, 12), pages: report.pages.slice(0, 30), member: slim(report.member) };
  while (JSON.stringify(stored).length > 12000 && stored.findings.length > 3) stored.findings.pop();
  return stored;
}
export const newBreaks = (prev, findings) => {
  const old = new Set(((prev && prev.findings) || []).filter((f) => f.rank === 'broken').map((f) => f.why));
  return (findings || []).filter((f) => f.rank === 'broken' && !old.has(f.why));
};
export const alertLine = (fresh) => 'Mystery shopper found a new break: ' + fresh.slice(0, 3).map((f) => f.why).join('; ') + '.' + (fresh.length > 3 ? ' And ' + (fresh.length - 3) + ' more on /shopper/.' : ' See /shopper/.');
export function jobsOf(findings, now, pass) {
  return (findings || []).filter((f) => !f.keep).slice(0, 8).map((f, i) => ({ id: 'shop-' + (pass || 's') + '-' + now.toString(36) + '-' + i + '-' + slug(f.why).slice(0, 16), ask: f.build, target: ('shopper:' + (pass || 's') + ':' + f.rank + ':' + slug(f.why)).slice(0, 120), note: 'mystery shopper ' + (pass || 'stranger') + ', ' + f.rank }));
}
export async function readShopper(env) {
  if (!env || !env.DB) return null;
  const row = await env.DB.prepare("SELECT v FROM void_team_crew WHERE k = 'shopper:latest'").first().catch(() => null);
  try { return row && row.v ? JSON.parse(row.v) : null; } catch (_) { return null; }
}
export async function writeShopper(env, stored, now) {
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS void_team_crew (k TEXT PRIMARY KEY, v TEXT NOT NULL, at INTEGER NOT NULL)').run();
  await env.DB.prepare("INSERT INTO void_team_crew (k, v, at) VALUES ('shopper:latest', ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, at = excluded.at").bind(JSON.stringify(stored), now).run();
}
/** runs the walk, keeps it, files the ranked list, and posts a new break to the owner feed. fileJob is verse-routines' own. */
export async function applyShopper(env, now, deps, fileJob) {
  if (!env || !env.DB) return { skipped: 'no database' };
  const prev = await readShopper(env);
  const fetchFn = deps.fetch || fetch, site = deps.site || SITE;
  const stranger = await runShopper(fetchFn, site, now, { who: 'stranger' });
  const token = await visitorToken(env, now);
  const member = await runShopper(fetchFn, site, now, { who: 'member', auth: token });
  const report = { ...stranger, member };
  const stored = pack(prev, report, now);
  await writeShopper(env, stored, now);
  let filed = 0;
  const queue = [...jobsOf(stranger.findings, now, 'stranger'), ...jobsOf(member.findings, now, 'member')];
  for (const j of queue) { try { if (await fileJob(env, j, now)) filed++; } catch (_) { /* one bad insert never drops the report */ } }
  const fresh = newBreaks(prev, [...stranger.findings, ...member.findings]);
  if (fresh.length) {
    const line = alertLine(fresh);
    const note = { title: 'A stranger hit a new break', body: line, url: '/shopper/' };
    try {
      if (typeof deps.alert === 'function') await deps.alert(env, note);
      else await alertOwner(env, note, { now, fetchFn: deps.fetch, id: 'shopper-' + now.toString(36) });
    } catch (_) { /* a missed note never drops the report or the jobs */ }
  }
  return { score: stored.score, findings: stored.findings.length, filed, breaks: fresh.length };
}
const LABEL = { broken: 'Broken', friction: 'Hard to use', missing: 'Missing' };
/** the owner page. Every visitor-controlled string is escaped. */
const listOf = (part) => !part || !part.findings || !part.findings.length ? '<li>Nothing to build from this pass.</li>' : part.findings.map((f) => '<li><b>' + esc(LABEL[f.rank] || 'Note') + '.</b> ' + esc(f.build || f.why) + '</li>').join('');
const face = (title, part) => '<h2>' + title + '</h2><p class="score">' + esc(part && typeof part.score === 'number' ? part.score + '%' : 'no walk yet') + '</p><p>Locked: ' + esc(part ? part.locked || 0 : 0) + '.</p>' + (part && part.expect && part.expect.length ? '<p>A visitor would expect these open: ' + esc(part.expect.join(', ')) + '.</p>' : '') + '<ol>' + listOf(part) + '</ol>';
/** the owner page. Every visitor-controlled string is escaped. */
export function shopperHtml(report) {
  const r = report && typeof report === 'object' ? report : null;
  const trend = r && r.trend && r.trend.length ? r.trend.map((t) => t.score + '%').join(', ') : 'none yet';
  const when = r && r.at ? esc(r.at) : 'never';
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>What a stranger found</title><style>body{font:18px/1.45 system-ui,sans-serif;margin:24px auto;max-width:40rem;color:#14121c;background:#f7f4ee;padding:0 16px}h1{font-size:1.3rem}.score{font-size:2.2rem;margin:.2rem 0}li{margin:.55rem 0}</style></head><body><h1>What a stranger found</h1><p>Last walk: ' + when + '. About every six hours. Trend, oldest first: ' + esc(trend) + '.</p>' + face('Stranger, no sign-in', r) + face('Member, signed up, not the owner', r && r.member) + '<p>A lock is not a pass. Owner areas stay locked and are only reported. The build list is on the queue.</p></body></html>';
}

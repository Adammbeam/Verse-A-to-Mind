// GET /whats-new/  the page with this week's lines already in it, so a reader without JavaScript (a fetcher, a link preview,
// a stranger on a slow phone) sees what landed instead of the "quiet week" placeholder. The page's app.js still refreshes it.
import { recap, plain } from '../../lib/layer/whats-new.js';
import { readVersion, groupByVersion } from '../../lib/verse-version.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function onRequestGet({ request, env, next }) {
  const page = await next();
  if (!page.ok || !env || !env.ASSETS || !/text\/html/.test(page.headers.get('content-type') || '')) return page;
  try {
    const res = await env.ASSETS.fetch(new Request(new URL('/void.growth.json', request.url)));
    const entries = res.ok ? await res.json() : [];
    const days = new URL(request.url).searchParams.get('days');
    const body = recap(Array.isArray(entries) ? entries : [], { now: Date.now(), days });
    if (!body.lines || !body.lines.length) return page;
    const record = await readVersion(env, new URL(request.url).origin);
    const groups = record ? groupByVersion(Array.isArray(entries) ? entries : [], record, { since: Date.parse(body.since), limit: body.lines.length, plain }) : [];
    const list = groups.length
      ? groups.map((g) => '<li class="vg"><h2>' + esc(g.heading) + '</h2><ul>' + g.lines.map((l) => '<li>' + esc(l) + '</li>').join('') + '</ul></li>').join('')
      : body.lines.map((l) => '<li>' + esc(l) + '</li>').join('');
    const html = (await page.text())
      .replace(/<blockquote id="summary">[\s\S]*?<\/blockquote>/, '<blockquote id="summary">' + esc(body.summary) + '</blockquote>')
      .replace(/<ul id="lines">[\s\S]*?<\/ul>/, '<ul id="lines"' + (groups.length ? ' class="grouped"' : '') + '>' + list + '</ul>');
    const h = new Headers(page.headers); h.set('cache-control', 'public, max-age=300'); h.delete('content-length');
    return new Response(html, { status: 200, headers: h });
  } catch (_) { return page; }
}

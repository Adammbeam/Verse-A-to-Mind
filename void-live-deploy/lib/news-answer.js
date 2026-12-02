// news-answer: "news today", "latest news", "top headlines" or "business news" asked of /api/answer, which used to come back with an
// article about a newspaper called News Today, a definition of a headline, or "nothing on the web". Answered here, before the cache and
// the model, from the news page's own feeds (functions/api/news.js: its fixed list of open feeds, its seven-minute edge copy and its
// rate limit). The ask is read by the news card's own matchers (skills/news.js isNews and sectionNewsOf), so tech and topic news stay
// with the rest of the engine. Headlines are the publishers' own words, each linked; nothing is summarised or invented. Never cached here.
import { isNews, sectionNewsOf } from '../skills/news.js';
import { SECTIONS, SOURCES } from './news.js';

export const HEADLINES = 5;
const clean = (ask) => String(ask || '').trim().replace(/\s+/g, ' ').replace(/^(?:hey |hi |ok |okay |please |verse,? )+/i, '').replace(/,? please$/i, '').trim();

/** the news section an ask wants ('top', 'business', 'science'), or null when it is not a headlines ask. Pure. */
export function newsOf(ask) {
  const t = clean(ask);
  if (!t || t.length > 80) return null;
  const sec = sectionNewsOf(t);
  if (sec && Object.hasOwn(SECTIONS, sec)) return sec;
  return isNews(t) ? 'top' : null;
}

const one = (s) => String(s || '').replace(/\s+/g, ' ').trim();
/** the answer's words and sources for the news page's stories. Pure. */
export function headlines(sec, stories, n = HEADLINES) {
  const list = (stories || []).filter((s) => s && one(s.title) && /^https:\/\//.test(s.link || '')).slice(0, n);
  if (!list.length) return null;
  const from = (s) => (SOURCES[s.src] ? SOURCES[s.src][0] : '');
  const lead = sec === 'top' ? 'Top stories now' : SECTIONS[sec] + ' headlines now';
  const answer = lead + ': ' + list.map((s, i) => (i + 1) + '. ' + one(s.title).replace(/[.!?]+$/, '') + (from(s) ? ' (' + from(s) + ')' : '')).join('. ') + '. More on the news page.';
  return { answer, sources: list.map((s) => ({ title: one(s.title), url: s.link })) };
}

/** the whole reply for a headlines ask, or null when it is not one. read(sec) returns the news page's body ({ ok, stories }); now is injectable for tests. */
export async function newsAnswer(ask, read, { now = new Date() } = {}) {
  const sec = newsOf(ask);
  if (!sec) return null;
  const page = '/news/' + (sec === 'top' ? '' : '?sec=' + sec);
  const out = (answer, extra = {}) => ({ answer, sources: [], at: now.toISOString(), route: 'skill', skill: 'news', source: 'skill:news', page, ...extra });
  let body = null;
  try { body = await read(sec); } catch (_) { body = null; }
  const h = body && body.ok ? headlines(sec, body.stories) : null;
  if (!h) return out(null, { note: (body && body.say) || "the news feeds didn't answer just now" });
  return out(h.answer, { sources: h.sources });
}

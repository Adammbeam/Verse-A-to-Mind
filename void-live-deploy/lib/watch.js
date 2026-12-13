/**
 * A standing watch (frontier build order step 4, first piece): one thing Verse can already fetch and a condition, asked
 * for in plain words. "tell me when it's below 0 in Oslo", "let me know if https://… says sold out", "alert me when the
 * price on https://… drops below 50", "tell me when it's 9am in Tokyo", "watch https://… for changes". This is the
 * pure half: the asks, what a watch may say, how a fetched sample is judged against it, and the words the card and the
 * record use. No network, no D1: tools/watch.test.mjs runs it in node. lib/automations-run.js does the fetching: a watch
 * is an automation step of action 'watch' on the 15-minute clock (no second scheduler), its every check an execution
 * record of kind watch.check, its match told by that record (a note on the stage) or by a stubbed send.
 * Nothing is watched that was not asked for: a watch is made only from an ask, and only in the asker's own scope.
 */
export const KINDS = ['weather', 'page', 'price', 'time'];
export const PAGE_OPS = ['contains', 'not-contains', 'changes'];
export const TELLS = ['note', 'send'];
export const MAX_TEXT = 200000, MAX_SEEN = 240, DEFAULT_EVERY = 15;

const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const clean = (s) => str(s).replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();

// a few cities people name by name; anything else must be an IANA zone ("Europe/Oslo")
export const CITY_ZONES = {
  tokyo: 'Asia/Tokyo', london: 'Europe/London', paris: 'Europe/Paris', berlin: 'Europe/Berlin', oslo: 'Europe/Oslo', madrid: 'Europe/Madrid', rome: 'Europe/Rome', amsterdam: 'Europe/Amsterdam',
  'new york': 'America/New_York', nyc: 'America/New_York', chicago: 'America/Chicago', denver: 'America/Denver', 'los angeles': 'America/Los_Angeles', la: 'America/Los_Angeles', toronto: 'America/Toronto', 'sao paulo': 'America/Sao_Paulo', 'são paulo': 'America/Sao_Paulo', 'mexico city': 'America/Mexico_City',
  sydney: 'Australia/Sydney', melbourne: 'Australia/Melbourne', auckland: 'Pacific/Auckland', singapore: 'Asia/Singapore', 'hong kong': 'Asia/Hong_Kong', dubai: 'Asia/Dubai', delhi: 'Asia/Kolkata', mumbai: 'Asia/Kolkata', seoul: 'Asia/Seoul', beijing: 'Asia/Shanghai', shanghai: 'Asia/Shanghai', utc: 'UTC',
};
export function zoneOf(place) {
  const p = clean(place).toLowerCase().replace(/\.$/, '');
  if (CITY_ZONES[p]) return CITY_ZONES[p];
  if (/^[A-Za-z_]+\/[A-Za-z_\/+-]+$/.test(str(place).trim()) || /^utc$/i.test(p)) { try { new Intl.DateTimeFormat('en', { timeZone: str(place).trim() }); return str(place).trim(); } catch (_) { return ''; } }
  return '';
}

const LEAD = '(?:please\\s+)?(?:(?:can|could|would)\\s+you\\s+)?(?:tell\\s+me\\s+(?:when|if)|let\\s+me\\s+know\\s+(?:when|if)|alert\\s+me\\s+(?:when|if)|notify\\s+me\\s+(?:when|if)|warn\\s+me\\s+(?:when|if)|watch\\s+(?:for\\s+)?(?:when\\s+)?|ping\\s+me\\s+(?:when|if))\\s*';
const LINK = '(https?:\\/\\/[^\\s"\'<>]+)';
const NUM = '(-?\\d+(?:\\.\\d+)?)';
const BELOW = '(?:below|under|less\\s+than|lower\\s+than|colder\\s+than|drops?\\s+(?:below|under|to\\s+under)|falls?\\s+(?:below|under)|goes\\s+(?:below|under))';
const ABOVE = '(?:above|over|more\\s+than|higher\\s+than|warmer\\s+than|hotter\\s+than|at\\s+least|rises?\\s+(?:above|over)|goes\\s+(?:above|over)|reaches|hits)';
const NOT_RE = /\b(?:movie|film|show|series|netflix|apple\s+watch|smart\s*watch|wrist|joke|story)\b|^what\b|^how\b|^weather\b|^time\b|^what'?s the (?:time|weather)/i;
const tidyUrl = (u) => str(u).replace(/[.,;:!?)]+$/, '');

/** the watch an ask describes, or null */
export function parseWatchAsk(text) {
  const t = clean(text).replace(/[.!?]+$/, '');
  if (!t || NOT_RE.test(t)) return null;
  let m;
  // weather: "tell me when it's below 0 in Oslo", "alert me when it goes above 30 degrees in Madrid"
  if ((m = new RegExp('^' + LEAD + "(?:it'?s|it\\s+is|it\\s+(?:gets|goes|drops|falls|rises)|the\\s+temperature\\s+(?:is|gets|goes|drops|falls|rises))?\\s*(?:to\\s+)?(" + BELOW + '|' + ABOVE + ')\\s*' + NUM + '\\s*(?:°|degrees?)?\\s*([cf])?\\s+in\\s+(.{2,60})$', 'i').exec(t))) {
    const op = new RegExp('^' + BELOW + '$', 'i').test(m[1]) ? '<' : '>';
    return { kind: 'weather', place: clean(m[4]), op, value: parseFloat(m[2]), unit: (m[3] || 'c').toLowerCase() };
  }
  // price: "alert me when the price on https://… drops below 50"
  if ((m = new RegExp('^' + LEAD + '(?:the\\s+)?price\\s+(?:on|at|of)\\s+' + LINK + '\\s+(?:is\\s+)?(' + BELOW + '|' + ABOVE + ')\\s*[$€£]?\\s*' + NUM + '$', 'i').exec(t))) {
    return { kind: 'price', url: tidyUrl(m[1]), op: new RegExp('^' + BELOW + '$', 'i').test(m[2]) ? '<' : '>', value: parseFloat(m[3]) };
  }
  // page text: "let me know if https://… says sold out", "tell me when https://… no longer says out of stock"
  if ((m = new RegExp('^' + LEAD + LINK + '\\s+(no\\s+longer\\s+|stops\\s+saying\\s+|doesn\'?t\\s+)?(?:says|say|contains?|has|shows?|mentions?|includes?)?\\s*["“\']?(.{1,120}?)["”\']?$', 'i').exec(t)) && !/^(?:for\s+)?changes?$/i.test(m[3])) {
    return { kind: 'page', url: tidyUrl(m[1]), op: m[2] ? 'not-contains' : 'contains', value: clean(m[3]) };
  }
  // page changes: "watch https://… for changes", "tell me when https://… changes"
  if ((m = new RegExp('^' + LEAD + LINK + '\\s*(?:for\\s+changes|changes|for\\s+any\\s+change|is\\s+updated|updates)?$', 'i').exec(t))) return { kind: 'page', url: tidyUrl(m[1]), op: 'changes' };
  // time: "tell me when it's 9am in Tokyo"
  if ((m = new RegExp('^' + LEAD + "(?:it'?s|it\\s+is|the\\s+time\\s+is)?\\s*(\\d{1,2}(?::\\d{2})?\\s*(?:am|pm)?|noon|midnight)\\s+in\\s+(.{2,60})$", 'i').exec(t))) {
    const zone = zoneOf(m[2]); const at = timeOf(m[1]);
    if (zone && at) return { kind: 'time', zone, at, place: clean(m[2]) };
  }
  return null;
}
/** "9am" | "9:30 pm" | "noon" -> "HH:MM" (24 h), or '' */
export function timeOf(s) {
  const t = clean(s).toLowerCase().replace(/\s+/g, '');
  if (t === 'noon') return '12:00'; if (t === 'midnight') return '00:00';
  const m = /^(\d{1,2})(?::(\d{2}))?(am|pm)?$/.exec(t); if (!m) return '';
  let h = +m[1]; const mi = +(m[2] || 0);
  if (h > 23 || mi > 59) return '';
  if (m[3] === 'pm' && h < 12) h += 12; if (m[3] === 'am' && h === 12) h = 0;
  return String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0');
}

/** a public https address a watch may read (same fence as automations' http.post) */
export function safeWatchUrl(u) {
  let x; try { x = new URL(str(u)); } catch (_) { return false; }
  if (x.protocol !== 'https:' || x.username || x.password || x.port) return false;
  const h = x.hostname.toLowerCase();
  return !(/^\[|^\d+\.\d+\.\d+\.\d+$|^localhost$|\.local$|\.internal$|\.localhost$/.test(h) || !h.includes('.'));
}

/** { ok, errors, watch } : the watch as kept, every field checked */
export function validateWatch(input) {
  const errors = [], bad = (m) => errors.push(m);
  const w = input && typeof input === 'object' ? input : {};
  const out = { kind: str(w.kind) };
  if (!KINDS.includes(out.kind)) bad('kind is one of ' + KINDS.join(', '));
  if (out.kind === 'weather') {
    out.place = clean(w.place).slice(0, 60); if (!out.place) bad('weather needs a place');
    out.op = w.op === '<' ? '<' : w.op === '>' ? '>' : ''; if (!out.op) bad('weather needs < or >');
    out.value = Number(w.value); if (!Number.isFinite(out.value) || out.value < -100 || out.value > 150) bad('weather needs a temperature');
    out.unit = w.unit === 'f' ? 'f' : 'c';
  } else if (out.kind === 'page' || out.kind === 'price') {
    out.url = tidyUrl(w.url).slice(0, 500); if (!safeWatchUrl(out.url)) bad('the address must be a public https page');
    if (out.kind === 'page') { out.op = PAGE_OPS.includes(w.op) ? w.op : ''; if (!out.op) bad('a page watch says contains, not-contains or changes'); if (out.op !== 'changes') { out.value = clean(w.value).slice(0, 120); if (!out.value) bad('what text to look for'); } }
    else { out.op = w.op === '<' ? '<' : w.op === '>' ? '>' : ''; if (!out.op) bad('a price watch says < or >'); out.value = Number(w.value); if (!Number.isFinite(out.value) || out.value < 0) bad('a price watch needs an amount'); }
  } else if (out.kind === 'time') {
    out.zone = zoneOf(w.zone || w.place); if (!out.zone) bad('a time zone Verse knows (a city it knows, or Europe/Oslo)');
    out.at = timeOf(w.at); if (!out.at) bad('a time of day');
    if (w.place) out.place = clean(w.place).slice(0, 60);
  }
  return { ok: !errors.length, errors, watch: errors.length ? null : out };
}

/** the watch in one plain line, as the card and the record name it */
export function describe(w) {
  if (!w) return '';
  const deg = (w.unit === 'f' ? '°F' : '°C');
  if (w.kind === 'weather') return (w.op === '<' ? 'below ' : 'above ') + w.value + deg + ' in ' + w.place;
  if (w.kind === 'price') return 'the price on ' + w.url + (w.op === '<' ? ' below ' : ' above ') + w.value;
  if (w.kind === 'page') return w.op === 'changes' ? w.url + ' changes' : w.url + (w.op === 'contains' ? ' says "' : ' no longer says "') + w.value + '"';
  if (w.kind === 'time') return w.at + ' in ' + (w.place || w.zone);
  return w.kind;
}

/** visible text of a fetched page: tags, scripts and styles out, whitespace folded, capped */
export function pageText(html) {
  return str(html).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
}
/** a short stable fingerprint of text (FNV-1a, 32 bit) for "changes" */
export function fingerprint(text) {
  let h = 0x811c9dc5; const s = str(text);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
/** the first money amount on a page: "$1,234.50", "€49", "49.00 USD" */
export function priceIn(text) {
  const m = /(?:[$€£]\s?(\d{1,3}(?:[,.]\d{3})*(?:[.,]\d{1,2})?)|(\d{1,3}(?:[,.]\d{3})*(?:[.,]\d{1,2})?)\s?(?:usd|eur|gbp|dollars?|euros?|pounds?)\b)/i.exec(str(text));
  if (!m) return null;
  const raw = (m[1] || m[2]).replace(/,(?=\d{3}\b)/g, '').replace(/\.(?=\d{3}\b)/g, '').replace(',', '.');
  const n = parseFloat(raw); return Number.isFinite(n) ? n : null;
}
/** local HH:MM in a zone at a moment */
export function localTime(zone, now = Date.now()) {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(now));
  const h = p.find((x) => x.type === 'hour').value, mi = p.find((x) => x.type === 'minute').value;
  return (h === '24' ? '00' : h) + ':' + mi;
}
export const localDay = (zone, now = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));

/**
 * Judge one check. sample: what was fetched ({ temperature } | { text } | { now }); prev: the kept state of the last
 * check ({ seen, matched, day } or null) -> { matched, seen, state } where seen is the evidence in words and state is
 * what to keep for next time. Pure.
 */
export function evaluate(w, sample, prev = null) {
  if (w.kind === 'weather') {
    const raw = sample && sample.temperature, t = raw == null || raw === '' ? NaN : Number(raw);
    if (!Number.isFinite(t)) return { matched: false, seen: 'no temperature for ' + w.place, state: prev };
    const v = w.unit === 'f' ? t * 9 / 5 + 32 : t;
    const matched = w.op === '<' ? v < w.value : v > w.value;
    return { matched, seen: Math.round(v * 10) / 10 + (w.unit === 'f' ? '°F' : '°C') + ' in ' + w.place, state: { seen: v, matched } };
  }
  if (w.kind === 'price') {
    const n = priceIn(sample && sample.text);
    if (n == null) return { matched: false, seen: 'no price found on the page', state: prev };
    const matched = w.op === '<' ? n < w.value : n > w.value;
    return { matched, seen: 'price ' + n + ' on the page', state: { seen: n, matched } };
  }
  if (w.kind === 'page') {
    const text = str(sample && sample.text);
    if (!text) return { matched: false, seen: 'the page gave no text', state: prev };
    if (w.op === 'changes') {
      const fp = fingerprint(text), was = prev && prev.seen;
      const matched = !!was && was !== fp;
      return { matched, seen: (was ? (matched ? 'the page changed (' + was + ' → ' + fp + ')' : 'unchanged (' + fp + ')') : 'first look (' + fp + ')'), state: { seen: fp, matched } };
    }
    const has = text.toLowerCase().includes(w.value.toLowerCase());
    const matched = w.op === 'contains' ? has : !has;
    return { matched, seen: (has ? 'found "' : 'did not find "') + w.value + '" on the page (' + text.length + ' chars)', state: { seen: has, matched } };
  }
  if (w.kind === 'time') {
    const now = Number(sample && sample.now) || Date.now();
    const hm = localTime(w.zone, now), day = localDay(w.zone, now);
    const reached = hm >= w.at, already = prev && prev.day === day && prev.matched;
    const matched = reached && !already;
    return { matched, seen: hm + ' in ' + (w.place || w.zone) + (reached ? ' (past ' + w.at + ')' : ' (before ' + w.at + ')'), state: { seen: hm, matched: reached, day } };
  }
  return { matched: false, seen: 'unknown watch', state: prev };
}

/** one check as the record says it; told = a note went to the stage or a send was stubbed */
export function checkText(w, r, told) {
  return (r.matched ? 'MATCH · ' : '') + r.seen + ' · watching for ' + describe(w) + (told ? ' · ' + told : '');
}

const ASK_RE = /^(?:(?:show|open|list)\s+)?(?:me\s+)?(?:my\s+)?(?:watches|standing\s+watches|watch\s+list)$|^what\s+(?:am\s+i|are\s+you)\s+watching(?:\s+for\s+me)?$|^what\s+do\s+you\s+watch\s+for\s+me$/i;
/** the asks: a new watch ({ watch }), the list ({ list: true }), or null */
export function watchOf(text) {
  const t = clean(text).replace(/[.!?]+$/, '');
  if (ASK_RE.test(t)) return { list: true };
  const w = parseWatchAsk(t);
  return w ? { watch: w } : null;
}

// ---- slowing down when a site says so (2026-10-29: hourly-store's page answered 429 three hours running, each a failed record) ----
// A 429, or a 503 that names a Retry-After, is the site asking Verse to wait, not a broken watch. Verse waits as long as the site
// asks (Retry-After: seconds or an HTTP date), or, with no Retry-After, 1 h, 2 h, 4 h … up to a day, longer with each rate limit in a
// row, and the next good answer forgets the count. While it waits the scheduled run sends no request at all. Nothing else is tried: no
// other user agent, no proxy, cache, mirror or archive, and no second request inside one run.
export const BACKOFF_FIRST = 3600e3, BACKOFF_MAX = 24 * 3600e3, RETRY_AFTER_MAX = 7 * 864e5; // a Retry-After of a year is taken as a week
/** Retry-After as milliseconds from now: whole seconds or an HTTP date (a date gone by is 0); null when absent or unreadable. Pure. */
export function retryAfterMs(header, now = Date.now()) {
  const s = str(header).trim();
  if (!s) return null;
  if (/^\d+$/.test(s)) return Math.min(Number(s) * 1000, RETRY_AFTER_MAX);
  const t = Date.parse(s);
  return Number.isFinite(t) ? Math.min(Math.max(0, t - now), RETRY_AFTER_MAX) : null;
}
/** the wait after the n-th rate limit in a row with no Retry-After: 1 h, 2 h, 4 h … a day at most. Pure. */
export const backoffMs = (n) => Math.min(BACKOFF_FIRST * 2 ** Math.max(0, Math.min(30, (Number(n) || 1) - 1)), BACKOFF_MAX);
/** is this answer the site asking Verse to slow down? A 429 always; a 503 only when it says for how long. Pure. */
export const slowDown = (status, retryAfter) => status === 429 || (status === 503 && !!str(retryAfter).trim());
/** the wait a rate limit sets, from the answer and the wait before it: { until (ISO), n (rate limits in a row), why }. Pure. */
export function waitAfter(status, retryAfter, before = null, now = Date.now()) {
  const n = ((before && Number(before.n)) || 0) + 1, ra = retryAfterMs(retryAfter, now), ms = ra != null ? ra : backoffMs(n);
  return { until: new Date(now + ms).toISOString(), n, why: status + (ra != null ? ', Retry-After ' + clean(retryAfter).slice(0, 40) : ', no Retry-After, backing off ' + Math.round(ms / 3600e3) + ' h') };
}
/** is a watch still inside the wait a site asked for? Pure. */
export const waiting = (wait, now = Date.now()) => !!(wait && Date.parse(wait.until) > now);
const utc = (iso) => str(iso).slice(0, 16).replace('T', ' ') + ' UTC';
/** a rate limit as the record says it: not a failure, and when the next look is. Pure. */
export function limitText(w, wait, answered) {
  return 'rate limited, retry later · ' + clean(answered).slice(0, 160) + ' · next try after ' + utc(wait.until) + ' (' + wait.why + ') · watching for ' + describe(w);
}
/** a scheduled run that waits as asked: no request sent, nothing failed. Pure. */
export const skipText = (w, wait) => 'waiting as the site asked: no request until ' + utc(wait.until) + ' (rate limit ' + wait.n + ' in a row) · watching for ' + describe(w);
/** who answered a refused fetch, in a few words, so a record can say where a 429 came from (the site, a proxy in front of it, or
 * our own rate): the status, the Server and cf-ray headers, Retry-After, any rate-limit headers and the first words of the body. Pure. */
export function answerOf(status, get = () => '', body = '') {
  const h = (k) => clean(get(k)).slice(0, 60), parts = [];
  for (const [k, name] of [['server', 'server'], ['cf-ray', 'cf-ray'], ['retry-after', 'Retry-After'], ['x-ratelimit-limit', 'limit'], ['x-ratelimit-remaining', 'remaining'], ['via', 'via']]) if (h(k)) parts.push(name + ' ' + h(k));
  const words = pageText(body).slice(0, 80);
  return 'the page answered ' + status + (parts.length ? ' (' + parts.join(', ') + ')' : '') + (words ? ' "' + words + '"' : '');
}

// ---- sturdier watches (ask-19539): 1/5/30 min backoff on 429/5xx, 3-day blocked pause, 5-page pagination, cooldown queue ----
export const RETRY_STEPS_MS = [60e3, 300e3, 1800e3];
export const BLOCKED_PAUSE_MS = 3 * 864e5;
export const MAX_FETCH_PAGES = 5;

/** True when an HTTP status means "retry later" rather than breaking or pausing the watch. Pure. */
export const isRetryableStatus = (status) => Number(status) === 429 || (Number(status) >= 500 && Number(status) <= 599);

/** True when the remote page refuses access (401/403/451). Pure. */
export const isBlockedStatus = (status) => {
  const s = Number(status);
  return s === 401 || s === 403 || s === 451;
};

/** Backoff delay in ms for the n-th retry: 1 min, 5 min, 30 min. Pure. */
export const retryBackoffMs = (n) => RETRY_STEPS_MS[Math.min(RETRY_STEPS_MS.length - 1, Math.max(0, (Number(n) || 1) - 1))];

/** Compute next retry wait using Retry-After when supplied, otherwise 1/5/30 min backoff. Pure. */
export function retryWaitAfter(status, retryAfter, before = null, now = Date.now()) {
  const n = ((before && Number(before.n)) || 0) + 1;
  const ra = retryAfterMs(retryAfter, now);
  const ms = ra != null ? ra : retryBackoffMs(n);
  const mins = Math.max(1, Math.round(ms / 60e3));
  return {
    until: new Date(now + ms).toISOString(),
    n,
    why: status + (ra != null ? ', Retry-After ' + clean(retryAfter).slice(0, 40) : ', no Retry-After, backing off ' + mins + ' min'),
  };
}

/** Track consecutive blocked responses and signal a pause + owner note after 3 days. Pure. */
export function blockedProgress(status, before = null, now = Date.now(), url = '') {
  const since = before && before.since && Date.parse(before.since) <= now ? String(before.since) : new Date(now).toISOString();
  const count = ((before && Number(before.count)) || 0) + 1;
  const elapsed = now - Date.parse(since);
  const shouldPause = elapsed >= BLOCKED_PAUSE_MS;
  const target = clean(url).slice(0, 140) || 'the watched page';
  const pauseNote = shouldPause ? `Paused: ${target} stayed blocked (HTTP ${status}) for 3 days. Check the page or resume when access returns.` : '';
  return { since, count, status: Number(status), elapsedMs: elapsed, shouldPause, pauseNote };
}

/** Find a same-origin `rel="next"` page link from HTTP headers or HTML (`''` when absent or cross-origin). Pure. */
export function nextPageUrl(html, headers, currentUrl) {
  let cur;
  try { cur = new URL(String(currentUrl || '')); } catch (_) { return ''; }
  let raw = '';
  const linkHdr = typeof headers === 'function' ? String(headers('link') || '') : String((headers && headers.link) || '');
  const hm = /<([^>\s]+)>[^;]*;\s*rel=["']?next["']?/i.exec(linkHdr);
  if (hm) raw = hm[1];
  if (!raw && html) {
    const s = String(html);
    const lm = /<(?:link|a)\b[^>]*rel=["']?next["']?[^>]*href=["']([^"']+)["']/i.exec(s)
      || /<(?:link|a)\b[^>]*href=["']([^"']+)["'][^>]*rel=["']?next["']?/i.exec(s);
    if (lm) raw = lm[1].replace(/&amp;/g, '&');
  }
  if (!raw) return '';
  try {
    const next = new URL(raw, cur);
    if ((next.protocol !== 'http:' && next.protocol !== 'https:') || next.origin !== cur.origin) return '';
    return next.href === cur.href ? '' : next.href;
  } catch (_) { return ''; }
}

/** Queue a match discovered during a cooldown so it is reported once cooldown expires. Pure. */
export function queueCooldownChange(prevState, evalResult, now = Date.now()) {
  const until = prevState && prevState.cooldownUntil ? Date.parse(prevState.cooldownUntil) : 0;
  if (!(until > now) || !evalResult || !evalResult.matched) return null;
  return { seen: String(evalResult.seen || ''), at: new Date(now).toISOString() };
}

/** Release a queued cooldown change once `cooldownUntil` has elapsed, or return null while still cooling down. Pure. */
export function flushCooldownChange(prevState, now = Date.now()) {
  if (!prevState || !prevState.pendingChange) return null;
  const until = prevState.cooldownUntil ? Date.parse(prevState.cooldownUntil) : 0;
  if (until > now) return null;
  return prevState.pendingChange;
}

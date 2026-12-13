/**
 * podcast skill - Verse Out Loud, Verse's own daily podcast (owner, 2026-10-21: "Verse should make its own podcast").
 * Contract: { name, examples, nearMisses, match(lower, text), run(text, api) }
 * The episodes are made by tools/podcast.mjs from the public record only (growth ledger, proven asks, Verse's own daily readout,
 * the incident log) and voiced with Piper, an open-source voice that runs on the CI machine (no account, no cost). The card plays the
 * newest episode (or "episode 2"), shows the whole transcript (every line whole, wrapping at any width; a line jumps the player to it),
 * and has Download, Share (this moment too), the RSS feed and the transcript file: every Verse media is free to download and repost.
 * "play the latest episode of radiolab" plays that show's newest episode from its public RSS (the directory and the feed
 * are /api/podcasts, Apple's free search, no key). "podcasts about history" stays a search. "start a podcast" is not this.
 */
import { latestEpisodeOf, previousEpisodeOf, pickPreviousEpisode, pickShow, untracked } from '../lib/podcasts.js';
const WHOSE = "(?:(?:the\\s+)?(?:verse|v01d|void|your|a-?to-?mind)'?s?\\s+(?:own\\s+)?)";
const POD = '(?:podcasts?|pod|show|episodes?)';
const PLAY = '(?:(?:play|open|show|start|listen\\s+to|put\\s+on|hear)\\s+(?:me\\s+)?)?';
const RES = [
  new RegExp('^' + PLAY + '(?:the\\s+)?(?:verse\\s+)?(?:latest|newest|last|new)\\s+(?:verse\\s+)?(?:podcast\\s+)?episode$'), // "latest episode"
  new RegExp('^' + PLAY + '(?:the\\s+)?podcast$'), // "play the podcast", "podcast"
  new RegExp('^' + PLAY + WHOSE + POD + '$'), // "verse podcast", "your podcast", "play verse's show"
  new RegExp('^' + PLAY + '(?:the\\s+)?verse\\s+(?:out\\s+loud|show)(?:\\s+podcast)?$'), // "verse out loud"
  /^(?:does\s+)?(?:verse|v01d|void|you)\s+(?:have|has|make|do)\s+(?:a|its\s+own|your\s+own)\s+podcast$/,
  /^(?:podcast|verse out loud)\s+(?:rss|feed)$|^(?:the\s+)?podcast\s+(?:rss|feed)$/,
  /^(?:play\s+)?(?:podcast\s+|verse out loud\s+)?episode\s+(\d{1,3})$/,
];
const norm = (s) => String(s || '').toLowerCase().replace(/[’]/g, "'").replace(/[?!.]+$/, '').replace(/\s+/g, ' ').trim();
export const wantsPodcast = (lower) => { const t = norm(lower); return RES.some((r) => r.test(t)) || !!latestEpisodeOf(t) || previousEpisodeOf(t); };
export const episodeAsked = (lower) => { const m = norm(lower).match(/episode\s+(\d{1,3})$/); return m ? +m[1] : 0; };
const mmss = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

/** the card's HTML for one episode. Pure (esc passed in). origin makes the audio and download addresses whole (https://a-to-mind.com/podcast/...), so a
 * player, a reader or the outcome exam that copies the address off the card gets one that works anywhere, not a path. */
export function cardHtml(ep, all, esc, origin = '') {
  const url = String(origin || '').replace(/\/+$/, '') + '/podcast/' + ep.file;
  const lines = (ep.lines || []).map((l, i) => '<p class="vpod-line" data-i="' + i + '"' + (l.t != null ? ' data-t="' + l.t + '"' : '') + ' style="margin:.5em 0;white-space:normal;overflow-wrap:anywhere;word-break:normal;line-height:1.45;cursor:' + (l.t != null ? 'pointer' : 'auto') + '">'
    + (l.t != null ? '<span class="sub" style="font-variant-numeric:tabular-nums;margin-right:.4em">' + mmss(l.t) + '</span>' : '') + '<b>' + esc(l.who) + ':</b> ' + esc(l.text) + '</p>').join('');
  const others = all.filter((e) => e.n !== ep.n).slice(-5).reverse().map((e) => '<li><a href="#" data-ep="' + e.n + '">' + esc(e.title) + '</a></li>').join('');
  const btn = 'style="display:inline-block;margin:4px 6px 4px 0;padding:6px 12px;border-radius:999px;border:1px solid rgba(255,255,255,.25);color:inherit;text-decoration:none;background:none;font:inherit;cursor:pointer"';
  return '<div class="vpod" data-podcast="' + ep.n + '" style="max-width:100%;overflow-wrap:anywhere">'
    + '<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><img src="/podcast/cover.jpg" alt="Verse Out Loud cover" width="84" height="84" style="border-radius:10px;flex:none"><div style="min-width:0;flex:1 1 180px"><h2 style="margin:0;overflow-wrap:anywhere">Verse Out Loud</h2><div class="sub" style="white-space:normal">' + esc(ep.title) + ' · ' + mmss(ep.seconds || 0) + '</div></div></div>'
    + '<audio class="vpod-audio" controls preload="metadata" src="' + esc(url) + '" style="width:100%;margin:10px 0"></audio>'
    + '<div><a ' + btn + ' href="' + esc(url) + '" download data-act="download">Download mp3</a><button ' + btn + ' data-act="share">Share</button><button ' + btn + ' data-act="moment">Share this moment</button><a ' + btn + ' href="/podcast/' + esc(ep.transcript) + '" download>Transcript</a><a ' + btn + ' href="/podcast/rss.xml" target="_blank" rel="noopener">RSS feed</a><a ' + btn + ' href="/store/" target="_blank" rel="noopener">Tip Verse</a></div>'
    + '<p class="sub" style="white-space:normal">' + esc(ep.summary || '') + ' Free to download and repost, no sign-in.</p>'
    + '<details open><summary><b>Full transcript</b></summary>' + lines + '</details>'
    + (others ? '<details><summary>Other episodes</summary><ul>' + others + '</ul></details>' : '')
    + '<div class="src" style="white-space:normal">Source: Verse\'s growth ledger, proven asks, daily readout and incident log, read aloud by tools/podcast.mjs with Piper voices. Nothing in it is made up.</div></div>';
}

/** where the show was found: Apple's directory, or fyyd.de when Apple did not answer (/api/podcasts says which). Pure. */
export function sourceLine(source) {
  const dir = source === 'fyyd'
    ? '<a href="https://fyyd.de/" target="_blank" rel="noopener">fyyd.de</a>, an open podcast directory (Apple’s did not answer just now)'
    : '<a href="https://podcasts.apple.com/" target="_blank" rel="noopener">Apple’s podcast directory</a>';
  return 'Source: the show’s RSS, found through ' + dir + '. Verse does not rehost the episode.';
}
const escH = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let lastShow = null;
/** render one show episode card and wire Play + feed fallback once. */
function renderShowCard(el, show, ep, source) {
  // the host's own file first (untracked): the chain in front of it (This American Life: pfx.vpixl.com → dts.podtrac.com → pdst.fm →
  // prefix.up.audio) is what a browser can refuse, and the file behind it plays. The feed's own address stays as the one retry.
  const direct = untracked(ep.audio);
  el.innerHTML = '<h2>Podcast</h2>'
    + '<p class="hear-title" style="font-size:1.1em;margin:0 0 2px;overflow-wrap:anywhere"><b>' + escH(ep.title) + '</b></p>'
    + '<p class="hear-artist" style="margin:0 0 8px">' + escH(show.title) + (show.author ? ' · ' + escH(show.author) : '') + '</p>'
    + '<audio class="hear-audio" controls preload="auto" src="' + escH(direct) + '" style="display:block;max-width:100%"></audio>'
    + '<p><button type="button" class="hear-play">Play</button></p>'
    + '<div class="src">' + sourceLine(source) + '</div>'; // void-review: ok (every interpolated value is escaped with escH; sourceLine returns fixed markup)
  const audio = el.querySelector('.hear-audio'), btn = el.querySelector('.hear-play');
  if (btn && audio) btn.addEventListener('click', () => { audio.play().catch(() => {}); });
  // the host's file did not play: try the feed's own address once, in case it is that host's only working door
  if (audio && direct !== ep.audio) audio.addEventListener('error', () => { if (!audio.dataset.feedAddress) { audio.dataset.feedAddress = '1'; audio.src = ep.audio; audio.play().catch(() => {}); } });
}
async function playPreviousShow(text, api) {
  if (!previousEpisodeOf(text) || !lastShow || !lastShow.show || !lastShow.show.feed) return false;
  const { showPage } = api, active = lastShow;
  const el = showPage((p) => { p.dataset.cardKind = 'Podcast'; p.setAttribute('aria-busy', 'true'); p.innerHTML = '<h2>Podcast</h2><p class="sub">Finding the previous episode of ' + escH(active.show.title || '') + '…</p>'; }); // void-review: ok (escH escapes show title)
  const done = () => el.removeAttribute('aria-busy');
  let prev = null;
  try {
    if (!Array.isArray(active.episodes)) {
      const res = await fetch('/api/podcasts?feed=' + encodeURIComponent(active.show.feed));
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const feed = await res.json();
      active.episodes = (feed && feed.show && Array.isArray(feed.show.episodes)) ? feed.show.episodes : [];
      if (feed && feed.show && feed.show.title) active.show = { ...active.show, title: feed.show.title };
    }
    prev = pickPreviousEpisode(active.episodes, active.ep);
  } catch (_) { prev = null; }
  if (api._pageStill && !api._pageStill(el)) { done(); return true; }
  if (!prev) {
    el.innerHTML = '<h2>Podcast</h2><p>No earlier episode turned up in the feed for “' + escH(active.show.title || '') + '”.</p><div class="src">' + sourceLine(active.source) + '</div>'; // void-review: ok (escH escapes show title; sourceLine returns fixed markup)
    done();
    return true;
  }
  active.ep = prev;
  renderShowCard(el, active.show, prev, active.source);
  done();
  return true;
}
async function playShow(text, api) {
  const asked = latestEpisodeOf(text); if (!asked) return false;
  const { showPage } = api;
  const el = showPage((p) => { p.dataset.cardKind = 'Podcast'; p.setAttribute('aria-busy', 'true'); p.innerHTML = '<h2>Podcast</h2><p class="sub">Finding the latest episode of ' + escH(asked.show) + '…</p>'; });
  // aria-busy says the card is still being filled: a screen reader waits for the episode, and so does the outcome exam (tools/exam.mjs)
  const done = () => el.removeAttribute('aria-busy');
  let ep = null, show = null, found = null, one = null, episodes = null;
  try {
    // one ask first (/api/podcasts?latest=: the directory, the show and the newest episode together, cached on the edge); the older two-step
    // path (search, then the whole feed) runs only when that ask itself could not be read
    one = await fetch('/api/podcasts?latest=' + encodeURIComponent(asked.show)).then((r) => r.json()).catch(() => null);
    if (one && one.ok && one.episode) { ep = one.episode; show = one.show; found = one; }
  } catch (_) {}
  if (!ep && !(one && one.ok === false)) try {
    found = await fetch('/api/podcasts?q=' + encodeURIComponent(asked.show)).then((r) => r.json());
    show = pickShow(found && found.shows, asked.show);
    if (show) {
      const feed = await fetch('/api/podcasts?feed=' + encodeURIComponent(show.feed)).then((r) => r.json());
      episodes = feed && feed.show && feed.show.episodes;
      ep = episodes && episodes.find((e) => e && /^https:\/\//.test(e.audio || '') && !e.video);
      if (feed && feed.show && feed.show.title) show = { ...show, title: feed.show.title };
    }
  } catch (_) { ep = null; }
  if (api._pageStill && !api._pageStill(el)) { done(); return true; } // a card left behind is not still loading
  if (!show || !ep) {
    el.innerHTML = '<h2>Podcast</h2><p>No public episode turned up for “' + escH(asked.show) + '”. The directory or the show’s feed did not answer.</p><div class="src">Looked up on <a href="https://podcasts.apple.com/" target="_blank" rel="noopener">Apple’s podcast directory</a>, then the show’s own RSS.</div>';
    done();
    return true;
  }
  lastShow = { show, ep, episodes, source: found && found.source };
  renderShowCard(el, show, ep, found && found.source);
  done();
  return true;
}
async function run(text, api) {
  if (await playPreviousShow(text, api)) return 'podcast';
  if (await playShow(text, api)) return 'podcast';
  const { showPage, esc } = api, want = episodeAsked(text);
  const el = showPage((p) => { p.innerHTML = '<h2>Verse Out Loud</h2><div class="sub">\u2026</div>'; });
  let all = [];
  try { const r = await fetch('/podcast/episodes.json', { cache: 'no-cache' }); all = r.ok ? ((await r.json()).episodes || []).filter((e) => e && !e.hidden) : []; } catch (_) {}
  if (api._pageStill && !api._pageStill(el)) return 'podcast';
  if (!all.length) { el.innerHTML = '<h2>Verse Out Loud</h2><p>A new episode is on its way: one goes up only when it passes Verse’s own quality check.</p>'; return 'podcast'; }
  const show = (n) => {
    const ep = all.find((e) => e.n === n) || all[all.length - 1];
    el.innerHTML = cardHtml(ep, all, esc, location.origin);
    const audio = el.querySelector('.vpod-audio'), link = location.origin + '/podcast/?ep=' + ep.n;
    const share = async (u, title) => { try { if (navigator.share) { await navigator.share({ title, url: u }); return; } } catch (_) { return; } try { await navigator.clipboard.writeText(u); api.toast ? api.toast('Link copied') : 0; } catch (_) {} };
    el.querySelector('[data-act="share"]').onclick = () => share(link, 'Verse Out Loud: ' + ep.title);
    el.querySelector('[data-act="moment"]').onclick = () => share(location.origin + '/podcast/' + ep.file + '#t=' + Math.floor(audio.currentTime || 0), 'Verse Out Loud at ' + mmss(audio.currentTime || 0));
    el.querySelectorAll('.vpod-line[data-t]').forEach((p) => { p.onclick = () => { audio.currentTime = +p.dataset.t; audio.play().catch(() => {}); }; });
    audio.ontimeupdate = () => { let cur = null; el.querySelectorAll('.vpod-line[data-t]').forEach((p) => { if (+p.dataset.t <= audio.currentTime) cur = p; p.style.opacity = ''; }); if (cur) cur.style.opacity = '1'; el.querySelectorAll('.vpod-line[data-t]').forEach((p) => { if (p !== cur && !audio.paused) p.style.opacity = '.7'; }); };
    el.querySelectorAll('[data-ep]').forEach((a) => { a.onclick = (e) => { e.preventDefault(); show(+a.dataset.ep); }; });
  };
  const fallback = previousEpisodeOf(text) && all.length >= 2 ? all[all.length - 2].n : all[all.length - 1].n;
  show(want || fallback);
  return 'podcast';
}

export default {
  name: 'podcast',
  examples: ['play the podcast', 'latest episode', 'verse podcast', 'verse out loud', "play verse's podcast", 'listen to your podcast', 'episode 1', 'podcast rss', 'does verse have a podcast', 'play the latest episode of radiolab'],
  nearMisses: ['best podcasts about history', 'start a podcast', 'make me a podcast about cats', 'latest episode of the office'],
  match(lower) { return wantsPodcast(lower); },
  run,
};

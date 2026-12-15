/**
 * verse-game skill — opens Verse's own standalone and ask-routed arcade/puzzle games before any web or video search runs:
 * "play maze dash", "maze dash", "play stack tower", "play voidspire descent", "play verse jrpg", "play verse adventure",
 * "play color match", "play memory pairs", "play number climb", "play star tap", "play reaction time", "play typing".
 * Reads GAMES from lib/arcade-list.js so every game stays aligned with /arcade/.
 * Contract: { name, examples, nearMisses, match(lower, text), run(text, api) }
 */
import { GAMES } from '../lib/arcade-list.js';
import { findGame } from '../lib/games-search.js';

const STANDALONE_IDS = new Set([
  'adventure',
  'kaypro',
  'jrpg',
  'roguelike',
  'quick-hands',
  'patience',
  'ridge-duel',
  'bulbglow',
  'stack-tower',
  'starfall-stacks',
  'starcode',
  'maze-dash',
  'comet-chase',
  'baseball',
  'bowling',
  'verse',
  'orbit-arena',
  'sky-guard',
  'skyway',
  'climb',
  'speedway',
  'cubes',
  'parlor',
]);
const ASK_ONLY_IDS = new Set(['quiz', 'math', 'reaction', 'typing']);
const PREFIX_RE = /^(?:please\s+)?(?:(?:let'?s|lets|can i|could i|i want to|wanna)\s+)?(?:(play|open|start|launch|try)\s+)?(?:a\s+|an\s+|the\s+)?(?:game\s+of\s+)?/i;
const TRAILER_RE = /\s+(?:on\s+verse|here|now|please)$/i;
const NOT_GAME_RE = /\b(?:tutorial|guide|how\s+to|history|review|trailer|video|clip|song|music|code|source|definition|meaning|wiki|facts?|news|jobs?|paint)\b/i;

function norm(text) {
  return String(text || '').trim().toLowerCase().replace(/[’']/g, "'").replace(/[?!.]+$/, '').replace(/\s+/g, ' ');
}

/** the Verse game from lib/arcade-list.js that an ask names, or null. Pure. */
// like games were combined into one: these old names open the game that absorbed them, on that mode
const MERGED = { 'maze dash': ['comet-chase', 'dash'], 'stack tower': ['starfall-stacks', 'tower'], 'pong': ['void-breaker', 'duel'], 'verse pong': ['void-breaker', 'duel'], 'star duel': ['orbit-arena', 'duel'], 'tank maze': ['orbit-arena', 'tanks'], 'star tap': ['quick-hands', 'star'], 'number climb': ['quick-hands', 'climb'], 'color match': ['quick-hands', 'color'], 'memory pairs': ['quick-hands', 'memory'] };

/** the Verse game an ask names: the old name lookup first, then every game, room, mode, world and rival in lib/games-search.js. Pure. */
export function verseGameOf(text, games = GAMES) {
  return namedGameOf(text, games) || findGame(text, games);
}

function namedGameOf(text, games = GAMES) {
  const raw = norm(text);
  if (!raw || raw.length > 60 || NOT_GAME_RE.test(raw)) return null;
  const named = raw.replace(PREFIX_RE, '').replace(TRAILER_RE, '').replace(/\s+game$/, '').trim();
  if (MERGED[named]) { const [id, mode] = MERGED[named], into = (games || []).find((g) => g && g.id === id); if (into) return { ...into, where: into.where + '?mode=' + mode }; }
  const pm = PREFIX_RE.exec(raw);
  const hasPlayVerb = !!(pm && pm[1]);
  let stem = raw.slice(pm ? pm[0].length : 0).replace(TRAILER_RE, '').trim();
  const hasGameWord = /\s+game$/.test(stem);
  stem = stem.replace(/\s+game$/, '').trim();
  if (!stem) return null;

  const bareStem = stem.replace(/^verse\s+/, '').trim();
  for (const g of games || []) {
    if (!g || !g.name) continue;
    const isStandalone = STANDALONE_IDS.has(g.id);
    const isAskFallback = ASK_ONLY_IDS.has(g.id);
    if (!isStandalone && !isAskFallback) continue;
    // Generic single/two-word topics (quiz, reaction time, typing, math quiz) keep bare lookups unless play/open/game is asked.
    if (isAskFallback && !hasPlayVerb && !hasGameWord) continue;
    if (g.id === 'verse' && !hasPlayVerb && !hasGameWord) continue; // the bare word is the site itself, not a game ask
    const title = norm(g.name);
    const shortTitle = title.replace(/^verse\s+/, '');
    const idPhrase = String(g.id || '').replace(/-/g, ' ');
    const aliases = isStandalone
      ? new Set([title, shortTitle, idPhrase])
      : new Set([title, shortTitle, g.id === 'reaction' ? 'reaction' : '', g.id === 'typing' ? 'typing' : ''].filter(Boolean));
    if (aliases.has(stem) || aliases.has(bareStem)) return g;
  }
  return null;
}

function renderCard(el, g, esc) {
  el.dataset.noForge = '1';
  el.dataset.cardPlain = '1';
  el.innerHTML = ''
    + '<h2 style="margin:0 0 4px">' + esc(g.name) + '</h2>'
    + '<p class="sub" style="margin:0 0 10px">' + esc(g.line || '') + '</p>'
    + '<iframe src="' + esc(g.where) + '" title="' + esc(g.name) + '" loading="eager" '
    + 'style="display:block;width:100%;height:min(60vh,560px);height:min(60dvh,560px);border:1px solid rgba(255,255,255,.16);border-radius:12px;background:#090812"></iframe>'
    + '<p class="sub" style="margin:10px 0 0">'
    + '<a href="' + esc(g.where) + '">Open full screen</a> · <a href="/arcade/">All ' + GAMES.length + ' games</a>'
    + '</p>';
}

async function run(text, api) {
  const g = verseGameOf(text);
  if (!g) return 'none';
  if (String(g.where || '').startsWith('/?q=')) {
    const q = decodeURIComponent(g.where.slice(4));
    if (api && api.stage && typeof api.stage.ask === 'function') {
      await api.stage.ask(q);
      return 'verse-game';
    }
  }
  const fallback = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const esc = api && typeof api.esc === 'function' ? api.esc : fallback;
  api.showPage((el) => renderCard(el, g, esc));
  if (api && typeof api.say === 'function') api.say(g.name + ' · play right here');
  return 'verse-game';
}

export default {
  name: 'verse-game',
  verseGameOf,
  examples: [
    'play maze dash',
    'maze dash',
    'play stack tower',
    'play voidspire descent',
    'play verse jrpg',
    'play verse adventure',
    'play color match',
    'play memory pairs',
    'play number climb',
    'play star tap',
    'play reaction time',
    'play typing',
  ],
  nearMisses: [
    'how to draw a maze',
    'history of roguelike games',
    'typing speed facts',
    'reaction video',
    'color match paint',
    'play music',
    'play chess',
    'quiz me',
  ],
  match(lower, text) { return !!verseGameOf(text || lower); },
  run,
};

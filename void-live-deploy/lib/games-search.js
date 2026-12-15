// One searchable index of every Verse game, built from lib/arcade-list.js (GAMES) so a new game row is found by Ask on its own.
// Added by hand here: each game's rival names and styles (ALIASES), and the rooms, modes and worlds inside a game (SUBS).
// tools/games-search.test.mjs fails when a /games/ page, a Patience game, a Parlor room, a Cubes mode or a combination-game world has no entry.
// An alias starting with ~ is a plain word that only counts when the ask says play, open, start or game ("play snake").
import { GAMES } from './arcade-list.js';

export const ALIASES = {
  'comet-chase': ['pac-man', 'pacman', 'ms pac-man', 'maze chase', 'pac-man style game'],
  climb: ['donkey kong', 'kung-fu master', 'kung fu master', 'pitfall', '~platformer'],
  cubes: ['qbert', 'q*bert', 'qix', 'pyramid hop'],
  'starfall-stacks': ['tetris', 'blockout', 'falling blocks', 'stack tower'],
  'dim-void': ['lights out'],
  jrpg: ['lantern kingdom', 'verse jrpg', 'jrpg', 'dragon quest', 'dragon warrior', 'final fantasy', 'verse quest'],
  kaypro: ['kaypro', 'kaypro ii', 'kaypro 2', 'beacon keeper', 'colossal cave', 'colossal cave adventure', 'zork', 'text adventure', 'wang'],
  'merge-void': ['2048', 'threes', 'merge game'],
  'null-sweep': ['minesweeper'],
  'orbit-arena': ['spacewar', 'star duel', 'tank maze'],
  parlor: ['puzzle parlor', 'verse puzzle parlor', 'parlor'],
  patience: ['solitaire', 'card solitaire'],
  'quick-hands': ['simon', 'simon says', '~memory pairs', '~star tap', '~number climb', '~color match'],
  'ridge-duel': ['artillery duel', 'artillery game', 'scorched earth', 'worms'],
  roguelike: ['rogue', 'nethack', 'roguelike', 'dungeon crawler'],
  'sky-guard': ['galaxian', 'galaga', 'space invaders'],
  skyway: ['river raid'],
  snake: ['~snake', 'nokia snake', 'blockade'],
  speedway: ['pole position', 'outrun', 'out run', 'racing game'],
  starcode: ['wordle', 'mastermind', 'codebreaker'],
  'void-breaker': ['breakout', 'arkanoid', 'brick breaker', 'verse pong', 'tennis for two'],
  'orbit-catch': ['frogger', 'freeway'],
  adventure: ['choose your own adventure', 'branching story'],
  baseball: ['baseball game'], bowling: ['bowling game'],
};

// [parent id, name, ?mode for the parent's link, extra names]
const P = (id, name, mode, more = []) => [id, name, mode, more];
export const SUBS = [
  ...['mix', 'quiz', 'math', 'words', 'code', 'catch', 'memory', 'slide', 'gems', 'cube', 'daily', 'fence', 'rotate', 'dig'].map((m) => P('parlor', m[0].toUpperCase() + m.slice(1) + ' room', m, [m + ' room', 'parlor ' + m, 'puzzle parlor ' + m, 'parlor ' + m + ' room', 'puzzle parlor ' + m + ' room'])),
  ...[['klondike', 'Klondike'], ['freecell', 'FreeCell'], ['spider', 'Spider'], ['yukon', 'Yukon'], ['canfield', 'Canfield'], ['pyramid', 'Pyramid'], ['tripeaks', 'TriPeaks'], ['golf', 'Golf'],
    ['fortythieves', 'Forty Thieves'], ['scorpion', 'Scorpion'], ['spiderette', 'Spiderette'], ['bakersdozen', "Baker's Dozen"], ['eightoff', 'Eight Off'], ['simplesimon', 'Simple Simon'], ['beleaguered', 'Beleaguered Castle'],
    ['labellelucie', 'La Belle Lucie'], ['russian', 'Russian Solitaire'], ['bakersgame', "Baker's Game"], ['clock', 'Clock'], ['accordion', 'Accordion'], ['calculation', 'Calculation'], ['acesup', 'Aces Up'], ['gaps', 'Gaps'], ['montecarlo', 'Monte Carlo']]
    .map(([m, n]) => P('patience', n, m, [n + ' solitaire', n + ' patience', 'patience ' + n, 'solitaire ' + n, '~' + n])),
  ...['pyramid', 'claim', 'mix', 'daily'].map((m) => P('cubes', m[0].toUpperCase() + m.slice(1), m, ['cubes ' + m, 'verse cubes ' + m])),
  ...[['dash', 'Maze Dash', 'maze dash'], ['rush', 'Rush', 'comet chase rush'], ['duel', 'Duel', 'comet chase duel']].map(([m, n, a]) => P('comet-chase', n, m, [a])),
  P('starfall-stacks', 'Tower', 'tower', ['tower mode', 'stack tower']),
  P('orbit-arena', 'Star Duel', 'duel', ['star duel']), P('orbit-arena', 'Tank Maze', 'tanks', ['tank maze']),
  P('void-breaker', 'Duel', 'duel', ['verse pong', 'pong', 'verse breaker duel']),
  ...[['star', 'Star Tap'], ['climb', 'Number Climb'], ['color', 'Color Match'], ['memory', 'Memory Pairs']].map(([m, n]) => P('quick-hands', n, m, [n])),
  ...[['stacks', 'Starfall Stacks'], ['comet', 'Comet Chase'], ['breaker', 'Verse Breaker'], ['bowling', 'Bowling'], ['baseball', 'Baseball'], ['serpent', 'Verse Snake'], ['orbit', 'Orbit Arena'], ['memory', 'Memory Pairs'], ['beacon', 'Beacon Keeper'],
    ['code', 'Starcode'], ['sweep', 'Null Sweep'], ['merge', 'Merge Verse'], ['tap', 'Star Tap'], ['color', 'Color Match'], ['climb', 'Number Climb'], ['skyway', 'Verse Skyway'], ['guard', 'Sky Garden Guard'], ['courts', 'Courts'], ['finale', 'Supernova Medley'], ['catch', 'Orbit Catch'], ['vclimb', 'Verse Climb'], ['cubes', 'Verse Cubes']]
    .map(([z, n]) => P('verse', n + ' world', null, [n + ' world', n + ' zone', 'verse ' + n + ' world', 'verse ' + n + ' zone', 'verse world ' + n])),
];

const SKIP = new Set(['blackjack']); // answered by the Card table, which opens this game (an iframe of it would open Verse inside Verse)
const PREFIX = /^(?:please\s+)?(?:(?:let'?s|lets|can i|could i|i want to|wanna)\s+)?(?:(play|open|start|launch|try)\s+)?(?:a\s+|an\s+|the\s+)?(?:game\s+of\s+)?/i;
export const key = (s) => String(s || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9*]+/g, '');
const strip = (s) => String(s || '').trim().toLowerCase().replace(/[?!.]+$/, '').replace(/\s+/g, ' ');

/** every searchable entry: { id, name, where, line, strong: Set, weak: Set }. Pure. */
export function entries(games = GAMES) {
  const out = [], byId = new Map();
  for (const g of games || []) {
    if (!g || !g.id || !String(g.where || '').startsWith('/games/') || SKIP.has(g.id)) continue;
    const e = { id: g.id, name: g.name, where: g.where, line: g.line, strong: new Set(), weak: new Set() };
    const short = String(g.name).replace(/^verse\s+/i, '');
    for (const n of [g.name, 'verse ' + short]) e.strong.add(key(n));
    e.weak.add(key(short)); e.weak.add(key(g.id.replace(/-/g, ' ')));
    for (const a of ALIASES[g.id] || []) (a[0] === '~' ? e.weak : e.strong).add(key(a.replace(/^~/, '')));
    out.push(e); byId.set(g.id, e);
  }
  for (const [id, name, mode, more] of SUBS) {
    const p = byId.get(id); if (!p) continue;
    const e = { id: id + ':' + (mode || key(name)), name: p.name + ' · ' + name, where: p.where + (mode ? '?mode=' + mode : ''), line: p.line, strong: new Set(), weak: new Set() };
    for (const a of more) (a[0] === '~' ? e.weak : e.strong).add(key(a.replace(/^~/, '')));
    out.push(e);
  }
  return out;
}

/** the entry an ask names (a game, a room, a mode, a world, or a rival's name), or null. The first entry to claim a name keeps it. Pure. */
export function findGame(text, games = GAMES) {
  const raw = strip(text);
  if (!raw || raw.length > 60) return null;
  const pm = PREFIX.exec(raw), played = !!(pm && pm[1]);
  let stem = raw.slice(pm ? pm[0].length : 0).replace(/\s+(?:on\s+verse|here|now|please)$/, '').trim();
  const gameWord = /\s+game$/.test(stem);
  stem = stem.replace(/\s+game$/, '').trim();
  const k = key(stem), kv = key(stem.replace(/^verse\s+/, '')), k0 = key(raw.slice(pm ? pm[0].length : 0).replace(/\s+(?:on\s+verse|here|now|please)$/, '')); // k0 keeps a trailing "game" (Baker's Game)
  if (!k) return null;
  const list = entries(games);
  const hit = list.find((e) => e.strong.has(k) || e.strong.has(kv) || e.strong.has(k0)) || ((played || gameWord) ? list.find((e) => e.weak.has(k) || e.weak.has(kv) || e.weak.has(k0)) : null);
  return hit || null;
}

/** every phrase Ask knows for one entry, for tests and "did you mean". */
export const phrases = (e) => [...e.strong];

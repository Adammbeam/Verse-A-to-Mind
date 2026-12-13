// Beacon Keeper: the whole world, put together. createGame(WORLD, { seed }) from engine.js plays it.
import { ROOMS, ITEMS, INTRO, HELP, RANKS } from './world-rooms.js';
import { RULES, HINTS, HELPERS } from './world-rules.js';

export const WORLD = { title: 'Beacon Keeper', max: 100, start: 'dock', intro: INTRO, help: HELP, ranks: RANKS, rooms: ROOMS, items: ITEMS, rules: RULES, hints: HINTS, helpers: HELPERS, vocab: ['north', 'south', 'east', 'west', 'up', 'down'] };
export { song } from './world-rules.js';

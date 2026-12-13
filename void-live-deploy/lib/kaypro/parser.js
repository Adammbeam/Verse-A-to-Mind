// Beacon Keeper's parser: a line of English in, a list of plain commands out. It knows nothing about the world's rooms
// or items; the engine resolves nouns. It handles verbs with synonyms and abbreviations, articles, several commands on
// a line, lists of objects, "all", pronouns, prepositions with a second object, and a "did you mean" for typos.

export const DIRS = { n: 'north', north: 'north', s: 'south', south: 'south', e: 'east', east: 'east', w: 'west', west: 'west', u: 'up', up: 'up', d: 'down', down: 'down', ne: 'northeast', nw: 'northwest', se: 'southeast', sw: 'southwest', in: 'in', out: 'out' };

// verb id -> the words and phrases that mean it (the longest phrase wins, so "pick up" beats "pick")
const TABLE = {
  look: 'look, l', examine: 'examine, x, inspect, study, check, look at, look in, look inside, have a look at', search: 'search, rummage, look under, look behind, look through',
  inventory: 'inventory, inv, i, items, what do i have, what am i carrying', take: 'take, get, grab, carry, hold, catch, pick up, pick', drop: 'drop, discard, release, put down, set down',
  put: 'put, place, insert, stick, tuck', give: 'give, hand, offer, feed', open: 'open, unlatch', close: 'close, shut', wear: 'wear, don, put on, slip on, pull on', remove: 'remove, doff, take off, pull off',
  push: 'push, press, tap, prod', pull: 'pull, tug, yank', turn: 'turn, rotate, twist, switch', read: 'read, peruse', clean: 'clean, wipe, polish, dust, scrub', unscrew: 'unscrew, loosen', screw: 'screw, tighten',
  focus: 'focus, adjust, tune', climb: 'climb, scale', play: 'play', wave: 'wave', pet: 'pet, stroke, hug, cuddle, scratch', talk: 'talk, speak, say, hello, hi, greet', listen: 'listen, hear', smell: 'smell, sniff',
  wait: 'wait, z, rest', jump: 'jump, hop, bounce', sing: 'sing, hum, dance', use: 'use', hint: 'hint, hints, clue, stuck', help: 'help, commands', map: 'map, m', undo: 'undo', again: 'again, g', oops: 'oops',
  save: 'save', load: 'load, restore', restart: 'restart', score: 'score', yes: 'yes, y, yeah, yep', no: 'no, nope', quit: 'quit, q', brief: 'brief', verbose: 'verbose', go: 'go, walk, run, head, travel, move, enter',
};
export const VERB_ID = new Map();
for (const [id, list] of Object.entries(TABLE)) for (const phrase of list.split(', ')) VERB_ID.set(phrase, id);
const PREPS = new Set(['in', 'into', 'inside', 'on', 'onto', 'to', 'with', 'from', 'under', 'at', 'using', 'against', 'off']);
const SKIP = new Set(['the', 'a', 'an', 'some', 'my', 'of', 'your']);
const PRONOUN = new Set(['it', 'them', 'him', 'her']);
const ALLWORDS = new Set(['all', 'everything']);
const SINGLE_VERBS = [...VERB_ID.keys()].filter((k) => !k.includes(' '));

// edit distance with a swap counted as one step, so "tkae" is one step from "take"
export function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
/** the one known word a typo most likely meant, or null when there is none or two are equally close */
export function nearest(word, list) {
  if (word.length < 3) return null;
  const limit = word.length <= 4 ? 1 : 2;
  let best = null, bestD = 99, tie = false;
  for (const w of list) {
    if (Math.abs(w.length - word.length) > limit) continue;
    const dist = distance(word, w);
    if (dist < bestD) { best = w; bestD = dist; tie = false; } else if (dist === bestD && w !== best) tie = true;
  }
  return best && bestD <= limit && !tie ? best : null;
}
const normal = (s) => String(s).toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[^a-z0-9 .,;!?'-]/g, ' ');

function verbAt(tokens) {
  for (let n = Math.min(4, tokens.length); n >= 1; n--) { const id = VERB_ID.get(tokens.slice(0, n).join(' ')); if (id) return { id, n }; }
  return null;
}
function nounLists(tokens) {
  const lists = [[]];
  for (const t of tokens) { if (t === 'and' || t === ',') lists.push([]); else if (!SKIP.has(t)) lists[lists.length - 1].push(t); }
  return lists.filter((l) => l.length);
}

/** parse(line, vocab) -> { ok: true, cmds } or { ok: false, kind, word, suggest? }. vocab: the set of the world's noun words. */
export function parse(line, vocab = new Set()) {
  const clauses = normal(line).replace(/\band then\b|\bthen\b/g, '.').split(/[.;!?]+/).map((c) => c.replace(/,/g, ' , ').trim()).filter(Boolean);
  if (!clauses.length) return { ok: false, kind: 'empty' };
  const cmds = [], known = [...vocab];
  for (const clause of clauses) {
    let tokens = clause.split(/\s+/).filter((t) => t !== 'please');
    while (tokens.length > 1 && SKIP.has(tokens[0])) tokens.shift();
    if (tokens.length === 1 && DIRS[tokens[0]]) { cmds.push({ verb: 'go', dir: DIRS[tokens[0]], objs: [], all: false, prep: null, iobj: null }); continue; }
    const found = verbAt(tokens);
    if (!found) {
      const close = nearest(tokens[0], SINGLE_VERBS);
      const suggest = close ? { to: close, line: [close, ...tokens.slice(1)].join(' ') } : undefined;
      return { ok: false, kind: 'verb', word: tokens[0], suggest };
    }
    tokens = tokens.slice(found.n);
    const cmd = { verb: found.id, dir: null, objs: [], all: false, prep: null, iobj: null };
    if (cmd.verb === 'go' && tokens[0] === 'to') tokens.shift();
    while (cmd.verb === 'go' && SKIP.has(tokens[0])) tokens.shift();
    if (cmd.verb === 'go' && DIRS[tokens[0]]) { cmd.dir = DIRS[tokens[0]]; tokens = []; }
    const at = tokens.findIndex((t) => PREPS.has(t));
    let main = tokens, rest = [];
    if (at === 0) { cmd.prep = tokens[0]; main = tokens.slice(1); }
    else if (at > 0) { main = tokens.slice(0, at); cmd.prep = tokens[at]; rest = tokens.slice(at + 1); }
    for (const t of [...main, ...rest]) {
      if (SKIP.has(t) || PREPS.has(t) || ALLWORDS.has(t) || PRONOUN.has(t) || t === 'and' || t === ',' || t === 'except' || /^\d+$/.test(t) || VERB_ID.has(t) || vocab.has(t) || DIRS[t] || !vocab.size) continue;
      const to = nearest(t, known);
      return { ok: false, kind: 'noun', word: t, suggest: to ? { to, line: clause.split(/\s+/).map((x) => (x === t ? to : x)).join(' ') } : undefined };
    }
    cmd.all = main.some((t) => ALLWORDS.has(t));
    cmd.objs = nounLists(main.filter((t) => !ALLWORDS.has(t) && t !== 'except'));
    cmd.iobj = rest.length ? nounLists(rest)[0] || null : null;
    cmds.push(cmd);
  }
  return { ok: true, cmds };
}

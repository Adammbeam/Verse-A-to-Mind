// Beacon Keeper's engine: the rules of a text adventure, with no story in it. A world (rooms, items, rules, hints)
// goes in; a game comes out that takes a line of English and answers in text. Everything that changes lives in one
// plain-JSON state, so save, load, undo and autosave are copies of it, and the seeded generator's place is part of it.
import { parse } from './parser.js';
import { makeRng } from './rng.js';

const META = new Set(['help', 'hint', 'map', 'undo', 'again', 'oops', 'save', 'load', 'restart', 'score', 'quit', 'yes', 'no', 'brief', 'verbose', 'inventory', 'wait']);
const IDLE = ['Time passes, gently.', 'You take a moment. The station hums.', 'A quiet minute goes by.'];
const FUMBLE = { push: 'You give it a push. Nothing obvious happens.', pull: 'You tug at it. It stays put.', turn: 'It does not turn, but it is nice of you to try.', use: 'You will need to say more than that: how do you want to use it?', climb: 'There is nothing here to climb.', play: 'Nothing here to play.', wave: 'You wave. The station waves back, in its way.', pet: 'It does not seem to need petting.', talk: 'Nobody here is up for a chat, but the station hums back.', listen: 'You hear the soft hum of the station.', smell: 'It smells like clean metal and warm tea.', jump: 'Boing! You bob in the gentle gravity.', sing: 'You hum a little tune. It sounds good in here.', read: 'There is nothing to read there.', clean: 'It is clean enough.', focus: 'There is nothing here to focus.', unscrew: 'It is not held on by screws.', screw: 'Nothing here to screw.', open: 'It does not open.', close: 'It does not close.', search: 'You find nothing you had not seen.', wear: 'You cannot wear that.', remove: 'You are not wearing that.', give: 'It does not want that, but thank you.', put: 'That does not fit there.' };
const NEEDS_HELD = new Set(['wear', 'give', 'put', 'drop']);

export function createGame(world, { seed = 1, io = {} } = {}) {
  const items = world.items, rooms = world.rooms, rng = makeRng(seed);
  const vocab = new Set(world.vocab || []);
  for (const it of Object.values(items)) it.words.forEach((w) => vocab.add(w));
  for (const r of Object.values(rooms)) (r.words || []).forEach((w) => vocab.add(w));
  const fresh = () => ({ v: 1, seed, rng: rng.state, room: world.start, loc: Object.fromEntries(Object.entries(items).map(([id, it]) => [id, it.loc])), flags: {}, score: 0, scored: [], moves: 0, visited: [world.start], it: null, brief: false, hint: {}, won: false });
  let S = fresh(), pending = null, suggestion = null, last = '', lastBad = null;
  const undo = [];
  const snap = () => { S.rng = rng.state; return JSON.stringify(S); };
  const load = (text) => { S = JSON.parse(text); rng.state = S.rng; };

  const the = (id) => (items[id].proper ? items[id].name : 'the ' + items[id].name);
  const a = (id) => (items[id].proper ? items[id].name : items[id].plural ? 'some ' + items[id].name : (/^[aeiou]/i.test(items[id].name) ? 'an ' : 'a ') + items[id].name);
  const isOpen = (id) => items[id].open === true || !!S.flags['open:' + id];
  const held = (id) => { const l = S.loc[id]; return l === 'inv' || l === 'worn' || (typeof l === 'string' && l.startsWith('in:') && isOpen(l.slice(3)) && held(l.slice(3))); };
  const here = (id, room = S.room) => { const l = S.loc[id]; return l === room || (typeof l === 'string' && l.startsWith('in:') && isOpen(l.slice(3)) && here(l.slice(3), room)); };
  const lit = () => !rooms[S.room].dark || Object.keys(items).some((id) => items[id].light && (held(id) || here(id)));
  const seen = (id) => held(id) || (lit() && here(id));
  const exitsOf = (room = S.room) => Object.fromEntries(Object.entries(rooms[room].exits).map(([d, e]) => [d, typeof e === 'string' ? { to: e } : e]));

  const rank = () => [...world.ranks].reverse().find((r) => S.score >= r[0])[1];
  const ctx = (extra = {}) => {
    const out = [];
    const c = { S, world, items, rooms, rng, out, say: (t) => out.push(t), the, a, held, here, seen, isOpen, ...extra,
      move: (id, to) => { S.loc[id] = to; }, flag: (k, v) => (v === undefined ? S.flags[k] : (S.flags[k] = v)),
      award(key, pts, msg) { if (S.scored.includes(key)) return false; S.scored.push(key); S.score += pts; out.push('[Your score went up by ' + pts + '.' + (msg ? ' ' + msg : '') + ']'); return true; },
      win(text) { S.won = true; out.push(text, '', 'You scored ' + S.score + ' of ' + world.max + ' in ' + S.moves + ' moves. Rank: ' + rank() + '.', 'Type UNDO to step back, RESTART to begin again, or MAP to see the whole station.'); },
      goto: (room) => arrive(room, out) };
    for (const [name, fn] of Object.entries(world.helpers || {})) c[name] = (...args) => fn(c, ...args);
    return c;
  };

  function describeItems() {
    const list = Object.keys(items).filter((id) => here(id) && !items[id].unlisted && S.loc[id] === S.room);
    const lines = list.filter((id) => items[id].listed).map((id) => items[id].listed(ctx({ self: id })));
    const plain = list.filter((id) => !items[id].listed && !items[id].scenery).map(a);
    return [...lines, plain.length ? 'You can see ' + plain.join(', ') + ' here.' : ''].filter(Boolean);
  }
  function describeRoom(full = true) {
    const r = rooms[S.room];
    if (!lit()) return [r.name, r.darkText || 'It is pitch dark. You cannot see a thing.'];
    const desc = typeof r.desc === 'function' ? r.desc(ctx()) : r.desc;
    return [r.name.toUpperCase(), ...(full ? [desc] : []), ...describeItems(), 'Exits: ' + Object.keys(r.exits).join(', ') + '.'];
  }
  function arrive(room, out) {
    const first = !S.visited.includes(room);
    S.room = room; if (first) S.visited.push(room);
    out.push(...describeRoom(first || !S.brief));
  }
  function go(dir, name, out) {
    let e = exitsOf()[dir];
    if (!e && name) { const hit = Object.entries(exitsOf()).find(([, x]) => (rooms[x.to].words || []).some((w) => name.includes(w))); if (hit) e = hit[1]; }
    if (!e) return out.push(dir ? 'You cannot go ' + dir + ' from here. ' + 'Exits: ' + Object.keys(rooms[S.room].exits).join(', ') + '.' : 'Which way? Exits: ' + Object.keys(rooms[S.room].exits).join(', ') + '.');
    const blocked = e.block && e.block(ctx());
    if (blocked) return out.push(blocked);
    arrive(e.to, out);
  }

  function resolve(words, verb, cmd) {
    if (words.id) return { id: words.id };
    if (['it', 'them', 'him', 'her'].includes(words[0])) return S.it && seen(S.it) ? { id: S.it } : { none: 'I am not sure what "' + words[0] + '" means right now.' };
    let hits = Object.keys(items).filter((id) => seen(id) && words.every((w) => items[id].words.includes(w)));
    if (hits.length > 1) {
      const pref = ['drop', 'put', 'give', 'wear'].includes(verb) ? hits.filter(held) : verb === 'take' ? hits.filter((id) => !held(id)) : [];
      if (pref.length) hits = pref;
    }
    if (!hits.length) return { none: dark() ? 'It is too dark to see.' : 'You do not see any "' + words.join(' ') + '" here.' };
    return hits.length === 1 ? { id: hits[0] } : { ids: hits };
  }
  const dark = () => !lit();

  function rule(c, verb, d, i) {
    for (const r of world.rules) {
      if ([].concat(r.verb).includes(verb) && (r.obj === undefined || r.obj === d || (r.obj === '*' && d)) && (r.iobj === undefined || r.iobj === i || (r.iobj === '*' && i)) && (!r.when || r.when(c))) { const n = c.out.length; const res = r.run(c); if (res !== false || c.out.length > n) return true; }
    }
    return false;
  }
  function fallback(c, verb, d, i) {
    const it = d && items[d];
    switch (verb) {
      case 'examine': c.say(it ? (typeof it.desc === 'function' ? it.desc(c) : it.desc) : 'What do you want to examine?'); break;
      case 'read': c.say(it && it.text ? (typeof it.text === 'function' ? it.text(c) : it.text) : FUMBLE.read); break;
      case 'take':
        if (held(d)) c.say('You already have ' + the(d) + '.');
        else if (it.fixed) c.say(it.fixedMsg || 'You cannot pick up ' + the(d) + '.');
        else { c.move(d, 'inv'); c.say('Taken.'); }
        break;
      case 'drop': if (!held(d)) c.say('You are not carrying ' + the(d) + '.'); else { c.move(d, S.room); c.say('Dropped.'); } break;
      case 'put':
        if (!i) c.say('Where do you want to put ' + the(d) + '?');
        else if (!items[i].container) c.say('You cannot put things in or on ' + the(i) + '.');
        else if (!isOpen(i)) c.say(the(i).replace(/^t/, 'T') + ' is closed.');
        else { c.move(d, 'in:' + i); c.say('You put ' + the(d) + ' in ' + the(i) + '.'); }
        break;
      case 'open': case 'close': {
        const it2 = items[d];
        if (!it2.openable) c.say(FUMBLE[verb]);
        else if (isOpen(d) === (verb === 'open')) c.say('It is already ' + verb + 'ed.');
        else { S.flags['open:' + d] = verb === 'open'; const inside = Object.keys(items).filter((x) => S.loc[x] === 'in:' + d); c.say(verb === 'open' ? 'You open ' + the(d) + '.' + (inside.length ? ' Inside you see ' + inside.map(a).join(', ') + '.' : '') : 'You close ' + the(d) + '.'); }
        break;
      }
      case 'search': c.say(it && it.container && isOpen(d) ? 'Inside you see ' + (Object.keys(items).filter((x) => S.loc[x] === 'in:' + d).map(a).join(', ') || 'nothing') + '.' : FUMBLE.search); break;
      case 'wear': if (!it.wearable) c.say(FUMBLE.wear); else if (S.loc[d] === 'worn') c.say('You are already wearing ' + the(d) + '.'); else { c.move(d, 'worn'); c.say('You put on ' + the(d) + '.'); } break;
      case 'remove': if (S.loc[d] !== 'worn') c.say(FUMBLE.remove); else { c.move(d, 'inv'); c.say('You take off ' + the(d) + '.'); } break;
      case 'wait': c.say(rng.pick(IDLE)); break;
      default: c.say(FUMBLE[verb] || 'You cannot do that here.');
    }
  }
  function act(verb, d, i, cmd) {
    const c = ctx({ cmd });
    const takeFirst = (id) => { // the same rules as a TAKE you typed, so nothing is picked up that could not be
      const t = ctx({ verb: 'take', d: id, i: null });
      if (!rule(t, 'take', id, null)) fallback(t, 'take', id, null);
      if (held(id)) c.out.push('(first taking ' + the(id) + ')', ...t.out.filter((l) => l.startsWith('[')));
      else c.out.push(...t.out);
      return held(id);
    };
    if (d && NEEDS_HELD.has(verb) && !held(d) && !items[d].fixed && !takeFirst(d)) return c.out;
    if (i && ['clean', 'unscrew', 'focus'].includes(verb) && items[i] && !held(i) && !items[i].fixed && !takeFirst(i)) return c.out;
    Object.assign(c, { verb, d, i });
    if (!rule(c, verb, d, i)) fallback(c, verb, d, i);
    return c.out;
  }

  function hint() {
    const c = ctx();
    const h = world.hints.find((x) => !x.done(c) && (!x.when || x.when(c)));
    if (!h) return ['You have done everything there is to do. Head for the Beacon room and pull the lever!'];
    const n = S.hint[h.id] || 0; S.hint[h.id] = Math.min(n + 1, h.tiers.length);
    return ['Hint ' + (Math.min(n, h.tiers.length - 1) + 1) + ' of ' + h.tiers.length + ': ' + (([t]) => (typeof t === 'function' ? t(c) : t))([h.tiers[Math.min(n, h.tiers.length - 1)]]) + (n >= h.tiers.length - 1 ? '' : ' (Type HINT again for more.)')];
  }
  function map() {
    const vis = new Set(S.visited), cells = new Map();
    for (const id of vis) { cells.set(id, true); for (const e of Object.values(exitsOf(id))) if (!cells.has(e.to)) cells.set(e.to, false); }
    const at = (x, y) => [...cells.keys()].find((id) => rooms[id].xy[0] === x && rooms[id].xy[1] === y);
    const xs = [...cells.keys()].map((id) => rooms[id].xy[0]), ys = [...cells.keys()].map((id) => rooms[id].xy[1]);
    const rows = [];
    for (let y = Math.min(...ys); y <= Math.max(...ys); y++) {
      let line = '', under = '';
      for (let x = Math.min(...xs); x <= Math.max(...xs); x++) {
        const id = at(x, y), e = id ? exitsOf(id) : {};
        const label = !id ? '' : !cells.get(id) ? '?' : (id === S.room ? '*' : '') + rooms[id].short;
        line += id ? '[' + label.padEnd(10).slice(0, 10) + ']' : ' '.repeat(12);
        line += id && e.east && (cells.get(id) || cells.get(e.east.to)) ? '--' : '  ';
        under += id && e.south ? '     |      ' : ' '.repeat(12); under += '  ';
      }
      rows.push(line.trimEnd(), ...(y < Math.max(...ys) ? [under.trimEnd()] : []));
    }
    return [...rows, '* is where you are.'];
  }

  function runCmds(cmds, out) {
    for (let n = 0; n < cmds.length; n++) {
      const cmd = cmds[n];
      if (cmd.verb === 'go') { go(cmd.dir, cmd.objs[0] && cmd.objs[0].join(' '), out); continue; }
      if (cmd.verb === 'look') { out.push(...describeRoom(true)); continue; }
      if (cmd.verb === 'inventory') { const inv = Object.keys(items).filter((id) => S.loc[id] === 'inv' || S.loc[id] === 'worn'); out.push(inv.length ? 'You are carrying: ' + inv.map((id) => a(id) + (S.loc[id] === 'worn' ? ' (worn)' : '')).join(', ') + '.' : 'You are not carrying anything.'); continue; }
      if (cmd.verb === 'wait') { out.push(rng.pick(IDLE)); continue; }
      const ids = [];
      let iobj = null;
      if (cmd.verb === 'give' && !cmd.iobj && cmd.objs.length === 1 && cmd.objs[0].length > 1 && resolve(cmd.objs[0], 'give', cmd).none) {
        const w = cmd.objs[0], k = [...w.keys()].slice(1).find((x) => !resolve(w.slice(0, x), 'give', cmd).none && !resolve(w.slice(x), 'give', cmd).none);
        if (k) { cmd.iobj = w.slice(0, k); cmd.objs = [w.slice(k)]; }
      }
      for (const words of cmd.all ? [] : cmd.objs) {
        const r = resolve(words, cmd.verb, cmd);
        if (r.none) { out.push(r.none); ids.length = 0; ids.push(null); break; }
        if (r.ids) { pending = { cmds, n, slot: 'objs', words, ids: r.ids }; out.push('Which do you mean, ' + r.ids.map((x) => the(x)).join(' or ') + '?'); return; }
        ids.push(r.id);
      }
      if (ids[0] === null) continue;
      if (cmd.all) {
        const pool = Object.keys(items).filter((id) => (cmd.verb === 'take' ? here(id) && S.loc[id] !== 'in:beacon' && !items[id].fixed && !items[id].scenery : held(id)));
        if (!['take', 'drop'].includes(cmd.verb)) { out.push('You can only use ALL with TAKE and DROP.'); continue; }
        if (!pool.length) { out.push(cmd.verb === 'take' ? 'There is nothing here to take.' : 'You are not carrying anything.'); continue; }
        ids.push(...pool);
      }
      if (cmd.iobj) {
        const r = resolve(cmd.iobj, cmd.verb, cmd);
        if (r.none) { out.push(r.none); continue; }
        if (r.ids) { pending = { cmds, n, slot: 'iobj', words: cmd.iobj, ids: r.ids }; out.push('Which do you mean, ' + r.ids.map((x) => the(x)).join(' or ') + '?'); return; }
        iobj = r.id;
      }
      if (!ids.length) { ids.push(null); }
      for (const d of ids) {
        const res = act(cmd.verb, d, iobj, cmd);
        if (d) S.it = d;
        out.push(...(ids.length > 1 || cmd.all ? res.map((t, k) => (k === 0 ? items[d].name + ': ' : '') + t) : res));
      }
    }
  }

  function run(line) {
    const out = [], text = String(line).trim();
    if (pending) {
      const words = text.toLowerCase().split(/\s+/).filter((w) => !['the', 'a', 'an'].includes(w));
      const hit = words.length && pending.ids.filter((id) => words.every((w) => items[id].words.includes(w)));
      if (hit && hit.length === 1) {
        const p = pending; pending = null;
        const cmds = JSON.parse(JSON.stringify(p.cmds));
        const pick = Object.assign([], { id: hit[0] });
        if (p.slot === 'objs') cmds[p.n].objs = cmds[p.n].objs.map((o) => (o.join() === p.words.join() ? pick : o)); else cmds[p.n].iobj = pick;
        undo.push(snap()); S.moves++;
        runCmds(cmds.slice(p.n), out);
        return out.join('\n');
      }
      pending = null;
    }
    const parsed = parse(text, vocab);
    if (!parsed.ok) {
      lastBad = parsed.word || null; last = text;
      if (parsed.kind === 'empty') return 'Say what you want to do, or type HELP.';
      if (parsed.suggest) { suggestion = parsed.suggest.line; return 'I do not know "' + parsed.word + '". Did you mean "' + parsed.suggest.to + '"? Type Y to try "' + parsed.suggest.line + '".'; }
      return parsed.kind === 'verb' ? 'I do not know how to "' + parsed.word + '". Type HELP for a few ideas, or HINT if you are stuck.' : 'I do not know the word "' + parsed.word + '" here. Look around, or try another word.';
    }
    const first = parsed.cmds[0].verb;
    if (parsed.cmds.length === 1 && META.has(first) && first !== 'inventory' && first !== 'wait') return meta(parsed.cmds[0]);
    if (S.won) return 'The Beacon is lit and the game is complete. UNDO steps back, RESTART begins again, MAP and SCORE still work.';
    last = text;
    undo.push(snap()); if (undo.length > 200) undo.shift();
    S.moves++;
    runCmds(parsed.cmds, out);
    return out.join('\n');
  }
  function meta(cmd) {
    const v = cmd.verb;
    switch (v) {
      case 'help': return world.help;
      case 'hint': return hint().join('\n');
      case 'map': return map().join('\n');
      case 'score': return 'You have scored ' + S.score + ' of ' + world.max + ' in ' + S.moves + ' moves. Rank: ' + rank() + '.';
      case 'undo': if (!undo.length) return 'There is nothing to undo.'; load(undo.pop()); return 'Undone. ' + describeRoom(false).join('\n');
      case 'again': return last ? run(last) : 'There is nothing to repeat yet.';
      case 'oops': { const fix = cmd.objs[0] && cmd.objs[0].join(' '); if (!fix || !lastBad) return 'Nothing to correct.'; return run(last.toLowerCase().replace(lastBad, fix)); }
      case 'yes': { const l = suggestion; suggestion = null; return l ? run(l) : 'Yes to what? Try HELP.'; }
      case 'no': suggestion = null; return 'All right.';
      case 'brief': S.brief = true; return 'Short descriptions for rooms you have seen.';
      case 'verbose': S.brief = false; return 'Full descriptions every time.';
      case 'quit': return 'No need to leave: the game saves itself after every move. Close the page whenever you like.';
      case 'restart': undo.length = 0; S = fresh(); rng.state = S.rng = seed >>> 0; return world.intro + '\n' + describeRoom(true).join('\n');
      case 'save': { const slot = (cmd.objs[0] && cmd.objs[0][0]) || '1'; if (!io.save) return 'Saving is not available here.'; io.save(slot, snap()); return 'Saved to slot ' + slot + '.'; }
      case 'load': { const slot = (cmd.objs[0] && cmd.objs[0][0]) || '1'; const t = io.load && io.load(slot); if (!t) return 'There is no save in slot ' + slot + '.'; undo.push(snap()); load(t); return 'Loaded slot ' + slot + '.\n' + describeRoom(true).join('\n'); }
    }
    return '';
  }

  return {
    /** the things in view, for the tap shortcuts on a phone: { id, name, word, held } */
    nouns: () => Object.keys(items).filter((id) => seen(id)).map((id) => ({ id, name: items[id].name, word: items[id].words[0], held: held(id) })),
    get state() { return S; }, vocab, run, snap, load, hint, map, intro: () => world.intro + '\n' + describeRoom(true).join('\n'),
    get undoDepth() { return undo.length; }, get pendingAsk() { return !!pending; }, rank, ctx,
  };
}

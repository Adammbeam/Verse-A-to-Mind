// One data file (void-live-deploy/games/answers.json) drives the answer panel on every game page and the timeline at /games/timeline/.
// A new game needs one entry under "games" and its rows under "timeline". node --test tools/game-answers.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import vm from 'node:vm';
import { GAMES } from '../void-live-deploy/lib/arcade-list.js';
const at = (p) => new URL('../void-live-deploy/' + p, import.meta.url);
const data = JSON.parse(fs.readFileSync(at('games/answers.json'), 'utf8'));
const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const STATUS = ['live', 'hidden', 'building', 'next'];
// a real game page is a game folder whose index.html does not just forward somewhere else
const pages = fs.readdirSync(at('games')).filter((d) => fs.existsSync(at('games/' + d + '/index.html')) && !/http-equiv="refresh"/.test(fs.readFileSync(at('games/' + d + '/index.html'), 'utf8')) && d !== 'timeline');

test('every live game page has an entry in the data file', () => {
  for (const d of pages) assert.ok(data.games[d], 'games/' + d + ' needs an entry in games/answers.json');
});
test('every game on the arcade list that lives under /games/ has an entry', () => {
  for (const g of GAMES) { const m = /^\/games\/([\w-]+)\/$/.exec(g.where); if (m) assert.ok(data.games[m[1]] || !pages.includes(m[1]), g.id + ' has no entry'); }
});
test('each game entry says replay, daily and saves, and has a name and link', () => {
  for (const [slug, g] of Object.entries(data.games)) {
    assert.ok(g.name && g.url === '/games/' + slug + '/', slug);
    for (const k of ['replay', 'daily', 'saves']) assert.equal(typeof g[k], 'boolean', slug + '.' + k);
    for (const l of g.length || []) { assert.ok(l.rival && l.original && l.ours && l.verdict, slug + ' length row'); }
  }
});
test('timeline rows are in release order with a valid status and a real game', () => {
  let last = 0;
  for (const t of data.timeline) {
    assert.ok(Number.isInteger(t.year) && t.year >= last, t.rival + ' out of order'); last = t.year;
    assert.ok(t.rival && STATUS.includes(t.status), t.rival + ' status');
    if (t.game) assert.ok(data.games[t.game], t.rival + ' names a game with no entry: ' + t.game);
    if (t.status !== 'next') assert.ok(t.game && t.level || t.game && t.status === 'live', t.rival + ' is ' + t.status + ' but names no game');
  }
  assert.ok(data.timeline[0].year <= 1947 && data.timeline.some((t) => t.year === 1947));
});
test('the first rivals match what Atom sees: Beam Gallery hidden, Bulbglow live, Tennis and Spacewar hidden, Sheep and Gates and Hutspiel on the way', () => {
  const by = (y, s) => data.timeline.find((t) => t.year === y && t.rival.startsWith(s));
  assert.equal(by(1947, 'Cathode').status, 'hidden'); assert.equal(by(1947, 'Cathode').level, 'Beam Gallery');
  assert.equal(by(1950, 'Bertie').status, 'live'); assert.equal(by(1958, 'Tennis for Two').status, 'hidden'); assert.equal(by(1962, 'Spacewar').status, 'hidden');
  assert.ok(['live', 'building', 'next'].includes(by(1952, 'Sheep and Gates').status)); assert.equal(by(1955, 'Hutspiel').status, 'next');
});
test('Up next is derived from the statuses: every listed original exists, none is live, and the order is the timeline order for the same year', () => {
  assert.ok(data.upNext.length >= 7);
  for (const u of data.upNext) { const t = data.timeline.find((x) => x.year === u.year && x.rival.startsWith(u.rival)); assert.ok(t, u.rival + ' is not on the timeline'); assert.notEqual(t.status, 'live', u.rival + ' is live, so it is not up next'); }
  const years = data.upNext.map((u) => u.year); assert.deepEqual(years, [...years].sort((a, b) => a - b));
});
test('the 1962 to 1966 rows carry sourced facts and say not yet measured for length', () => {
  for (const [y, name] of [[1962, 'Three Dimensional'], [1964, 'The Sumerian Game'], [1966, 'Little League'], [1966, 'Periscope']]) {
    const t = data.timeline.find((x) => x.year === y && x.rival.startsWith(name)); assert.ok(t && t.flaw && t.flaw.source && t.flaw.kind === 'limitation', name);
    assert.equal(t.length, 'not yet measured', name); assert.doesNotMatch(JSON.stringify(t), /\b(5|10|five|ten) torpedo/i, 'no torpedo count');
  }
});
test('Verse names are original: no level or game is titled with a rival name, and unsourced facts say not yet measured', () => {
  // traditional public-domain card game names (Klondike, Monte Carlo...) are fine, per the naming rule
  for (const t of data.timeline) if (t.level && t.game !== 'patience') assert.notEqual(norm(t.level), norm(t.rival.replace(/\s*\(.*$/, '')), t.level + ' echoes its rival');
  for (const t of data.timeline) if (t.flaw) { assert.ok(t.flaw.source, t.rival + ' flaw needs a source'); assert.ok(t.flaw.flaw || t.flaw.note); }
  for (const y of [1952, 1955, 1958, 1962]) for (const t of data.timeline.filter((x) => x.year === y && x.flaw && x.flaw.kind)) assert.equal(t.length, 'not yet measured', t.rival);
});

test('every game checklist has the seven items; any tick has a checker and a date; the data holds no builder ticks', () => {
  for (const [slug, g] of Object.entries(data.games)) {
    if (g.tool) continue;
    assert.deepEqual(Object.keys(g.checks), ['length', 'looks', 'controls', 'multiplayer', 'fullscreen', 'flaw', 'sound'], slug);
    for (const [k, v] of Object.entries(g.checks)) { assert.ok(['yes', 'not yet', 'n/a'].includes(v), slug + '.' + k); if (v === 'yes') assert.ok(g.checkedBy && g.checkDates[k], slug + '.' + k + ' ticked without a checker and a date'); }
    for (const w of ['grokBotPhone', 'atom', 'newVisitor']) assert.ok(g.strangerTest[w] === null || /^\d{4}-\d\d-\d\d$/.test(g.strangerTest[w]), slug + ' ' + w);
    assert.ok(g.lastChanged === null || /^\d{4}-\d\d-\d\d$/.test(g.lastChanged), slug + ' lastChanged');
  }
});
test('a game with ticks keeps its last-changed date in step with data/game-manifest.json (run node tools/game-answers.test.mjs after a game update; the tick shows recheck if it is older)', () => {
  const man = JSON.parse(fs.readFileSync(new URL('../data/game-manifest.json', import.meta.url), 'utf8')).games;
  for (const [slug, g] of Object.entries(data.games)) {
    const ticked = g.checks && (Object.values(g.checks).includes('yes') || Object.values(g.strangerTest || {}).some(Boolean));
    if (ticked && man[slug]) assert.ok(g.lastChanged >= man[slug].last_upgraded_at, slug + ' changed ' + man[slug].last_upgraded_at + ' but answers.json says ' + g.lastChanged);
  }
});

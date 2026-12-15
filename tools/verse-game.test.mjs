// Every Verse game in lib/arcade-list.js routes to a Verse game skill before video-play or web lookup.
// Run: node --test tools/verse-game.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import skill, { verseGameOf } from '../void-live-deploy/skills/verse-game.js';
import { GAMES } from '../void-live-deploy/lib/arcade-list.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dir = resolve(root, 'void-live-deploy', 'skills');

test('every game in GAMES reaches a Verse game skill when asked with "play <name>"', async () => {
  const names = readdirSync(resolve(dir, 'order'))
    .filter((f) => !f.startsWith('.'))
    .sort()
    .map((f) => f.replace(/^\d+-/, ''));
  const mods = [];
  for (const n of names) {
    try { mods.push((await import(pathToFileURL(resolve(dir, n + '.js')).href)).default); } catch (_) {}
  }
  const first = (a) => {
    const k = mods.find((s) => { try { return s.match(a.toLowerCase(), a); } catch (_) { return false; } });
    return k ? k.name : null;
  };
  for (const g of GAMES) {
    const ask = 'play ' + g.name.toLowerCase();
    const hit = first(ask);
    assert.ok(hit, ask + ' missed every skill');
    assert.notEqual(hit, 'video-play', ask + ' fell through to video-play');
  }
  assert.equal(first('play maze dash'), 'verse-game');
  assert.equal(first('maze dash'), 'verse-game');
  assert.equal(first('play chess'), 'games');
  assert.equal(first('quiz me'), 'quiz');
});

test('verseGameOf matches standalone games cleanly and rejects look-alikes', () => {
  assert.equal(verseGameOf('play maze dash')?.id, 'comet-chase'); // Maze Dash is Comet Chase's Dash mode now
  assert.equal(verseGameOf('open stack tower')?.id, 'starfall-stacks'); // Stack Tower is Starfall Stacks' Tower mode now
  assert.equal(verseGameOf('Voidspire Descent')?.id, 'roguelike');
  assert.equal(verseGameOf('play verse jrpg')?.id, 'jrpg');
  assert.equal(verseGameOf('play reaction time')?.id, 'reaction');
  assert.equal(verseGameOf('play typing')?.id, 'typing');
  for (const miss of skill.nearMisses) assert.equal(verseGameOf(miss), null, miss);
});

test('run embeds /games/* in a playable card and delegates /?q= games via stage.ask', async () => {
  let html = '';
  const r1 = await skill.run('play maze dash', {
    esc: (s) => String(s),
    say: () => {},
    showPage(fn) { const el = { dataset: {}, innerHTML: '' }; fn(el); html = el.innerHTML; return el; },
  });
  assert.equal(r1, 'verse-game');
  assert.match(html, /<iframe src="\/games\/comet-chase\/\?mode=dash"/);
  assert.match(html, /All \d+ games/);

  const asked = [];
  const r2 = await skill.run('play typing', {
    stage: { ask: async (q) => asked.push(q) },
    showPage() { throw new Error('should delegate /?q= via stage.ask'); },
  });
  assert.equal(r2, 'verse-game');
  assert.deepEqual(asked, ['typing speed test']);
});

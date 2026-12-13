import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import skill from '../void-live-deploy/skills/echo-rooms.js';
test('the asks about a place or a sound room open Echo Rooms; look-alikes about voices and songs do not', () => {
  for (const e of skill.examples) assert.ok(skill.match(e), e); for (const n of skill.nearMisses) assert.ok(!skill.match(n), n);
  assert.ok(!skill.match('record my voice in the kitchen') && !skill.match('record a song in the garage'));
});
test('the card links to the page and says only fixed words', () => {
  let html = ''; const el = { dataset: {}, set innerHTML(v) { html = v; } }; assert.equal(skill.run('echo rooms', { showPage: (f) => f(el), esc: (s) => String(s) }), 'echo-rooms'); assert.match(html, /href="\/echo-rooms\/"/);
});
test('the page, its skill and its tools-page link exist', () => {
  for (const f of ['void-live-deploy/echo-rooms/index.html', 'void-live-deploy/skills/echo-rooms.js']) assert.ok(fs.existsSync(new URL('../' + f, import.meta.url)), f);
  assert.match(fs.readFileSync(new URL('../void-live-deploy/tools/index.html', import.meta.url), 'utf8'), /href="\/echo-rooms\/"/);
});

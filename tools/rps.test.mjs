// rock paper scissors (skills/rps.js): the three asks open the game, a look-alike does not.
import test from 'node:test';
import assert from 'node:assert/strict';
import skill, { isRPS } from '../void-live-deploy/skills/rps.js';

test('rock paper scissors is the game, and a question about it is not', () => {
  for (const a of ['rock paper scissors', 'play rps', 'play rock paper scissors']) assert.equal(isRPS(a), true, a);
  assert.equal(isRPS('what is rock paper scissors'), false);
  assert.equal(skill.suite().ok, true);
  for (const a of skill.examples) assert.equal(skill.match(a, a), true, a);
});

test('the open game card plays a typed throw and ignores other words', () => {
  const result = { textContent: '' };
  const p = { dataset: {}, innerHTML: '', querySelector: (s) => s === '#result' ? result : null, querySelectorAll: () => [] };
  assert.equal(skill.run('rock paper scissors', { showPage: (build) => { build(p); return p; }, esc: (s) => s }), 'rps');
  for (const c of ['rock', 'paper', 'scissors']) {
    assert.equal(p.play(c), true, c);
    assert.match(result.textContent, new RegExp(`^You: ${c} · Me: (rock|paper|scissors) · (Tie!|You win!|I win!)$`));
  }
  const before = result.textContent;
  assert.equal(p.play('lizard'), false);
  assert.equal(result.textContent, before);
});

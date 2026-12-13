import test from 'node:test';
import assert from 'node:assert/strict';
import skill, { codestoreCrAsk, codestoreCrPlan } from '../void-live-deploy/skills/codestore-cr.js';
import { CR_STATES } from '../void-live-deploy/lib/codestore.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

test('codestore-cr matches examples and rejects near misses', () => {
  for (const ex of skill.examples) {
    assert.equal(skill.match(ex.toLowerCase(), ex), true, 'expected match for: ' + ex);
  }
  for (const nm of skill.nearMisses) {
    assert.equal(skill.match(nm.toLowerCase(), nm), false, 'expected near miss rejected: ' + nm);
  }
  assert.deepEqual(codestoreCrAsk('codestore cr for antigravity/fix-1'), { slug: 'antigravity/fix-1' });
  assert.equal(codestoreCrAsk('   '), null);
});

test('codestoreCrPlan normalizes CR refs and reuses lib/codestore.js states', () => {
  const dflt = codestoreCrPlan('');
  assert.equal(dflt.id, 'seat/fix-1');
  assert.equal(dflt.ref, 'refs/heads/cr/seat/fix-1');
  assert.deepEqual(dflt.states, CR_STATES);
  assert.ok(dflt.commands.some((c) => c.includes('node tools/codestore.mjs push --ref HEAD --to cr/seat/fix-1')));

  const custom = codestoreCrPlan('refs/heads/cr/alice/timer-2');
  assert.equal(custom.id, 'alice/timer-2');
  assert.equal(custom.ref, 'refs/heads/cr/alice/timer-2');
  assert.ok(custom.commands.some((c) => c.includes('/code/verse.git/crs')));
});

test('codestore-cr run renders escaped card with estate reuse and handles invalid ask', () => {
  let rendered = '';
  let said = '';
  const api = {
    esc,
    say: (msg) => { said = msg; },
    showPage: (build) => {
      const el = { innerHTML: '', querySelector: () => null };
      build(el);
      rendered = el.innerHTML;
    },
  };

  assert.equal(skill.run('open the codex', api), 'none');
  const out = skill.run('codestore cr for <script>alert(1)</script>', api);
  assert.equal(out, 'codestore-cr');
  assert.ok(rendered.includes('Codestore Change Request'));
  assert.ok(rendered.includes('node tools/codestore.mjs push --ref HEAD --to cr/'));
  assert.ok(rendered.includes('BASE.md'));
  assert.ok(!rendered.includes('<script>alert(1)</script>'));
  assert.ok(said.includes('refs/heads/cr/'));
});

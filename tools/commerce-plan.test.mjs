// The commerce plan is stored verbatim, and the intake lesson is one the brain can keep.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { verify, read } from './intake.mjs';
import { knowledgeOf, validateKnowledge } from '../void-live-deploy/lib/will-schema.js';

const doc = readFileSync(new URL('../docs/research/2026-12-09-own-the-stripe-layer.md', import.meta.url), 'utf8');
const PLAN = 'We can learn to do most of what Stripe does for free — just not the part where money actually moves.';

test('the plan is saved verbatim and the fee note sits under it', () => {
  const at = doc.indexOf(PLAN);
  assert.ok(at > 0, 'the plan is in the note');
  assert.ok(doc.includes("Building our own Stripe doesn't remove the bank's fee."));
  assert.ok(doc.includes("That's learning to do what Stripe does, minus the part nobody gets for free."));
  const note = doc.indexOf('On standard Stripe pricing the card fee (about 2.9% + 30c in the US) remains.');
  assert.ok(note > at, 'the fee note is under the plan');
  assert.ok(doc.includes('Savings come from not using Stripe Billing, Invoicing, Radar and other add-ons.'));
  assert.ok(doc.includes('True interchange-only cost needs interchange-plus pricing (volume) or cheaper rails like ACH.'));
});

test('the intake lesson validates as knowledge the brain can recall', () => {
  const file = new URL('../domains/inputs/commerce-research/records.jsonl', import.meta.url);
  const chain = verify(file);
  assert.equal(chain.ok, true, chain.why);
  const row = read(file).find((r) => r.learned);
  assert.ok(row, 'a lesson row');
  assert.equal(row.want, undefined, 'a lesson is not a will candidate');
  const lesson = knowledgeOf(row.title, { from: row.from, learned: row.learned, retain: row.retain, at: row.at });
  assert.deepEqual(validateKnowledge(lesson), []);
  assert.match(lesson.learned, /thin rail/);
  assert.match(lesson.retain, /never cash out/);
});

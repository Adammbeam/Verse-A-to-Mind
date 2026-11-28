// wedding-planner: a deadline wedding ask is one Wedding Planner system card, including when the ask leads with a feeling.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import skill, { weddingAsk, partsFor, renderWedding, daysUntil, iso, addDays, day0 } from '../void-live-deploy/skills/wedding-planner.js';
import intent from '../void-live-deploy/skills/intent.js';

const NOW = new Date(2026, 10, 28);
const ASK = 'I need to plan a wedding in six weeks and I feel overwhelmed';
const REWORDS = [
  ASK,
  'Help me plan our wedding in six weeks, I\'m overwhelmed',
  'Our wedding is in six weeks and I feel overwhelmed',
  'We have six weeks to plan a wedding and I don\'t know where to start',
  'Plan a wedding for me in 6 weeks, I feel stressed',
  'I feel stressed and need to plan a wedding in 6 weeks',
];
const SECTIONS = ['Process', 'Automations Verse owns', 'Monitoring', 'Time saved (estimate)', 'Next'];
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function card(ask, now = NOW) {
  const hit = weddingAsk(ask, now);
  assert.ok(hit, ask);
  const plan = { ...hit, parts: partsFor(hit.deadline, now), days: daysUntil(hit.deadline, now) };
  return { hit, plan, html: renderWedding(plan, esc) };
}

test('the wedding ask and three rewordings are the same Wedding Planner card', () => {
  const htmls = REWORDS.map((ask) => card(ask).html);
  assert.equal(new Set(htmls).size, 1);
  const html = htmls[0];
  assert.match(html, /<h2>Wedding Planner<\/h2>/);
  for (const s of SECTIONS) assert.ok(html.includes(s), s);
  assert.equal((html.match(/data-ack="1"/g) || []).length, 1);
  assert.equal((html.match(/data-next="1"/g) || []).length, 1);
  assert.equal((html.match(/Deadline Risk Monitor/g) || []).length, 2);
  assert.equal((html.match(/data-live="checklist"/g) || []).length, 1);
  assert.equal((html.match(/data-live="countdown"/g) || []).length, 1);
  assert.equal((html.match(/type="checkbox"/g) || []).length, 5);
  assert.ok((html.match(/data-from="/g) || []).length >= 4);
  assert.equal((html.match(/<article\b/g) || []).length, 1);
  const words = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  assert.doesNotMatch(words, /^(?:i'm sorry|i am sorry|sorry)\b/i);
  assert.doesNotMatch(html, /\b(?:sorry|apolog)/i);
  assert.match(html, /Today: Guest count and budget/);
  assert.equal((html.match(/Today:/g) || []).length, 1);
});

test('dates count back from a six-week deadline', () => {
  const { hit, plan } = card(ASK);
  assert.equal(daysUntil(hit.deadline, NOW), 42);
  assert.equal(iso(hit.deadline), iso(addDays(day0(NOW), 42)));
  assert.equal(plan.parts.length >= 4, true);
  assert.equal(plan.parts[plan.parts.length - 1].iso, iso(hit.deadline));
  assert.equal(plan.parts[0].back, 35);
  assert.equal(+plan.parts[0].date, +addDays(hit.deadline, -35));
  assert.equal(+plan.parts[1].date, +addDays(hit.deadline, -28));
  assert.equal(+plan.parts[2].date, +addDays(hit.deadline, -14));
  assert.equal(+plan.parts[3].date, +addDays(hit.deadline, -7));
  for (let i = 1; i < plan.parts.length; i++) assert.ok(plan.parts[i].iso >= plan.parts[i - 1].iso);
  assert.ok(plan.parts[0].iso > iso(day0(NOW)));
});

test('a feeling does not add a second acknowledgement, and a calm ask has none', () => {
  const calm = card('Please plan my wedding in six weeks');
  assert.equal(calm.hit.feeling, false);
  assert.equal((calm.html.match(/data-ack="1"/g) || []).length, 0);
  assert.match(calm.html, /<h2>Wedding Planner<\/h2>/);
  assert.equal((calm.html.match(/data-next="1"/g) || []).length, 1);
  assert.equal((calm.html.match(/Deadline Risk Monitor/g) || []).length, 2);
});

test('an unrelated ask does not trigger it, and the dated examples are not intent plans', () => {
  for (const a of ['make a budget', 'what is the capital of france', 'play sorry', 'wedding countdown', 'what to wear to a wedding', 'I need to ship the product page by Friday', '']) {
    assert.equal(weddingAsk(a, NOW), null, a);
    assert.equal(skill.match(a.toLowerCase(), a), false, a);
  }
  for (const e of skill.examples) {
    assert.equal(skill.match(e.toLowerCase(), e), true, e);
    assert.equal(intent.match(e.toLowerCase(), e), false, e);
  }
  for (const n of skill.nearMisses) assert.equal(skill.match(n.toLowerCase(), n), false, n);
});

test('the card run paints the planner and escapes text', () => {
  const el = { innerHTML: '' };
  const out = skill.run(ASK, { esc, showPage: (fn) => { fn(el); return el; } });
  assert.equal(out, 'wedding-planner');
  assert.match(el.innerHTML, /<h2>Wedding Planner<\/h2>/);
  assert.match(el.innerHTML, /data-live="checklist"/);
  assert.doesNotMatch(el.innerHTML, /\b(?:sorry|apolog)/i);
});

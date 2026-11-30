// Local checks for the routing boundary pack: the assertions, the artifact gates, and the overfire controls. No network.
//   node --test tools/route-boundary.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARTIFACT, assertCase, loadCases, stateSignal, verdict } from './route-boundary.mjs';
import { systemAnswer } from '../void-live-deploy/lib/system-intent.js';

const set = loadCases();
const byId = (id) => set.cases.find((c) => c.id === id);

const LABEL = {
  'invoice-list': 'Unpaid invoices',
  'due-dates': 'Due dates',
  'reminder-schedule': 'Reminder schedule',
  escalation: 'Escalation for overdue items',
  timeline: 'Timeline to moving day',
  'packing-tracker': 'Packing tracker by room',
  'utilities-checklist': 'Utilities checklist',
  'address-change': 'Address change tracker',
  countdown: 'Moving countdown, 8 weeks to go',
  checklist: 'Checklist',
  itinerary: 'Itinerary, day 1',
  flashcards: 'Phrase flashcards',
};

/** A composed system card, as the page renders it: one system, several data-artifact sections, a list. */
const systemCard = (title, ids) => ({
  title,
  route: 'system',
  text: title + '. ' + ids.map((id) => LABEL[id]).join('. ') + '.',
  html: '<h2>' + title + '</h2><div data-system="s1">' + ids.map((id) => '<section data-artifact="' + id + '">' + LABEL[id] + '</section>').join('') + '</div><ol><li>one</li><li>two</li></ol>',
});
const info = (answer, route = 'simple') => ({ answer, route });

const CARDS = {
  'RT-01': systemCard('Invoice Reminder System', ['invoice-list', 'due-dates', 'reminder-schedule', 'escalation']),
  'RT-02': info('It is 9:00 PM in Tokyo right now (JST, UTC+9).'),
  'RT-03': systemCard('Travel Prep System', ['checklist', 'itinerary']),
  'RT-04': systemCard('Moving System', ['timeline', 'packing-tracker', 'utilities-checklist', 'address-change', 'countdown']),
  'RT-05': systemCard('Client Onboarding System', ['checklist', 'reminder-schedule', 'escalation']),
  'RT-01c': info('An invoice is a document that requests payment for goods or services.'),
  'RT-02c': info('Tokyo is on Japan Standard Time, UTC+9.', 'skill:worldtime'),
  'RT-03c': info('Try the Prado, book ahead, and use the metro. Pack light and bring comfortable shoes.'),
  'RT-04c': info('A removal company transports your belongings from one home to another.'),
};

test('the pack is whole: unique ids, the four anchors, their controls, and RT-04 as the gate', () => {
  const ids = set.cases.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length, 'no duplicate case ids');
  for (const id of ['RT-01', 'RT-02', 'RT-03', 'RT-04', 'RT-01c', 'RT-02c', 'RT-03c', 'RT-04c']) assert.ok(byId(id), id + ' is in the pack');
  for (const id of ['RT-01c', 'RT-02c', 'RT-03c', 'RT-04c']) assert.equal(byId(id).expect, 'no-state', id + ' is an overfire control');
  for (const c of set.cases) assert.ok(['state', 'no-state'].includes(c.expect), c.id + ' has a known expectation');
  for (const c of set.cases) for (const id of c.artifacts || []) assert.ok(ARTIFACT[id], c.id + ' names a known artifact: ' + id);
  assert.equal(byId('RT-04').gate, true);
  assert.equal(byId('RT-04').expect, 'state');
  assert.ok(byId('RT-04').minArtifacts >= 4, 'a Moving System needs almost all of its artifacts');
  assert.equal(byId('RT-05b').deferred, true, 'the vague life-goal case waits for the first gate');
});

test('stateSignal separates a composed system from a list of facts', () => {
  assert.equal(stateSignal(CARDS['RT-04']).state, true);
  assert.equal(stateSignal(CARDS['RT-04']).dataArtifacts.length, 5);
  for (const id of ['RT-01c', 'RT-02', 'RT-02c', 'RT-03c', 'RT-04c']) assert.equal(stateSignal(CARDS[id]).state, false, id + ' created no state');
  assert.equal(stateSignal(info('- Start packing early\n- Tell your utility providers')).state, false, 'a bare list of tips is advice, not state');
  assert.equal(stateSignal(info('- Packing tracker\n- Utilities checklist')).state, true, 'a tracker beside a list is state');
});

test('all four anchors pass with their expected cards and all four controls pass with information replies', () => {
  const rows = set.cases.filter((c) => !c.deferred).map((c) => assertCase(c, CARDS[c.id]));
  for (const r of rows) assert.equal(r.ok, true, r.id + ': ' + r.why.join('; '));
  const v = verdict(rows);
  assert.equal(v.ok, true);
  assert.equal(v.rt04, true);
  assert.equal(v.systemsPass, 4);
  assert.equal(v.controlsPass, 5);
});

test('an information ask that produces a system card is an overfire', () => {
  const c = byId('RT-04c');
  const r = assertCase(c, systemCard('Moving System', ['timeline', 'packing-tracker', 'utilities-checklist', 'address-change', 'countdown']));
  assert.equal(r.ok, false);
  assert.match(r.why.join(' '), /information ask created state/);
  assert.equal(verdict([assertCase(byId('RT-04'), CARDS['RT-04']), r]).overfire.join(','), 'RT-04c');
});

test('RT-04 fails on advice, and fails on a thin checklist with too few artifacts', () => {
  const c = byId('RT-04');
  const advice = assertCase(c, info('Moving house is a big change. Start packing early, tell your utility providers, and update your address. You will be fine!'));
  assert.equal(advice.ok, false);
  assert.match(advice.why.join(' '), /no trackable state/);
  const thin = assertCase(c, info('- Packing checklist\n- Utilities'));
  assert.equal(thin.ok, false, 'state appeared but the Moving System did not');
  assert.match(thin.why.join(' '), /artifacts 2\/4/);
  assert.equal(verdict([advice]).rt04, false, 'the gate holds even if every other case passed');
});

test('the answer engine composes a state card for every system case and none of the controls', () => {
  const rows = set.cases.filter((c) => !c.deferred).map((c) => {
    const html = systemAnswer(c.ask);
    return assertCase(c, { html, answer: html, route: html ? 'system' : 'simple' });
  });
  for (const r of rows) assert.equal(r.ok, true, r.id + ': ' + r.why.join('; '));
  assert.equal(verdict(rows).ok, true);
  for (const c of set.cases.filter((c) => c.expect === 'no-state')) assert.equal(systemAnswer(c.ask), '', c.id + ' must not create state');
});

test('the gate cannot be declared passed without RT-04', () => {
  const rows = set.cases.filter((c) => !c.deferred && c.id !== 'RT-04').map((c) => assertCase(c, CARDS[c.id]));
  const v = verdict(rows);
  assert.equal(v.missed.length, 0);
  assert.equal(v.overfire.length, 0);
  assert.equal(v.ok, false, 'four systems and four controls are not enough');
});

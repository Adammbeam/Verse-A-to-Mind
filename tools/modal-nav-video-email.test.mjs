// The four things from the QA rounds of 2026-12-13: no uninvited or stacking How to play dialog, Store in the nav and a named unit on the
// arcade challenge, a Video card with only its title and controls, and "write an email" never answered as a failed-payment win-back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NAV } from '../void-live-deploy/lib/verse-shell.js';
import { GAMES, limitLine } from '../void-live-deploy/lib/daily-challenge.js';
import { isWinback } from '../void-live-deploy/skills/failed-payment-winback.js';
import { parseCalendar } from '../void-live-deploy/skills/calendar.js';

const src = (p) => readFileSync(new URL('../void-live-deploy/' + p, import.meta.url), 'utf8');

// a very small DOM: enough for the dialog (create, append, remove, click, key presses, query by class)
function installDom() {
  const docL = {};
  class El {
    constructor(tag) { this.tagName = tag.toUpperCase(); this.children = []; this.parent = null; this.attrs = {}; this.L = {}; this.className = ''; this.textContent = ''; this.id = ''; this.style = {}; this.dataset = {}; }
    append(...n) { for (const c of n) { c.parent = this; this.children.push(c); } }
    appendChild(c) { this.append(c); return c; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
    addEventListener(t, f) { (this.L[t] = this.L[t] || []).push(f); }
    focus() {}
    remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); this.parent = null; }
    click(target = this) { for (const f of this.L.click || []) f({ target, stopPropagation() {}, preventDefault() {} }); }
    all(cls, out = []) { for (const c of this.children) { if (c.className.split(' ').includes(cls)) out.push(c); c.all(cls, out); } return out; }
  }
  const body = new El('body'), head = new El('head');
  const document = {
    body, head, documentElement: new El('html'),
    createElement: (t) => new El(t),
    getElementById: (id) => head.children.find((c) => c.id === id) || null,
    querySelectorAll: (sel) => body.all(sel.replace(/^\./, '')),
    addEventListener: (t, f) => (docL[t] = docL[t] || []).push(f),
    removeEventListener: (t, f) => { docL[t] = (docL[t] || []).filter((x) => x !== f); },
    press: (key) => { for (const f of [...(docL.keydown || [])]) f({ key, stopPropagation() {}, preventDefault() {} }); },
    listeners: (t) => (docL[t] || []).length,
  };
  globalThis.document = document; globalThis.location = { search: '' };
  return document;
}

test('How to play never opens by itself and never stacks; Escape, close, backdrop and Got it all remove it', async () => {
  const doc = installDom();
  const m = await import('../void-live-deploy/lib/how-to-start.js?dom=' + Math.random());
  assert.equal(doc.querySelectorAll('.how-start').length, 0, 'nothing opens on load');
  const btn = m.helpButton('tictactoe');
  assert.equal(doc.querySelectorAll('.how-start').length, 0, 'making the button opens nothing');
  for (let i = 0; i < 4; i++) btn.click();
  assert.equal(doc.querySelectorAll('.how-start').length, 1, 'four clicks, one dialog');
  doc.press('Escape');
  assert.equal(doc.querySelectorAll('.how-start').length, 0, 'Escape closes it');
  assert.equal(doc.listeners('keydown'), 0, 'and lets go of the key listener');
  btn.click(); const box = doc.querySelectorAll('.how-start')[0];
  box.click(box); // the backdrop
  assert.equal(doc.querySelectorAll('.how-start').length, 0, 'the backdrop closes it');
  btn.click(); doc.querySelectorAll('.how-start')[0].all('how-start-x')[0].click();
  assert.equal(doc.querySelectorAll('.how-start').length, 0, 'the close button closes it');
  btn.click(); doc.querySelectorAll('.how-start')[0].all('how-start-go')[0].click();
  assert.equal(doc.querySelectorAll('.how-start').length, 0, 'Got it closes it');
  m.helpDialog('connect4'); m.helpDialog('tictactoe'); m.closeHowTo();
  assert.equal(doc.querySelectorAll('.how-start').length, 0);
  assert.equal(doc.documentElement.dataset.versePlay, undefined, 'help never starts or gates play');
});

test('a game page\'s own Start dialog is one dialog too, and Escape starts the game instead of leaving it stuck', async () => {
  const doc = installDom();
  const m = await import('../void-live-deploy/lib/how-to-start.js?dom=' + Math.random());
  let started = 0;
  m.howToStart('snake', () => { started++; }); m.howToStart('snake', () => { started++; });
  assert.equal(doc.querySelectorAll('.how-start').length, 1);
  doc.press('Escape');
  assert.equal(doc.querySelectorAll('.how-start').length, 0);
  assert.equal(started, 1);
  assert.equal(doc.documentElement.dataset.versePlay, '1');
});

test('the Tic-tac-toe and Four in a Row cards only get a How to play button: no dialog on mount, no play gate', () => {
  for (const f of ['skills/tictactoe.js', 'skills/connect4.js']) {
    const s = src(f);
    assert.ok(!/howToStart\(/.test(s), f + ' must not open the dialog by itself');
    assert.ok(!/playing\(\)/.test(s), f + ' must not wait for a Start that no longer exists');
    assert.ok(/helpButton\('/.test(s), f + ' has the click-to-open button');
  }
});

test('Store is in the sitewide nav and the arcade challenge names its unit', () => {
  const store = NAV.find((n) => n.href === '/store/');
  assert.ok(store && store.label === 'Store');
  assert.ok(NAV.findIndex((n) => n.href === '/store/') < NAV.findIndex((n) => n.href === '/treasury/'), 'Store sits near the front, not at the end');
  assert.equal(limitLine(GAMES.find((g) => g.id === 'merge-void')), 'Highest score accepted: 30,000.');
  for (const g of GAMES) { assert.ok(g.unit, g.id + ' names what it counts'); assert.ok(limitLine(g).includes(g.unit)); }
  assert.ok(!/Up to ' \+ res\.game\.max/.test(src('arcade/app.js')), 'the bare "Up to 30000" is gone');
  assert.ok(/limitLine\(res\.game\)/.test(src('arcade/app.js')));
  assert.equal(limitLine(null), '');
});

test('the Video card has its title and controls only, and sits above loose things like a clock', () => {
  const s = src('skills/video.js');
  assert.ok(!s.includes('official players · nothing downloaded'));
  assert.ok(/<span class="g-title">Video<\/span><\/div>/.test(s), 'the head is just the title');
  assert.ok(!s.includes('Search above, or paste a link from YouTube'), 'the empty player says one short line, not the platform list again');
  assert.ok(/video-card[\s\S]{0,400}z-index:3|z-index:3[\s\S]{0,40}above the loose things/.test(s), 'the card stands above the things placed beside it');
});

test('"write a professional email to my manager" is not a failed-payment win-back; real payment-failure asks still are', () => {
  for (const t of ['write a professional email to my manager Alex asking for Friday off', 'write an email to my landlord', 'draft an email to my boss about the report', 'create a follow-up email sequence for leads', 'win back customers', 'payment failed', 'email sequence', 'stripe webhook'])
    assert.equal(isWinback(t), false, t);
  for (const t of ['generate a failed payment win-back sequence for my SaaS', 'win back sequence after card decline', 'stripe dunning emails for the trial', 'failed-payment win-back for monthly plans', 'show the card retry sequence', 'write dunning emails for past due invoices', 'draft an email to a customer whose card was declined'])
    assert.equal(isWinback(t), true, t);
});

test('an email to a manager that names a day is writing, not a calendar event', () => {
  for (const t of ['write a professional email to my manager Alex asking for Friday off', 'draft an email to my boss for Monday at 9', 'compose a note to Sam about lunch on Friday'])
    assert.equal(parseCalendar(t), null, t);
  assert.equal(parseCalendar('dentist friday at 3pm').kind, 'add', 'a real event is still added');
});

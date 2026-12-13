// ask-19600: draft cards — an editable email draft (To/Cc/Bcc/Subject/Body) that opens the person's own mail app
// or saves an .eml, a post draft that opens the share box, several drafts in one card each with Discard; Bcc lives
// only in the mailto/.eml output, never stored (everything here is pure or in the page's own DOM).
// Run: node --test tools/draft-cards.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { emlText, mailtoUrl, encodeSubject } from '../void-live-deploy/lib/eml.js';
import { parseDraftAsk, parseDraftAsks } from '../void-live-deploy/lib/draft.js';
import draftSkill from '../void-live-deploy/skills/draft-triad.js';

test('emlText: CRLF headers, Bcc present, encoded subject, body lines CRLF, no header injection', () => {
  const eml = emlText({ to: 'sam@example.com', cc: 'a@b.co', bcc: 'hidden@b.co', subject: 'Friday plans', body: 'Hi Sam,\nSee you Friday.' });
  assert.ok(eml.startsWith('To: sam@example.com\r\nCc: a@b.co\r\nBcc: hidden@b.co\r\nSubject: Friday plans\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\nHi Sam,\r\nSee you Friday.\r\n'), eml);
  assert.doesNotMatch(eml, /(?<!\r)\n/, 'every line ends CRLF');
  const inj = emlText({ to: 'sam@example.com', subject: 'Hi\r\nBcc: evil@x.co', body: 'x' });
  assert.doesNotMatch(inj, /\r\nBcc:/, 'a crafted subject cannot inject a header');
  assert.match(inj, /Subject: Hi Bcc: evil@x\.co/, 'the crafted text stays on the Subject line, harmless');
  const uni = emlText({ to: 'sam@example.com', subject: 'Réunion vendredi', body: 'café' });
  assert.match(uni, /Subject: =\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=/, 'non-ASCII subject is one encoded-word');
  assert.equal(Buffer.from(encodeSubject('Réunion vendredi').slice('=?UTF-8?B?'.length, -2), 'base64').toString('utf8'), 'Réunion vendredi');
  assert.equal(encodeSubject('Plain subject'), 'Plain subject');
});

test('mailtoUrl: the draft opens in the person\'s own mail app, Bcc included, lines CRLF-tokened', () => {
  const u = mailtoUrl({ to: 'sam@example.com', cc: 'a@b.co', bcc: 'hidden@b.co', subject: 'Friday plans', body: 'Hi Sam,\nSee you.' });
  assert.ok(u.startsWith('mailto:sam@example.com?'), u);
  assert.match(u, /cc=a%40b\.co/); assert.match(u, /bcc=hidden%40b\.co/); assert.match(u, /subject=Friday%20plans/);
  assert.match(u, /body=Hi%20Sam%2C%0D%0ASee%20you\./);
});

test('parseDraftAsk: email with cc/bcc/about, a post, and what is not a draft card ask', () => {
  const e = parseDraftAsk('draft an email to sam@example.com cc a@b.co bcc hidden@b.co about Friday lunch');
  assert.deepEqual({ kind: e.kind, to: e.to, cc: e.cc, bcc: e.bcc, subject: e.subject }, { kind: 'email', to: 'sam@example.com', cc: 'a@b.co', bcc: 'hidden@b.co', subject: 'Friday lunch' });
  assert.match(e.body, /About Friday lunch/);
  const bare = parseDraftAsk('draft an email to sam@example.com');
  assert.equal(bare.kind, 'email'); assert.equal(bare.subject, ''); assert.equal(bare.body, '');
  const p = parseDraftAsk('draft a post about the launch');
  assert.deepEqual(p, { kind: 'post', body: 'the launch' });
  assert.equal(parseDraftAsk('write a draft email to bob'), null);
  assert.equal(parseDraftAsk('draft of my resume'), null);
  assert.equal(parseDraftAsk('three drafts of we are late'), null);
  const batch = parseDraftAsks('draft an email to sam@example.com about Friday; draft a post about the launch');
  assert.deepEqual(batch.map((d) => d.kind), ['email', 'post']);
  assert.equal(parseDraftAsks('draft an email to sam@example.com about Friday and draft a post about the launch').length, 2);
});

// a small stand-in for the page's DOM: elements, classes, listeners, removal — what softCard and the card use
class El {
  constructor(tag) { this.tagName = String(tag).toUpperCase(); this.children = []; this.dataset = {}; this.style = {}; this.className = ''; this.textContent = ''; this.value = ''; this._on = {}; this.parent = null; }
  get innerHTML() { return this._html || ''; }
  set innerHTML(v) { this._html = v; }
  get classList() { const s = this; return { contains: (c) => s.className.split(/\s+/).includes(c) }; }
  appendChild(c) { c.parent = this; this.children.push(c); return c; }
  append(...cs) { for (const c of cs) this.appendChild(c); }
  addEventListener(t, f) { (this._on[t] = this._on[t] || []).push(f); }
  setAttribute(k, v) { (this._attrs = this._attrs || {})[k] = v; }
  getAttribute(k) { return this._attrs && k in this._attrs ? this._attrs[k] : null; }
  click() { for (const f of this._on.click || []) f({ target: this }); }
  remove() { if (this.parent) { const i = this.parent.children.indexOf(this); if (i >= 0) this.parent.children.splice(i, 1); this.parent = null; } }
  closest(sel) { let n = this; while (n) { if (sel.startsWith('.') && n.className.split(/\s+/).includes(sel.slice(1))) return n; n = n.parent; } return null; }
  querySelectorAll(sel) {
    const out = [], walk = (n) => { for (const c of n.children) { if (sel.startsWith('.') ? c.className.split(/\s+/).includes(sel.slice(1)) : c.tagName === sel.toUpperCase()) out.push(c); walk(c); } };
    walk(this); return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}
globalThis.document = { createElement: (t) => new El(t), body: new El('body'), querySelectorAll: () => [] };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&quot;');
const host = () => document.body.children[document.body.children.length - 1];

test('the skill: "draft an email to … about Friday" opens an editable draft card, Discard removes it', async () => {
  assert.equal(draftSkill.match('draft an email to sam@example.com about friday', 'draft an email to sam@example.com about Friday'), true);
  assert.equal(draftSkill.match('write a draft email to bob', 'write a draft email to bob'), false, 'a near miss stays a near miss');
  const out = await draftSkill.run('draft an email to sam@example.com about Friday', { esc });
  assert.equal(out, 'draft-triad');
  const card = host(), dc = card.querySelector('.dc-card');
  assert.ok(dc, 'a draft card was shown');
  const inputs = card.querySelectorAll('input').map((i) => i.value);
  assert.deepEqual(inputs.slice(0, 4), ['sam@example.com', '', '', 'Friday'], 'To/Cc/Bcc/Subject filled from the ask: ' + inputs.join('|'));
  const areas = card.querySelectorAll('textarea');
  assert.equal(areas.length, 1); assert.match(areas[0].value, /About Friday/);
  const mail = card.querySelector('.dc-mail');
  assert.ok(mail.href.startsWith('mailto:sam@example.com?'), mail.href);
  assert.match(mail.href, /subject=Friday/);
  const subject = card.querySelectorAll('input')[3];
  subject.value = 'Saturday instead';
  for (const f of subject._on.input || []) f({ target: subject });
  assert.match(mail.href, /subject=Saturday%20instead/, 'editing the subject updates the mail link: ' + mail.href);
  assert.ok(card.querySelector('.dc-save'), 'Save as .eml is there');
  assert.ok(card.querySelector('.dc-x'), 'Discard is there');
  card.querySelector('.dc-x').click();
  assert.equal(document.body.children.includes(card), false, 'discarding the only draft closes the card');
});

test('the skill: a batch shows several drafts in one card, each discardable on its own', async () => {
  await draftSkill.run('draft an email to sam@example.com about Friday; draft a post about the launch', { esc });
  const card = host();
  const cards = card.querySelectorAll('.dc-card');
  assert.equal(cards.length, 2);
  assert.equal(cards[0].dataset.kind, 'email'); assert.equal(cards[1].dataset.kind, 'post');
  assert.ok(card.querySelector('.dc-share'), 'the post draft has its share button');
  cards[0].querySelector('.dc-x').click();
  assert.equal(card.querySelectorAll('.dc-card').length, 1, 'one discard leaves the other draft');
  assert.equal(document.body.children.includes(card), true, 'the card stays while a draft remains');
});

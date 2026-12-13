/**
 * draft-triad skill - "three drafts of <text>" (owner, 2026-10-18): three cards labelled aggressive, conservative, weird, built
 * from fixed templates (no model call). Each card has dismiss; "keep this draft" on a card marks the winner and the others go.
 * Plus (ask-19600): "draft an email to ..." and "draft a post ..." give editable draft cards — To/Cc/Bcc/Subject/Body for mail,
 * opened in the person's own mail app (mailto:) or saved as an .eml file (lib/eml.js), a post draft opening the share box —
 * several in one card, each with its own Discard. Verse never sends as anyone; the person sends.
 */
import { triadOf, triad } from '../lib/stage-pack-i.js';
import { softCard } from '../lib/stage-pack-h.js';
import { parseDraftAsks } from '../lib/draft.js';
import { emlText, mailtoUrl } from '../lib/eml.js';

function triadRun(text, api) {
  const src = triadOf(text);
  if (!src) return 'none';
  const { esc } = api;
  const drafts = triad(src);
  const el = softCard('draft-triad', '<strong>three drafts</strong><div class="dt-list" style="display:grid;gap:8px;margin:8px 0">' // void-review: ok (every value is escaped)
    + drafts.map((d) => '<div class="dt-card" data-label="' + esc(d.label) + '" style="padding:8px 10px;border-radius:10px;border:1px solid rgba(255,255,255,.18)"><div class="dt-label" style="opacity:.7;text-transform:uppercase;font-size:11px">' + esc(d.label) + '</div><div class="dt-text">' + esc(d.text) + '</div><div style="margin-top:6px;display:flex;gap:6px"><button type="button" class="g-btn dt-keep">keep this draft</button><button type="button" class="g-btn dt-x">dismiss</button></div></div>').join('')
    + '</div><button type="button" class="g-btn dt-close">close</button>');
  el.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('button');
    if (!t) return;
    const card = t.closest('.dt-card');
    if (t.classList.contains('dt-close')) { el.remove(); return; }
    if (!card) return;
    if (t.classList.contains('dt-x')) { card.remove(); if (!el.querySelector('.dt-card')) el.remove(); return; }
    if (t.classList.contains('dt-keep')) {
      el.querySelectorAll('.dt-card').forEach((c) => { if (c !== card) c.remove(); });
      card.dataset.winner = 'true';
      card.querySelector('.dt-label').textContent = 'kept: ' + card.dataset.label;
      card.querySelector('.dt-keep').remove();
    }
  });
  return 'draft-triad';
}

const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const field = (label, value, area = false) => {
  const wrap = mk('label', 'dc-field', label);
  const input = mk(area ? 'textarea' : 'input');
  input.value = value || '';
  if (!area) { input.type = 'text'; }
  wrap.appendChild(input);
  return { wrap, input };
};

/** ask-19600: one editable draft card (fields by DOM, so every typed value stays text). Discard is per draft. */
function draftCardEl(d, list, host) {
  const card = mk('div', 'dc-card');
  card.dataset.kind = d.kind;
  card.style.cssText = 'padding:8px 10px;border-radius:10px;border:1px solid rgba(255,255,255,.18);display:grid;gap:6px';
  const said = mk('div', 'dc-said sub', '');
  const discard = () => { card.remove(); if (!list.querySelector('.dc-card')) host.remove(); };
  if (d.kind === 'email') {
    const to = field('To ', d.to), cc = field('Cc ', d.cc), bcc = field('Bcc ', d.bcc), subject = field('Subject ', d.subject), body = field('Body ', d.body, true);
    const mail = mk('a', 'dc-mail g-btn', 'Open in your mail app');
    const vals = () => ({ to: to.input.value, cc: cc.input.value, bcc: bcc.input.value, subject: subject.input.value, body: body.input.value });
    const refresh = () => { mail.href = mailtoUrl(vals()); };
    for (const f of [to, cc, bcc, subject, body]) { f.input.addEventListener('input', refresh); }
    refresh();
    const save = mk('button', 'dc-save g-btn', 'Save as .eml');
    save.type = 'button';
    save.addEventListener('click', () => {
      try {
        const url = URL.createObjectURL(new Blob([emlText(vals())], { type: 'message/rfc822' }));
        const a = mk('a'); a.href = url; a.download = 'draft.eml'; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        said.textContent = 'Saved draft.eml — open it in your mail app to send.';
      } catch (_) { said.textContent = 'This browser could not save the file; the mail app link above has the same draft.'; }
    });
    const x = mk('button', 'dc-x g-btn', 'Discard');
    x.type = 'button'; x.addEventListener('click', discard);
    card.append(to.wrap, cc.wrap, bcc.wrap, subject.wrap, body.wrap, mail, save, x, said);
    return card;
  }
  const body = field('Post ', d.body, true);
  const share = mk('button', 'dc-share g-btn', 'Share…');
  share.type = 'button';
  share.addEventListener('click', async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.share) { await navigator.share({ text: body.input.value }); return; }
      if (typeof navigator !== 'undefined' && navigator.clipboard) await navigator.clipboard.writeText(body.input.value);
      said.textContent = 'Copied — paste it into your post.';
    } catch (_) { said.textContent = 'Copy the text above into your post.'; }
  });
  const x = mk('button', 'dc-x g-btn', 'Discard');
  x.type = 'button'; x.addEventListener('click', discard);
  card.append(body.wrap, share, x, said);
  return card;
}

function draftCardsRun(text, api) {
  const drafts = parseDraftAsks(text);
  if (!drafts.length) return 'none';
  const el = softCard('draft-cards', '<strong>drafts</strong>'); // void-review: ok (fixed text; every draft value enters by DOM below, never as HTML)
  const list = mk('div', 'dc-list');
  list.style.cssText = 'display:grid;gap:8px;margin:8px 0';
  for (const d of drafts) list.appendChild(draftCardEl(d, list, el));
  const close = mk('button', 'g-btn dc-close', 'close');
  close.type = 'button';
  close.addEventListener('click', () => el.remove());
  el.appendChild(list);
  el.appendChild(close);
  return 'draft-triad';
}

function run(text, api) {
  if (triadOf(text)) return triadRun(text, api);
  return draftCardsRun(text, api);
}

export default {
  name: 'draft-triad',
  examples: ['three drafts of we are late with the report', 'draft an email to sam@example.com about Friday'],
  nearMisses: ['the three drafts of the novel are in the folder', 'write a draft email to bob', 'draft of my resume'],
  match(lower, text) { return !!triadOf(text || lower) || parseDraftAsks(text || lower).length > 0; },
  run
};

/**
 * md: the light markdown a model writes (comics, stories, lists) shown as what it means, never as raw asterisks
 * (launch audit, 2026-10-15: "make a comic about a robot cat" showed **Title:** and *Mech-Mew* as typed).
 *   mdBlock(text, esc)   one text block (no code fences) -> safe HTML: # headings, - / * / 1. lists, **bold**, *italic*,
 *                        _italic_, `code`, ~~struck~~; everything else escaped by esc (the page's own escaper)
 * Pure: no DOM. Code fences are handled before this (void.html fixHtml) and never pass through it.
 */
// [label](url) in a model's answer is a real link (live QA, 2026-12-13: the salon buy link showed as raw text). Only https, http
// and same-site "/" addresses become links; javascript:, data: and the rest keep only their words. The text is already escaped
// by the page, so an address with a quote or < never reaches the href; an outside address opens in a new tab.
const LINK = /\[([^\]\n]{1,200})\]\(\s*((?:https?:\/\/|\/(?!\/))[^\s()"'<>`]*)\s*\)/gi;
const MDLINK_ANY = /\[([^\]\n]{1,200})\]\((?:[^()\n]|\([^()\n]*\))*\)/g;
export function mdLinks(escaped, hold = (h) => h) {
  return String(escaped).replace(LINK, (all, label, url) => hold('<a href="' + url + '"' + (/^\//.test(url) ? '' : ' target="_blank" rel="noopener"') + '>' + mdInlineText(label) + '</a>'))
    .replace(MDLINK_ANY, '$1');
}

export function mdInline(escaped) {
  const keep = [], hold = (h) => '\u0000' + (keep.push(h) - 1) + '\u0000';
  return mdInlineText(mdLinks(String(escaped).replace(/\u0000/g, ''), hold)).replace(/\u0000(\d+)\u0000/g, (_, n) => keep[+n]);
}

function mdInlineText(escaped) {
  return String(escaped)
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\*\*(?=\S)([^*\n]*?\S)\*\*/g, '<b>$1</b>')
    .replace(/__(?=\S)([^_\n]*?\S)__/g, '<b>$1</b>')
    .replace(/(^|[^*\w])\*(?=\S)([^*\n]*?\S)\*(?!\*)/g, '$1<i>$2</i>')
    .replace(/(^|[^_\w])_(?=\S)([^_\n]*?\S)_(?![_\w])/g, '$1<i>$2</i>')
    .replace(/~~(?=\S)([^~\n]*?\S)~~/g, '<s>$1</s>')
    .replace(/\*\*/g, ''); // an unpaired ** left by a cut-off answer is noise, not text
}

export function mdBlock(text, esc) {
  const lines = String(text).replace(/\r/g, '').split('\n');
  let out = '', list = null, para = [], gap = false, li = false;
  const flushPara = () => { if (para.length) { out += '<p>' + para.map((l) => mdInline(esc(l))).join('<br>') + '</p>'; para = []; } };
  const closeItem = () => { if (li) { out += '</li>'; li = false; } };
  const closeList = () => { closeItem(); if (list) { out += '</' + list + '>'; list = null; } };
  for (const raw of lines) {
    const l = raw.trim();
    // a blank line ends a paragraph, but not a list: "1. a", blank, "1. b" is one list numbered 1, 2 (CommonMark's loose list),
    // never a column of 1s (owner, 2026-10-18: "it is failing to increment the <ol> index")
    if (!l) { flushPara(); gap = true; continue; }
    let m;
    if ((m = /^(#{1,6})\s+(.*)$/.exec(l))) { flushPara(); closeList(); gap = false; const n = Math.min(6, m[1].length + 2); out += '<h' + n + '>' + mdInline(esc(m[2].replace(/\s*#+\s*$/, ''))) + '</h' + n + '>'; continue; }
    if (/^(?:[-*_]\s*){3,}$/.test(l)) { flushPara(); closeList(); gap = false; out += '<hr>'; continue; }
    if ((m = /^[-*+•]\s+(.*)$/.exec(l)) || (m = /^(\d+)[.)]\s+(.*)$/.exec(l))) {
      const kind = /^\d/.test(l) ? 'ol' : 'ul', body = kind === 'ol' ? m[2] : m[1];
      flushPara(); closeItem();
      if (list !== kind) { closeList(); const n = kind === 'ol' ? +m[1] : 1; out += '<' + kind + (n > 1 ? ' start="' + n + '"' : '') + '>'; list = kind; }
      out += '<li>' + mdInline(esc(body)); li = true; gap = false; continue;
    }
    // an indented line under an item (after a blank or not) belongs to that item
    if (li && /^\s{2,}\S/.test(raw)) { out += (gap ? '<br><br>' : '<br>') + mdInline(esc(l)); gap = false; continue; }
    closeList(); gap = false; para.push(l);
  }
  flushPara(); closeList();
  return out;
}

/**
 * md: the light markdown a model writes (comics, stories, lists) shown as what it means, never as raw asterisks
 * (launch audit, 2026-10-15: "make a comic about a robot cat" showed **Title:** and *Mech-Mew* as typed).
 *   mdBlock(text, esc)   one text block (no code fences) -> safe HTML: # headings, - / * / 1. lists, **bold**, *italic*,
 *                        _italic_, `code`, ~~struck~~; everything else escaped by esc (the page's own escaper)
 * Pure: no DOM. Code fences are handled before this (void.html fixHtml) and never pass through it.
 */
export function mdInline(escaped) {
  return String(escaped)
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\*\*(?=\S)([^*\n]*?\S)\*\*/g, '<b>$1</b>')
    .replace(/__(?=\S)([^_\n]*?\S)__/g, '<b>$1</b>')
    .replace(/(^|[^*\w])\*(?=\S)([^*\n]*?\S)\*(?!\*)/g, '$1<i>$2</i>')
    .replace(/(^|[^_\w])_(?=\S)([^_\n]*?\S)_(?![_\w])/g, '$1<i>$2</i>')
    .replace(/~~(?=\S)([^~\n]*?\S)~~/g, '<s>$1</s>')
    .replace(/\*\*/g, ''); // an unpaired ** left by a cut-off answer is noise, not text
}

const VERB = new Set('add ask assign book bring build buy call check choose close collect compare confirm count create decide do draft email estimate exclude find finish gather get give hire hold include invite keep leave limit list make mark meet note open order pack pay pick plan print put read remove reserve review save schedule send set share spend split start take tell track update visit walk write'.split(' '));
const pad = (s) => String(s || '').replace(/\t/g, '    ');
/** a list marker and how far it is indented, or null. Pure. */
function markerOf(raw) {
  const m = /^([ ]*)(?:([-*+•])|(\d+)[.)]) +(\S.*)$/.exec(pad(raw));
  if (!m) return null;
  return { indent: m[1].length, ordered: m[3] != null, n: m[3] ? +m[3] : 1, body: m[4] };
}
const labelOf = (body) => String(body || '').replace(/\*\*|__|[*_`~]/g, ' ').replace(/\s+/g, ' ').trim();
/** a numbered line that names a section (Budget Allocation, Timeline), not a step: short, not a verb, and the next line sits further in. */
function sectionHead(mark, next) {
  const t = labelOf(mark.body);
  if (!t || t.length > 48 || /[.!?,:;]/.test(t)) return false;
  const words = t.split(' ');
  if (words.length > 5 || VERB.has(words[0].toLowerCase())) return false;
  const nx = markerOf(next || '');
  return !!(nx && nx.indent > mark.indent);
}
function nextLine(lines, i) { for (let j = i + 1; j < lines.length; j++) if (lines[j].trim()) return lines[j]; return ''; }

export function mdBlock(text, esc) {
  const lines = String(text).replace(/\r/g, '').split('\n');
  let out = '', para = [], gap = false;
  const stack = []; // { kind, indent, item }
  const flushPara = () => { if (para.length) { out += '<p>' + para.map((l) => mdInline(esc(l))).join('<br>') + '</p>'; para = []; } };
  const closeList = () => { const top = stack.pop(); if (!top) return; if (top.item) out += '</li>'; out += '</' + top.kind + '>'; };
  const closeAll = () => { while (stack.length) closeList(); };
  const closeDeeper = (indent) => { while (stack.length && stack[stack.length - 1].indent > indent) closeList(); };
  const openItem = (kind, indent, n, body) => {
    closeDeeper(indent);
    let top = stack[stack.length - 1];
    if (!top || top.indent < indent || top.kind !== kind) {
      if (top && top.indent === indent) closeList();
      out += '<' + kind + (kind === 'ol' && n > 1 ? ' start="' + n + '"' : '') + '>';
      stack.push({ kind, indent, item: false });
      top = stack[stack.length - 1];
    }
    if (top.item) out += '</li>';
    out += '<li>' + mdInline(esc(body));
    top.item = true;
  };
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i], l = raw.trim();
    // a blank line ends a paragraph, but not a list: "1. a", blank, "1. b" is one list numbered 1, 2 (CommonMark's loose list)
    if (!l) { flushPara(); gap = true; continue; }
    let m;
    if ((m = /^(#{1,6})\s+(.*)$/.exec(l))) { flushPara(); closeAll(); gap = false; const n = Math.min(6, m[1].length + 2); out += '<h' + n + '>' + mdInline(esc(m[2].replace(/\s*#+\s*$/, ''))) + '</h' + n + '>'; continue; }
    if (/^(?:[-*_]\s*){3,}$/.test(l)) { flushPara(); closeAll(); gap = false; out += '<hr>'; continue; }
    const mark = markerOf(raw);
    if (mark && sectionHead(mark, nextLine(lines, i))) { flushPara(); closeAll(); gap = false; out += '<h4>' + mdInline(esc(labelOf(mark.body))) + '</h4>'; continue; }
    if (mark) { flushPara(); openItem(mark.ordered ? 'ol' : 'ul', mark.indent, mark.n, mark.body); gap = false; continue; }
    // an indented line under an item belongs to that item
    if (stack.length && /^\s{2,}\S/.test(raw)) { out += (gap ? '<br><br>' : '<br>') + mdInline(esc(l)); gap = false; continue; }
    closeAll(); gap = false; para.push(l);
  }
  flushPara(); closeAll();
  return out;
}

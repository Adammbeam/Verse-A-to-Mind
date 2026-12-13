// A paste is the ask. Several asks are each answered. A document with none is read.
// Pure. No I/O.
const NUM = /^\s*(?:\d{1,2}|[a-z])[.)]\s+/;
const BUL = /^\s*[-*•]\s+/;
const IMP = /^(?:please\s+)?(?:summari[sz]e|sum\s+(?:it|this)\s+up|tl;?dr|explain|translate|review|rewrite|reply|answer|compare|list|draft|write|read|tell\s+me|make|show|find|give|open|build|turn|convert|describe|outline|name|define|calculate|follow|identify|check|fix|debug|run|test|verify|confirm|set|add|remove|plan|edit|shorten|expand|prove|measure)\b/i;
const QWORD = /^(?:what|who|where|when|why|how|which|whose|does|do|did|is|are|can|could|should|would|will)\b/i;
const PROMPT = /(?:^|\n)\s*(?:you are|your task is|instructions?\s*:|follow these|do the following|system\s*:|prompt\s*:)/i;

const flat = (s) => String(s || '').replace(/\s*⏎\s*/g, '\n');
const one = (s) => String(s || '').replace(/\s+/g, ' ').trim();

/** each question or ask, in order: a line that ends with ?, a numbered or bulleted ask, or an imperative line. At most 12. Pure. */
export function asksIn(raw) {
  const text = flat(raw);
  const seen = new Set();
  const out = [];
  const push = (s) => {
    const t = one(s).replace(NUM, '').replace(BUL, '').trim();
    if (t.length < 8 || t.length > 280) return;
    const k = t.toLowerCase();
    if (seen.has(k)) return;
    seen.add(k);
    out.push(t);
  };
  for (const bit of text.split(/\n+|(?<=[.!?])\s+/)) {
    const marked = NUM.test(bit.trim()) || BUL.test(bit.trim());
    const bare = bit.trim().replace(NUM, '').replace(BUL, '').trim();
    if (/\?\s*$/.test(bare) || IMP.test(bare) || (marked && QWORD.test(bare))) push(bare);
  }
  return out.slice(0, 12).map((t, i) => ({ text: t, label: (i + 1) + '. ' + t }));
}

/** true when the paste tells Verse to do something, including one ask. Pure. */
export function isInstruction(raw) {
  return asksIn(raw).length > 0 || PROMPT.test(flat(raw));
}

/** the units a paste is made of, in the order it was written: each line, split again at sentence ends; nothing dropped. Pure. */
export function unitsOf(raw) {
  const out = [];
  for (const line of flat(raw).split(/\n+/)) {
    const l = one(line); if (!l) continue;
    for (const u of l.split(/(?<=[.!?])\s+(?=[A-Z0-9"'\u201c(])/)) if (u.trim()) out.push(u.trim());
  }
  const joined = []; // a list number ("1.", "2)") is the start of its item, not a sentence of its own
  for (let i = 0; i < out.length; i++) joined.push(/^\d{1,2}[.)]$/.test(out[i]) && i + 1 < out.length ? out[i] + ' ' + out[++i] : out[i]);
  return joined;
}
const KEY = /\d|\b(?:need|needs|must|should|will|please|confirm|before|by|due|deadline)\b/i;
const ACT = /\b(?:need|needs|must|should|please|confirm|send|reply|pay|book|before)\b/i;
const SIGNOFF = /^(?:thanks|thank you|regards|best|cheers|sincerely|cordially)\b[\s\S]{0,30}$/i;

/** a document with no ask: a short summary, key points, and what to do with it, from its own sentences, in the order they were written, each said once. Pure. */
export function documentRead(raw) {
  const units = unitsOf(raw), text = one(flat(raw));
  if (!units.length) return text.slice(0, 320);
  const body = units.filter((u) => !SIGNOFF.test(u)), list = body.length ? body : units;
  const first = [];
  for (const u of list) { first.push(u); if (first.join(' ').length >= 60 || first.length >= 2) break; }
  const summary = first.join(' ');
  const rest = list.slice(first.length), pick = new Set();
  rest.forEach((u, i) => { if (pick.size < 4 && KEY.test(u)) pick.add(i); });
  const target = rest.length <= 5 ? rest.length : 3; // a short paste keeps every line; a long one the three that matter
  rest.forEach((u, i) => { if (pick.size < target && !pick.has(i)) pick.add(i); });
  const points = rest.filter((_, i) => pick.has(i));
  const shown = new Set([...first, ...points]);
  const acts = list.filter((u) => ACT.test(u) && !shown.has(u)).slice(0, 3);
  const anyAct = list.some((u) => ACT.test(u));
  const what = acts.length ? 'What to do: ' + acts.join(' ') : anyAct ? '' : 'What to do: nothing here asks you to do anything; the points above are the reading.';
  return [summary, points.length ? 'Key points:\n' + points.map((s) => '- ' + s).join('\n') : '', what].filter(Boolean).join('\n\n');
}

/** the short name a pasted card gets: the paste's first line (line marks and runs of space undone), ended at its last whole sentence when one ends past 40% of the room, else at a word with an ellipsis. Pure. */
export function pasteHeading(raw, n = 72) {
  const t = one(String(raw || '').replace(/\s*⏎\s*/g, ' ')); if (t.length <= n) return t;
  const ends = [...t.slice(0, n + 1).matchAll(/(?<!(?:^|\s)\d{1,2})[.!?\u3002\uff01\uff1f]["'\u201d\u2019)\]]*(?=\s|$)/g)].map((m) => m.index + m[0].length).filter((i) => i <= n);
  if (ends.length && ends[ends.length - 1] > n * 0.4) return t.slice(0, ends[ends.length - 1]);
  const c = t.slice(0, n), sp = c.lastIndexOf(' ');
  return (sp > n * 0.6 ? c.slice(0, sp) : c).replace(/[\s,;:.\u2013-]+$/, '') + '\u2026'; // ellipsis-ok: a short title, the whole paste is on the card
}

/** keep a long paste inside max characters: the asks, then the start and the end. Never a refusal. Pure. */
export function fitAsk(raw, max = 4000) {
  const t = flat(raw).trim();
  if (t.length <= max) return t;
  const head = asksIn(t).map((a) => a.text).join('\n');
  const note = '\n… [middle left out] …\n';
  const room = Math.max(240, max - head.length - note.length);
  const h = Math.floor(room * 0.55);
  const tail = Math.max(80, room - h);
  const mid = Math.max(0, t.length - h - tail);
  const body = t.slice(0, h) + '\n… [' + mid + ' characters from the middle left out] …\n' + t.slice(t.length - tail);
  return ((head ? head + '\n\n' : '') + body).slice(0, max);
}

/** one block per ask, in order, under its label. A missing line still names the ask. Pure. */
export function stitchAsks(asks, lines) {
  return (asks || []).map((a, i) => {
    const said = one(lines && lines[i]);
    return a.label + '\n' + (said || ('This one, on its own: ' + a.text));
  }).join('\n\n');
}

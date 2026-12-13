// pdf-qa — the pure half of the PDF card (frontier #12): a document's text by page and line, and the answer to a question as
// the document's own best-matching lines, each with its page and line. No model and no network: the card reads the PDF in the
// browser (vendored pdf.js) and nothing leaves the device. A question the text does not answer gets "the document does not
// say", never a guess.

const STOP = new Set(('a an the and or but of to in on at for with by from as is are was were be been it its this that these those '
  + 'what which who whom whose when where why how do does did can could would should will shall may might must there here than then '
  + 'i me my we our you your he she they them his her their about into over under any all some no not is there much many').split(' '));

/** words that carry the question: lowercase, letters and digits, no stop words, two letters or more */
export function terms(text) {
  return String(text || '').toLowerCase().match(/[a-z0-9][a-z0-9'’-]*/g)?.map((w) => w.replace(/['’-]+$/, '')).filter((w) => w.length >= 2 && !STOP.has(w)) || [];
}

/** pages of text -> [{ page, line, text }], page and line from 1; blank lines and lone page numbers dropped */
export function linesOf(pages) {
  const out = [];
  (pages || []).forEach((p, i) => {
    let n = 0;
    for (const raw of String(p || '').split(/\r?\n/)) {
      const text = raw.replace(/\s+/g, ' ').trim();
      if (!text || /^\d{1,4}$/.test(text)) continue;
      out.push({ page: i + 1, line: ++n, text });
    }
  });
  return out;
}

const stem = (w) => w.replace(/(?:ing|ed|es|s)$/, '');

/** the best lines for a question: each scored by the question's words it holds (rarer words count more), at most three */
export function ask(question, lines, max = 3) {
  if (!lines || !lines.length) return { lines: [], say: 'This document has no text I can read (it may be a scan).' };
  const q = [...new Set(terms(question).map(stem))];
  if (!q.length) return { lines: [], say: 'Ask about something in the document.' };
  const df = new Map(q.map((w) => [w, 0])), bag = lines.map((l) => new Set(terms(l.text).map(stem)));
  for (const b of bag) for (const w of q) if (b.has(w)) df.set(w, df.get(w) + 1);
  const scored = lines.map((l, i) => {
    let s = 0, hit = 0;
    for (const w of q) if (bag[i].has(w)) { hit++; s += Math.log(1 + lines.length / df.get(w)); }
    return { ...l, score: s, hit };
  }).filter((l) => l.hit && l.hit >= Math.min(q.length, Math.max(1, Math.ceil(q.length / 2))))
    .sort((a, b) => b.score - a.score || a.page - b.page || a.line - b.line).slice(0, max);
  return scored.length ? { lines: scored.map(({ page, line, text }) => ({ page, line, text })), say: '' }
    : { lines: [], say: 'The document does not say (no line holds what you asked about).' };
}

/** a markdown or plain text -> blocks: a "#" line is a heading (its level, the number of "#"), every other non-blank line is text */
export function blocksOfText(text) {
  const out = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const t = raw.trim(); if (!t) continue;
    const h = /^(#{1,6})\s+(.*)$/.exec(t);
    out.push(h ? { text: h[2].trim(), heading: true, level: h[1].length } : { text: t, heading: false });
  }
  return out;
}

/** blocks ({ text, heading }) -> { pages, titles }: each heading starts a section (a "page" for linesOf and ask), titled by it;
 *  text before the first heading is a section with no title. A saved web page and a markdown file answer like a PDF does. */
export function sectionsOf(blocks) {
  const pages = [], titles = [], levels = []; // levels: each heading's level (1 for "#" or h1), 0 for the untitled opening
  for (const b of blocks || []) {
    if (b.heading) { pages.push(''); titles.push(b.text); levels.push(b.level || 1); continue; }
    if (!pages.length) { pages.push(''); titles.push(''); levels.push(0); }
    pages[pages.length - 1] += b.text + '\n';
  }
  return { pages, titles, levels };
}

/** "map it" (asked by Verse, 2026-10-11): the sections as a heading tree, [{ title, depth, lines, page }] in reading order. A
 *  heading nests under the nearest heading above it of a higher level, one step at a time however many levels it skips; the
 *  untitled opening ("the opening") stays at the top when it holds text. page is the section's number, as ask() reports it. */
export function outlineOf({ pages = [], titles = [], levels = [] } = {}) {
  const out = [], stack = [];
  pages.forEach((text, i) => {
    const lines = String(text).split('\n').filter((l) => l.trim()).length;
    if (!titles[i]) { if (lines) out.push({ title: 'the opening', depth: 0, lines, page: i + 1 }); return; }
    const level = levels[i] || 1;
    while (stack.length && stack[stack.length - 1] >= level) stack.pop();
    out.push({ title: titles[i], depth: stack.length, lines, page: i + 1 });
    stack.push(level);
  });
  return out;
}

export const SUMMARY_MAX_CHARS = 5800; // leaves room below lib/digest.js MODEL_CHARS (6000)

const stemBag = (text) => new Set(terms(text).map(stem));

/** best line(s) across the document for a summary: spreads picks across pages and ranks by term centrality */
export function summaryCandidates(lines, maxPoints = 6) {
  if (!lines || !lines.length || maxPoints < 1) return [];
  const cap = Math.max(1, maxPoints);
  const longLines = lines.filter((l) => l && typeof l.text === 'string' && l.text.trim().length >= 15);
  const pool = longLines.length ? longLines : lines.filter((l) => l && typeof l.text === 'string' && l.text.trim());
  if (!pool.length) return [];

  const bags = pool.map((l) => stemBag(l.text));
  const tf = new Map();
  for (const b of bags) for (const w of b) tf.set(w, (tf.get(w) || 0) + 1);
  const scored = pool.map((l, i) => {
    let sum = 0;
    for (const w of bags[i]) sum += Math.log(1 + (tf.get(w) || 0));
    const norm = bags[i].size ? sum / Math.sqrt(bags[i].size) : 0;
    const score = norm + (/\d/.test(l.text) ? 0.25 : 0);
    return { lineObj: l, idx: i, score };
  });

  const byPage = new Map();
  for (const item of scored) {
    const p = item.lineObj.page;
    const prev = byPage.get(p);
    if (!prev || item.score > prev.score || (item.score === prev.score && item.lineObj.line < prev.lineObj.line)) {
      byPage.set(p, item);
    }
  }
  const pages = [...byPage.keys()].sort((a, b) => a - b);
  let targetPages = pages;
  if (pages.length > cap) {
    targetPages = [];
    for (let i = 0; i < cap; i++) {
      const p = pages[Math.round((i * (pages.length - 1)) / Math.max(1, cap - 1))];
      if (!targetPages.includes(p)) targetPages.push(p);
    }
  }

  const chosen = new Set();
  for (const p of targetPages) chosen.add(byPage.get(p).idx);
  if (chosen.size < Math.min(cap, pool.length)) {
    const rest = [...scored].sort((a, b) => b.score - a.score || a.lineObj.page - b.lineObj.page || a.lineObj.line - b.lineObj.line);
    for (const item of rest) {
      if (chosen.size >= cap) break;
      chosen.add(item.idx);
    }
  }

  return [...chosen]
    .map((i) => pool[i])
    .sort((a, b) => a.page - b.page || a.line - b.line)
    .map(({ page, line, text }) => ({ page, line, text }));
}

/** capped [p.N]-tagged excerpt for /api/digest, ensuring every page is sampled before filling remaining budget */
export function summaryPayload(lines, maxChars = SUMMARY_MAX_CHARS) {
  if (!lines || !lines.length || maxChars <= 0) return { text: '', truncated: false, pagesCovered: [] };
  const byPage = new Map();
  lines.forEach((l, i) => {
    if (!l || typeof l.text !== 'string' || !l.text.trim()) return;
    if (!byPage.has(l.page)) byPage.set(l.page, []);
    byPage.get(l.page).push({ ...l, idx: i });
  });
  const candidates = summaryCandidates(lines, Math.max(byPage.size, 6));
  const orderedOrder = [];
  const seen = new Set();
  for (const c of candidates) {
    const match = (byPage.get(c.page) || []).find((x) => x.line === c.line && !seen.has(x.idx));
    if (match) { seen.add(match.idx); orderedOrder.push(match); }
  }
  lines.forEach((l, i) => {
    if (l && typeof l.text === 'string' && l.text.trim() && !seen.has(i)) {
      seen.add(i);
      orderedOrder.push({ ...l, idx: i });
    }
  });

  const picked = [];
  let used = 0, truncated = false;
  for (const item of orderedOrder) {
    const tag = '[p.' + item.page + '] ' + item.text.trim();
    const sep = picked.length ? 1 : 0;
    if (used + sep + tag.length > maxChars) {
      truncated = true;
      continue;
    }
    picked.push(item);
    used += sep + tag.length;
  }
  if (!picked.length && orderedOrder.length) {
    const first = orderedOrder[0];
    const text = ('[p.' + first.page + '] ' + first.text.trim()).slice(0, maxChars);
    return { text, truncated: true, pagesCovered: [first.page] };
  }
  picked.sort((a, b) => a.page - b.page || a.line - b.line);
  const text = picked.map((l) => '[p.' + l.page + '] ' + l.text.trim()).join('\n');
  const pagesCovered = [...new Set(picked.map((l) => l.page))];
  return { text, truncated: truncated || picked.length < lines.length, pagesCovered };
}

function locateLine(text, lines, targetPage = null) {
  const subset = targetPage ? lines.filter((l) => l.page === targetPage) : lines;
  const pool = subset.length ? subset : lines;
  const exact = ask(text, pool, 1);
  if (exact.lines.length) return exact.lines[0];
  const q = stemBag(text);
  if (q.size) {
    let best = null, bestHits = 0;
    for (const l of pool) {
      const bag = stemBag(l.text);
      let hits = 0;
      for (const w of q) if (bag.has(w)) hits++;
      if (hits > bestHits) { bestHits = hits; best = l; }
    }
    if (best) return best;
  }
  return pool[0];
}

function cleanBullet(raw) {
  return String(raw || '')
    .replace(/^[\s•*\-–—]+/, '')
    .replace(/^\d+[.)]\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractPoints(rawLines, lines, validPages, maxPoints) {
  const out = [], seen = new Set();
  for (const raw of rawLines) {
    if (out.length >= maxPoints) break;
    const cleanedLine = cleanBullet(raw);
    if (!cleanedLine || cleanedLine.length < 8) continue;
    if (/^(here (is|are)\b|summary:?$|key points:?$|transcript excerpt)/i.test(cleanedLine)) continue;
    const m = /\[p\.?\s*(\d+)\]|\(page\s+(\d+)\)|\bpage\s+(\d+)\b/i.exec(cleanedLine);
    const tagged = m ? Number(m[1] || m[2] || m[3]) : null;
    const targetPage = tagged && validPages.has(tagged) ? tagged : null;
    const text = cleanedLine
      .replace(/\s*[\[(]\s*p(?:age)?\.?\s*\d+\s*[\])]\s*/gi, ' ')
      .replace(/^[\s\-–—:,;]+|[\s\-–—:,;]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text || text.length < 8) continue;
    const norm = text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    const loc = locateLine(text, lines, targetPage);
    out.push({ text, page: targetPage || loc.page, line: loc.line });
  }
  return out;
}

/** turn /api/digest output into 3-6 key points, each pinned to a page number, falling back locally when offline */
export function parseDigestSummary(digestResp, lines, maxPoints = 6) {
  if (!lines || !lines.length) return { points: [], source: 'extract' };
  const cap = Math.max(1, maxPoints);
  const minNeeded = lines.length === 1 ? 1 : 2;
  const validPages = new Set(lines.map((l) => l.page));

  if (digestResp && typeof digestResp.summary === 'string' && digestResp.summary.trim()) {
    const modelPoints = extractPoints(digestResp.summary.split(/\r?\n/), lines, validPages, cap);
    if (modelPoints.length >= minNeeded) return { points: modelPoints, source: 'model' };
  }
  if (digestResp && Array.isArray(digestResp.points) && digestResp.points.length) {
    const digestPoints = extractPoints(digestResp.points, lines, validPages, cap);
    if (digestPoints.length >= minNeeded) return { points: digestPoints, source: 'digest' };
  }
  return { points: summaryCandidates(lines, cap), source: 'extract' };
}

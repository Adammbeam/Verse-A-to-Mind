/**
 * csv-table skill — tools pack 1 (owner, 2026-10-18): a pasted csv becomes a small table on the stage, and a file dragged onto the stage becomes a card.
 *   "csv table: name,age ⏎ ann,30 ⏎ bo,25" / "paste csv: ..." / "table from csv: ..." (commas, semicolons or tabs; quotes honoured): a table whose cells
 *   you can edit and whose headings sort it (a tap sorts up, again down, again as typed; numbers sort as numbers). Up to 200 rows and 20 columns.
 *   Drag a file from your computer onto the stage: a .csv/.tsv becomes the table, other text files a card with the first lines, an image a card with a
 *   small thumbnail, anything else a card with its name, size and type. The file is read in the page and goes nowhere; only the card is kept.
 * Nothing appears until asked or until something is dropped.
 */
import { parseCsv, rowsFromAsk, sortedRows, mdTable } from '../lib/note-tools.js';
import { toCsv } from '../lib/list-ops.js';
import { addThing, cardEl, keepOut } from '../lib/stage-pack.js';
import { CONTACT_FIELDS, guessContactMapping, mapRowsToContacts, mappingSummary, contactsToVcard, contactsToCsv } from '../lib/contacts-map.js';

// "csv to table: a,b // 1,2" is list-tools' form (its data table card, tools pack 10) and is left to it: this skill takes "csv table:",
// "paste csv:", "table from csv:" and a bare "csv:" (the two skills shipped the same day and the shorter rank took both until 2026-10-18)
const MAKE = /^(?:please\s+)?(?:(?:make|build|create|show|give)\s+(?:me\s+)?(?:a\s+|an\s+)?)?(?:paste\s+csv|csv\s+(?:table|paste)|table\s+(?:from|of)\s+(?:a\s+)?csv|csv)\s*:\s*([\s\S]+)$/i;
const BARE_TABLE = /^(?:please\s+)?(?:(?:open|make|build|create|show|start|give\s+me)\s+(?:me\s+)?(?:a\s+|an\s+)?)?(?:csv\s+table|paste\s+csv|table\s+from\s+csv)$/i;
const CONTACT_MAP_WITH = /^(?:please\s+)?(?:(?:map|convert|turn)\s+(?:a\s+|this\s+|the\s+)?csv\s+(?:to|into)\s+contacts?(?:\s+fields?)?|csv\s+to\s+contacts?(?:\s+fields?)?|contacts?\s+from\s+(?:a\s+)?csv)\s*:\s*([\s\S]+)$/i;
const CONTACT_MAP_BARE = /^(?:please\s+)?(?:(?:map|convert|turn)\s+(?:a\s+|this\s+|the\s+)?csv\s+(?:to|into)\s+contacts?(?:\s+fields?)?|csv\s+to\s+contacts?(?:\s+fields?)?|csv\s+contact\s+(?:map|mapper|mapping|fields)|contacts?\s+from\s+(?:a\s+)?csv)$/i;
const SHOW_DROP = /^show\s+the\s+dropped\s+files?$/i;
const HOW_DROP = /^(?:drop|drag)\s+(?:a\s+)?file\s+(?:on|onto)\s+(?:the\s+)?stage$|^(?:how\s+do\s+i\s+)?(?:drop|drag)\s+(?:a\s+)?file\s+(?:onto?\s+)?(?:the\s+stage|here)$/i;

/** the rows an ask pastes, or null when it is not a csv-table ask. Pure. */
export function csvIntent(raw) {
  const m = MAKE.exec(String(raw || '').trim());
  if (!m) return null;
  const rows = rowsFromAsk(m[1]);
  return rows.length ? { rows } : null;
}

/** contact-mapping intent (with optional pasted CSV rows), or null. Pure. */
export function contactMapIntent(raw) {
  const t = String(raw || '').trim();
  const mw = CONTACT_MAP_WITH.exec(t);
  if (mw) {
    const rows = rowsFromAsk(mw[1]);
    return rows.length ? { rows, contactMode: true } : null;
  }
  if (CONTACT_MAP_BARE.test(t.replace(/[.!?]+$/, ''))) return { rows: null, contactMode: true };
  return null;
}

// "make a table from a,b,c", "make a table from name, age, city" (2026-11-06, docs/GAPS.md row 16: the pipes came back as text in a
// paragraph): the words become the headings and one empty row waits to be typed in. "make a table of the planets" has no list and stays out.
const HEADS = /^(?:please\s+)?(?:make|build|create|draw|start|give\s+me)\s+(?:me\s+)?(?:a\s+|an\s+)?(?:new\s+)?(?:empty\s+)?table\s+(?:from|with|of|for)\s+(?:(?:the\s+)?(?:columns?|headings?|headers?|fields?)\s*:?\s+)?([^\n:]+)$/i;
/** the headings an ask names, as rows (headings, then one empty row), or null. Pure. */
export function headsIntent(raw) {
  const m = HEADS.exec(String(raw || '').trim().replace(/[.!?]+$/, ''));
  if (!m || !m[1].includes(',')) return null;
  const heads = m[1].split(',').map((x) => x.trim().replace(/^and\s+/i, '')).filter(Boolean);
  if (heads.length < 2 || heads.length > 20 || heads.some((h) => h.length > 40 || h.split(/\s+/).length > 3)) return null; // a heading is a word or three, not a sentence
  return { rows: [heads, heads.map(() => '')] };
}

/** a file's size in words: "2.1 KB". Pure. */
export function sizeLabel(n) { n = +n || 0; return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; }

/** what a dropped file becomes: 'table' (csv/tsv), 'text', 'image' or 'other', by its name and type. Pure. */
export function dropKind(name, mime) {
  const n = String(name || '').toLowerCase(), m = String(mime || '').toLowerCase();
  if (/\.(csv|tsv)$/.test(n) || m === 'text/csv' || m === 'text/tab-separated-values') return 'table';
  if (/\.(txt|md|markdown|json|log|html?|xml|ya?ml|js|css)$/.test(n) || m.startsWith('text/') || m === 'application/json') return 'text';
  if (m.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg|bmp)$/.test(n)) return 'image';
  return 'other';
}

// ---- the table --------------------------------------------------------------------------------------------------------
function downloadText(text, filename, mime) {
  if (!text || typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return false;
  const blob = new Blob([text], { type: mime });
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href; a.download = filename; a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => { try { URL.revokeObjectURL(href); } catch (_) {} }, 1000);
  return true;
}

function applyCsvText(th, text, stageApi) {
  const rows = parseCsv(text);
  if (!rows.length) return false;
  th.rows = rows;
  th.sort = null;
  th.showPaste = false;
  th.contactMap = guessContactMapping(rows[0] || [], rows.slice(1, 12));
  stageApi.save(); stageApi.render();
  return true;
}

function mountContactsPanel(el, th, rows, w, stageApi, copyFn) {
  if (!Array.isArray(th.contactMap) || th.contactMap.length !== w) {
    th.contactMap = guessContactMapping(rows[0] || [], rows.slice(1, 12));
  }
  const panel = document.createElement('div');
  panel.className = 'csv-contacts-panel';
  panel.style.cssText = 'margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,.16);font-size:12px';

  const summary = mappingSummary(rows[0] || [], th.contactMap);
  const sumEl = document.createElement('div');
  sumEl.className = 'csv-contacts-map-summary';
  sumEl.style.cssText = 'opacity:.85;margin-bottom:4px';
  sumEl.textContent = summary || 'Pick a contact field for any column above';
  panel.appendChild(sumEl);

  const contacts = mapRowsToContacts(rows, th.contactMap);
  const countEl = document.createElement('div');
  countEl.className = 'csv-contacts-count';
  countEl.style.cssText = 'opacity:.7;margin-bottom:6px';
  countEl.textContent = contacts.length ? contacts.length + (contacts.length === 1 ? ' contact mapped' : ' contacts mapped') : 'No contact rows mapped yet';
  panel.appendChild(countEl);

  if (contacts.length) {
    const list = document.createElement('ul');
    list.className = 'csv-contacts-preview';
    list.style.cssText = 'margin:0 0 6px;padding-left:16px;opacity:.9';
    for (const c of contacts.slice(0, 5)) {
      const li = document.createElement('li');
      li.textContent = [c.name, c.email, c.phone, c.company, c.notes].filter(Boolean).join(' · ');
      list.appendChild(li);
    }
    if (contacts.length > 5) {
      const more = document.createElement('li');
      more.style.opacity = '.65';
      more.textContent = '+' + (contacts.length - 5) + ' more';
      list.appendChild(more);
    }
    panel.appendChild(list);
  }

  const actions = document.createElement('div');
  actions.className = 'csv-contacts-actions';
  actions.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap';
  const mkBtn = (cls, label, go) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = cls; b.textContent = label;
    b.style.cssText = 'padding:3px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.28);background:transparent;color:#e8e8e8;cursor:pointer;font:12px system-ui';
    b.addEventListener('click', (e) => { e.stopPropagation(); go(b); });
    keepOut(b); actions.appendChild(b); return b;
  };
  mkBtn('csv-download-vcf', 'Download vCard', (b) => {
    const vcf = contactsToVcard(contacts);
    if (!vcf) { b.textContent = 'nothing to export'; setTimeout(() => { b.textContent = 'Download vCard'; }, 1600); return; }
    if (!downloadText(vcf, 'contacts.vcf', 'text/vcard;charset=utf-8')) copyFn(b, vcf, 'Download vCard');
  });
  mkBtn('csv-download-csv', 'Download CSV', (b) => {
    const csv = contactsToCsv(contacts);
    if (!csv) { b.textContent = 'nothing to export'; setTimeout(() => { b.textContent = 'Download CSV'; }, 1600); return; }
    if (!downloadText(csv, 'contacts.csv', 'text/csv;charset=utf-8')) copyFn(b, csv, 'Download CSV');
  });
  mkBtn('csv-copy-vcf', 'Copy vCard', (b) => copyFn(b, contactsToVcard(contacts), 'Copy vCard'));
  panel.appendChild(actions);
  el.appendChild(panel);
}

function mountTable(th, stageApi) {
  const el = cardEl(th, stageApi, 'csv-table');
  el.style.maxWidth = 'min(94vw,640px)'; el.style.overflow = 'auto'; el.style.maxHeight = '70vh';
  const cap = document.createElement('div');
  cap.className = 'csv-title'; cap.contentEditable = 'true'; cap.spellcheck = false; cap.textContent = th.title || ''; cap.dataset.placeholder = 'Table';
  cap.style.cssText = 'font-weight:600;min-height:1.3em;margin-bottom:6px;outline:none;border-bottom:1px dashed rgba(255,255,255,.2)';
  cap.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); cap.blur(); } });
  cap.addEventListener('input', () => { th.title = cap.textContent || ''; stageApi.save(); });
  keepOut(cap);
  const tbl = document.createElement('table'); tbl.className = 'csv-grid'; tbl.style.cssText = 'border-collapse:collapse;font-size:13px';
  const rows = th.rows || [];
  const sort = th.sort && th.sort.dir ? th.sort : null;
  const shown = sort ? sortedRows(rows, sort.col, sort.dir) : rows;
  const w = Math.max(1, ...rows.map((r) => r.length));
  if (th.contactMode && (!Array.isArray(th.contactMap) || th.contactMap.length !== w)) {
    th.contactMap = guessContactMapping(rows[0] || [], rows.slice(1, 12));
  }
  shown.forEach((r, ri) => {
    const tr = document.createElement('tr');
    for (let ci = 0; ci < w; ci++) {
      const head = ri === 0, c = document.createElement(head ? 'th' : 'td');
      c.style.cssText = 'border:1px solid rgba(255,255,255,.16);padding:4px 8px;text-align:left;min-width:3em' + (head ? ';background:rgba(255,255,255,.08);cursor:pointer;user-select:none' : '');
      c.textContent = r[ci] == null ? '' : r[ci];
      if (head) {
        c.dataset.col = String(ci); c.setAttribute('role', 'button'); c.tabIndex = 0;
        const mark = sort && sort.col === ci ? (sort.dir > 0 ? ' ▲' : ' ▼') : '';
        if (mark) c.textContent += mark;
        c.setAttribute('aria-label', 'sort by ' + (r[ci] || 'column ' + (ci + 1)));
        const go = (e) => { e.stopPropagation(); const cur = th.sort && th.sort.col === ci ? th.sort.dir : 0; th.sort = { col: ci, dir: cur === 0 ? 1 : cur === 1 ? -1 : 0 }; stageApi.save(); stageApi.render(); };
        c.addEventListener('click', go); c.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(e); } });
      } else {
        c.contentEditable = 'true'; c.spellcheck = false; c.dataset.row = String(ri);
        c.addEventListener('input', () => { // write back to the row in typed order (the shown row object is the stored one)
          const row = shown[ri]; row[ci] = (c.textContent || '').slice(0, 200); stageApi.save();
        });
      }
      keepOut(c); tr.appendChild(c);
    }
    tbl.appendChild(tr);
    if (ri === 0 && th.contactMode) {
      const mapTr = document.createElement('tr');
      mapTr.className = 'csv-map-row';
      for (let ci = 0; ci < w; ci++) {
        const mh = document.createElement('th');
        mh.style.cssText = 'border:1px solid rgba(255,255,255,.16);padding:3px 4px;background:rgba(255,255,255,.04)';
        const sel = document.createElement('select');
        sel.className = 'csv-field-map';
        sel.dataset.col = String(ci);
        sel.setAttribute('aria-label', 'Contact field for ' + ((rows[0] && rows[0][ci]) || ('column ' + (ci + 1))));
        sel.style.cssText = 'width:100%;font:11px system-ui;background:rgba(20,20,30,.95);color:#e8e8e8;border:1px solid rgba(255,255,255,.22);border-radius:5px;padding:2px 4px';
        const blank = document.createElement('option'); blank.value = ''; blank.textContent = '— ignore —'; sel.appendChild(blank);
        for (const f of CONTACT_FIELDS) {
          const opt = document.createElement('option'); opt.value = f.id; opt.textContent = f.label; sel.appendChild(opt);
        }
        sel.value = (th.contactMap && th.contactMap[ci]) || '';
        sel.addEventListener('change', (e) => { e.stopPropagation(); th.contactMap[ci] = sel.value; stageApi.save(); stageApi.render(); });
        sel.addEventListener('click', (e) => e.stopPropagation());
        sel.addEventListener('keydown', (e) => e.stopPropagation());
        keepOut(sel); mh.appendChild(sel); mapTr.appendChild(mh);
      }
      tbl.appendChild(mapTr);
    }
  });
  const foot = document.createElement('div'); foot.className = 'csv-foot'; foot.style.cssText = 'font-size:11px;opacity:.65;margin-top:6px';
  foot.textContent = Math.max(0, rows.length - 1) + ' rows × ' + w + ' columns · tap a heading to sort';
  // add a row, and copy the table as CSV or Markdown (2026-11-06, docs/GAPS.md row 16); the copy is made here and goes to the clipboard only
  const bar = document.createElement('div'); bar.className = 'csv-bar'; bar.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin-top:6px';
  const btn = (cls, label, go) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = label; b.style.cssText = 'padding:3px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.28);background:transparent;color:#e8e8e8;cursor:pointer;font:12px system-ui'; b.addEventListener('click', (e) => { e.stopPropagation(); go(b); }); keepOut(b); bar.appendChild(b); return b; };
  const copy = async (b, text, label) => { let ok = false; try { await navigator.clipboard.writeText(text); ok = true; } catch (_) {} b.textContent = ok ? 'copied' : 'copy failed'; setTimeout(() => { b.textContent = label; }, 1600); };
  btn('csv-add', '+ row', () => { if (rows.length >= 200) return; rows.push(Array.from({ length: w }, () => '')); th.rows = rows; stageApi.save(); stageApi.render(); });
  btn('csv-copy', 'copy CSV', (b) => copy(b, toCsv(rows), 'copy CSV'));
  btn('csv-md', 'copy Markdown', (b) => copy(b, mdTable(rows), 'copy Markdown'));
  const cBtn = btn('csv-contacts', 'Contacts', () => {
    th.contactMode = !th.contactMode;
    if (th.contactMode) th.contactMap = guessContactMapping(rows[0] || [], rows.slice(1, 12));
    stageApi.save(); stageApi.render();
  });
  cBtn.setAttribute('aria-pressed', String(!!th.contactMode));
  const pBtn = btn('csv-paste-btn', 'paste CSV', () => { th.showPaste = !th.showPaste; stageApi.save(); stageApi.render(); });
  pBtn.setAttribute('aria-pressed', String(!!th.showPaste));
  el.append(cap, tbl, bar);
  if (th.showPaste) {
    const pasteBox = document.createElement('textarea');
    pasteBox.className = 'csv-paste-box';
    pasteBox.rows = 3;
    pasteBox.placeholder = 'Paste CSV here (first row = headers) or drop a .csv file on this card';
    pasteBox.setAttribute('aria-label', 'Paste CSV text');
    pasteBox.style.cssText = 'width:100%;margin-top:6px;font:12px/1.35 ui-monospace,Menlo,monospace;background:rgba(255,255,255,.06);color:#e8e8e8;border:1px solid rgba(255,255,255,.22);border-radius:8px;padding:6px 8px;box-sizing:border-box';
    pasteBox.addEventListener('keydown', (e) => e.stopPropagation());
    pasteBox.addEventListener('paste', (e) => {
      const txt = e.clipboardData && e.clipboardData.getData('text');
      if (txt && applyCsvText(th, txt, stageApi)) e.preventDefault();
    });
    const loadBtn = document.createElement('button');
    loadBtn.type = 'button'; loadBtn.className = 'csv-paste-load'; loadBtn.textContent = 'Load CSV';
    loadBtn.style.cssText = 'margin-top:4px;padding:3px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.28);background:transparent;color:#e8e8e8;cursor:pointer;font:12px system-ui';
    loadBtn.addEventListener('click', (e) => { e.stopPropagation(); applyCsvText(th, pasteBox.value, stageApi); });
    keepOut(pasteBox); keepOut(loadBtn);
    el.append(pasteBox, loadBtn);
  }
  if (th.contactMode) mountContactsPanel(el, th, rows, w, stageApi, copy);
  el.appendChild(foot);
  el.addEventListener('paste', (e) => {
    const t = e.target;
    if (t && t.closest && t.closest('td,[contenteditable="true"],textarea,input')) return;
    const txt = e.clipboardData && e.clipboardData.getData('text');
    if (txt && /[\n,;\t]/.test(txt) && applyCsvText(th, txt, stageApi)) e.preventDefault();
  });
  el.addEventListener('dragover', (e) => {
    if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) { e.preventDefault(); e.stopPropagation(); }
  });
  el.addEventListener('drop', async (e) => {
    const files = Array.from((e.dataTransfer && e.dataTransfer.files) || []);
    const file = files.find((f) => dropKind(f.name, f.type) === 'table');
    if (!file) return;
    e.preventDefault(); e.stopPropagation();
    try {
      const text = await file.slice(0, 400000).text();
      if (!th.title) th.title = file.name;
      applyCsvText(th, text, stageApi);
    } catch (_) {}
  });
  stageApi.bindDrag(el, th);
  stageApi.stage.appendChild(el);
}

function mountFile(th, stageApi) {
  const el = cardEl(th, stageApi, 'file-card');
  el.style.width = 'min(92vw,320px)';
  const name = document.createElement('div'); name.className = 'file-name'; name.style.cssText = 'font-weight:600;word-break:break-all'; name.textContent = th.name || 'file';
  const meta = document.createElement('div'); meta.className = 'file-meta'; meta.style.cssText = 'font-size:12px;opacity:.7;margin:2px 0 6px'; meta.textContent = (th.mime || 'unknown type') + ' · ' + sizeLabel(th.size);
  el.append(name, meta);
  if (typeof th.thumb === 'string' && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(th.thumb)) {
    const img = document.createElement('img'); img.className = 'file-thumb'; img.alt = 'thumbnail of ' + (th.name || 'the image'); img.src = th.thumb; img.style.cssText = 'max-width:100%;border-radius:8px;display:block';
    el.appendChild(img);
  }
  if (th.preview) {
    const pre = document.createElement('pre'); pre.className = 'file-preview'; pre.style.cssText = 'margin:6px 0 0;max-height:180px;overflow:auto;white-space:pre-wrap;font:12px/1.4 ui-monospace,Menlo,monospace;background:rgba(255,255,255,.06);padding:8px;border-radius:8px';
    pre.textContent = th.preview; el.appendChild(pre);
  } else if (!th.thumb) {
    const n = document.createElement('div'); n.style.cssText = 'font-size:12px;opacity:.6'; n.textContent = 'no preview for this kind of file'; el.appendChild(n);
  }
  keepOut(el); stageApi.bindDrag(el, th);
  stageApi.stage.appendChild(el);
}

// ---- reading what was dropped (in the page, nothing sent) --------------------------------------------------------------
async function thumbOf(file) {
  try {
    if (file.size > 12 * 1048576 || typeof createImageBitmap !== 'function') return '';
    const bmp = await createImageBitmap(file), k = Math.min(1, 220 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.7);
  } catch (_) { return ''; }
}

/** make the stage thing for one dropped file; its id */
export async function cardFor(file, stageApi) {
  const kind = dropKind(file.name, file.type);
  if (kind === 'table') {
    const text = await file.slice(0, 400000).text();
    const rows = parseCsv(text);
    if (rows.length) { const th = addThing(stageApi, 'csvtable', { title: file.name, rows }); return th; }
  }
  const props = { name: String(file.name || 'file').slice(0, 120), mime: String(file.type || '').slice(0, 60), size: +file.size || 0 };
  if (kind === 'text' || kind === 'table') props.preview = (await file.slice(0, 20000).text()).split('\n').slice(0, 12).join('\n').slice(0, 600);
  else if (kind === 'image') props.thumb = await thumbOf(file);
  return addThing(stageApi, 'filecard', props);
}

let pending = []; // files dropped, waiting for the stage's own hand (the summon below)
if (typeof document !== 'undefined' && !window.__voidDropCard) {
  window.__voidDropCard = true;
  const hasFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
  const free = (e) => { const t = e.target; return !(t && t.closest && t.closest('input,textarea,[contenteditable="true"]')); };
  document.addEventListener('dragover', (e) => { if (hasFiles(e) && free(e)) e.preventDefault(); });
  document.addEventListener('drop', (e) => {
    if (e.defaultPrevented || !hasFiles(e) || !free(e)) return; // a card that takes drops itself (the document reader) keeps them
    const files = Array.from(e.dataTransfer.files || []).slice(0, 5);
    if (!files.length) return;
    e.preventDefault();
    pending = pending.concat(files).slice(0, 10);
    document.dispatchEvent(new CustomEvent('void:summon', { detail: 'show the dropped files' }));
  });
}

export default {
  name: 'csv-table',
  examples: ['csv table: name,age ⏎ ann,30 ⏎ bo,25', 'csv table', 'paste csv: item;price ⏎ tea;3 ⏎ cake;5', 'table from csv: a,b ⏎ 1,2', 'show the dropped files', 'drag a file onto the stage', 'make a table from a,b,c', 'make a table from name, age, city', 'map a csv to contact fields', 'map csv to contacts: name,email,phone ⏎ ann,ann@example.com,555-0100'],
  nearMisses: ['what is a csv file', 'convert this csv to json', 'csv', 'make a table of the planets', 'merge two csv files', 'drop me a line', 'drag the note to the left', 'make a table from wood', 'build a table with legs, top, and screws for my patio from oak'],
  csvIntent,
  headsIntent,
  contactMapIntent,
  match(lower, text) {
    const t = String(text || lower || '').trim();
    return !!csvIntent(t) || !!headsIntent(t) || !!contactMapIntent(t) || BARE_TABLE.test(t.replace(/[.!?]+$/, '')) || SHOW_DROP.test(t) || HOW_DROP.test(t);
  },
  async run(text, api) {
    const t = String(text || '').trim(), stageApi = api.stage;
    if (HOW_DROP.test(t)) { api.say('drag a file from your computer onto the stage: a csv becomes a table, other files a card'); return 'csv-table'; }
    if (SHOW_DROP.test(t)) {
      const files = pending; pending = [];
      if (!files.length) { api.say('drag a file onto the stage first'); return 'csv-table'; }
      let made = 0;
      for (const f of files) { try { await cardFor(f, stageApi); made++; } catch (_) {} }
      stageApi.save(); stageApi.render();
      api.say(made ? made + (made === 1 ? ' card' : ' cards') + ' from the dropped ' + (made === 1 ? 'file' : 'files') + ' · read here, sent nowhere' : 'I could not read that file');
      return 'csv-table';
    }
    const cm = contactMapIntent(t);
    if (cm) {
      if (cm.rows) {
        const contactMap = guessContactMapping(cm.rows[0] || [], cm.rows.slice(1, 12));
        const th = addThing(stageApi, 'csvtable', { title: 'Contacts', rows: cm.rows, contactMode: true, contactMap });
        const contacts = mapRowsToContacts(cm.rows, contactMap);
        stageApi.select(th.id); stageApi.save(); stageApi.render();
        api.say(contacts.length + (contacts.length === 1 ? ' contact mapped' : ' contacts mapped') + ' · adjust fields or download vCard');
        return 'csv-table';
      }
      const things = stageApi.things();
      const sel = things[stageApi.selected()];
      const existing = (sel && sel.kind === 'csvtable') ? sel : Object.values(things).filter((x) => x && x.kind === 'csvtable').pop();
      if (existing) {
        existing.contactMode = true;
        existing.contactMap = guessContactMapping((existing.rows || [])[0] || [], (existing.rows || []).slice(1, 12));
        stageApi.select(existing.id); stageApi.save(); stageApi.render();
        api.say('contacts mapping on · adjust fields or download vCard');
        return 'csv-table';
      }
      const starter = [['Name', 'Email', 'Phone', 'Company', 'Notes'], ['', '', '', '', '']];
      const th = addThing(stageApi, 'csvtable', { title: 'Contacts', rows: starter, contactMode: true, contactMap: ['name', 'email', 'phone', 'company', 'notes'], showPaste: true });
      stageApi.select(th.id); stageApi.save(); stageApi.render();
      api.say('paste or drop a CSV to map contact fields');
      return 'csv-table';
    }
    if (BARE_TABLE.test(t.replace(/[.!?]+$/, ''))) {
      const th = addThing(stageApi, 'csvtable', { title: '', rows: [['Name', 'Email', 'Phone'], ['', '', '']], showPaste: true });
      stageApi.select(th.id); stageApi.save(); stageApi.render();
      api.say('paste or drop a CSV on the table, or tap Contacts to map fields');
      return 'csv-table';
    }
    const heads = csvIntent(t) ? null : headsIntent(t), q = csvIntent(t) || heads; if (!q) return 'none';
    const th = addThing(stageApi, 'csvtable', { title: '', rows: q.rows });
    stageApi.select(th.id); stageApi.save(); stageApi.render();
    api.say(heads ? 'table with ' + q.rows[0].length + ' columns · type in the empty row, + row adds another' : 'table with ' + Math.max(0, q.rows.length - 1) + ' rows · tap a heading to sort');
    return 'csv-table';
  },
  stageKinds: {
    csvtable: { mount: mountTable },
    filecard: { mount: mountFile },
  },
};

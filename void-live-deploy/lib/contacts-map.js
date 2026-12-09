// Pure CSV-to-contact field mapping and vCard / cleaned CSV export (ask-18968).
// Runs entirely on the device: no DOM, no storage, no network.
import { toCsv } from './list-ops.js';

export const CONTACT_FIELDS = Object.freeze([
  { id: 'name', label: 'Name' },
  { id: 'first_name', label: 'First name' },
  { id: 'last_name', label: 'Last name' },
  { id: 'email', label: 'Email' },
  { id: 'phone', label: 'Phone' },
  { id: 'company', label: 'Company' },
  { id: 'title', label: 'Job title' },
  { id: 'address', label: 'Address' },
  { id: 'website', label: 'Website' },
  { id: 'notes', label: 'Notes' },
]);

const FIELD_IDS = new Set(CONTACT_FIELDS.map((f) => f.id));
const FIELD_LABELS = Object.fromEntries(CONTACT_FIELDS.map((f) => [f.id, f.label]));

/** Display label for a contact field id, or ''. Pure. */
export const fieldLabel = (id) => FIELD_LABELS[id] || '';

const HEADER_RULES = [
  ['first_name', /^(?:first\s*name|first|fname|given\s*name|forename)$/],
  ['last_name', /^(?:last\s*name|last|lname|surname|family\s*name)$/],
  ['name', /^(?:full\s*name|name|contact(?:\s*name)?|display\s*name|person)$/],
  ['email', /^(?:e?\s*mail(?:\s*address)?|email\s*\d*)$/],
  ['phone', /^(?:phone(?:\s*number)?|tel(?:ephone)?|mobile(?:\s*phone|\s*number)?|cell(?:\s*phone)?|ph)$/],
  ['company', /^(?:company(?:\s*name)?|org(?:anization|anisation)?|business|employer|firm)$/],
  ['title', /^(?:job\s*title|title|role|position|occupation)$/],
  ['address', /^(?:address|street(?:\s*address)?|location|city|mailing\s*address)$/],
  ['website', /^(?:web\s*site|url|web|site|homepage|home\s*page)$/],
  ['notes', /^(?:notes?|memo|comments?|description|remarks?)$/],
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const URL_RE = /^(?:https?:\/\/|www\.)\S+\.\S+/i;
const looksLikePhone = (v) => {
  const s = String(v || '').trim();
  if (!/^[+\d().\-\s]{7,24}$/.test(s)) return false;
  const digits = s.replace(/\D/g, '').length;
  return digits >= 7 && digits <= 15;
};

const normHead = (h) => String(h == null ? '' : h).toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Guess a contact field id (or '') for each CSV header using header names first, then sample row value patterns.
 * Avoids assigning the same field automatically to two columns. Pure.
 */
export function guessContactMapping(headers, sampleRows = []) {
  const cols = Array.isArray(headers) ? headers : [];
  const samples = Array.isArray(sampleRows) ? sampleRows.slice(0, 12) : [];
  const out = cols.map(() => '');
  const used = new Set();

  for (let i = 0; i < cols.length; i++) {
    const h = normHead(cols[i]);
    if (!h) continue;
    for (const [id, re] of HEADER_RULES) {
      if (!used.has(id) && re.test(h)) {
        out[i] = id;
        used.add(id);
        break;
      }
    }
  }

  for (let i = 0; i < cols.length; i++) {
    if (out[i]) continue;
    const vals = samples.map((r) => (Array.isArray(r) ? String(r[i] == null ? '' : r[i]).trim() : '')).filter(Boolean);
    if (!vals.length) continue;
    const half = vals.length / 2;
    if (!used.has('email') && vals.filter((v) => EMAIL_RE.test(v)).length > half) { out[i] = 'email'; used.add('email'); }
    else if (!used.has('website') && vals.filter((v) => URL_RE.test(v)).length > half) { out[i] = 'website'; used.add('website'); }
    else if (!used.has('phone') && vals.filter(looksLikePhone).length > half) { out[i] = 'phone'; used.add('phone'); }
  }
  return out;
}

/**
 * Map CSV rows (`rows[0]` headers, `rows.slice(1)` data) into normalized contact objects according to `mapping`.
 * Synthesizes `name` from `first_name` + `last_name` when `name` is absent, and drops empty contacts. Pure.
 */
export function mapRowsToContacts(rows, mapping, max = 200) {
  const list = Array.isArray(rows) ? rows : [];
  const map = Array.isArray(mapping) ? mapping : [];
  if (list.length < 2) return [];
  const out = [];
  for (const row of list.slice(1, max + 1)) {
    if (!Array.isArray(row)) continue;
    const contact = {};
    for (let ci = 0; ci < map.length; ci++) {
      const id = map[ci];
      if (!FIELD_IDS.has(id)) continue;
      const val = String(row[ci] == null ? '' : row[ci]).replace(/[\r\n]+/g, ' ').trim().slice(0, 300);
      if (!val) continue;
      if (!contact[id]) contact[id] = val;
      else if (id === 'notes' || id === 'address') contact[id] += '; ' + val;
    }
    if (!contact.name && (contact.first_name || contact.last_name)) {
      contact.name = [contact.first_name, contact.last_name].filter(Boolean).join(' ');
    }
    if (Object.keys(contact).length) out.push(contact);
  }
  return out;
}

/** Concise mapping summary like "Name=Full Name, Email=E-mail". Pure. */
export function mappingSummary(headers, mapping) {
  const cols = Array.isArray(headers) ? headers : [];
  const map = Array.isArray(mapping) ? mapping : [];
  const parts = [];
  for (let i = 0; i < map.length; i++) {
    const id = map[i];
    if (!FIELD_IDS.has(id)) continue;
    const colName = String(cols[i] == null || cols[i] === '' ? 'Col ' + (i + 1) : cols[i]).trim();
    parts.push(fieldLabel(id) + '=' + colName);
  }
  return parts.join(', ');
}

const escVcard = (s) => String(s == null ? '' : s)
  .replace(/\\/g, '\\\\')
  .replace(/\r?\n/g, '\\n')
  .replace(/;/g, '\\;')
  .replace(/,/g, '\\,');

const splitNameParts = (c) => {
  if (c.first_name || c.last_name) return { first: c.first_name || '', last: c.last_name || '' };
  const parts = String(c.name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { first: parts[0] || '', last: '' };
  return { first: parts.slice(0, -1).join(' '), last: parts[parts.length - 1] };
};

/** Serialize mapped contacts as vCard 3.0 (.vcf) text with CRLF line endings. Pure. */
export function contactsToVcard(contacts) {
  const cards = [];
  for (const c of Array.isArray(contacts) ? contacts : []) {
    if (!c || typeof c !== 'object') continue;
    const fn = c.name || [c.first_name, c.last_name].filter(Boolean).join(' ') || c.email || c.phone || c.company || '';
    if (!fn) continue;
    const { first, last } = splitNameParts(c);
    const lines = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      'FN:' + escVcard(fn),
      'N:' + escVcard(last) + ';' + escVcard(first) + ';;;',
    ];
    if (c.email) lines.push('EMAIL;TYPE=INTERNET:' + String(c.email).replace(/[\r\n]/g, ''));
    if (c.phone) lines.push('TEL;TYPE=CELL:' + String(c.phone).replace(/[\r\n]/g, ''));
    if (c.company) lines.push('ORG:' + escVcard(c.company));
    if (c.title) lines.push('TITLE:' + escVcard(c.title));
    if (c.address) lines.push('ADR;TYPE=HOME:;;' + escVcard(c.address) + ';;;;');
    if (c.website) lines.push('URL:' + String(c.website).replace(/[\r\n]/g, ''));
    if (c.notes) lines.push('NOTE:' + escVcard(c.notes));
    lines.push('END:VCARD');
    cards.push(lines.join('\r\n'));
  }
  return cards.length ? cards.join('\r\n') + '\r\n' : '';
}

/** Serialize mapped contacts as a cleaned CSV using only populated canonical columns. Pure. */
export function contactsToCsv(contacts) {
  const list = Array.isArray(contacts) ? contacts : [];
  if (!list.length) return '';
  const cols = CONTACT_FIELDS.map((f) => f.id).filter((id) => list.some((c) => c && c[id]));
  if (!cols.length) return '';
  const rows = [cols, ...list.map((c) => cols.map((id) => (c && c[id]) || ''))];
  return toCsv(rows);
}

// "who is the president of france" was answered with the encyclopedia page that defines the office
// (a Place or Idea card: "head of state"), never the person who holds it. Wikidata keeps the current
// officeholder on the office item (P1308). A company has no office item for "ceo of X"; its chief
// executive is P169 on the organisation. No built-in list of names. Pure detection; lookup takes a fetch.
import { kindOf } from './card-kinds.js';
const WD = 'https://www.wikidata.org/w/api.php?format=json&origin=*';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const ROLE = 'president|prime minister|premier|chancellor|governor(?: general)?|mayor|monarch|king|queen|pope|sultan|emir|ceo|c\\.e\\.o\\.|chief executive(?: officer)?|chair(?:man|woman|person)?';
const ROLE_OF = new RegExp('^(' + ROLE + ')\\s+of\\s+(?:the\\s+)?(.+)$', 'i');
const ROLE_BARE = new RegExp('^(?:' + ROLE + ')$', 'i');
const JUNK = /fictional|wikinews|national archives|typeface|video game|animated|disambiguation|\bnaid\b|television series/i;
const ORG = /company|corporation|business|manufacturer|automotive|organi[sz]ation|firm/i;
/** a "who is the <office> of <somewhere>" ask, or null when it is a person, a "what is", or a "who was". Pure. */
export function officeAsk(text) {
  const t = String(text || '').trim().replace(/[?!.]+$/g, '').replace(/\s+/g, ' ');
  const m = /^(?:please\s+)?who(?:'s|\s+is)\s+(?:the\s+)?(?:current\s+)?(.+)$/i.exec(t);
  if (!m) return null;
  const phrase = m[1].replace(/^(?:the\s+)?(?:current\s+)?/i, '').trim();
  const of = ROLE_OF.exec(phrase);
  if (!of) return ROLE_BARE.test(phrase) ? { phrase, org: '', ceo: /ceo|chief executive/i.test(phrase), ask: t } : null;
  const org = of[2].trim();
  if (org.length < 2 || org.length > 60) return null;
  return { phrase, org, ceo: /^(?:ceo|c\.e\.o\.|chief executive(?: officer)?)$/i.test(of[1]), ask: t };
}

function wdParts(raw) {
  const m = /^\+?(-?\d+)-(\d{2})-(\d{2})T/.exec(String(raw || ''));
  return m ? { y: Number(m[1]), mo: Number(m[2]), d: Number(m[3]) } : null;
}
/** a Wikidata time, day 00 and month 00 folded to the first of the month or year, or null. Pure. */
export function wdMs(raw) {
  const p = wdParts(raw);
  if (!p || !Number.isFinite(p.y)) return null;
  const mo = p.mo >= 1 && p.mo <= 12 ? p.mo : 1, d = p.d >= 1 && p.d <= 31 ? p.d : 1;
  return Date.UTC(p.y, mo - 1, d);
}
function sinceText(raw) {
  const p = wdParts(raw);
  if (!p || !Number.isFinite(p.y)) return '';
  if (p.mo < 1 || p.mo > 12) return String(p.y);
  if (p.d < 1) return MONTHS[p.mo - 1] + ' ' + p.y;
  return p.d + ' ' + MONTHS[p.mo - 1] + ' ' + p.y;
}
export const stamp = (ms) => { const d = new Date(ms); return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
const qual = (cl, p) => { const v = cl && cl.qualifiers && cl.qualifiers[p] && cl.qualifiers[p][0] && cl.qualifiers[p][0].datavalue && cl.qualifiers[p][0].datavalue.value; return v && v.time ? v.time : ''; };

/** the current statement: not deprecated, already started, not yet ended. A term that ends in the future still counts.
 *  Preferred rank wins, then the latest start. Pure. */
export function currentOf(claims, now) {
  const rows = [];
  for (const cl of claims || []) {
    if (!cl || cl.rank === 'deprecated') continue;
    const id = cl.mainsnak && cl.mainsnak.datavalue && cl.mainsnak.datavalue.value && cl.mainsnak.datavalue.value.id;
    if (!/^Q\d+$/.test(String(id || ''))) continue;
    const startRaw = qual(cl, 'P580'), endRaw = qual(cl, 'P582');
    const start = startRaw ? wdMs(startRaw) : null, end = endRaw ? wdMs(endRaw) : null;
    if (start != null && start > now) continue;
    if (end != null && end <= now) continue;
    rows.push({ id, preferred: cl.rank === 'preferred' ? 1 : 0, start: start || 0, since: sinceText(startRaw) });
  }
  rows.sort((a, b) => b.preferred - a.preferred || b.start - a.start);
  return rows[0] || null;
}

const labelOf = (e) => (e && e.labels && e.labels.en && e.labels.en.value) || '';
const descOf = (e) => (e && e.descriptions && e.descriptions.en && e.descriptions.en.value) || '';
const cap = (s) => { const t = String(s || '').trim().replace(/\.+$/, ''); return t ? t.charAt(0).toUpperCase() + t.slice(1) + '.' : ''; };

/** a description the card types as a person. "head of state" contains "state" and was typed Place; "prime minister" is not one of the person words, so it fell through to Idea. Pure. */
export function personDesc(desc, ceo) {
  const d = String(desc || '').trim().slice(0, 160);
  if (d && kindOf(d).kind === 'Person' && !/\b(?:city|town|village|country|state|capital|river|mountain)\b/i.test(d)) return d;
  return ceo ? 'entrepreneur' : 'politician';
}

async function readJson(fetchImpl, url) {
  try {
    const r = await fetchImpl(url, { headers: { accept: 'application/json' } });
    if (!r || r.ok === false) return null;
    return await r.json();
  } catch (_) { return null; }
}
async function search(fetchImpl, q) {
  const j = await readJson(fetchImpl, WD + '&action=wbsearchentities&language=en&type=item&limit=5&search=' + encodeURIComponent(q));
  return (j && j.search) || [];
}
async function entities(fetchImpl, ids) {
  const j = await readJson(fetchImpl, WD + '&action=wbgetentities&languages=en&props=claims|labels|descriptions&ids=' + ids.join('|'));
  return (j && j.entities) || {};
}

async function firstHolder(fetchImpl, hits, prop, now, ceo) {
  const ids = [];
  for (const h of hits || []) {
    if (!h || !/^Q\d+$/.test(String(h.id || '')) || JUNK.test((h.description || '') + ' ' + (h.label || ''))) continue;
    if (ceo && !ORG.test(h.description || '')) continue;
    ids.push(h.id);
    if (ids.length >= 4) break;
  }
  if (!ids.length) return null;
  const map = await entities(fetchImpl, ids);
  for (const id of ids) {
    const e = map[id];
    if (!e || e.missing != null) continue;
    const cur = currentOf((e.claims || {})[prop], now);
    if (!cur) continue;
    const label = labelOf(e) || id;
    return { id, holderId: cur.id, since: cur.since, label: ceo ? 'chief executive officer of ' + label : label, about: ceo ? 'Chief executive officer of ' + label : descOf(e) };
  }
  return null;
}

/** the person who holds the office now, or null when Wikidata has no current holder. `now` is the "as of" instant. */
export async function holderOf(text, fetchImpl, now) {
  const ask = officeAsk(text);
  if (!ask || !ask.org || typeof fetchImpl !== 'function') return null;
  const when = Number.isFinite(now) ? now : Date.now();
  let found = await firstHolder(fetchImpl, await search(fetchImpl, ask.phrase), 'P1308', when, false);
  if (!found && ask.ceo) found = await firstHolder(fetchImpl, await search(fetchImpl, ask.org), 'P169', when, true);
  if (!found) return null;
  const person = (await entities(fetchImpl, [found.holderId]))[found.holderId];
  const name = labelOf(person);
  if (!name) return null;
  const asOf = stamp(when);
  const line = name + ' is ' + found.label + ', as of ' + asOf + '.';
  const roleLine = [cap(found.about), found.since ? 'Held since ' + found.since + '.' : ''].filter(Boolean).join(' ');
  return { name, line, roleLine, asOf, since: found.since, url: 'https://www.wikidata.org/wiki/' + found.id, desc: personDesc(descOf(person), ask.ceo), source: 'Wikidata' };
}

/** the card: the holder's name first, then one line about the office, Wikidata named. `esc` escapes every field. */
export function holderHtml(h, esc) {
  const e = typeof esc === 'function' ? esc : (s) => String(s == null ? '' : s);
  return '<h2>' + e(h.name) + '</h2><p>' + e(h.line) + '</p>' + (h.roleLine ? '<p>' + e(h.roleLine) + '</p>' : '')
    + '<div class="src">Source: <a href="' + e(h.url) + '" target="_blank" rel="noopener">Wikidata</a></div>';
}

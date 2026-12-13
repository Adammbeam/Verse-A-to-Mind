// Credit score, on this device (verse-credit-score-tool): a credit report's text or a few numbers in, an
// estimated FICO and VantageScore range, the factors moving it, a what-if simulator, ranked next moves and a
// dispute letter out. No network, no model, no paid API. The two scores apply the published factor weights
// (WEIGHTS) to a plain points model, so every answer is an ESTIMATE, never a bureau score.
// Tests: tools/credit-score.test.mjs. Used by void-live-deploy/credit-score/index.html.

export const SCORE_MIN = 300, SCORE_MAX = 850;

/** a number inside [lo, hi]; anything that is not a finite number becomes lo. */
export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, Number.isFinite(Number(n)) ? Number(n) : lo));

/** the most points each factor can add. */
export const MAX = Object.freeze({ payment: 190, utilization: 150, age: 110, inquiries: 80, mix: 40 });

// FICO and VantageScore weigh the same five families differently (the weights each publishes, rounded).
export const WEIGHTS = Object.freeze({
  fico: Object.freeze({ payment: 0.35, utilization: 0.30, age: 0.15, inquiries: 0.10, mix: 0.10 }),
  vantage: Object.freeze({ payment: 0.40, utilization: 0.20, age: 0.21, inquiries: 0.11, mix: 0.08 }),
});

/** the profile every function takes: six quick numbers, or what a parsed report fills in. */
export function emptyProfile() {
  return {
    balance: 0, limit: 0, latePayments: 0, lateSeverity: 0, collections: [], inquiries: 0,
    oldestAccountMonths: 0, accountTypes: [], worstUtilization: null, onTimeMonths: 0, source: 'manual',
  };
}

/** the profile with every field the right type and in range. */
export function normalizeProfile(p = {}) {
  const base = emptyProfile(), num = (v) => Math.max(0, Number(v) || 0);
  return {
    ...base, ...p,
    balance: num(p.balance), limit: num(p.limit), latePayments: Math.round(num(p.latePayments)),
    lateSeverity: num(p.lateSeverity), inquiries: Math.round(num(p.inquiries)),
    oldestAccountMonths: Math.round(num(p.oldestAccountMonths)), onTimeMonths: Math.round(num(p.onTimeMonths)),
    collections: Array.isArray(p.collections) ? p.collections.filter((c) => c && (c.name || c.amount)).map((c) => ({ name: String(c.name || 'Collection'), amount: num(c.amount) })) : [],
    accountTypes: Array.isArray(p.accountTypes) ? [...new Set(p.accountTypes.filter(Boolean))] : [],
    worstUtilization: p.worstUtilization == null ? null : clamp(p.worstUtilization, 0, 10),
  };
}

/** the first dollar amount in a line, or null. */
export function parseMoney(text) {
  const m = String(text == null ? '' : text).match(/\$\s*([\d,]+(?:\.\d{1,2})?)/);
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

/** a dollar amount as people write it ($1,234). */
export const dollars = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('en-US');

// ---- reading a report's text -------------------------------------------------

const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

/** a date written 03/15/2019, 3/15/19, 2019-03-15, March 15, 2019 or just 2019, as a Date (UTC), or null. */
export function dateOf(text) {
  const s = String(text || '').trim();
  let m = s.match(/(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})/);
  if (m) return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  m = s.match(/(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/);
  if (m) {
    let y = Number(m[3]); if (y < 100) y += y >= 70 ? 1900 : 2000;
    return new Date(Date.UTC(y, Number(m[1]) - 1, Number(m[2])));
  }
  m = s.match(/([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})/);
  if (m) { const mo = MONTHS[m[1].slice(0, 3).toLowerCase()]; if (mo != null) return new Date(Date.UTC(Number(m[3]), mo, Number(m[2]))); }
  m = s.match(/^(\d{4})$/);
  if (m) return new Date(Date.UTC(Number(m[1]), 0, 1));
  return null;
}

/** whole months from an earlier date to a later date, never negative. */
export function monthsBetween(from, to) {
  const a = from instanceof Date ? from : new Date(from), b = to instanceof Date ? to : new Date(to);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
  let n = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
  if (b.getUTCDate() < a.getUTCDate()) n -= 1;
  return Math.max(0, n);
}

/** a credit report's text, read into a profile: accounts (balance, limit, opened, late), collections and inquiries.
 *  It never guesses a figure it cannot see: what it could not find is in `warnings`. */
export function parseReport(text, { now = Date.now() } = {}) {
  const src = String(text || '');
  const lines = src.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const p = emptyProfile();
  p.source = 'report';
  const found = { balance: false, limit: false, late: false, collections: false, inquiries: false, age: false };
  const accounts = [], types = new Set(), opened = [];
  let acc = null, inCollection = null;
  const startAcc = (name) => { acc = { name: String(name || 'Account').trim().slice(0, 60) || 'Account', balance: 0, limit: 0 }; accounts.push(acc); return acc; };
  const moneyParts = (line) => [...line.matchAll(/\$\s*([\d,]+(?:\.\d{1,2})?)/g)].map((m) => ({ at: m.index, value: Number(m[1].replace(/,/g, '')), before: line.slice(0, m.index).toLowerCase() }));
  for (const line of lines) {
    const low = line.toLowerCase();
    // an account starts at its own heading; that closes a collection block (an "Account Number" line
    // belongs to the account already open, so it only starts one when none is)
    const nameM = line.match(/account\s*name\s*[:\-]?\s*(.*)/i);
    if (nameM) { startAcc(nameM[1]); inCollection = null; }
    else if (!acc && /account\s*(?:#|number)/i.test(line)) { startAcc(line.replace(/^.*?(?:#|number)\s*[:#-]?\s*/i, '')); inCollection = null; }
    // the date an account opened: the oldest one is the age factor
    const openM = line.match(/(?:date\s+opened|opened(?:\s+on|\s+date)?|account\s+opened|member\s+since)\s*[:\s]*([A-Za-z]{3,9}\.?\s+\d{1,2},?\s+\d{4}|\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}|\d{4})/i);
    if (openM) { const d = dateOf(openM[1]); if (d) opened.push(d); }
    // what kind of account it is (the mix factor reads this)
    if (/credit\s+card|revolving|charge\s+account|visa|mastercard|american express/i.test(line)) types.add('card');
    if (/mortgage|home\s+loan|heloc/i.test(line)) types.add('mortgage');
    if (/auto\s+loan|installment|student\s+loan|personal\s+loan/i.test(line)) types.add('installment');
    if (/line\s+of\s+credit/i.test(line)) types.add('line of credit');
    // a collection or charge-off: its balance belongs to it, not to revolving use
    if (/(collection\s+(?:agency|account|item)|charge[-\s]?off|derogatory)/i.test(line) && !/\b(no|none|0)\b/i.test(low)) {
      const name = line.replace(/\$\s*[\d,.]+/g, '').replace(/^[^:]*:\s*/, '').trim();
      inCollection = { name: (name || 'Collection').slice(0, 70), amount: parseMoney(line) || 0 };
      p.collections.push(inCollection);
      found.collections = true;
      continue;
    }
    // late marks: "30 days late", "90+ days past due", "2 x 30 days"
    const lateRe = /\b(30|60|90|120|150|180)\s*\+?\s*days?\s*(?:late|past\s+due)|\b(\d+)\s*x\s*(30|60|90)\s*days?\b/gi;
    let lm;
    while ((lm = lateRe.exec(line))) {
      const days = Number(lm[1] || lm[3]);
      p.latePayments += 1;
      p.lateSeverity += Math.max(0, days / 30 - 1);
      found.late = true;
    }
    // money on the line, each amount read by the word before it
    for (const m of moneyParts(line)) {
      if (/past\s+due/.test(m.before)) continue;
      if (/limit|high\s+credit|credit\s+line/.test(m.before)) { if (!acc) startAcc('Account'); acc.limit += m.value; found.limit = true; }
      else if (/balance|owed|amount/.test(m.before)) {
        if (inCollection) inCollection.amount += m.value;
        else { if (!acc) startAcc('Account'); acc.balance += m.value; found.balance = true; }
      } else if (inCollection && !inCollection.amount) inCollection.amount = m.value;
    }
  }
  for (const a of accounts) { p.balance += a.balance; p.limit += a.limit; }
  const withLimit = accounts.filter((a) => a.limit > 0);
  if (withLimit.length) p.worstUtilization = Math.max(...withLimit.map((a) => a.balance / a.limit));
  p.accountTypes = [...types];
  // late marks written as a total rather than one per line
  if (!p.latePayments) { const agg = src.match(/(?:late\s+payments?|times?\s+late|missed\s+payments?)\s*[:\-]?\s*(\d+)/i); if (agg) { p.latePayments = Number(agg[1]); found.late = p.latePayments > 0; } }
  // inquiries: a stated total first, else the dated lines of the inquiries section, else lines saying inquiry
  const inqAgg = src.match(/(?:number\s+of|total)\s+(?:hard\s+)?inquiries\s*[:\-]?\s*(\d+)/i) || src.match(/\binquiries\s*[:\-]\s*(\d+)\s*$/im);
  if (inqAgg) { p.inquiries = Number(inqAgg[1]); found.inquiries = true; }
  else {
    const inqLines = lines.filter((l) => /inquir/i.test(l) && !/^inquir(?:y|ies)\s*:?\s*$/i.test(l) && !/soft|promotional|account\s+review|pre-?approved|how\s+to|dispute/i.test(l));
    if (inqLines.length) { p.inquiries = inqLines.length; found.inquiries = true; }
    else {
      // a bare list under an "Inquiries" heading: count its dates (one per inquiry), or its company lines
      const block = [];
      let on = false;
      for (const l of lines) {
        if (/^inquir/i.test(l) && l.length < 50) { on = true; block.length = 0; continue; }
        if (on) { if (/^[A-Z][A-Za-z ,.&'()-]{2,}$/.test(l) || /\d{1,2}\/\d{1,2}\/\d{2,4}/.test(l)) block.push(l); else on = false; }
      }
      const hard = block.filter((l) => !/soft|promotional|account\s+review/i.test(l));
      const dates = hard.filter((l) => /\d{1,2}\/\d{1,2}\/\d{2,4}/.test(l)).length;
      p.inquiries = dates || hard.length;
      if (p.inquiries) found.inquiries = true;
    }
  }
  // the oldest account: an opened date, or a stated age
  const ageM = src.match(/oldest\s+account[^0-9]{0,25}(\d+)\s*(?:years?|yrs?)(?:\s*(\d+)\s*months?)?/i);
  if (ageM) { p.oldestAccountMonths = Number(ageM[1]) * 12 + Number(ageM[2] || 0); found.age = true; }
  else if (opened.length) { p.oldestAccountMonths = monthsBetween(new Date(Math.min(...opened)), new Date(now)); found.age = true; }
  const warnings = [];
  if (!accounts.length) warnings.push('No accounts found: paste the account section or use the quick fields.');
  if (!p.limit) warnings.push('No credit limit found: utilization needs a limit.');
  if (!found.age) warnings.push('No account age found.');
  if (!found.inquiries) warnings.push('No inquiries found.');
  return { ...p, parsed: { accounts: accounts.length, lines: lines.length, found }, warnings };
}

// ---- the estimate -----------------------------------------------------------

/** payment history points: late marks and collections take away, a run of on-time months gives some back. */
export function paymentPoints(p) {
  const pen = p.latePayments * 32 + p.lateSeverity * 14 + p.collections.length * 52;
  const recovery = Math.min(pen * 0.4, (p.onTimeMonths || 0) * 2);
  return Math.round(clamp(MAX.payment - (pen - recovery), 0, MAX.payment));
}

/** utilization points for the overall use and the worst single card (both matter to FICO). */
export function utilizationPoints(overall, worst) {
  const band = (u) => (u == null ? 100 : u < 0.1 ? 150 : u < 0.3 ? 122 : u < 0.5 ? 88 : u < 0.75 ? 48 : u < 1 ? 16 : 0);
  return Math.round((band(overall) + band(worst == null ? overall : worst)) / 2);
}

/** account age points from the oldest account, in months. */
export function agePoints(months) {
  const y = (Number(months) || 0) / 12;
  return y >= 10 ? 110 : y >= 7 ? 96 : y >= 5 ? 82 : y >= 3 ? 62 : y >= 2 ? 46 : y >= 1 ? 30 : 14;
}

/** new-inquiry points: recent applications take away, and lose their weight after a year. */
export function inquiryPoints(n) {
  const i = Math.max(0, Math.round(Number(n) || 0));
  return i === 0 ? 80 : i === 1 ? 72 : i === 2 ? 62 : i === 3 ? 52 : i === 4 ? 42 : 30;
}

/** account mix points: one kind is the floor, three or more kinds the most it can give. */
export function mixPoints(types = []) {
  const n = new Set(types.filter(Boolean)).size;
  return clamp(14 + Math.max(0, n - 1) * 13, 14, 40);
}

const LABELS = { payment: 'Payment history', utilization: 'Credit use', age: 'Account age', inquiries: 'New inquiries', mix: 'Account mix' };
function detailOf(key, p, overall) {
  if (key === 'payment') {
    const bits = [];
    if (p.latePayments) bits.push(p.latePayments + (p.latePayments === 1 ? ' late payment' : ' late payments'));
    if (p.collections.length) bits.push(p.collections.length + (p.collections.length === 1 ? ' collection' : ' collections'));
    return bits.length ? bits.join(', ') + ' on record' : 'No late payments or collections';
  }
  if (key === 'utilization') {
    if (overall == null) return 'No credit limit entered';
    const worst = p.worstUtilization != null && p.worstUtilization > overall ? ', worst card ' + Math.round(p.worstUtilization * 100) + '%' : '';
    return Math.round(overall * 100) + '% used (' + dollars(p.balance) + ' of ' + dollars(p.limit) + ')' + worst;
  }
  if (key === 'age') return p.oldestAccountMonths ? 'Oldest account ' + Math.floor(p.oldestAccountMonths / 12) + 'y ' + (p.oldestAccountMonths % 12) + 'm' : 'Not entered';
  if (key === 'inquiries') return p.inquiries + ' in the last 12 months';
  return p.accountTypes.length ? p.accountTypes.join(', ') : 'Not entered';
}
function adviceOf(key) {
  return {
    payment: 'Bring every account current first: this moves the score most.',
    utilization: 'Pay balances under 30% of your limits, then under 10%.',
    age: 'Keep your oldest account open, even with a small charge.',
    inquiries: 'Pause new applications: inquiries lose their weight after a year.',
    mix: 'Only add an account you need: this is the smallest factor.',
  }[key];
}

/** an estimated FICO and VantageScore range from a profile, with each factor's points and what to do. */
export function estimateScore(profile) {
  const p = normalizeProfile(profile);
  const overall = p.limit > 0 ? p.balance / p.limit : null;
  const worst = p.worstUtilization != null ? Math.max(p.worstUtilization, overall || 0) : overall;
  const parts = {
    payment: paymentPoints(p), utilization: utilizationPoints(overall, worst), age: agePoints(p.oldestAccountMonths),
    inquiries: inquiryPoints(p.inquiries), mix: mixPoints(p.accountTypes),
  };
  const point = (weights) => clamp(Math.round(SCORE_MIN + (SCORE_MAX - SCORE_MIN) * Object.keys(weights).reduce((s, k) => s + weights[k] * (parts[k] / MAX[k]), 0)), SCORE_MIN, SCORE_MAX);
  const fico = point(WEIGHTS.fico), vantage = point(WEIGHTS.vantage);
  // how sure the estimate is: more real data means a tighter range
  const known = [p.limit > 0, p.oldestAccountMonths > 0, p.source === 'report', p.inquiries > 0].filter(Boolean).length;
  const spread = known >= 3 ? 12 : known === 2 ? 20 : 30;
  const range = (n) => ({ point: n, low: clamp(n - spread, SCORE_MIN, SCORE_MAX), high: clamp(n + spread, SCORE_MIN, SCORE_MAX) });
  const factors = Object.keys(MAX).map((key) => {
    const points = parts[key], max = MAX[key];
    return {
      key, label: LABELS[key], points, max,
      status: points >= max * 0.7 ? 'helping' : points >= max * 0.4 ? 'neutral' : 'hurting',
      detail: detailOf(key, p, overall), advice: adviceOf(key),
    };
  });
  return { fico: range(fico), vantage: range(vantage), utilization: overall, worstUtilization: worst, parts, factors, profile: p };
}

// ---- what if ----------------------------------------------------------------

const copy = (p) => ({ ...p, collections: p.collections.map((c) => ({ ...c })), accountTypes: [...p.accountTypes] });

/** the estimate after a change: paying cards down, removing a collection, a run of on-time months, more inquiries.
 *  `delta` is the estimated FICO move. A paydown goes to the highest-use card first. */
export function simulate(profile, changes = {}) {
  const p = normalizeProfile(profile);
  const before = estimateScore(p), next = copy(p);
  const pay = Math.max(0, Number(changes.payDown) || 0);
  if (pay > 0 && next.balance > 0) {
    const paid = Math.min(pay, next.balance);
    next.balance -= paid;
    if (next.limit > 0) {
      const oldWorst = next.worstUtilization == null ? (p.balance / p.limit) : next.worstUtilization;
      next.worstUtilization = Math.max(next.balance / next.limit, oldWorst - paid / next.limit);
    }
  }
  if (changes.removeCollection && next.collections.length) next.collections = next.collections.slice(1);
  if (changes.onTimeMonths) next.onTimeMonths += Math.max(0, Math.round(Number(changes.onTimeMonths) || 0));
  if (changes.newInquiries) next.inquiries = Math.max(0, next.inquiries + Math.round(Number(changes.newInquiries) || 0));
  const after = estimateScore(next);
  return { ...after, before, delta: after.fico.point - before.fico.point, vantageDelta: after.vantage.point - before.vantage.point };
}

// ---- next moves -------------------------------------------------------------

/** the moves that would raise the estimate most, best first: what to pay, what to dispute, what to keep doing. */
export function actionPlan(profile) {
  const p = normalizeProfile(profile), base = estimateScore(p), items = [];
  const add = (title, result, detail) => { const gain = result && result.fico ? result.fico.point - base.fico.point : 0; if (gain > 0) items.push({ title, gain, detail }); };
  if (p.limit > 0 && p.balance > p.limit * 0.1) {
    if (p.balance > p.limit * 0.3) add('Pay ' + dollars(p.balance - p.limit * 0.3) + ' to get under 30% use', simulate(p, { payDown: p.balance - p.limit * 0.3 }), 'Credit use is the fastest lever you control.');
    add('Pay ' + dollars(p.balance - p.limit * 0.1) + ' to get under 10% use', simulate(p, { payDown: p.balance - p.limit * 0.1 }), 'Under 10% reads as low risk.');
  }
  if (!p.limit && p.balance > 0) items.push({ title: 'Enter your credit limits', gain: 0, detail: 'Credit use cannot be estimated without them.' });
  for (const c of p.collections.slice(0, 3)) add('Remove or dispute the ' + c.name + ' collection', simulate(p, { removeCollection: true }), 'Dispute it if it is not yours or cannot be validated.');
  if (p.latePayments || p.collections.length) add('Keep 12 months of on-time payments', simulate(p, { onTimeMonths: 12 }), 'On-time months dilute old late marks.');
  if (p.inquiries > 0) add('Pause new applications for a year', { fico: estimateScore({ ...p, inquiries: 0 }).fico }, 'Inquiries lose their weight after 12 months.');
  items.sort((a, b) => b.gain - a.gain);
  if (!items.length) items.push({ title: 'Keep every account on time and open', gain: 0, detail: 'Nothing in this profile is holding the estimate down much.' });
  return items.slice(0, 5);
}

// ---- dispute letters --------------------------------------------------------

/** where each bureau's disputes go (public mailing addresses). */
export const BUREAUS = Object.freeze({
  Equifax: 'Equifax Information Services LLC\nP.O. Box 740256\nAtlanta, GA 30374-0256',
  Experian: 'Experian\nP.O. Box 4500\nAllen, TX 75013',
  TransUnion: 'TransUnion Consumer Solutions\nP.O. Box 2000\nChester, PA 19016-2000',
});

/** the kinds of dispute the letter generator writes. */
export const LETTER_TYPES = Object.freeze([
  ['collection', 'A collection that is not mine'],
  ['late', 'A late payment that is wrong'],
  ['inquiry', 'An inquiry I did not make'],
  ['account', 'An account that is not mine'],
]);

const LETTER_WHAT = { collection: 'a collection account', late: 'a late payment', inquiry: 'an inquiry', account: 'an account' };
const LETTER_BODY = {
  collection: 'I am writing to dispute a collection account on my credit report. I do not recognize this account as mine. Please investigate it and validate the debt: the original creditor, the amount, and the dates. Under the Fair Credit Reporting Act (15 U.S.C. 1681i) and the Fair Debt Collection Practices Act (15 U.S.C. 1692g), if it cannot be validated it must be removed from my report.',
  late: 'I am writing to dispute a late payment on my credit report. The payment shown as late was made on time. Please investigate the payment history on this account and correct it.',
  inquiry: 'I am writing to dispute an inquiry on my credit report that I did not make and did not authorize. Please remove it, or tell me what business reason and what authorization it rests on.',
  account: 'I am writing to dispute an account on my credit report that is not mine. I never opened this account. Please investigate it and remove it from my report.',
};

/** a ready-to-send dispute letter: fill what you know, the rest stays as a clear placeholder. */
export function disputeLetter(f = {}) {
  const bureau = BUREAUS[f.bureau] ? f.bureau : 'Equifax';
  const type = LETTER_WHAT[f.type] ? f.type : 'collection';
  const line = (v, fallback) => String(v == null ? '' : v).trim() || fallback;
  const name = line(f.name, '[your name]');
  const address = line(f.address, '[street, city, state ZIP]');
  const creditor = line(f.creditor, '[creditor or collector]');
  const account = line(f.account, '[account number, last 4 is enough]');
  const reason = line(f.reason, type === 'collection' ? 'I do not recognize this debt and never opened this account.' : type === 'late' ? 'This payment was made on time.' : type === 'inquiry' ? 'I did not make this inquiry and did not authorize it.' : 'This account is not mine.');
  const date = line(f.date, new Date().toISOString().slice(0, 10));
  return [
    name, address, '', date, '',
    bureau, BUREAUS[bureau], '',
    'Re: Dispute of ' + LETTER_WHAT[type] + ' on my credit report',
    'Creditor or collector: ' + creditor,
    'Account: ' + account,
    '', 'To whom it may concern:', '',
    LETTER_BODY[type], '',
    'Reason, in my words: ' + reason, '',
    'Please send me the results of your investigation and an updated copy of my report within 30 days, as the FCRA requires. If you cannot verify this item, delete it.', '',
    'Sincerely,', name,
  ].join('\n');
}

// ---- a PDF's text, read on the device ---------------------------------------

const latin1 = (bytes) => { let s = ''; const step = 8192; for (let i = 0; i < bytes.length; i += step) s += String.fromCharCode.apply(null, bytes.subarray(i, i + step)); return s; };

async function inflate(bytes) {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch (_) { return null; }
}

/** the literal strings of a PDF content stream, in order (what a text operator draws). */
export function pdfStrings(content) {
  const text = String(content || ''), out = [];
  let i = 0;
  while (i < text.length) {
    if (text[i] !== '(') { i += 1; continue; }
    i += 1;
    let s = '', depth = 1;
    while (i < text.length && depth > 0) {
      const c = text[i];
      if (c === '\\') {
        const n = text[i + 1];
        if (n === 'n') s += '\n';
        else if (n === 'r') s += '\r';
        else if (n === 't') s += '\t';
        else if (n === '(' || n === ')' || n === '\\') s += n;
        else if (n >= '0' && n <= '7') { let oct = n, k = 0; while (k < 2 && text[i + 2] >= '0' && text[i + 2] <= '7') { oct += text[i + 2]; i += 1; k += 1; } s += String.fromCharCode(parseInt(oct, 8)); }
        else s += n || '';
        i += 2; continue;
      }
      if (c === '(') depth += 1;
      else if (c === ')') { depth -= 1; if (!depth) { i += 1; break; } }
      s += c; i += 1;
    }
    if (s.trim()) out.push(s);
  }
  return out.join(' ');
}

/** the text a PDF holds, extracted in the browser: every stream, inflated when it is Flate, its drawn strings read.
 *  Best effort: a scanned report has no text layer, and then this returns what it found (often nothing) and the
 *  page says to paste the text instead. */
export async function extractPdfText(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const raw = latin1(data);
  let out = '';
  const re = /stream\r?\n/g;
  let m;
  while ((m = re.exec(raw))) {
    const start = m.index + m[0].length;
    const end = raw.indexOf('endstream', start);
    if (end < 0) break;
    const dict = raw.slice(Math.max(0, m.index - 500), m.index);
    let chunk = data.subarray(start, end);
    while (chunk.length && (chunk[chunk.length - 1] === 10 || chunk[chunk.length - 1] === 13)) chunk = chunk.subarray(0, chunk.length - 1);
    if (/\/FlateDecode/.test(dict)) { const inf = await inflate(chunk); if (!inf) { re.lastIndex = end + 9; continue; } chunk = inf; }
    out += ' ' + pdfStrings(latin1(chunk));
    re.lastIndex = end + 9;
  }
  return out.replace(/\s+/g, ' ').trim();
}

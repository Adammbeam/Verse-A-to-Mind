// Credit score (void-live-deploy/lib/credit-score.js): the report parser, the score estimator, the what-if
// simulator, the ranked plan, the dispute letters and the PDF text reader, on a report that looks like one.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseReport, estimateScore, simulate, actionPlan, disputeLetter, extractPdfText, pdfStrings,
  parseMoney, dateOf, monthsBetween, paymentPoints, utilizationPoints, agePoints, inquiryPoints, mixPoints,
  MAX, SCORE_MIN, SCORE_MAX,
} from '../void-live-deploy/lib/credit-score.js';

const NOW = Date.UTC(2026, 11, 12); // December 12, 2026

const REPORT = `Equifax Credit Report
Report Date: 12/01/2026

Account Name: CAPITAL ONE BANK USA NA
Account Number: XXXX XXXX XXXX 1234
Account Type: Credit Card
Date Opened: 03/15/2019
Balance: $1,250
Credit Limit: $5,000
Payment History: 30 days late 1 time

Account Name: DISCOVER CARD
Account Number: XXXX XXXX XXXX 5678
Account Type: Credit Card
Date Opened: 08/01/2021
Balance: $2,400
Credit Limit: $4,000

Collection Agency: MIDLAND FUNDING LLC
Original Creditor: COMCAST
Balance: $412

Inquiries:
06/12/2026 CAPITAL ONE  Inquiry
05/01/2026 DISCOVER  Inquiry
04/02/2026 EXPERIAN  Soft Inquiry
`;

const QUICK = { balance: 3000, limit: 10000, latePayments: 0, collections: [], inquiries: 0, oldestAccountMonths: 60, accountTypes: ['card', 'installment'] };
const BAD = { balance: 9500, limit: 10000, latePayments: 3, collections: [{ name: 'MIDLAND', amount: 800 }], inquiries: 5, oldestAccountMonths: 8, accountTypes: ['card'] };

// ---- the report parser ----

test('a report text is read into balances, limits, lates, collections, inquiries and age', () => {
  const p = parseReport(REPORT, { now: NOW });
  assert.equal(p.balance, 3650);
  assert.equal(p.limit, 9000);
  assert.equal(p.latePayments, 1);
  assert.equal(p.collections.length, 1);
  assert.equal(p.collections[0].name, 'MIDLAND FUNDING LLC');
  assert.equal(p.collections[0].amount, 412);
  assert.equal(p.inquiries, 2, 'the soft inquiry is not counted');
  assert.equal(p.oldestAccountMonths, 92); // March 2019 to December 2026
  assert.ok(p.accountTypes.includes('card'));
  assert.equal(p.worstUtilization, 0.6); // $2,400 of $4,000
  assert.equal(p.parsed.accounts, 2);
  assert.deepEqual(p.warnings, []);
});

test('an empty or unreadable text says what it could not find', () => {
  const p = parseReport('', { now: NOW });
  assert.equal(p.balance, 0);
  assert.equal(p.limit, 0);
  assert.ok(p.warnings.some((w) => /No accounts found/.test(w)));
  assert.ok(p.warnings.some((w) => /No credit limit/.test(w)));
});

test('money and dates read the common report spellings', () => {
  assert.equal(parseMoney('Balance: $1,234.50'), 1234.5);
  assert.equal(parseMoney('no amount here'), null);
  assert.equal(dateOf('03/15/2019').toISOString().slice(0, 10), '2019-03-15');
  assert.equal(dateOf('Mar 15, 2019').toISOString().slice(0, 10), '2019-03-15');
  assert.equal(dateOf('2019-03-15').toISOString().slice(0, 10), '2019-03-15');
  assert.equal(dateOf('2019').toISOString().slice(0, 10), '2019-01-01');
  assert.equal(monthsBetween(new Date(Date.UTC(2019, 2, 15)), new Date(NOW)), 92);
  assert.equal(monthsBetween(new Date(Date.UTC(2027, 0, 1)), new Date(NOW)), 0, 'never negative');
});

// ---- the estimator ----

test('the estimate is a range around a point inside the scale, worse for a worse profile', () => {
  const good = estimateScore(QUICK), bad = estimateScore(BAD);
  for (const r of [good, bad]) for (const s of [r.fico, r.vantage]) {
    assert.ok(s.low <= s.point && s.point <= s.high, JSON.stringify(s));
    assert.ok(s.low >= SCORE_MIN && s.high <= SCORE_MAX);
  }
  assert.ok(good.fico.point > bad.fico.point, good.fico.point + ' > ' + bad.fico.point);
  assert.ok(good.vantage.point > bad.vantage.point);
  assert.equal(good.utilization, 0.3);
});

test('each factor keeps its points, its status and its plain reason', () => {
  const r = estimateScore(BAD);
  assert.equal(r.factors.length, 5);
  assert.deepEqual(r.factors.map((f) => f.key), ['payment', 'utilization', 'age', 'inquiries', 'mix']);
  const by = Object.fromEntries(r.factors.map((f) => [f.key, f]));
  assert.equal(by.payment.status, 'hurting');
  assert.equal(by.utilization.status, 'hurting');
  assert.match(by.utilization.detail, /95% used \(\$9,500 of \$10,000\)/);
  assert.match(by.payment.detail, /3 late payments, 1 collection/);
  for (const f of r.factors) {
    assert.ok(f.points >= 0 && f.points <= MAX[f.key]);
    assert.ok(f.advice.length > 10);
  }
  assert.equal(estimateScore(QUICK).factors.find((f) => f.key === 'payment').status, 'helping');
});

test('the factor curves move the right way', () => {
  assert.ok(utilizationPoints(0.05, 0.05) > utilizationPoints(0.8, 0.9));
  assert.ok(utilizationPoints(0.4, 0.4) > utilizationPoints(0.6, 0.6));
  assert.ok(agePoints(120) > agePoints(60));
  assert.ok(agePoints(60) > agePoints(6));
  assert.ok(inquiryPoints(0) > inquiryPoints(2));
  assert.ok(inquiryPoints(2) > inquiryPoints(6));
  assert.equal(inquiryPoints(0), 80);
  assert.equal(mixPoints(['card']), 14);
  assert.equal(mixPoints(['card', 'installment', 'mortgage']), 40);
  assert.equal(paymentPoints({ latePayments: 0, lateSeverity: 0, collections: [], onTimeMonths: 0 }), MAX.payment);
  assert.ok(paymentPoints({ latePayments: 1, lateSeverity: 0, collections: [], onTimeMonths: 0 }) < MAX.payment);
  const late = { latePayments: 2, lateSeverity: 0, collections: [], onTimeMonths: 0 };
  assert.ok(paymentPoints({ ...late, onTimeMonths: 12 }) > paymentPoints(late), 'on-time months give something back');
});

// ---- the simulator ----

test('paying down raises the estimate, a new inquiry lowers it, and the input is not changed', () => {
  const p = { ...QUICK, balance: 8000 };
  const frozen = JSON.stringify(p);
  const paid = simulate(p, { payDown: 5000 });
  assert.ok(paid.delta > 0, 'paying $5,000 raises it: ' + paid.delta);
  assert.equal(paid.before.fico.point, estimateScore(p).fico.point);
  assert.ok(paid.fico.point > paid.before.fico.point);
  assert.equal(JSON.stringify(p), frozen);
  const inq = simulate({ ...QUICK, inquiries: 1 }, { newInquiries: 1 });
  assert.ok(inq.delta < 0, 'a new inquiry lowers it: ' + inq.delta);
});

test('removing a collection raises it, and on-time months only help when there are late marks', () => {
  const withCollection = { ...QUICK, collections: [{ name: 'X', amount: 500 }] };
  assert.ok(simulate(withCollection, { removeCollection: true }).delta > 0);
  assert.equal(simulate(QUICK, { removeCollection: true }).delta, 0, 'nothing to remove');
  const late = { ...QUICK, latePayments: 2 };
  assert.ok(simulate(late, { onTimeMonths: 12 }).delta > 0);
  assert.equal(simulate(QUICK, { onTimeMonths: 12 }).delta, 0, 'already at the top of payment history');
});

// ---- the plan ----

test('the plan is ranked by the points it would add, best first', () => {
  const plan = actionPlan({ ...QUICK, balance: 8000, latePayments: 1 });
  assert.ok(plan.length > 0);
  for (let i = 1; i < plan.length; i++) assert.ok(plan[i - 1].gain >= plan[i].gain);
  for (const item of plan) { assert.ok(item.title.length > 5); assert.ok(item.detail.length > 10); }
  assert.ok(plan.some((i) => /Pay .* get under 10% use/.test(i.title)));
  const clean = actionPlan({ ...QUICK, balance: 500 });
  assert.equal(clean[0].gain, 0);
  assert.match(clean[0].title, /Keep every account/);
});

// ---- dispute letters ----

test('a dispute letter carries the person, the bureau, the account and the reason', () => {
  const letter = disputeLetter({ type: 'collection', bureau: 'Experian', name: 'Ada Lovelace', address: '1 Main St, London', creditor: 'MIDLAND FUNDING', account: '1234', reason: 'Not my debt', date: '2026-12-12' });
  assert.match(letter, /Ada Lovelace/);
  assert.match(letter, /1 Main St, London/);
  assert.match(letter, /Experian\nP\.O\. Box 4500/);
  assert.match(letter, /MIDLAND FUNDING/);
  assert.match(letter, /1234/);
  assert.match(letter, /Not my debt/);
  assert.match(letter, /2026-12-12/);
  assert.match(letter, /validate the debt/);
});

test('each dispute type says the right thing, and blanks stay as clear placeholders', () => {
  const has = (type, words) => assert.match(disputeLetter({ type, date: '2026-12-12' }), words);
  has('late', /made on time/);
  has('inquiry', /did not authorize/);
  has('account', /never opened/);
  const blank = disputeLetter({ date: '2026-12-12' });
  assert.match(blank, /\[your name\]/);
  assert.match(blank, /\[account number/);
  assert.match(disputeLetter({ bureau: 'Nope', type: 'nope' }), /Equifax Information Services LLC/, 'unknown choices fall back');
});

// ---- the PDF text reader ----

test('a PDF content stream yields its drawn strings, escapes and all', () => {
  assert.equal(pdfStrings('BT /F1 12 Tf (Balance: $1,000) Tj ET'), 'Balance: $1,000');
  assert.equal(pdfStrings('(hello \\(world\\)) Tj'), 'hello (world)');
  assert.equal(pdfStrings('[(one) -20 (two)] TJ'), 'one two');
});

test('a text PDF is read on the device, plain or Flate-compressed', async () => {
  const content = 'BT /F1 12 Tf 72 720 Td (Balance: $1,000) Tj ET';
  const plain = `%PDF-1.4\n1 0 obj << /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n%%EOF`;
  assert.equal(await extractPdfText(new TextEncoder().encode(plain)), 'Balance: $1,000');
  const packed = new Uint8Array(await new Response(new Blob([content]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const head = new TextEncoder().encode('%PDF-1.4\n1 0 obj << /Filter /FlateDecode /Length ' + packed.length + ' >>\nstream\n');
  const tail = new TextEncoder().encode('\nendstream\nendobj\n%%EOF');
  const pdf = new Uint8Array(head.length + packed.length + tail.length);
  pdf.set(head, 0); pdf.set(packed, head.length); pdf.set(tail, head.length + packed.length);
  assert.equal(await extractPdfText(pdf), 'Balance: $1,000');
});

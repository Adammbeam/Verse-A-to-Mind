// Owner sales report. Pure summaries over the ledger and orders. Nothing here charges.
import { balancesOf, customersOf } from './commerce-ledger.js';
import { railFeeView } from './rail-fees.js';

const day = (at) => String(at || '').slice(0, 10);
const month = (at) => day(at).slice(0, 7);
function week(at) {
  const t = Date.parse(at);
  if (!Number.isFinite(t)) return '';
  const d = new Date(t);
  const start = Date.UTC(d.getUTCFullYear(), 0, 1);
  const n = Math.ceil((((t - start) / 86400000) + new Date(start).getUTCDay() + 1) / 7);
  return d.getUTCFullYear() + '-W' + String(n).padStart(2, '0');
}
function bucket(entries, kind, keyFn) {
  const m = new Map();
  for (const e of entries || []) {
    if (e.kind !== kind) continue;
    const k = keyFn(e.at);
    if (!k) continue;
    m.set(k, (m.get(k) || 0) + Math.round(Number(e.cents) || 0));
  }
  return [...m.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([period, cents]) => ({ period, cents }));
}

export function byProduct(orders) {
  const m = new Map();
  for (const o of orders || []) {
    if (o.status === 'refunded' || o.status === 'awaiting') continue;
    const ids = String(o.items || '').split(',').map((s) => s.trim()).filter(Boolean);
    const key = ids.length === 1 ? ids[0] : (ids.length ? 'bundle' : 'unknown');
    const row = m.get(key) || { product: key, orders: 0, cents: 0 };
    row.orders += 1;
    row.cents += Math.round(Number(o.cents) || 0);
    m.set(key, row);
  }
  return [...m.values()].sort((a, b) => b.cents - a.cents || (a.product < b.product ? -1 : 1));
}

function feeLines(entries, treasuryRows) {
  if (treasuryRows && treasuryRows.length) return treasuryRows;
  const rows = [];
  for (const e of entries || []) {
    if (e.kind === 'reserve') rows.push({ kind: 'alloc', bucket: 'rail-fees', cents: e.cents, data: '{}' });
    if (e.kind === 'fee') rows.push({ kind: 'spend', bucket: 'rail-fees', cents: e.cents, data: JSON.stringify({ rail: String(e.credit || '').replace(/^rail:/, '') }) });
  }
  return rows;
}

export function reportOf(orders, entries, treasuryRows) {
  const list = entries || [];
  const sales = list.filter((e) => e.kind === 'sale').reduce((s, e) => s + e.cents, 0);
  const refunds = list.filter((e) => e.kind === 'refund').reduce((s, e) => s + e.cents, 0);
  const fees = list.filter((e) => e.kind === 'fee').reduce((s, e) => s + e.cents, 0);
  const promo = list.filter((e) => e.tag === 'promo').reduce((s, e) => s + e.cents, 0);
  return {
    sales, refunds, fees, net: sales - refunds, promo,
    promo_signals: list.filter((e) => e.tag === 'promo' && Math.round(Number(e.risk) || 0) > 0).map((e) => ({ ref: e.ref || '', risk: e.risk, block: false })),
    by_product: byProduct(orders),
    sales_by_day: bucket(list, 'sale', day),
    sales_by_week: bucket(list, 'sale', week),
    sales_by_month: bucket(list, 'sale', month),
    refunds_by_day: bucket(list, 'refund', day),
    treasury: balancesOf(list),
    rail_fees: railFeeView(feeLines(list, treasuryRows), sales),
    customers: customersOf(orders).length,
    risks: (orders || []).filter((o) => Math.round(Number(o.risk) || 0) >= 30).map((o) => ({ id: o.id, risk: o.risk, country: o.country || '', card_country: o.card_country || '', block: false })),
  };
}

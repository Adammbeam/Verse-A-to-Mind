// Payment methods are data. The router picks a rail by method, then region, then lowest fee,
// and skips a rail that is unhealthy. Fees are typical published rates, not a quote.
import { flagOn } from '../commerce-flags.js';
import { priceForRail } from '../commerce-coupons.js';
import { adapterFor } from './adapters.js';
import { pickForReserve } from '../rail-fees.js';

export const REGION = { US: 'US', CA: 'CA', MX: 'MX', BR: 'BR', AR: 'AR', CL: 'CL', CO: 'CO', PE: 'PE', GB: 'GB', DE: 'EU', FR: 'EU', NL: 'EU', BE: 'EU', IE: 'EU', ES: 'EU', IT: 'EU', PT: 'EU', AT: 'EU', PL: 'EU', SE: 'EU', NO: 'EU', DK: 'EU', FI: 'EU', IN: 'IN', CN: 'CN', JP: 'JP', KR: 'KR', SG: 'SEA', MY: 'SEA', TH: 'SEA', ID: 'SEA', PH: 'SEA', VN: 'SEA', AU: 'AU', NZ: 'NZ', KE: 'AF', NG: 'AF', ZA: 'AF', GH: 'AF', EG: 'AF', AE: 'AE', SA: 'SA', HK: 'HK', TR: 'TR' };

export function fits(regions, customer) {
  if (!customer) return true;
  const list = regions && regions.length ? regions : ['*'];
  if (list.includes('*')) return true;
  const g = REGION[customer] || customer;
  return list.includes(customer) || list.includes(g);
}

export function feeCents(rail, method, amount) {
  const over = method && method.fee && method.fee[rail.id];
  const bps = over && over.bps != null ? over.bps : rail.bps || 0;
  const fixed = over && over.fixed != null ? over.fixed : rail.fixed || 0;
  const raw = Math.round((Math.max(0, amount) * bps) / 10000) + fixed;
  const cap = over && over.cap != null ? over.cap : rail.cap;
  return cap != null ? Math.min(raw, cap) : raw;
}

/** A rail can take a sale with the config that already exists. Stubs are never healthy. Values of keys are not read out. */
export function isHealthy(id, kind, env = {}, products = []) {
  if (kind === 'stub') return false;
  if (id === 'stripe') return !!(env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET);
  if (id === 'gumroad') return (products || []).some((p) => p && p.gumroad && p.cents > 0 && !p.soon);
  if (id === 'manual') return true;
  if (id === 'onchain' || id === 'x402') return /^0x[0-9a-fA-F]{40}$/.test(String(env.CRYPTO_USDC_BASE_ADDR || env.VERSE_WALLET_ADDR || ''));
  if (id === 'verse-credits') return flagOn(env, 'COMMERCE_CREDITS');
  return false;
}

export function railHealth(reg, env = {}, products = []) {
  return Object.entries((reg && reg.rails) || {}).map(([id, rail]) => ({ id, name: rail.name, kind: rail.kind, healthy: isHealthy(id, rail.kind, env, products) }));
}

export function verseStatus(method, rails) {
  const kinds = (method.rails || []).map((id) => rails[id] && rails[id].kind).filter(Boolean);
  if (kinds.includes('adapter')) return 'adapter';
  if (kinds.includes('manual')) return 'manual';
  return 'stub';
}

export function quote(reg, { method, region, cents = 0 } = {}) {
  const m = ((reg && reg.methods) || []).find((x) => x.id === method);
  if (!m) return { ok: false, error: 'unknown method' };
  if (!fits(m.regions, region)) return { ok: false, error: 'not in region', method: m.id };
  const rows = [];
  for (const id of m.rails || []) {
    const rail = reg.rails[id];
    if (!rail || !fits(rail.regions, region)) continue;
    rows.push({ id, name: rail.name, kind: rail.kind, fee: feeCents({ ...rail, id }, m, Math.max(0, Math.round(Number(cents) || 0))) });
  }
  rows.sort((a, b) => a.fee - b.fee || (a.id < b.id ? -1 : 1));
  return { ok: true, method: m.id, family: m.family, rows, cheapest: rows[0] || null };
}

/** Lowest fee among healthy rails. An unhealthy cheaper rail is skipped, so one missing key does not stop the sale. */
export function choose(reg, opts, env = {}, products = []) {
  const q = quote(reg, { ...opts });
  if (!q.ok) return q;
  const rows = q.rows.map((r) => ({ ...r, healthy: isHealthy(r.id, r.kind, env, products) }));
  const usable = rows.filter((r) => r.healthy && (r.kind === 'adapter' || r.kind === 'manual'));
  const picked = pickForReserve(usable, opts.reserveCents);
  return { ...q, rows, chosen: picked.chosen, tight: picked.tight };
}

const ENABLE = {
  adapter: 'Built adapter. The new path stays off until COMMERCE_RAILS=on. Live checkout is unchanged. If this rail is unhealthy, the router uses the next healthy rail.',
  stub: 'Stub. Needs an account at that provider and one adapter file. Returns not enabled.',
  manual: 'Manual. The order stays awaiting payment until the owner marks it paid. The new path stays off until COMMERCE_RAILS=on.',
};

export function methodsDoc(reg) {
  const lines = ['# Payment methods', '', 'Generated from void-live-deploy/data/payment-methods.json. Typical fees are public ballpark figures, not a quote. A method that is not listed is one new row.', ''];
  lines.push('| Method | Family | Regions | Rails by fee at $100 | Verse | Enabling |');
  lines.push('| --- | --- | --- | --- | --- | --- |');
  for (const m of reg.methods || []) {
    const q = quote(reg, { method: m.id, cents: 10000 });
    const rails = (q.rows || []).map((r) => r.name + ' $' + (r.fee / 100).toFixed(2)).join(', ');
    const st = verseStatus(m, reg.rails);
    lines.push('| ' + m.name + ' | ' + m.family + ' | ' + (m.regions || []).join(' ') + ' | ' + rails + ' | ' + st + ' | ' + ENABLE[st] + ' |');
  }
  lines.push('');
  return lines.join('\n');
}

export async function createPayment(reg, ctx) {
  if (!flagOn(ctx.env, 'COMMERCE_RAILS')) return { ok: false, status: 'not enabled' };
  const priced = priceForRail(ctx.env, ctx.coupon, ctx.cents, ctx.now);
  const q = choose(reg, { method: ctx.method, region: ctx.region, cents: priced.cents, reserveCents: ctx.reserveCents }, ctx.env, ctx.products || []);
  if (!q.ok || !q.chosen) return { ok: false, status: 'not enabled', error: q.error || 'no healthy rail' };
  const out = await adapterFor(q.chosen.id).createPayment({ ...ctx, cents: priced.cents, rail: q.chosen.id, quote: q });
  return { ...out, rail: q.chosen.id, fee: q.chosen.fee, priced };
}

export async function verifyWebhook(reg, ctx) {
  const id = ctx.rail || 'stripe';
  if (!reg.rails[id]) return { ok: false, status: 'not enabled' };
  return adapterFor(id).verifyWebhook(ctx);
}

export async function refund(reg, ctx) {
  if (!flagOn(ctx.env, 'COMMERCE_RAILS')) return { ok: false, status: 'not enabled' };
  return adapterFor(ctx.rail || 'stripe').refund(ctx);
}

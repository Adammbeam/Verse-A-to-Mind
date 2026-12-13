// Agent-facing product list and the shared-payment-token switch.
// Prices come from the x402 service table Verse already publishes. This file does not import the store,
// does not call Stripe, and does not start a checkout.
import { SERVICES } from './x402.js';

export const PAY_FLAG = 'AGENT_PAY_TOKENS';

/** products and prices an agent can read. Pure. */
export function agentCatalog(services = SERVICES) {
  return Object.keys(services).sort().map((id) => {
    const s = services[id] || {};
    const units = Number(s.units) || 0;
    return {
      id,
      description: String(s.description || '').slice(0, 280),
      price: { amount: (units / 1e6).toFixed(2), currency: 'USD', per: 'call' },
    };
  });
}

/** off until AGENT_PAY_TOKENS is exactly "1". No token is minted either way. Pure. */
export function payTokenBody(env) {
  if (String(env && env[PAY_FLAG] || '') !== '1') return { status: 503, body: { error: 'not enabled' } };
  return { status: 200, body: { enabled: true, kind: 'shared_payment_token', token: null, charge: false } };
}

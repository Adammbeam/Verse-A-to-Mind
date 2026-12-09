// Flags for the commerce layer. Each one is off unless the env value is exactly "on".
// Nothing here charges a card or sends mail. Callers check the flag before they do.
export const FLAGS = {
  COMMERCE_RECEIPT_EMAIL: 'queue a receipt note (no sender is wired)',
  COMMERCE_COUPONS: 'apply our coupons on the new rail path',
  COMMERCE_PRICES: 'assign an A/B price on the new rail path',
  COMMERCE_RAILS: 'start a payment on the new rail path',
  COMMERCE_SUBS: 'open a subscription',
  COMMERCE_SUBS_RENEW: 'charge a renewal',
  COMMERCE_WINBACK: 'queue a win-back note (no sender is wired)',
  COMMERCE_CREDITS: 'buy or spend Verse Credits',
  COMMERCE_EARN: 'grant promo credits',
};
export const flagOn = (env, name) => !!(env && env[name] === 'on');
export const flagState = (env) => Object.fromEntries(Object.keys(FLAGS).map((k) => [k, flagOn(env, k)]));

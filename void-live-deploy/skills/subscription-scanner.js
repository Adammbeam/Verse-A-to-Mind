/**
 * subscription-scanner skill — "scan my subscriptions", "find unused subscriptions", "subscription scanner": helps a user
 * list recurring charges and spot ones they may not be using, so they can cancel and save money. Runs entirely in the
 * browser; nothing is uploaded. Contract: { name, examples, nearMisses, match(lower, text), run(text, api) }
 */
const MAKE = /^(?:please\s+)?(?:(?:can|could|will|would)\s+you\s+)?(?:scan|check|find|list|audit|review)\s+(?:my\s+)?(?:subscriptions?|recurring\s+(?:charges?|payments?|bills?)|unused\s+(?:subscriptions?|charges?))$/i;
const ASK = /^(?:subscription\s+scanner|scan\s+subscriptions?|unused\s+subscriptions?)$/i;

export function subscriptionAsk(text) {
  const t = String(text || '').trim().toLowerCase().replace(/[?!.]+$/, '').replace(/\s+/g, ' ');
  if (!t || t.length > 120) return null;
  if (MAKE.test(t) || ASK.test(t)) return { href: '/budget/?tab=subscriptions', title: 'Subscription scanner', label: 'Open the subscription tracker' };
  return null;
}

function run(text, api) {
  const to = subscriptionAsk(text);
  if (!to) return 'none';
  const { showPage, esc } = api;
  showPage((p) => {
    if (p.dataset) p.dataset.page = to.href;
    p.innerHTML = '<h2>' + esc(to.title) + '</h2>'
      + '<p>List your recurring charges (name, amount, last used). The scanner totals your monthly spend and flags duplicates or anything unused so you can cancel and save.</p>'
      + '<p><a href="' + esc(to.href) + '">' + esc(to.label) + '</a></p>'
      + '<div class="src">Verse\'s <a href="/budget/">budget, expenses and subscriptions page</a> · nothing is uploaded</div>';
  });
  return 'subscription-scanner';
}

export default {
  name: 'subscription-scanner',
  examples: ['scan my subscriptions', 'find unused subscriptions', 'subscription scanner', 'audit my subscriptions', 'check my recurring charges'],
  nearMisses: ['budget planner', 'expense tracker', 'track my expenses', 'monthly budget'],
  subscriptionAsk,
  match(lower, text) { return !!subscriptionAsk(text || lower); },
  run
};
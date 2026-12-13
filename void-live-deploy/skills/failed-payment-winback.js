/**
 * failed-payment-winback skill — a polite 3-step card-retry sequence plus the Stripe events to watch.
 * Recovered from the older repo's open pull request helper/failed-payment-winback.
 * Nothing is sent. The card is a checklist the visitor can copy.
 */
export function isWinback(text) {
  const t = String(text || '').trim().replace(/[?!.]+$/, '');
  return /(?:generate|create|make|show|write|failed[\s-]payment|card[\s-]decline|win[\s-]?back|dunning|stripe).*(?:sequence|emails?|flow|checklist|win[\s-]?back)/i.test(t)
    || /^(?:win[\s-]?back\s+sequence|failed[\s-]payment\s+win[\s-]?back)/i.test(t);
}

function extractProduct(text) {
  const m = String(text || '').match(/(?:for|on|of|:)\s*(.+)/i);
  return m ? m[1].trim().slice(0, 80) : 'your product';
}

async function run(text, api) {
  const { showPage, esc } = api;
  const product = extractProduct(text);
  const el = showPage((p) => {
    p.innerHTML = '<h2>Failed-payment win-back sequence: ' + esc(product) + '</h2>'
      + '<p>This is a 3-step note and a webhook checklist. Nothing is emailed from here.</p>'
      + '<h3>3-step email sequence</h3><ol>'
      + '<li><strong>Immediate:</strong> "Your payment did not go through" — a link to update the card, and one retry. Subject: Payment issue on ' + esc(product) + '</li>'
      + '<li><strong>Day 2:</strong> A reminder that restates the value, and a short extension if they update the card.</li>'
      + '<li><strong>Day 5:</strong> A last note before cancel, with a direct support link. Subject: Final notice for ' + esc(product) + ' access</li>'
      + '</ol>'
      + '<h3>Stripe events to watch</h3><ul>'
      + '<li>invoice.payment_failed starts step 1</li>'
      + '<li>customer.subscription.updated with status past_due marks the account</li>'
      + '<li>invoice.payment_succeeded stops the sequence</li>'
      + '<li>customer.subscription.deleted logs the cancel and sends nothing further</li>'
      + '</ul>'
      + '<p class="sub">The product decisions stay with the visitor. This card only writes the sequence.</p>'
      + '<div class="src">Stripe standard events. Nothing is sent from this page.</div>';
  });
  return el ? 'failed-payment-winback' : 'failed-payment-winback';
}

export default {
  name: 'failed-payment-winback',
  examples: [
    'generate a failed payment win-back sequence for my SaaS',
    'win back sequence after card decline',
    'stripe dunning emails for the trial',
    'failed-payment win-back for monthly plans',
    'show the card retry sequence',
  ],
  nearMisses: ['win back customers', 'payment failed', 'email sequence', 'stripe webhook'],
  match(lower, text) { return isWinback(text || lower); },
  run,
  suite() {
    const ok = isWinback('generate a failed payment win-back sequence for my SaaS')
      && isWinback('win back sequence after card decline')
      && isWinback('stripe dunning emails for the trial')
      && isWinback('failed-payment win-back for monthly plans')
      && isWinback('show the card retry sequence')
      && !isWinback('win back customers')
      && !isWinback('payment failed')
      && !isWinback('email sequence')
      && !isWinback('stripe webhook');
    return { ok, got: ok ? 'match works' : 'match broke' };
  },
};

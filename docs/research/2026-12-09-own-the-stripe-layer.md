# Own the commerce layer, keep a thin paid rail (2026-12-09)

Plan, saved verbatim:

We can learn to do most of what Stripe does for free — just not the part where money actually moves.

Free to build ourselves:
- Checkout pages that match the product exactly
- Orders, receipts, invoices, and a customer list
- Subscriptions, trials, renewals, and cancel flows
- Failed-payment retries and win-back emails
- Discounts, coupons, and pricing experiments
- Sales reports, revenue per product, and a treasury ledger
- Fraud signals we can check ourselves, like velocity and mismatched details

Not free, no matter who builds it:
- Card processing itself. The card networks and banks charge interchange on every payment — Stripe passes that through and adds its cut. Building our own Stripe doesn't remove the bank's fee.
- PCI compliance, chargeback handling, and holding other people's money legally. That's licences and liability, not code.

The realistic Verse version:
Build everything above ourselves, keep one thin paid rail underneath for moving money — cards through a processor, ACH/bank transfer where it's cheaper, crypto where customers already have it — and make switching rails invisible. Then Verse owns the customer, the checkout, the subscriptions, and the data, and pays only the unavoidable bank fee instead of Stripe's full price.

That's learning to do what Stripe does, minus the part nobody gets for free.

## What still costs money

On standard Stripe pricing the card fee (about 2.9% + 30c in the US) remains. Savings come from not using Stripe Billing, Invoicing, Radar and other add-ons. True interchange-only cost needs interchange-plus pricing (volume) or cheaper rails like ACH.

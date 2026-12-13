# Becoming a way to pay

Verse can own the checkout, the customer, and the ledger. Holding other people's money is a different job. The stages below are the honest path. Costs are rough public ranges, not a quote and not legal advice.

## Stage A. Closed-loop credits (this stack)

Verse Credits are a balance that can be bought through a licensed rail and spent only on Verse. They do not cash out, do not move between people, and pay no interest. That is bookkeeping plus a flag that is off. The cost is the engineering. No money-transmitter licence is being claimed, because the balance cannot become cash. Trigger for Stage B: a second site wants a Pay with Verse button, and the owner accepts the duties of a platform.

## Stage B. A hosted button. Not built.

Another site would show Pay with Verse. The card payment would still settle at a licensed rail, such as Stripe Connect or the PayPal platform. Verse would store the order and the button. Verse would not hold the card money. The cost is that rail's card fee (about 2.9% + 30c in the US on standard card pricing) plus whatever platform fee the rail charges. The wait is the rail's review of a platform account, often several weeks, not a new licence. `hostedButton()` returns not enabled. Trigger for Stage C: merchants need Verse itself to be the merchant of record, or the owner chooses to carry the licence. Do not start Stage C because the button works.

## Stage C. A licensed processor. Not built.

This is the part that is licences and liability: money-transmitter or payments licensing, PCI DSS Level 1, a sponsor bank, chargeback liability, and KYC/AML staff. Public ranges, not a quote: US state licensing is commonly discussed as a six-figure legal and bond effort, with bonds often on the order of $100,000 where a state requires one. A Level 1 assessment is commonly discussed as tens of thousands of dollars a year and up. A sponsor bank and compliance staff are ongoing. The calendar is often one to three years, and some places say no. `facilitator()` returns not enabled. This repository does not start that work.

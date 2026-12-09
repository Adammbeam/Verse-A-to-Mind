# Earning Verse Credits

Credits from ads, play, referrals, surveys, or contributions are promo. They are tagged promo in the ledger. They cannot be refunded to cash, transferred, or cashed out. The grant flag `COMMERCE_EARN` is off. No ad account is opened by this code.

## Rewarded ads

An ad network is a stub until Verse has an account there: Google Ad Manager rewarded web ads, AdSense, AppLixir, Venatus, Playwire, and CPMStar. A grant happens only after a server-side reward callback that the network verifies. A browser saying the ad was watched grants nothing. Each account is capped at $5 of promo a day.

## Arcade

Play-to-earn here is a skill challenge with no paid entry and no cash prize. A score above the server's maximum is rejected. The same account and day are granted once. The call site is the arcade daily challenge. That branch is not in this base, so the hook is `arcadeGrant` and it must be called only after the server has accepted the placement, not from the browser. This is a product rule so the challenge is not a paid stake and not a cash sweepstakes. It is not a legal opinion.

## Other earn paths

Referrals, offer walls, surveys, and contributing to Verse (a bug report or a piece of content) are stubs. They return not enabled.

## Fraud signals

A shared IP hash across many accounts raises a risk score on the grant. The score is shown on the owner report. It does not block the grant. The daily cap is the limit that does stop a grant.

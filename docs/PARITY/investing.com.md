# investing.com: feature parity

Written by `node tools/parity.mjs --write` from the feature rows in `tools/parity-catalog.mjs` and the live scan in `docs/PARITY/live.json`. Fix a wrong row in the catalogue, not here. Its obituary may say "beaten" only when this page has no missing, partial or unreviewed rows and the tower gate has 9 of 9 with evidence.

- Original: investing.com (https://www.investing.com/)
- Verse: /markets/ (finance: investing.com, tower gate 13 of 15)
- Live scan: 2026-10-28, HTTP 403
- History: [docs/HISTORY/investing.com.md](../HISTORY/investing.com.md)

**Match: 67%**: 10 have, 0 partial, 3 missing, 2 unreviewed, of 15 features.

| Feature | Area | Verse | Evidence on the original | Evidence in Verse |
| --- | --- | --- | --- | --- |
| As much content as the original (the counts are not compared yet) | Content | unreviewed | every site of this kind offers it | not studied yet |
| A quote page for any stock | Quotes | have | every site of this kind offers it | void-live-deploy/markets/index.html:95 `e="submit" class="go" id="go">Get quote</button><span class="note" id="fnote" role="status` |
| Price charts with ranges | Charts | have | every site of this kind offers it | void-live-deploy/markets/index.html:117 `ta-r="5y" aria-pressed="false">5Y</button><button type="button" data-r="max" aria-pressed=` |
| Indices, currencies and crypto | Markets | have | every site of this kind offers it | void-live-deploy/markets/index.html:99 `<div id="strip" aria-label="Indices, crypto and currencies">` |
| Top gainers and losers | Markets | have | every site of this kind offers it | void-live-deploy/markets/index.html:163 `<h2 id="mvH">Top movers</h2>` |
| A watchlist | Personal | have | every site of this kind offers it | void-live-deploy/markets/index.html:133 `="watch" aria-pressed="false">Add to watchlist</button>` |
| A portfolio with gains and losses | Personal | have | studied by hand: investing.com offers this (https://www.investing.com/) | void-live-deploy/markets/index.html:161 `aria-label="Price alerts and portfolio"></section>` |
| Market news | News | have | every site of this kind offers it | void-live-deploy/markets/index.html:151 `"repWrap" aria-pressed="true">Market wrap</button><button type="button" id="repWhy" aria-p` |
| Financial statements | Data | have | studied by hand: investing.com offers this (https://www.investing.com/) | void-live-deploy/markets/index.html:172 `is down. There are no company financials, news, options or portfolios here, and nothing he` |
| A stock screener | Data | have | studied by hand: investing.com offers this (https://www.investing.com/) | void-live-deploy/markets/index.html:108 `ps</a><a href="/markets/?mode=screener">Screener</a></nav>` |
| Technical indicators and drawing | Charts | missing | studied by hand: investing.com offers this (https://www.investing.com/) | no sign of it in the source of /markets/ |
| Earnings and economic calendars | Data | missing | studied by hand: investing.com offers this (https://www.investing.com/) | no sign of it in the source of /markets/ |
| Price alerts | Personal | have | studied by hand: investing.com offers this (https://www.investing.com/) | void-live-deploy/markets/index.html:161 `n id="book" aria-label="Price alerts and portfolio"></section>` |
| Discussion and ideas from other investors | Community | missing | studied by hand: investing.com offers this (https://www.investing.com/) | no sign of it in the source of /markets/ |
| Its live pages could not be read (HTTP 403), so its own menus and settings are not studied yet | Unreviewed | unreviewed | the live scan of https://www.investing.com/ | not compared yet |

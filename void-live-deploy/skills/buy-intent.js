/**
 * buy-intent skill - made with tools/new-skill.mjs (docs/UPGRADING.md).
 * A buyer's ask (buy, sell me, cheapest, price, join, member, subscribe, tip, hire, agent) is answered from Verse's own
 * catalog (lib/store.js): the real product, its price, a link to it and a link to checkout. It is first in the routing order
 * so nothing (Wikipedia, rides, a model) answers "I do not sell anything" to someone trying to pay. The match is closed
 * (lib/buy-intent.js): a word outside the buyer words and the product names (groceries, Japan, avengers) leaves the ask alone.
 * Contract: { name, examples, nearMisses, match(lower, text), run(text, api) }
 */
import { buyIntentOf } from '../lib/buy-intent.js';

function run(text, api) {
  const { showPage, esc } = api, it = buyIntentOf(text);
  showPage((el) => {
    el.dataset.noForge = '1'; el.dataset.cardCompact = '1';
    el.innerHTML = '<h2>' + esc(it.title) + '</h2><ul style="padding-left:18px">' // void-review: ok (every value is esc()'d)
      + it.rows.map((r) => '<li style="margin:6px 0"><a href="' + esc(r.url) + '"><b>' + esc(r.name) + '</b></a> · ' + esc(r.price)
        + (r.buy ? ' · <a href="' + esc(r.buy) + '" target="_blank" rel="noopener">Buy</a>' : '') + '</li>').join('')
      + '</ul>' + (it.links.length ? '<p class="sub">' + it.links.map((l) => '<a href="' + esc(l.href) + '">' + esc(l.label) + '</a>').join(' · ') + '</p>' : '');
  });
  return 'buy-intent';
}

export const builtWith = ["animal-hospital"];
export default {
  name: 'buy-intent',
  examples: ['buy the cheapest thing', 'sell me something', 'become a member', 'subscribe to multiverse', 'how do i pay you', 'what does it cost', 'tip verse', 'hire an agent', 'join the team'],
  nearMisses: ['buy groceries list', 'what is a membership card in Japan', 'buy milk', 'join the avengers', 'subscribe to pewdiepie', '20% tip on 45', 'what can i buy with bitcoin'],
  match(lower, text) { return !!buyIntentOf(text || lower); },
  run
};

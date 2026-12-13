// Everyday errands: "buy milk", "buy groceries list", "pick up eggs and bread", "i need to get dog food".
// These are asks to get something from a shop, not asks to buy from Verse (lib/buy-intent.js takes those) and not questions.
// The answer engine used to hand them to a model that read them as a request for Verse to do the buying, and answered
// "I cannot buy milk for you" (owner QA, 2026-12-13). An errand now opens Verse's own list card as a shopping list with the
// item already on it (skills/list.js), and the answer API says the same in words instead of refusing.
// Pure: text in, { title, items } out, or null.
import { buyIntentOf } from './buy-intent.js';

const LEAD = /^(?:please\s+)?(?:(?:i|we)\s+(?:need|want|have|got)\s+to\s+|(?:can|could|would|will)\s+you\s+(?:please\s+)?|let'?s\s+)?(?:go\s+)?(buy|purchase|grab|pick\s+up|get|shop\s+for)\s+(?:me\s+|us\s+)?/i;
const QUESTION = /^(?:how|what|what's|whats|why|where|when|who|which|is|are|do|does|did|should|can\s+i|could\s+i)\b/i;
// words that make the object something other than a thing from a shop
const NOT_GOODS = /\b(?:verse|void|v01d|bitcoin|btc|eth|crypto|stock|stocks|shares?|domain|domains|house|home|car|insurance|flight|flights|ticket|tickets|membership|subscription|plan|account|time|weather|help|started|going|ready|directions?|info|information|answer|idea|ideas|list of|recipe|recipes|news|price|prices|job|jobs|loan|mortgage|gift card|game|app|software|license|course|book online)\b/i;
const LISTY = /^(?:(?:a|the|my)\s+)?(?:(grocery|groceries|shopping)\s+list|groceries|shopping)$/i;

const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim().replace(/^(?:a|an|some|the)\s+/i, '').replace(/[.!?,;:]+$/, '').trim();
const splitItems = (s) => String(s || '').split(/\s*(?:,|\band\b|&|\+)\s*/i).map(clean).filter(Boolean);

/** { title, items } for an everyday errand, else null. */
export function errandOf(text) {
  const raw = String(text || '').replace(/[\u2019\u2018]/g, "'").trim().replace(/[.!?]+$/, '');
  if (!raw || raw.length > 90 || raw.includes('\n')) return null;
  if (QUESTION.test(raw)) return null;
  if (buyIntentOf(raw)) return null;
  const m = raw.match(LEAD);
  if (!m) return null;
  const rest = raw.slice(m[0].length).trim();
  if (!rest || NOT_GOODS.test(rest)) return null;
  if (LISTY.test(rest)) return { title: /shop/i.test(rest) ? 'Shopping list' : 'Grocery list', items: [] };
  if (/\b(?:list|note|sticky|timer|clock|reminder)\b/i.test(rest)) return null;
  if (/[$€£]/.test(rest) || /\bfor\s+\d/i.test(rest)) return null;
  // "get" is wide ("get a job", "get fit"): take it only for a plain thing, not a verb phrase or a question word
  const items = splitItems(rest);
  if (!items.length || items.length > 8) return null;
  if (items.some((i) => i.split(' ').length > 4 || !/^[\p{L}][\p{L}' -]*$/u.test(i))) return null;
  if (/^get$/i.test(m[1]) && items.some((i) => /^(?:to|rid|up|in|on|out|off|back|started|ready|fit|well|better|over)\b/i.test(i))) return null;
  return { title: 'Shopping list', items };
}

/** the errand in words, for the answer API: the items, and where to look for them. */
export function errandText(e) {
  if (!e) return '';
  const q = e.items.length ? e.items.join(', ') : e.title.toLowerCase();
  const lines = e.items.map((i) => '- ' + i + ' · [Walmart](https://www.walmart.com/search?q=' + encodeURIComponent(i) + ") · [Sam's Club](https://www.samsclub.com/s/" + encodeURIComponent(i) + ') · [Nearby](https://www.google.com/maps/search/' + encodeURIComponent(i + ' near me') + ')');
  if (!e.items.length) lines.push('- [Walmart](https://www.walmart.com/search?q=groceries) · [Nearby grocery stores](https://www.google.com/maps/search/grocery+store+near+me)');
  return '**' + e.title + '**\n' + lines.join('\n');
}

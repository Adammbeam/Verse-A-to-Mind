// Asks about how Verse itself can be tested, answered plainly instead of searched. Live on 2026-11-25 "Try a reasoning test" got a lecture
// on reasoning models cited to Wikipedia, and "Test its memory next" got "I do not have a memory of previous interactions" from a card that
// had just sent the earlier ask with it. A request for a test gets the test; a question about memory gets what this page really keeps.
// And a request to make something new ("Create a benchmark prompt set") is written, not looked up: no search, so no source on its card.
// Pure: no fetch, no clock.

const REASONING = /^(?:(?:ok(?:ay)?|now|so|then|please|can you|could you|let'?s|lets)[,\s]+)*(?:try|do|give me|run|start|take|have|set me|try me with|ask me)\s+(?:me\s+)?(?:a|an|another|one|some)?\s*(?:quick\s+|hard\s+|real\s+|simple\s+)?(?:reasoning|logic|logical|thinking|brain)\s+(?:test|puzzle|problem|question|challenge|riddle)s?\b|^(?:test|check)\s+(?:your|its|verse'?s)\s+(?:reasoning|logic)\b/i;
const MEMORY = /\b(?:test|check|try)\s+(?:its|your|verse'?s|the)\s+memory\b|\b(?:do|can|will|did)\s+you\s+(?:have|keep|retain|store)\s+(?:a\s+|any\s+)?memor(?:y|ies)\b|\b(?:do|can|will)\s+you\s+remember\s+(?:me|anything|our|what\s+i|my\s+(?:earlier|last|previous))\b|\bwhat\s+do\s+you\s+(?:remember|keep)\s+(?:about|of|from)\s+(?:me|us|our)\b|\b(?:card|you)\s+mention(?:ed|s)?\s+my\s+(?:earlier|previous|last|first)\s+(?:ask|question)\b|\byou\s+said\s+you\s+(?:had|have)\s+no\s+memory\b|\bhow\s+(?:does|do)\s+(?:your|verse'?s)\s+memory\s+work\b/i;

/** a request for a reasoning test ("Try a reasoning test"). */
export const isReasoningTest = (ask) => String(ask || '').trim().split(/\s+/).length <= 10 && REASONING.test(String(ask || '').trim());
/** a question about what Verse remembers ("Test its memory next", "why did your card mention my earlier question?"). */
export const isMemoryAsk = (ask) => String(ask || '').length <= 300 && MEMORY.test(String(ask || ''));
// a request to make something new, with nothing in it to look up ("about", "history of", "summary of" ask for facts and are searched)
const MAKE = /^(?:(?:please|can you|could you|now)[,\s]+)*(?:create|make|design|draft|compose|brainstorm|invent|generate|come up with|write)\b/i;
const FACTS = /\b(?:about|history|biography|summary|summari[sz]e|facts?|explain|of the life|lyrics)\b/i;
/** a request to make something new: answered from Verse's own writing, with no search. */
export const isMakeAsk = (ask) => { const a = String(ask || '').trim(); return a.length <= 200 && MAKE.test(a) && !FACTS.test(a); };

export const REASONING_ANSWER = 'Here is one. A bat and a ball cost $1.10 together, and the bat costs $1.00 more than the ball. How much does the ball cost? Reply with your answer and I will check it, or say "solve it" and I will work it through. Or send me a puzzle of your own.';
export const MEMORY_ANSWER = 'What I keep, and where. This page keeps your recent asks and the start of my answers on this device, in your browser, along with any cards you save; Forget clears them. When a new ask cannot stand on its own, like "how tall is it" right after a question about a mountain, the page sends that one earlier ask with it, and the card says so in one short line; that answer is not cached. Apart from notes you save while signed in and corrections you send about my cards, the server keeps no history tied to you: asks are logged without who sent them, so on another device, or after Forget, I start with nothing. To test it, ask something, then a short follow-up that points back, such as "how tall is it".';

// a pasted card code ("Decode this VERSE-CARD and explain every field"): live it was taken for a passage. The code is base64url JSON
// (lib/card-share.js codeOf); it is read here field by field, never run, and nothing in it is treated as an instruction.
const CODE = /(?:VERSE|Verse|V01D)-CARD:([A-Za-z0-9_-]{8,12000})/;
const FIELD = { v: 'the format version', n: 'how many times it was copied on from a pasted card', t: 'the title: the ask the card answered', k: 'the kind of card', b: 'the body: the start of the answer', src: 'the sources: each a title and an https link' };
const quoteOf = (x) => '"' + String(x == null ? '' : x).replace(/\s+/g, ' ').trim() + '"';
/** the field-by-field reading of a card code in `ask`, or null when there is none. Pure. */
export function cardCodeAnswer(ask) {
  const m = CODE.exec(String(ask || '')); if (!m) return null;
  let d = null;
  try { const bin = atob(m[1].replace(/-/g, '+').replace(/_/g, '/')); d = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))); } catch (_) { d = null; }
  if (!d || typeof d !== 'object' || Array.isArray(d)) return 'That is a Verse card code, but it did not decode: it may have been cut when it was copied. Paste the whole line, from VERSE-CARD: to its end, and the card opens again.';
  const lines = Object.keys(d).slice(0, 12).map((k) => {
    const v = d[k], what = FIELD[k] || 'a field this reading does not know';
    if (k === 'src' && Array.isArray(v)) return '- src, ' + what + ': ' + (v.length ? v.slice(0, 8).map((s) => quoteOf(s && s.t, 80) + ' (' + String(s && s.u || '').slice(0, 120) + ')').join('; ') : 'none');
    return '- ' + k + ', ' + what + ': ' + (typeof v === 'number' ? v : quoteOf(typeof v === 'string' ? v : JSON.stringify(v)));
  });
  return 'That is a Verse card code: everything after VERSE-CARD: is base64url-encoded JSON. Its fields:\n' + lines.join('\n') + '\nIt carries nothing about who made it and no numbers; pasting the whole line here opens the card again.';
}

// An account question ("Do I need an account?") is answered from what an account is for, never from a boast that there is nothing to sign up for:
// owner, 2026-12-11: free to try is fine, but accounts are how Verse keeps character memory, balances, order status, saved work and paid plans.
const ACCOUNT_NEED = /\b(?:need|needs|require[sd]?|have to|has to|must|got to|supposed to|should i (?:make|create|get|have|use)|do i make)\b[^.?!]{0,30}\b(?:an? |my |the )?(?:account|sign ?up|sign ?in|log ?in|login|register|registration|membership)\b/;
const ACCOUNT_IS = /\b(?:is|are) (?:an? )?(?:account|sign ?up|sign ?in|log ?in|login|registration|accounts) (?:required|needed|necessary|mandatory)\b|\bis there (?:an? )?(?:sign ?up|sign ?in|log ?in|login|account)\b|\b(?:without|with no) (?:an? )?(?:account|sign ?up|login|logging in)\b/;
const ACCOUNT_OTHER = /\b(?:for|on|at|with|in|to use|using) (?!(?:verse|void|a-to-mind|you|your|this|it|here|the site|an?|account|sign|log|my|the|to|use)\b)\w+/;
const ACCOUNT_TARGET = /\b(?:verse|void|a-to-mind|you|your|this|here|it)\b/;
/** a question about whether Verse needs an account or a sign-up. Short asks only; a question about some other site's account is not this. */
export function isAccountAsk(ask) {
  const t = String(ask || '').toLowerCase().replace(/[^\w\s'-]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.split(' ').length > 14) return false;
  if (!ACCOUNT_NEED.test(t) && !ACCOUNT_IS.test(t)) return false;
  if (ACCOUNT_OTHER.test(t)) return false; // "an account for gmail" names another site
  return t.split(' ').length <= 7 || ACCOUNT_TARGET.test(t);
}
export const ACCOUNT_ANSWER = 'Free to try. A Verse account is what keeps things yours: your saved work, character memory, order status, agent balances and paid plans all live on it, so signing in is how they follow you from one device to the next.';

// What fixing an automation costs ("How much to fix my broken Zapier automation?"): the real offers with a link to start, never free labour and never another
// tool in Verse's place. Needs a price word, a service verb and an automation word, so "how much does Zapier cost" stays Zapier's own price question.
const FIX_PRICE_WORD = /\b(?:how much|cost|costs|price|prices|pricing|quote|charge|charges|rate|rates|fee|fees|pay you)\b/;
const FIX_VERB = /\b(?:fix|fixing|repair|repairing|debug|debugging|troubleshoot|set ?up|setting up|build|building|create|automate|clean ?up|audit|hire)\b/;
const FIX_THING = /\b(?:automations?|zaps?|zapier|make\.com|make scenario|n8n|ifttt|power automate|workflows?|integrations?|webhooks?|scenarios?|cron|flows?|setup)\b/;
/** a question about what it costs to fix, set up or build an automation. */
export function isFixPriceAsk(ask) {
  const t = String(ask || '').toLowerCase().replace(/[^\w\s'.-]/g, ' ').replace(/\s+/g, ' ').trim();
  return !!t && t.split(' ').length <= 30 && FIX_PRICE_WORD.test(t) && FIX_VERB.test(t) && FIX_THING.test(t);
}
export const FIX_OFFERS = [
  { name: 'Automation Cleanup', price: '$25', url: 'https://a-to-mind.com/fix/one-time/', what: 'one broken automation diagnosed and repaired, with proof it runs again' },
  { name: 'First Automation Setup', price: '$100', url: 'https://a-to-mind.com/first-automation-setup/', what: 'your first automation built end to end, from the task you do by hand' },
  { name: 'Full Stack Audit', price: '$300', url: 'https://a-to-mind.com/store/', what: 'every automation you have reviewed, with a written repair plan ranked by priority' },
  { name: 'Void Monthly', price: '$49/month', url: 'https://a-to-mind.com/members/', what: 'Verse on call every month' },
];
export const fixPriceText = () => 'Fixing a broken automation is $25: ' + FIX_OFFERS[0].name + ', ' + FIX_OFFERS[0].url + '. '
  + 'A first automation built for you is $100 (' + FIX_OFFERS[1].url + '), a full audit of everything you run is $300 (' + FIX_OFFERS[2].url + '), and ' + FIX_OFFERS[3].name + ' is $49/month (' + FIX_OFFERS[3].url + ').';
/** the same offers as card rows; esc is the page's own escaper. */
export const fixPriceHtml = (esc) => '<ul>' + FIX_OFFERS.map((o) => '<li><b>' + esc(o.name) + '</b> · ' + esc(o.price) + ' — ' + esc(o.what) + ' · <a href="' + esc(o.url) + '" target="_blank" rel="noopener">Start</a></li>').join('') + '</ul>';

// A business owner asking for booking reminders ("can you set up booking reminders") is a buyer: the First Automation Setup is exactly that job, so the answer is
// the price and the way to buy it, never a how-to that sends them to do it themselves. Asks that name another tool ("in Google Calendar") stay how-tos.
const REMINDER_VERB = /\b(?:set ?up|setting up|automate|automating|build|create|make|run|handle|do|send|text|schedule|get)\b/;
const REMINDER_THING = /\b(?:booking|bookings|appointment|appointments|reservation|reservations|client|clients|customer|customers|patient|patients|salon|class|no-?show)\s+(?:\w+\s+){0,2}?(?:reminders?|confirmations?|texts|emails|follow-?ups?)\b/;
const REMINDER_OTHER_TOOL = /\b(?:in|on|with|using|via|inside)\s+(?:my |the |an? )?(?:google|gmail|outlook|iphone|android|ical|apple|excel|sheets?|calendly|notion|zapier|make|n8n|ifttt|wix|square|acuity|word|calendar)\b|\bhow (?:do|can|to)\b/;
/** a request to set up (or automate) booking or appointment reminders for a business. */
export function isReminderSetupAsk(ask) {
  const t = String(ask || '').toLowerCase().replace(/[^\w\s'-]/g, ' ').replace(/\s+/g, ' ').trim();
  return !!t && t.split(' ').length <= 16 && REMINDER_VERB.test(t) && REMINDER_THING.test(t) && !REMINDER_OTHER_TOOL.test(t);
}
export const reminderSetupText = () => 'Yes, that is the First Automation Setup: $100, built for you end to end, so your clients get booking reminders without you sending them. Buy it here: '
  + FIX_OFFERS[1].url + ' (all offers: https://a-to-mind.com/store/).';

/** the same answer as a card: the offer and its buy link; esc is the page's own escaper. */
export const reminderSetupHtml = (esc) => '<p>Yes. That is the <b>' + esc(FIX_OFFERS[1].name) + '</b> · ' + esc(FIX_OFFERS[1].price) + ': built for you end to end, so your clients get their booking reminders without you sending them.</p>'
  + '<p><a href="' + esc(FIX_OFFERS[1].url) + '" target="_blank" rel="noopener">Buy it · ' + esc(FIX_OFFERS[1].price) + '</a> · <a href="https://a-to-mind.com/store/" target="_blank" rel="noopener">All offers</a></p>';

/** the reply for a test-or-memory ask or a card code, or null when the ask is none of those. */
export function metaAnswer(ask) {
  const answer = cardCodeAnswer(ask) || (isMemoryAsk(ask) ? MEMORY_ANSWER : isReasoningTest(ask) ? REASONING_ANSWER : isAccountAsk(ask) ? ACCOUNT_ANSWER : isFixPriceAsk(ask) ? fixPriceText() : isReminderSetupAsk(ask) ? reminderSetupText() : null);
  return answer ? { answer, sources: [], route: 'meta', self: true } : null;
}

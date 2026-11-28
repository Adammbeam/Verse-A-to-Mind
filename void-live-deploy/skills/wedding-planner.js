/**
 * wedding-planner skill: a life-topic planner card for a wedding with a deadline.
 * "I need to plan a wedding in six weeks and I feel overwhelmed" was an apology-led paragraph and no card.
 * Feelings don't suppress structure: at most one acknowledgement line, never an apology opener, then the system.
 * Dates count back from the stated deadline (skills/intent.js deadlineOf). One card, nothing is sent.
 * Contract: { name, examples, nearMisses, match(lower, text), run(text, api) }
 */
import { deadlineOf } from './intent.js';

const NUM = 'a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fourteen|\\d{1,2}';
const SPAN = new RegExp('\\b(?:in|within|have|with|after)?\\s*(' + NUM + ')\\s+(days?|weeks?)\\b', 'i');
const DAY = '(?:next\\s+|this\\s+)?(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)(?:day)?';
const MON = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const FEEL = /\b(?:overwhelmed|overwhelm|stressed|anxious|anxiety|scared|panick|lost|too much|don't know|do not know|can't cope|cant cope)\b/;
const PLAN = /\b(?:plan|planning|planner|organi[sz]e|overwhelmed|stressed|anxious|help)\b/;

const PARTS = [
  { id: 'guests', name: 'Guest count and budget', back: 35 },
  { id: 'venue', name: 'Book the place and the officiant', back: 28 },
  { id: 'invites', name: 'Send the invitations', back: 14 },
  { id: 'confirm', name: 'Confirm vendors and attire', back: 7 },
  { id: 'day', name: 'Wedding day', back: 0 },
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const day0 = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const labelOf = (d) => WEEKDAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()];

function norm(text) {
  return String(text || '').trim().toLowerCase().replace(/[’]/g, "'").replace(/[?!.]+/g, '').replace(/,/g, '').replace(/\s+/g, ' ').trim();
}

/** the deadline phrase deadlineOf can read, or ''. Pure. */
export function whenOf(text) {
  const t = norm(text);
  let m = SPAN.exec(t);
  if (m) return 'in ' + m[1] + ' ' + (m[2].startsWith('week') ? 'weeks' : 'days');
  m = new RegExp('\\b(?:by|before|on|until|till)\\s+(' + DAY + ')\\b').exec(t);
  if (m) return m[1];
  m = new RegExp('\\b((' + MON + ')\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?)\\b').exec(t);
  if (m) return m[1].replace(/\./g, '');
  m = new RegExp('\\b(\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?(?:' + MON + '))\\b').exec(t);
  return m ? m[1] : '';
}

/** { when, deadline, feeling } or null. A wedding plan with a date. Pure. */
export function weddingAsk(text, now = new Date()) {
  const t = norm(text);
  if (!t || t.length > 180 || !/\bwedding\b/.test(t)) return null;
  if (/\bcountdown\b/.test(t)) return null;
  if (/\b(?:song|lyrics|dress|wear|invite|vows?|registry|gift)\b/.test(t) && !/\bplan/.test(t)) return null;
  if (!PLAN.test(t)) return null;
  const when = whenOf(t);
  if (!when) return null;
  const deadline = deadlineOf(when, now);
  if (!deadline) return null;
  return { when, deadline: day0(deadline), feeling: FEEL.test(t) };
}

/** dated parts counted back from the deadline, never before today, last part on the day. Pure. */
export function partsFor(deadline, now = new Date()) {
  const today = day0(now), end = day0(deadline);
  const dated = PARTS.map((p) => ({ ...p, date: addDays(end, -p.back) < today ? today : addDays(end, -p.back) }));
  for (let i = 1; i < dated.length - 1; i++) if (dated[i].date < dated[i - 1].date) dated[i].date = dated[i - 1].date;
  dated[dated.length - 1].date = end;
  return dated.map((p) => ({ id: p.id, name: p.name, back: p.back, date: p.date, iso: iso(p.date), label: labelOf(p.date) }));
}

export function daysUntil(deadline, now = new Date()) {
  return Math.max(0, Math.round((day0(deadline) - day0(now)) / 86400000));
}

/** the Wedding Planner card. Every interpolated value goes through esc. Pure. */
export function renderWedding(plan, esc) {
  const e = typeof esc === 'function' ? esc : (s) => String(s == null ? '' : s);
  const parts = plan.parts;
  const lis = (xs) => xs.map((x) => '<li>' + e(x) + '</li>').join('');
  const steps = parts.map((p) => '<li><time datetime="' + e(p.iso) + '">' + e(p.label) + '</time> ' + e(p.name) + '</li>').join('');
  const checks = parts.map((p) => '<li><label><input type="checkbox" data-live="check" data-step="' + e(p.id) + '"> <time datetime="' + e(p.iso) + '">' + e(p.label) + '</time> ' + e(p.name) + '</label></li>').join('');
  const links = parts.slice(0, -1).map((p, i) => '<a data-system="wedding" data-from="' + e(p.id) + '" data-to="' + e(parts[i + 1].id) + '">' + e(p.label + ' ' + p.name) + ' → ' + e(parts[i + 1].label + ' ' + parts[i + 1].name) + '</a>').join(' ');
  const risk = '<a data-system="wedding" data-from="' + e(parts[parts.length - 1].id) + '" data-to="deadline-risk">' + e(parts[parts.length - 1].name) + ' → Deadline Risk Monitor</a>';
  const ack = plan.feeling ? '<p data-ack="1">This can feel like a lot. The plan below is the work.</p>' : '';
  const days = plan.days;
  const sec = (key, label, body) => '<h3 data-system="wedding" data-artifact="' + key + '">' + e(label) + '</h3>' + body;
  return '<article data-system="wedding"><h2>Wedding Planner</h2>'
    + ack
    + '<p data-live="countdown" data-deadline="' + e(parts[parts.length - 1].iso) + '" aria-live="polite">' + e(String(days)) + (days === 1 ? ' day until the wedding' : ' days until the wedding') + '</p>'
    + sec('process', 'Process', '<ol>' + steps + '</ol>')
    + sec('checklist', 'Checklist', '<ul data-live="checklist">' + checks + '</ul>')
    + sec('automations', 'Automations Verse owns', '<ul>' + lis(['Guest-count reminder on ' + parts[0].label, 'Venue hold check on ' + parts[1].label, 'Invitation send on ' + parts[2].label]) + '</ul>')
    + sec('monitoring', 'Monitoring', '<ul>' + lis(['Open parts inside two weeks of the wedding', 'A part whose date has passed and is still unchecked']) + '</ul>')
    + sec('time-saved', 'Time saved (estimate)', '<p>Estimate: about 6 hours this week. Chasing dates, vendors and the guest count, now on this plan.</p><p class="sub">Estimate only, not a measurement.</p>')
    + sec('next', 'Next', '<p data-next="1">Today: ' + e(parts[0].name) + '</p>')
    + sec('deadline-risk', 'Deadline Risk Monitor', '<p>One watch: any part dated inside the last week that is still unchecked.</p>')
    + '<nav data-system="wedding">' + links + ' ' + risk + '</nav>'
    + '<div class="src">Source: Verse wedding planner. Dates count back from the deadline. Nothing is sent.</div></article>';
}

function arm(el, plan) {
  if (typeof window === 'undefined' || !el || typeof el.querySelector !== 'function') return;
  const node = el.querySelector('[data-live="countdown"]');
  if (!node) return;
  if (el._weddingTick) clearInterval(el._weddingTick);
  const end = plan.parts[plan.parts.length - 1].date.getTime() + 86400000;
  const two = (n) => String(n).padStart(2, '0');
  const tick = () => {
    if (el.isConnected === false) { clearInterval(el._weddingTick); el._weddingTick = 0; return; }
    const s = Math.floor(Math.max(0, end - Date.now()) / 1000);
    const days = Math.floor(s / 86400);
    node.textContent = days + (days === 1 ? ' day, ' : ' days, ') + two(Math.floor(s / 3600) % 24) + ':' + two(Math.floor(s / 60) % 60) + ':' + two(s % 60) + ' until the wedding';
  };
  tick();
  el._weddingTick = setInterval(tick, 1000);
}

function run(text, api) {
  const hit = weddingAsk(text);
  if (!hit) return 'none';
  const { showPage, esc } = api;
  const plan = { ...hit, parts: partsFor(hit.deadline), days: daysUntil(hit.deadline) };
  showPage((el) => {
    el.innerHTML = renderWedding(plan, esc); // void-review: ok (renderWedding escapes every interpolated field)
    arm(el, plan);
  });
  return 'wedding-planner';
}

const ASK = 'I need to plan a wedding in six weeks and I feel overwhelmed';

export default {
  name: 'wedding-planner',
  examples: [
    ASK,
    'Our wedding is in six weeks and I feel overwhelmed',
    'We have six weeks to plan a wedding and I don\'t know where to start',
    'I feel stressed and need to plan a wedding in 6 weeks',
  ],
  nearMisses: [
    'wedding countdown',
    'what to wear to a wedding',
    'who should I invite to my wedding',
    'make a budget',
    'I need to ship the product page by Friday',
    'play sorry',
  ],
  weddingAsk,
  partsFor,
  renderWedding,
  match(lower, text) { return !!weddingAsk(text || lower); },
  run,
};

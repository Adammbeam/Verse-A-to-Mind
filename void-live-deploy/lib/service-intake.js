// A services intake: the four hands-on services, their questions, and what to do after checkout.
// Names and cents match the store catalog (the test checks). This file never builds a payment link.
export const SERVICE_IDS = ['first-automation-setup', 'full-stack-audit', 'keep-it-running', 'one-time-fix'];
const LIST = [
  { id: 'first-automation-setup', name: 'First Automation Setup', cents: 10000, blurb: 'Your first automation built for you, end to end.' },
  { id: 'full-stack-audit', name: 'Full Stack Audit', cents: 30000, blurb: 'Every automation reviewed, with a ranked repair plan.' },
  { id: 'keep-it-running', name: 'Keep-It-Running Plan', cents: 4900, blurb: 'Automations watched around the clock, fixed when they break.' },
  { id: 'one-time-fix', name: 'Automation Cleanup (One-Time Fix)', cents: 2500, blurb: 'One broken Zap, Make or n8n flow fixed, with proof.' },
];
const EXTRA = {
  'first-automation-setup': 'What task do you still do by hand?',
  'full-stack-audit': 'About how many automations should the audit cover?',
  'keep-it-running': 'Which automations should be watched?',
  'one-time-fix': 'What stopped working?',
};
const URGENCY = ['This week', 'This month', 'Whenever'];
const clip = (v, n) => String(v == null ? '' : v).replace(/[\r\n\t]+/g, ' ').trim().slice(0, n);

/** the four services as the catalog names them, with cents. No payment link. Pure. */
export function intakeServices(list = LIST) {
  return SERVICE_IDS.map((id) => (list || []).find((p) => p && p.id === id)).filter(Boolean).map((p) => ({
    id: p.id, name: String(p.name), cents: Number(p.cents) || 0, blurb: String(p.blurb || ''), every: p.every || '', extra: EXTRA[p.id] || '',
  }));
}
export const dollars = (cents) => '$' + (Number(cents) % 100 ? (Number(cents) / 100).toFixed(2) : String(Math.round(Number(cents) / 100)));

/** { ok, service, answers, error }. Pure. */
export function cleanIntake(body, list = intakeServices()) {
  const b = body && typeof body === 'object' ? body : {};
  const service = list.find((s) => s.id === b.service);
  if (!service) return { ok: false, error: 'pick a service' };
  const a = b.answers && typeof b.answers === 'object' ? b.answers : {};
  const answers = {
    business: clip(a.business, 80),
    email: clip(a.email, 190).toLowerCase(),
    tools: clip(a.tools, 200),
    want: clip(a.want, 500),
    urgency: URGENCY.includes(a.urgency) ? a.urgency : 'Whenever',
    else: clip(a.else, 500),
    extra: clip(a.extra, 500),
  };
  if (!answers.business) return { ok: false, error: 'add the business name' };
  if (!/^[^@\s]{1,64}@[^@\s]{1,190}\.[a-z]{2,}$/i.test(answers.email)) return { ok: false, error: 'add a contact email' };
  if (!answers.want) return { ok: false, error: 'say what you want automated or fixed' };
  return { ok: true, service, answers };
}

/** where the customer goes after POST /api/store/checkout. A non-Stripe answer is not followed. Pure. */
export function checkoutNext(status, body) {
  const url = body && body.url;
  if (status === 200 && body && body.mode === 'stripe' && /^https:\/\/checkout\.stripe\.com\//.test(String(url || ''))) return { go: url };
  return { down: true, say: 'Payment is temporarily down. Your answers are saved. The owner will follow up.' };
}

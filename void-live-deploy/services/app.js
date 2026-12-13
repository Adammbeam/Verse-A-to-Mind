// The intake form. Checkout is only POST /api/store/checkout. A non-Stripe answer is not opened.
import { checkoutNext } from '/lib/layer/service-intake.js';

const form = document.querySelector('#intake');
const msg = document.querySelector('#msg');
const extra = document.querySelector('#extra');
for (const input of form.querySelectorAll('input[name=service]')) {
  input.addEventListener('change', () => { extra.hidden = false; extra.querySelector('span').textContent = input.dataset.extra || ''; });
}
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  msg.textContent = '';
  const data = new FormData(form);
  const service = String(data.get('service') || '');
  const answers = { business: data.get('business'), email: data.get('email'), tools: data.get('tools'), want: data.get('want'), urgency: data.get('urgency'), else: data.get('else'), extra: data.get('extra') };
  const saved = await fetch('/api/services', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ service, answers }) }).then((r) => r.json().then((j) => ({ ok: r.ok, j }))).catch(() => ({ ok: false, j: {} }));
  if (!saved.ok || !saved.j.saved) { msg.textContent = (saved.j && saved.j.error) || 'Could not save that. Try again in a minute.'; return; }
  const pay = await fetch('/api/store/checkout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ items: [service], email: answers.email }) }).then((r) => r.json().then((j) => ({ status: r.status, j })).catch(() => ({ status: r.status, j: {} }))).catch(() => ({ status: 503, j: {} })); // void-review: ok (a non-OK JSON body is the down path; checkoutNext follows only a Stripe URL)
  const next = checkoutNext(pay.status, pay.j);
  if (next.go) { location.href = next.go; return; }
  msg.textContent = next.say;
});

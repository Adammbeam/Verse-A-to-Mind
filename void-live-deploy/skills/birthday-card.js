/**
 * birthday-card skill — "make a birthday card", "birthday card for Sarah": renders a usable, downloadable
 * birthday card right on the stage with a "Happy Birthday" message, live recipient/note editing, theme toggle,
 * copy-text button, and PNG download. Zero follow-up questions.
 * Contract: { name, examples, nearMisses, match(lower, text), run(text, api) }
 */
const NOT_RE = /^(?:what|when|where|who|why|how)\b|\b(?:countdown|days\s+until|in\s+spanish|translate|party|plan|ideas?|history|meaning|etiquette|template)\b/i;
const ASK_RE = /^(?:please\s+)?(?:(?:can|could|will|would)\s+you\s+)?(?:(?:make|create|design|write|build|generate|draw|give|send)\s+(?:me\s+)?)?(?:a\s+|an\s+|my\s+|some\s+)?(?:happy\s+)?birthday\s+(?:greeting\s+)?card(?:\s+(?:for|to)\s+(.+))?$/i;

/** { to, age, note } if `text` asks for a birthday card, else null. Pure. */
export function birthdayAsk(text) {
  const t = String(text || '').trim().replace(/[?!.]+$/, '').replace(/\s+/g, ' ');
  if (!t || t.length > 180 || NOT_RE.test(t)) return null;
  const m = ASK_RE.exec(t);
  if (!m) return null;
  let rest = String(m[1] || '').trim(), age = '', note = '';
  const sayM = rest.match(/\b(?:that\s+says|saying|with\s+note|with\s+message)\s+(.+)$/i);
  if (sayM) { note = sayM[1].trim(); rest = rest.slice(0, sayM.index).trim(); }
  const ageM = rest.match(/\b(?:turning|who\s+is)\s+(\d{1,3})\b/i);
  if (ageM) { age = ageM[1]; rest = rest.replace(ageM[0], '').trim(); }
  const to = rest.replace(/^(?:my|friend|named)\s+/i, '').trim().slice(0, 48);
  return { to, age, note };
}

/** Always includes "Happy Birthday" so the card is ready to send immediately. Pure. */
export function cardMessage({ to = '', age = '', note = '' } = {}) {
  const who = to ? ', ' + to : '';
  const ord = age ? ' ' + age + 'th' : '';
  const title = 'Happy' + ord + ' Birthday' + who + '!';
  const body = note || 'Wishing you a bright year ahead full of good days and great surprises.';
  return { title, body };
}

const THEMES = {
  starlight: { bg: '#0c0b1d', ring: '#8e6cff', ink: '#f8f6ff', sub: '#c9c2e8' },
  gold: { bg: '#16110a', ring: '#f5b942', ink: '#fffaf0', sub: '#e2cfb0' },
  coral: { bg: '#1a0c18', ring: '#ff5d8f', ink: '#fff5f8', sub: '#eab8ca' },
};

export function drawBirthdayCard(canvas, { title, body, from = '', theme = 'starlight' }) {
  const g = canvas && canvas.getContext ? canvas.getContext('2d') : null;
  if (!g) return false;
  const t = THEMES[theme] || THEMES.starlight, w = canvas.width, h = canvas.height;
  g.fillStyle = t.bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = t.ring; g.lineWidth = 8; g.strokeRect(28, 28, w - 56, h - 56);
  g.fillStyle = t.ring;
  [[96, 110, 7], [940, 120, 6], [140, 590, 5], [910, 575, 8], [525, 92, 5]].forEach(([x, y, r]) => {
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  });
  g.textAlign = 'center'; g.fillStyle = t.ink;
  g.font = '700 58px ui-sans-serif, system-ui, sans-serif';
  g.fillText(title || 'Happy Birthday!', w / 2, 260, w - 140);
  g.fillStyle = t.sub; g.font = '400 28px ui-sans-serif, system-ui, sans-serif';
  g.fillText(String(body || '').slice(0, 78), w / 2, 355, w - 150);
  if (from) { g.fillStyle = t.ring; g.font = '600 26px ui-sans-serif, system-ui, sans-serif'; g.fillText('— ' + from, w / 2, 470, w - 180); }
  return true;
}

function run(text, api) {
  const d = birthdayAsk(text);
  if (!d) return 'none';
  const msg = cardMessage(d);
  let theme = 'starlight';
  const fallback = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const esc = api && typeof api.esc === 'function' ? api.esc : fallback;
  const el = api.showPage((p) => {
    p.dataset.noForge = '1'; p.dataset.cardPlain = '1';
    p.innerHTML = '<h2>Birthday card</h2>'
      + '<canvas class="bc-cv" width="1050" height="660" style="width:100%;max-width:520px;border-radius:12px;display:block;border:1px solid rgba(255,255,255,.18)"></canvas>'
      + '<div style="display:grid;gap:8px;margin-top:10px;max-width:520px">'
      + '<input class="bc-title" value="' + esc(msg.title) + '" aria-label="Greeting" style="padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.05);color:inherit">'
      + '<input class="bc-body" value="' + esc(msg.body) + '" aria-label="Message" style="padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.05);color:inherit">'
      + '<input class="bc-from" placeholder="From (optional)" aria-label="From" style="padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.05);color:inherit">'
      + '<div style="display:flex;flex-wrap:wrap;gap:6px">'
      + '<button type="button" class="bc-theme" data-t="starlight">Starlight</button>'
      + '<button type="button" class="bc-theme" data-t="gold">Gold</button>'
      + '<button type="button" class="bc-theme" data-t="coral">Coral</button>'
      + '<button type="button" class="bc-copy">Copy text</button>'
      + '<button type="button" class="bc-dl">Download PNG</button>'
      + '</div></div>';
  });
  const cv = el && el.querySelector && el.querySelector('.bc-cv');
  if (cv) {
    const tIn = el.querySelector('.bc-title'), bIn = el.querySelector('.bc-body'), fIn = el.querySelector('.bc-from');
    const paint = () => drawBirthdayCard(cv, { title: tIn.value, body: bIn.value, from: fIn.value, theme });
    [tIn, bIn, fIn].forEach((i) => i.addEventListener('input', paint));
    el.querySelectorAll('.bc-theme').forEach((b) => b.addEventListener('click', () => { theme = b.dataset.t; paint(); }));
    el.querySelector('.bc-copy').addEventListener('click', () => { navigator.clipboard && navigator.clipboard.writeText(tIn.value + '\n' + bIn.value + (fIn.value ? '\n— ' + fIn.value : '')).catch(() => {}); });
    el.querySelector('.bc-dl').addEventListener('click', () => { const a = document.createElement('a'); a.download = 'happy-birthday-card.png'; a.href = cv.toDataURL('image/png'); a.click(); });
    paint();
  }
  return 'birthday-card';
}

export default {
  name: 'birthday-card',
  birthdayAsk,
  cardMessage,
  drawBirthdayCard,
  examples: ['make a birthday card', 'make me a birthday card', 'birthday card for Sarah', 'make a happy birthday card for Mom turning 50'],
  nearMisses: ['when is my birthday', 'birthday countdown', 'how do you say happy birthday in spanish', 'plan a birthday party', 'what is a birthday card'],
  match(lower, text) { return !!birthdayAsk(text || lower); },
  run,
};

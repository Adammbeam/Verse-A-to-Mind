import { ownerLink } from '/lib/owner-link.js';

const status = document.getElementById('status');
const feed = document.getElementById('feed');
const button = document.getElementById('on');

function say(text) { status.textContent = text; }

function draw(notices) {
  feed.replaceChildren();
  if (!notices || !notices.length) {
    const li = document.createElement('li');
    li.textContent = 'No build has been noted yet. The next one shows up here.';
    feed.append(li);
    return;
  }
  for (const n of notices) {
    const li = document.createElement('li');
    li.textContent = n.text || '';
    feed.append(li);
  }
}

function bytes(s) {
  const t = String(s || '').replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(t + '==='.slice((t.length + 3) % 4));
  const o = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) o[i] = bin.charCodeAt(i);
  return o;
}

async function turnOn(token, publicKey) {
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    say('This browser cannot show Verse notifications.');
    return;
  }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') { say('Notifications stay off until you allow them in the phone prompt.'); return; }
  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(publicKey) });
  const r = await fetch('/api/build-updates', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token }, body: JSON.stringify({ subscription: sub.toJSON() }) });
  say(r.ok ? 'Notifications are on. A new build shows on this phone, from the Verse app.' : 'Could not save this phone. Tap the button again.');
}

async function load() {
  try {
    const token = await ownerLink();
    const headers = token ? { authorization: 'Bearer ' + token } : {};
    const r = await fetch('/api/build-updates', { headers, cache: 'no-store' });
    if (r.status === 401) { say('Sign in as the owner on this device, then tap Turn on notifications.'); return; }
    if (!r.ok) { say('The updates feed did not answer. Tap the button again in a moment.'); return; }
    const body = await r.json();
    draw(body.notices);
    button.addEventListener('click', () => { turnOn(token, body.publicKey).catch(() => say('Could not turn notifications on. Tap the button again.')); });
  } catch (_) { say('The updates feed did not answer. The button is here when it does.'); }
}

load();

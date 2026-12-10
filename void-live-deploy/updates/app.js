import { ownerLink } from '/lib/owner-link.js';

const OWNER_KEY = 'a2m.void.owner.v1';
const ME_KEY = 'a2m.void.me.v1';
const status = document.getElementById('status');
const feed = document.getElementById('feed');
const button = document.getElementById('on');

function say(text) { status.textContent = text || ''; }
function markOn(on) {
  button.textContent = on ? 'Notifications on' : 'Turn on notifications';
  button.setAttribute('aria-pressed', on ? 'true' : 'false');
}
function storedOwner() { try { return localStorage.getItem(OWNER_KEY) || ''; } catch (_) { return ''; } }
function remember(owner, me) {
  try {
    if (owner) localStorage.setItem(OWNER_KEY, owner);
    if (me && me.token) localStorage.setItem(ME_KEY, JSON.stringify({ token: me.token, userId: me.userId || '' }));
  } catch (_) {}
}
function buf(s) {
  const t = String(s || '').replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(t + '==='.slice((t.length + 3) % 4));
  const o = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) o[i] = bin.charCodeAt(i);
  return o.buffer;
}
function requestOptions(j) {
  if (window.PublicKeyCredential && PublicKeyCredential.parseRequestOptionsFromJSON) return PublicKeyCredential.parseRequestOptionsFromJSON(j);
  return { ...j, challenge: buf(j.challenge), allowCredentials: (j.allowCredentials || []).map((c) => ({ ...c, id: buf(c.id) })) };
}
function sameKey(sub, pub) {
  const raw = sub && sub.options && sub.options.applicationServerKey;
  if (!raw || !pub) return false;
  const a = new Uint8Array(raw), b = new Uint8Array(buf(pub));
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
function noPush() {
  if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) return '';
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ? 'Add Verse to the home screen, then tap again.' : 'This phone cannot show notifications.';
}
function draw(notices) {
  feed.replaceChildren();
  for (const n of notices || []) {
    const li = document.createElement('li');
    li.textContent = n.text || '';
    if (li.textContent) feed.append(li);
  }
}
async function worker() {
  const reg = await navigator.serviceWorker.register('/sw.js');
  const pending = reg.installing || reg.waiting;
  if (pending && pending.state !== 'activated') {
    await new Promise((resolve) => {
      const stop = setTimeout(resolve, 8000);
      pending.addEventListener('statechange', () => { if (pending.state === 'activated' || pending.state === 'redundant') { clearTimeout(stop); resolve(); } });
    });
  }
  if (reg.active) return reg;
  await navigator.serviceWorker.ready;
  return reg;
}
async function signIn() {
  if (!window.PublicKeyCredential || !navigator.credentials || !window.isSecureContext) { say('This phone cannot sign in with a passkey.'); return ''; }
  let opt = null;
  try {
    const r = await fetch('/api/passkey', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ step: 'get-options' }), cache: 'no-store' });
    opt = r.ok ? await r.json() : null;
  } catch (_) { opt = null; }
  if (!opt || !opt.publicKey) { say('Sign-in did not start.'); return ''; }
  let cred = null;
  try { cred = await navigator.credentials.get({ publicKey: requestOptions(opt.publicKey) }); }
  catch (e) { say(e && e.name === 'NotAllowedError' ? 'Sign-in was cancelled.' : 'Sign-in did not finish.'); return ''; }
  if (!cred) { say('Sign-in was cancelled.'); return ''; }
  let got = null;
  try {
    const raw = cred.toJSON ? cred.toJSON() : { id: cred.id, type: cred.type };
    const r = await fetch('/api/passkey', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ step: 'get', credential: raw }), cache: 'no-store' });
    got = r.ok ? await r.json() : null;
  } catch (_) { got = null; }
  if (!got || !got.token) { say('That passkey did not sign in.'); return ''; }
  const owner = got.owner && typeof got.owner.token === 'string' ? got.owner.token : '';
  remember(owner, got);
  if (owner) return owner;
  const linked = await ownerLink().catch(() => '');
  if (linked) return linked;
  say('That passkey is not the owner.');
  return '';
}
async function enable(token) {
  let reg;
  try { reg = await worker(); } catch (_) { say('The app worker did not start.'); return 'stop'; }
  const listed = await fetch('/api/build-updates', { headers: { authorization: 'Bearer ' + token }, cache: 'no-store' });
  if (listed.status === 401) return 'auth';
  if (!listed.ok) { say('The updates list did not answer.'); return 'stop'; }
  const page = await listed.json().catch(() => null);
  if (!page || !page.publicKey) { say('Notifications could not start.'); return 'stop'; }
  draw(page.notices);
  let sub = null;
  try { sub = await reg.pushManager.getSubscription(); } catch (_) { sub = null; }
  if (sub && !sameKey(sub, page.publicKey)) { try { await sub.unsubscribe(); } catch (_) {} sub = null; }
  if (!sub) {
    try { sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: new Uint8Array(buf(page.publicKey)) }); }
    catch (_) { say('This phone did not subscribe.'); return 'stop'; }
  }
  const saved = await fetch('/api/build-updates', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token }, body: JSON.stringify({ test: true, subscription: sub.toJSON() }) });
  if (saved.status === 401) return 'auth';
  if (!saved.ok) { say('Could not save this phone.'); return 'stop'; }
  const j = await saved.json().catch(() => ({}));
  if (!j.sent) {
    say('The test note did not go out.');
    try { await reg.showNotification('Verse', { body: 'Verse notifications are on', icon: '/icon-192.png', tag: 'verse-on', renotify: true }); } catch (_) {}
    return 'stop';
  }
  say('');
  return 'ok';
}
async function onTap() {
  say('');
  const blocked = noPush();
  if (blocked) { say(blocked); return; }
  if (Notification.permission === 'denied') { say('Notifications are blocked on this phone.'); return; }
  if (Notification.permission !== 'granted') {
    let perm = 'denied';
    try { perm = await Notification.requestPermission(); } catch (_) { say('The permission prompt did not open.'); return; }
    if (perm !== 'granted') { say('Notifications are blocked on this phone.'); return; }
  }
  markOn(true);
  let token = storedOwner() || await ownerLink().catch(() => '');
  let result = token ? await enable(token) : 'auth';
  if (result === 'auth') {
    token = await signIn();
    if (token) await enable(token);
  }
}
button.addEventListener('click', () => { onTap().catch(() => say('That tap did not finish. Tap again.')); });
async function paint() {
  if (noPush() || Notification.permission !== 'granted' || !navigator.serviceWorker.getRegistration) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && await reg.pushManager.getSubscription();
    if (sub) markOn(true);
  } catch (_) {}
}
async function load() {
  const token = storedOwner() || await ownerLink().catch(() => '');
  if (!token) return;
  const r = await fetch('/api/build-updates', { headers: { authorization: 'Bearer ' + token }, cache: 'no-store' });
  if (!r.ok) return;
  draw((await r.json().catch(() => ({}))).notices);
}
paint();
load();

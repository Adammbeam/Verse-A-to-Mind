import { ownerLink } from '/lib/owner-link.js';

const OWNER_KEY = 'a2m.void.owner.v1';
const ME_KEY = 'a2m.void.me.v1';
const status = document.getElementById('status');
const feed = document.getElementById('feed');
const button = document.getElementById('on');

function say(text) { status.textContent = text || ''; }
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
  if (Notification.permission === 'denied') { say('Notifications are blocked on this phone.'); return 'stop'; }
  if (Notification.permission !== 'granted') {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { say('Notifications are blocked on this phone.'); return 'stop'; }
  }
  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const listed = await fetch('/api/build-updates', { headers: { authorization: 'Bearer ' + token }, cache: 'no-store' });
  if (listed.status === 401) return 'auth';
  if (!listed.ok) { say('The updates list did not answer.'); return 'stop'; }
  const page = await listed.json();
  draw(page.notices);
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    if (!page.publicKey) { say('Notifications could not start.'); return 'stop'; }
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: new Uint8Array(buf(page.publicKey)) });
  }
  const saved = await fetch('/api/build-updates', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token }, body: JSON.stringify({ test: true, subscription: sub.toJSON() }) });
  if (saved.status === 401) return 'auth';
  if (!saved.ok) { say('Could not save this phone.'); return 'stop'; }
  const j = await saved.json().catch(() => ({}));
  if (!j.sent) { try { await reg.showNotification('Verse', { body: 'Verse notifications are on', icon: '/icon-192.png', tag: 'verse-on' }); } catch (_) { say('Notifications did not appear.'); return 'stop'; } }
  say('');
  return 'ok';
}
async function onTap() {
  say('');
  const blocked = noPush();
  if (blocked) { say(blocked); return; }
  let token = storedOwner() || await ownerLink().catch(() => '');
  if (!token || await enable(token) === 'auth') {
    token = await signIn();
    if (token) await enable(token);
  }
}
button.addEventListener('click', () => { onTap().catch(() => say('That tap did not finish. Tap again.')); });
async function load() {
  const token = storedOwner() || await ownerLink().catch(() => '');
  if (!token) return;
  const r = await fetch('/api/build-updates', { headers: { authorization: 'Bearer ' + token }, cache: 'no-store' });
  if (!r.ok) return;
  draw((await r.json().catch(() => ({}))).notices);
}
load();

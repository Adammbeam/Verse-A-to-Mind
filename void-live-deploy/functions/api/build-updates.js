// GET /api/build-updates  the owner's build notes, and the public push key.
// POST { subscription }   save this device. POST { off, endpoint } drops it.
// Owner only. A new live build is recorded here and on the automations clock.
import { ownerOk } from '../../lib/guard.js';
import { noticeNewBuild, listNotices, pushPublicKey, saveSub, dropSub, pushTest } from '../../lib/build-notice.js';

const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export async function onRequestGet({ request, env }) {
  if (!(await ownerOk(request, env))) return new Response('no', { status: 401 });
  const noticed = await noticeNewBuild(env).catch(() => null);
  const [notices, publicKey] = await Promise.all([listNotices(env).catch(() => []), pushPublicKey(env).catch(() => '')]);
  return json({ notices, publicKey, noticed: !!(noticed && noticed.fresh) });
}

export async function onRequestPost({ request, env }) {
  if (!(await ownerOk(request, env))) return new Response('no', { status: 401 });
  let body = null;
  try { body = await request.json(); } catch (_) { return new Response('bad', { status: 400 }); }
  if (body && body.off) return (await dropSub(env, body.endpoint).catch(() => false)) ? json({ ok: true }) : new Response('bad', { status: 400 });
  if (body && body.test) {
    const saved = await saveSub(env, body.subscription).catch(() => false);
    if (!saved) return new Response('bad', { status: 400 });
    const sent = await pushTest(env, body.subscription).catch(() => ({ ok: false, status: 0 }));
    return json({ ok: true, sent: !!(sent && sent.ok), status: sent && sent.status });
  }
  const saved = await saveSub(env, body && body.subscription).catch(() => false);
  return saved ? json({ ok: true }) : new Response('bad', { status: 400 });
}

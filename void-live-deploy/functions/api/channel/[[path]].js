// /api/channel/posts: the shared posting queue (lib/channel-post.js). Agents draft, Atom approves, and only an
// approved draft can publish — dry-run unless CHANNEL_PUBLISH_LIVE=on. Nothing here holds a channel key:
// the adapter trades the owner's refresh token per publish and refuses any token for another channel.
import { whoIs } from '../team.js';
import { ownerOk } from '../../../lib/guard.js';
import { cleanDraft, createDraft, getDraft, listDrafts, approveDraft, publishDraft, ensureChannelPosts } from '../../../lib/channel-post.js';

const J = (b, s = 200) => Response.json(b, { status: s, headers: { 'cache-control': 'no-store' } });

export async function onRequestGet({ request, env, params }) {
  const path = [].concat(params.path || []).join('/');
  if (path !== 'posts') return J({ ok: false, error: 'unknown channel route', routes: ['posts'] }, 404);
  if (!(await ownerOk(request, env))) return J({ ok: false, error: 'only the owner sees the posting queue' }, 403);
  return J({ ok: true, posts: await listDrafts(env) });
}

export async function onRequestPost({ request, env, params }) {
  const path = [].concat(params.path || []).join('/');
  if (path !== 'posts') return J({ ok: false, error: 'unknown channel route', routes: ['posts'] }, 404);
  const b = await request.json().catch(() => ({}));
  if (b.action === 'draft') {
    const me = await whoIs(request, env).catch(() => null);
    if (!me || (me.kind !== 'agent' && me.kind !== 'owner')) return J({ ok: false, error: 'sign in as an agent or the owner to draft a post' }, 403);
    const c = cleanDraft(b);
    if (c.error) return J({ ok: false, error: c.error }, 400);
    const made = await createDraft(env, c.draft);
    return made ? J({ ok: true, ...made }) : J({ ok: false, error: 'the posting queue is not set up' }, 503);
  }
  if (!(await ownerOk(request, env))) return J({ ok: false, error: 'only the owner approves and publishes posts' }, 403);
  if (b.action === 'approve') {
    if (!(await ensureChannelPosts(env))) return J({ ok: false, error: 'the posting queue is not set up' }, 503);
    return (await approveDraft(env, b.id)) ? J({ ok: true, id: String(b.id), status: 'approved' }) : J({ ok: false, error: 'no unapproved draft with that id' }, 404);
  }
  if (b.action === 'publish') {
    const draft = await getDraft(env, b.id);
    if (!draft) return J({ ok: false, error: 'no draft with that id' }, 404);
    let bytes = null;
    try { const obj = env.FILMS && draft.media_key ? await env.FILMS.get(draft.media_key) : null; if (obj) bytes = new Uint8Array(await obj.arrayBuffer()); } catch (_) {}
    const r = await publishDraft(env, draft, { bytes });
    return J({ ok: r.ok, id: draft.id, ...r }, r.ok ? 200 : 502);
  }
  return J({ ok: false, error: 'action must be draft, approve or publish' }, 400);
}

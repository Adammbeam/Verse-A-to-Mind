// Shared channel posting (channel-posting-youtube): one queue, ledger and approval door for every channel Verse
// posts to itself. YouTube is the first adapter; other channels plug in by adding an ADAPTERS entry with the same
// publish(draft, ctx) shape. Drafts are held for the owner: nothing publishes until a draft is approved, and even
// then publishing stays dry-run until CHANNEL_PUBLISH_LIVE=on. Verse never holds a channel key: the YouTube adapter
// trades the owner's refresh token (env, set by Atom) for a short-lived access token per publish, and refuses any
// token whose channel is not Verse's own (the guard tools/youtube.mjs has always used).
export const YOUTUBE_CHANNEL_ID = 'UCk9IOf_MwoC6Bw3zxEZiTPg'; // A-to-Mind's Verse (tools/youtube.mjs); YT_CHANNEL_ID overrides when the owner names the channel explicitly
export const youtubeChannelId = (env = {}) => { const v = String(env.YT_CHANNEL_ID || '').trim(); return /^UC[0-9A-Za-z_-]{10,40}$/.test(v) ? v : YOUTUBE_CHANNEL_ID; };

const TABLE = 'CREATE TABLE IF NOT EXISTS void_channel_posts (id TEXT PRIMARY KEY, channel TEXT NOT NULL, status TEXT NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL, tags TEXT NOT NULL, media_key TEXT NOT NULL, external_id TEXT, error TEXT, created TEXT NOT NULL, updated TEXT NOT NULL, approved_at TEXT)';
export async function ensureChannelPosts(env) {
  if (!env || !env.DB) return false;
  await env.DB.prepare(TABLE).run();
  return true;
}

const tagsOf = (v) => (Array.isArray(v) ? v : String(v || '').split(/[,\s]+/)).map((x) => String(x).trim()).filter(Boolean).slice(0, 15);

/** a draft as the queue stores it, or { error } (the first problem, in the owner's terms). Pure. */
export function cleanDraft(input = {}) {
  const adapter = ADAPTERS[String(input.channel || '').toLowerCase()];
  if (!adapter) return { error: 'unknown channel: ' + String(input.channel || '(none)') };
  const title = String(input.title || '').trim(), description = String(input.description || '').trim(), mediaKey = String(input.mediaKey || input.media_key || '').trim();
  if (!title || title.length > adapter.limits.title) return { error: 'title must be 1 to ' + adapter.limits.title + ' characters' };
  if (description.length > adapter.limits.description) return { error: 'description is too long for ' + adapter.name };
  if (!mediaKey || mediaKey.length > 200 || mediaKey.includes('..') || !/^[a-z0-9@/_.\-]+$/i.test(mediaKey)) return { error: 'give the media key (where the file lives), letters, digits and / . _ - only' };
  return { draft: { channel: adapter.id, title, description, tags: tagsOf(input.tags).slice(0, adapter.limits.tags), mediaKey } };
}

export async function createDraft(env, draft, now = Date.now()) {
  if (!(await ensureChannelPosts(env))) return null;
  const id = 'chp_' + crypto.randomUUID().replace(/-/g, ''), at = new Date(now).toISOString();
  await env.DB.prepare('INSERT INTO void_channel_posts (id, channel, status, title, description, tags, media_key, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, draft.channel, 'draft', draft.title, draft.description, JSON.stringify(draft.tags || []), draft.mediaKey, at, at).run();
  return { id, status: 'draft' };
}

const rowOf = (r) => (r ? { ...r, tags: (() => { try { return JSON.parse(r.tags || '[]'); } catch (_) { return []; } })(), mediaKey: r.media_key } : null);

export async function getDraft(env, id) {
  if (!(await ensureChannelPosts(env))) return null;
  return rowOf(await env.DB.prepare('SELECT * FROM void_channel_posts WHERE id = ?').bind(String(id || '')).first());
}

export async function listDrafts(env, limit = 50) {
  if (!(await ensureChannelPosts(env))) return [];
  const rows = (await env.DB.prepare('SELECT * FROM void_channel_posts ORDER BY created DESC LIMIT ?').bind(Math.max(1, Math.min(100, limit | 0 || 50))).all()).results || [];
  return rows.map(rowOf);
}

/** the owner's approval: draft -> approved, once. -> true when a draft moved. */
export async function approveDraft(env, id, now = Date.now()) {
  if (!(await ensureChannelPosts(env))) return false;
  const r = await env.DB.prepare("UPDATE void_channel_posts SET status = 'approved', approved_at = ?, updated = ? WHERE id = ? AND status = 'draft'")
    .bind(new Date(now).toISOString(), new Date(now).toISOString(), String(id || '')).run();
  return !!(r && r.meta && r.meta.changes === 1);
}

async function recordPublish(env, id, { status, externalId = null, error = null }, now = Date.now()) {
  await env.DB.prepare('UPDATE void_channel_posts SET status = ?, external_id = ?, error = ?, updated = ? WHERE id = ?')
    .bind(status, externalId, error, new Date(now).toISOString(), String(id)).run();
}

/** the YouTube videos.insert body for a draft. Pure. */
export function youtubeResource(draft, privacy = 'private') {
  return { snippet: { title: String(draft.title || '').slice(0, 100), description: String(draft.description || '').slice(0, 5000), tags: (draft.tags || []).slice(0, 15), categoryId: '28' },
    status: { privacyStatus: ['private', 'unlisted', 'public'].includes(privacy) ? privacy : 'private', selfDeclaredMadeForKids: false } };
}

async function youtubePublish(draft, { env = {}, bytes, fetchImpl = fetch, dryRun = false } = {}) {
  const channelId = youtubeChannelId(env);
  const resource = youtubeResource(draft, env.YT_PRIVACY || 'private');
  if (dryRun) return { dryRun: true, channelIdGuard: channelId, resource };
  const { YT_CLIENT_ID, YT_CLIENT_SECRET, YT_REFRESH_TOKEN } = env;
  if (!YT_CLIENT_ID || !YT_CLIENT_SECRET || !YT_REFRESH_TOKEN) throw new Error('YouTube credentials not set (YT_CLIENT_ID, YT_CLIENT_SECRET, YT_REFRESH_TOKEN): nothing uploaded');
  if (!bytes || !bytes.length) throw new Error('no media bytes to publish');
  const tr = await fetchImpl('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: YT_CLIENT_ID, client_secret: YT_CLIENT_SECRET, refresh_token: YT_REFRESH_TOKEN, grant_type: 'refresh_token' }).toString() });
  const tj = await tr.json().catch(() => ({}));
  if (!tr.ok || !tj.access_token) throw new Error('Google refused the refresh token (' + tr.status + (tj.error ? ': ' + tj.error : '') + ')');
  const token = tj.access_token;
  const cr = await fetchImpl('https://www.googleapis.com/youtube/v3/channels?part=id&mine=true', { headers: { authorization: 'Bearer ' + token } });
  const cj = await cr.json().catch(() => ({}));
  const mine = cj.items && cj.items[0] && cj.items[0].id;
  if (mine !== channelId) throw new Error('the token belongs to channel ' + (mine || '(none)') + ', not Verse\'s ' + channelId + ': nothing uploaded');
  const contentType = /\.mp4$/i.test(draft.mediaKey || '') ? 'video/mp4' : 'video/webm';
  const open = await fetchImpl('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', { method: 'POST',
    headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-type': contentType, 'x-upload-content-length': String(bytes.length) },
    body: JSON.stringify(resource) });
  const at = open.headers.get('location');
  if (!open.ok || !at) throw new Error('YouTube would not open an upload (' + open.status + '): ' + (await open.text().catch(() => '')).slice(0, 300));
  const put = await fetchImpl(at, { method: 'PUT', headers: { 'content-type': contentType, 'content-length': String(bytes.length) }, body: bytes });
  const pj = await put.json().catch(() => ({}));
  if (!put.ok || !pj.id) throw new Error('the upload failed (' + put.status + '): ' + JSON.stringify(pj).slice(0, 300));
  return { id: pj.id, channelId };
}

/** the plug-in point: one adapter per channel, same publish(draft, ctx) shape. Dry-run unless the caller says live. */
export const ADAPTERS = {
  youtube: { id: 'youtube', name: 'YouTube', limits: { title: 100, description: 5000, tags: 15 }, publish: youtubePublish },
};

/** Publish an approved draft through its channel adapter. Dry-run unless ctx.dryRun is false (the route defaults it from CHANNEL_PUBLISH_LIVE).
 *  A live success is ledgered published with the external id; a failure is ledgered failed with the reason. Dry-run changes nothing. */
export async function publishDraft(env, draft, { bytes, fetchImpl, dryRun } = {}) {
  if (!draft || draft.status !== 'approved') return { ok: false, error: 'this draft is not approved, so nothing publishes' };
  const adapter = ADAPTERS[draft.channel];
  if (!adapter) return { ok: false, error: 'unknown channel: ' + draft.channel };
  const live = dryRun === undefined ? !!(env && env.CHANNEL_PUBLISH_LIVE === 'on') : !dryRun;
  try {
    const r = await adapter.publish({ ...draft, tags: draft.tags || [] }, { env, bytes, fetchImpl, dryRun: !live });
    if (r.dryRun) return { ok: true, dryRun: true, status: draft.status, channelIdGuard: r.channelIdGuard, resource: r.resource };
    await recordPublish(env, draft.id, { status: 'published', externalId: r.id });
    return { ok: true, dryRun: false, status: 'published', externalId: r.id, channelId: r.channelId };
  } catch (e) {
    const error = String((e && e.message) || e).slice(0, 300);
    try { await recordPublish(env, draft.id, { status: 'failed', error }); } catch (_) {}
    return { ok: false, error };
  }
}

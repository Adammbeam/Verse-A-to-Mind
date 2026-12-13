// Shared channel posting (lib/channel-post.js): drafts held for approval, dry-run by default, the YouTube
// adapter's channel guard, and the ledger. Every outside call is faked: no network, no key.
// Run: node --test tools/channel-post.test.mjs
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { cleanDraft, createDraft, getDraft, listDrafts, approveDraft, publishDraft, ADAPTERS, YOUTUBE_CHANNEL_ID } from '../void-live-deploy/lib/channel-post.js';

function d1() {
  const db = new DatabaseSync(':memory:');
  const mk = (q, a = []) => ({ bind: (...b) => mk(q, b), run: async () => { const r = db.prepare(q).run(...a); return { meta: { changes: Number(r.changes) } }; }, first: async () => db.prepare(q).get(...a) || null, all: async () => ({ results: db.prepare(q).all(...a) }) });
  return { prepare: (q) => mk(q), raw: db };
}
const env = () => ({ DB: d1() });
const draft = { channel: 'youtube', title: 'Verse ad one', description: 'Try Verse free.', tags: ['Verse', 'Shorts'], mediaKey: 'ads/ad1.mp4' };

assert.ok(cleanDraft(draft).draft, 'a clean draft');
assert.match(cleanDraft({ ...draft, channel: 'tiktok' }).error, /unknown channel/);
assert.match(cleanDraft({ ...draft, title: 'T'.repeat(101) }).error, /title/);
assert.match(cleanDraft({ ...draft, mediaKey: '../secret.mp4' }).error, /media key/);
assert.equal(cleanDraft({ ...draft, tags: Array(20).fill('x') }).draft.tags.length, 15, 'tags are capped at the channel limit');
assert.equal(ADAPTERS.youtube.publish.length >= 0 && typeof ADAPTERS.youtube.publish, 'function');

{ // held until approved; dry-run changes nothing; approval is once
  const e = env();
  const made = await createDraft(e, cleanDraft(draft).draft);
  assert.equal(made.status, 'draft');
  const held = await publishDraft(e, await getDraft(e, made.id));
  assert.equal(held.ok, false); assert.match(held.error, /not approved/, 'nothing publishes from an unapproved draft');
  assert.equal(await approveDraft(e, made.id), true);
  assert.equal(await approveDraft(e, made.id), false, 'approval is once');
  const dry = await publishDraft(e, await getDraft(e, made.id));
  assert.equal(dry.ok, true); assert.equal(dry.dryRun, true, 'dry-run by default: no live flag, no publish');
  assert.equal(dry.channelIdGuard, YOUTUBE_CHANNEL_ID);
  assert.equal(dry.resource.snippet.title, 'Verse ad one');
  assert.equal((await getDraft(e, made.id)).status, 'approved', 'a dry run leaves the draft approved, ledgered as held');
  assert.equal((await listDrafts(e)).length, 1);
}

const google = (channel) => {
  const calls = [];
  const f = async (url, o = {}) => {
    calls.push({ url: String(url), method: o.method || 'GET', headers: o.headers || {}, body: o.body });
    if (url.startsWith('https://oauth2.googleapis.com/token')) return Response.json({ access_token: 'at-1' }, { status: 200 });
    if (url.includes('/youtube/v3/channels')) return Response.json({ items: channel ? [{ id: channel }] : [] }, { status: 200 });
    if (url.includes('uploadType=resumable')) return new Response('', { status: 200, headers: { location: 'https://upload.example/s1' } });
    if (url === 'https://upload.example/s1') return Response.json({ id: 'vid123' }, { status: 200 });
    return new Response('?', { status: 404 });
  };
  return { f, calls };
};
const liveEnv = (extra = {}) => ({ ...env(), YT_CLIENT_ID: 'c', YT_CLIENT_SECRET: 's', YT_REFRESH_TOKEN: 'r', CHANNEL_PUBLISH_LIVE: 'on', ...extra });

{ // a token for another channel uploads nothing, and the ledger says failed
  const e = liveEnv(), made = await createDraft(e, cleanDraft(draft).draft);
  await approveDraft(e, made.id);
  const g = google('UCsomeoneelse0000');
  const r = await publishDraft(e, await getDraft(e, made.id), { bytes: Buffer.from('mp4bytes'), fetchImpl: g.f });
  assert.equal(r.ok, false); assert.match(r.error, /nothing uploaded/);
  assert.equal(g.calls.some((c) => c.url.includes('uploadType=resumable')), false, 'no upload is even opened for the wrong channel');
  assert.equal((await getDraft(e, made.id)).status, 'failed');
}
{ // the right channel: one resumable mp4 upload, ledgered published with the external id
  const e = liveEnv(), made = await createDraft(e, cleanDraft(draft).draft);
  await approveDraft(e, made.id);
  const g = google(YOUTUBE_CHANNEL_ID);
  const r = await publishDraft(e, await getDraft(e, made.id), { bytes: Buffer.from('mp4bytes'), fetchImpl: g.f });
  assert.equal(r.ok, true); assert.equal(r.externalId, 'vid123');
  const open = g.calls.find((c) => c.url.includes('uploadType=resumable'));
  assert.equal(open.headers['x-upload-content-type'], 'video/mp4', 'an mp4 draft uploads as mp4, not the films webm');
  const row = await getDraft(e, made.id);
  assert.equal(row.status, 'published'); assert.equal(row.external_id, 'vid123');
}
console.log('channel-post: ok');

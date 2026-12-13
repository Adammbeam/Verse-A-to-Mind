// The deploy clock's one tick, for any runner seat: read what a-to-mind.com serves, read the store's main, and pack + deploy
// the store's main when the site is behind it (tools/deploy-pack.mjs; box-deploy's upload and proof). The verdict is the commit:
// /commit.json (with /api/health's commit as a second word) must name the commit this tick shipped. Never the build id — that is
// a hash of the shell files and was never the commit (owner, 2026-12-02). A mismatch after the deploy is a rollback: the site is
// redeployed from the commit it served before, and the tick says so.
//   node tools/deploy-tick.mjs [--ref <sha>] [--repo <store clone>] [--once|--dry-run]
// Exit: 0 the site serves the commit it should, 1 it was deployed and the commit still does not match, 2 nothing deployed.
import { writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { status, keyOf, clone, URL_ } from './codestore.mjs';
import { pack } from './deploy-pack.mjs';

export const SITE = () => process.env.SITE_URL || 'https://a-to-mind.com';
export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** what the live site says it serves. -> { sha, health } (either may be null). The commit is the verdict; build is never read. */
export async function liveCommit(f = fetch, base = SITE()) {
  const get = async (p) => { try { const r = await f(base + p + (p.includes('?') ? '&' : '?') + 'tick=' + Date.now(), { signal: AbortSignal.timeout(15000) }); return { status: r.status, json: await r.json().catch(() => null) }; } catch (_) { return { status: 0, json: null }; } };
  const c = await get('/commit.json'), h = await get('/api/health');
  return { sha: c.json && c.json.sha || (h.json && h.json.commit) || null, health: h.json || null };
}
/** the tick's decision. Pure. -> { act: 'none' | 'deploy', why } */
export function planOf(liveSha, targetSha) {
  if (!targetSha) return { act: 'none', why: 'no target commit' };
  if (liveSha === targetSha) return { act: 'none', why: 'the site already serves ' + String(targetSha).slice(0, 9) };
  return { act: 'deploy', why: 'the site serves ' + (liveSha ? liveSha.slice(0, 9) : 'nothing readable') + ', the store has ' + targetSha.slice(0, 9) };
}
/** the verdict of a deploy: the live commit must be the shipped one. The build id is deliberately never compared. Pure. */
export function verdictOf(live, shippedSha) {
  if (live.sha && live.sha === shippedSha) return { ok: true, why: 'live commit ' + shippedSha.slice(0, 9) };
  return { ok: false, why: '/commit.json says ' + (live.sha || 'nothing') + ', not the shipped ' + shippedSha.slice(0, 9) };
}
/** where a rollback deploys from: the commit the site served before, else the target's parent. Pure. */
export function rollbackRefOf(beforeSha, parentOf) { return beforeSha || (parentOf ? parentOf() : null); }

/** one tick. -> { ok, did, live, target, verdict?, rollback? } */
export async function tick({ ref = null, repo = null, f = fetch, say = console.log, waitMs = 5000, tries = 18, dry = false } = {}) {
  const before = await liveCommit(f);
  let target = ref, cloned = null;
  if (!target) {
    const st = await status(keyOf(), f).catch(() => null);
    target = st && st.main;
    if (!target) return { ok: false, did: 'none', live: before, why: 'the store did not answer' };
  }
  const plan = planOf(before.sha, target);
  if (plan.act === 'none') return { ok: true, did: 'none', live: before, target, why: plan.why };
  say('deploy-tick: ' + plan.why);
  if (!repo && !existsSync(join(root, '.git'))) { // a runner seat with no repo: work from a store clone, fresh each tick
    repo = join(root, '.store-clone');
    try { await clone(keyOf(), repo); cloned = repo; } catch (e) { return { ok: false, did: 'none', live: before, why: 'no store clone: ' + (e && e.message || e) }; }
  }
  const r = await pack({ ref: target, repo, dry });
  if (r.cleanup) r.cleanup();
  if (!r.deployed) return { ok: false, did: 'failed', live: before, target, why: r.why || 'not deployed' };
  let live = null, v = null;
  for (let i = 0; i < tries; i++) { live = await liveCommit(f); v = verdictOf(live, target); if (v.ok) break; if (i < tries - 1) await new Promise((res) => setTimeout(res, waitMs)); }
  if (v.ok) return { ok: true, did: 'deployed', live, target, verdict: v };
  const back = rollbackRefOf(before.sha, null); // a real rollback redeploys what the site served before
  say('deploy-tick: ' + v.why + ' — rolling back' + (back ? ' to ' + back.slice(0, 9) : ''));
  let rb = null;
  if (back && !dry) { const r2 = await pack({ ref: back, repo }); if (r2.cleanup) r2.cleanup(); rb = r2.ok ? 'ok' : 'failed: ' + (r2.why || ''); }
  return { ok: false, did: 'deployed', live, target, verdict: v, rollback: rb || (back ? 'not attempted' : 'no earlier commit to redeploy') };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2), val = (k, d) => { const i = a.indexOf(k); return i >= 0 && a[i + 1] ? a[i + 1] : d; };
  tick({ ref: val('--ref', null), repo: val('--repo', null), dry: a.includes('--dry-run') }).then((r) => {
    console.log('deploy-tick: ' + (r.ok ? 'ok' : 'not ok') + ' — ' + (r.did || '') + (r.verdict ? ' — ' + r.verdict.why : '') + (r.why ? ' (' + r.why + ')' : '') + (r.rollback ? ' — rollback ' + r.rollback : ''));
    process.exit(r.ok ? 0 : r.did === 'deployed' ? 1 : 2);
  }, (e) => { console.error('deploy-tick: ' + (e && e.message || e)); process.exit(2); });
}

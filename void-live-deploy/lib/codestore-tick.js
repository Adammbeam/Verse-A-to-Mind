// The clock's part of the code store (functions/api/automations/tick.js). It used to read GitHub's main on every tick and file a mirror job
// when the store was behind. Verse's clock no longer reads GitHub (2026-12-02): the runner on a machine with git (tools/verse-runner.mjs
// --watch) brings the store's main and GitHub's main together itself. The tick only makes sure the store's tables exist and says how
// long ago the store's main last moved, from D1. -> 'no store' | 'empty' | 'fresh' | 'quiet <hours>h'
import * as C from './codestore.js';

export async function codestoreTick(env, now = Date.now()) {
  if (!env || !C.bucketOf(env) || !env.DB) return 'no store';
  for (const t of C.TABLES) await env.DB.prepare(t).run();
  const row = await env.DB.prepare('SELECT sha, at FROM void_code_refs WHERE name = ?').bind(C.BRANCH).first();
  if (!row) return 'empty';
  const hours = Math.floor((now - Number(row.at || 0)) / 36e5);
  return hours < 24 ? 'fresh' : 'quiet ' + hours + 'h';
}

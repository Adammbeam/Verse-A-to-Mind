#!/usr/bin/env node
// Each runner (for example verse-runner-box) deploys with its own Cloudflare token.
// This guard refuses an empty or blank value before that token is sent. It never prints a value.
//   node tools/runner-token-guard.mjs
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** { ok, token, account, why }. why never contains the value. Pure. */
export function runnerSecrets(env = process.env) {
  const token = String(env.CLOUDFLARE_API_TOKEN || '').trim();
  const account = String(env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  if (!token || !account) return { ok: false, why: 'Not deployed: CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are not set on this runner.' };
  return { ok: true, token, account };
}

/** refuse to store or send a secret whose value is empty. The message names the variable only. Pure. */
export function refuseEmptySecret(name, value) {
  const label = String(name || 'secret').replace(/[^A-Za-z0-9_]/g, '') || 'secret';
  if (!String(value == null ? '' : value).trim()) return { ok: false, why: label + ' is empty' };
  return { ok: true };
}

/** a runner file that still sends the raw env token, or writes an empty literal, is a miss. Pure. */
export function guardProblems(source) {
  const text = String(source || '');
  const problems = [];
  if (!text.includes('runnerSecrets(')) problems.push('the runner does not call runnerSecrets before it deploys');
  if (/authorization:\s*'Bearer '\s*\+\s*process\.env\.CLOUDFLARE_API_TOKEN/.test(text)) problems.push('the runner sends CLOUDFLARE_API_TOKEN without the empty-value guard');
  const empty = /\b(CLOUDFLARE_API_TOKEN|CLOUDFLARE_ACCOUNT_ID|CF_KEYMASTER_TOKEN)\b\s*[:=]\s*(['"])\s*\2/g;
  if (empty.test(text)) problems.push('a runner file sets a secret name to an empty literal');
  return problems;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const file = resolve(root, 'tools/verse-runner.mjs');
  const problems = guardProblems(readFileSync(file, 'utf8'));
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  console.log('ok: verse-runner refuses an empty Cloudflare token');
}

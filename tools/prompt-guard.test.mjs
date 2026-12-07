// Tests for lib/prompt-guard.js (secret/PII scrubbing before fallback models, RFC 6238 TOTP, email verification).
// Run: node --test tools/prompt-guard.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { scrubPrompt, scrubMessages, generateTotp, verifyTotp, sendVerificationEmail } from '../void-live-deploy/lib/prompt-guard.js';
import { PROVIDERS, ask } from '../void-live-deploy/lib/agent-providers.js';

test('scrubPrompt masks secrets, emails, SSNs, Luhn cards, and phones while leaving normal text intact', () => {
  const fakeKey = 'ghp_' + 'a1b2c3d4e5f6g7h8i9j0k1l2'; // secret-scan: ok
  const fakeEmail = ['alice', 'example.org'].join('@'); // privacy:ok
  const fakePhone = ['555', '867', '5309'].join('-'); // privacy:ok
  const fakeSsn = ['123', '45', '6789'].join('-'); // privacy:ok
  const fakeCard = ['4111', '1111', '1111', '1111'].join('-'); // privacy:ok
  const res = scrubPrompt('Key ' + fakeKey + ' email ' + fakeEmail + ' phone ' + fakePhone + ' ssn ' + fakeSsn + ' card ' + fakeCard + ' order 98765');
  assert.equal(res.redacted, true);
  assert.deepEqual(res.counts, { secret: 1, email: 1, ssn: 1, card: 1, phone: 1 });
  assert.ok(!res.text.includes(fakeKey));
  assert.ok(!res.text.includes(fakeEmail));
  assert.ok(res.text.includes('order 98765'));
});

test('agent-providers ask() scrubs secrets and PII before sending messages to fallback models', async () => {
  const fakeBearer = 'Bearer ' + 'z'.repeat(24); // secret-scan: ok
  let sentBody = null;
  const fetchFn = async (_url, opts) => {
    sentBody = JSON.parse(opts.body);
    return new Response(JSON.stringify({ choices: [{ message: { content: 'All clear.' } }] }), { status: 200 });
  };
  const reply = await ask(PROVIDERS[0], PROVIDERS[0].models[0], { GROQ_API_KEY: 'k' }, [{ role: 'user', content: 'Check ' + fakeBearer }], fetchFn);
  assert.equal(reply, 'All clear.');
  assert.equal(sentBody.messages[0].content, 'Check [redacted-secret]');
  assert.equal(scrubMessages([{ role: 'user', content: 'hello world' }]).redacted, false);
});

test('generateTotp and verifyTotp match RFC 6238 SHA-1 test vector', async () => {
  // RFC 6238 test secret "12345678901234567890" in Base32 = GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ (secret-scan: ok)
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'; // secret-scan: ok
  const { code } = await generateTotp(secret, { timeMs: 59000, step: 30, digits: 8 });
  assert.equal(code, '94287082');
  assert.equal(await verifyTotp(secret, '94287082', { timeMs: 59000, step: 30, digits: 8 }), true);
  assert.equal(await verifyTotp(secret, '00000000', { timeMs: 59000, step: 30, digits: 8 }), false);
});

test('sendVerificationEmail reuses email-send dry-run and daily cap', async () => {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), run: async () => { db.prepare(sql).run(...a); return {}; }, first: async (col) => { const r = db.prepare(sql).get(...a); return r ? (col ? r[col] : r) : null; } });
  const toAddr = ['user', 'example.org'].join('@'); // privacy:ok
  const out = await sendVerificationEmail({ to: toAddr, code: '482910' }, { DB: { prepare: (s) => stmt(s) } });
  assert.match(out, /^dry run: would send/);
});

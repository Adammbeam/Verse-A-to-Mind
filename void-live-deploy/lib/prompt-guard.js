// Secret & PII prompt guardrail (before prompts leave Verse for fallback models) + RFC 6238 TOTP authenticator codes
// + email verification helper reusing lib/email-send.js. Pure Web Crypto (Workers + Node). Tests: tools/prompt-guard.test.mjs.
import { sendProposal } from './email-send.js';

const SECRET_RULES = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  /\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\b/g,
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g,
  /\bAIza[0-9A-Za-z_-]{25,}\b/g,
  /\b(?:gsk|xox[baprs])-[A-Za-z0-9-]{16,}\b/g,
  /\bBearer\s+[A-Za-z0-9._-]{20,}\b/gi,
];
const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,24}\b/g;
const SSN_RE = /\b\d{3}-\d{2}-\d{4}\b/g;
const CARD_RE = /\b(?:\d[ -]?){13,19}\b/g;
const PHONE_RE = /(?<!\w)(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}(?!\w)/g;

function luhnValid(raw) {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0, alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i]);
    if (alt) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

export function scrubPrompt(input) {
  let text = String(input == null ? '' : input);
  const counts = { secret: 0, email: 0, ssn: 0, card: 0, phone: 0 };
  for (const re of SECRET_RULES) {
    text = text.replace(re, () => { counts.secret++; return '[redacted-secret]'; });
  }
  text = text.replace(EMAIL_RE, () => { counts.email++; return '[redacted-email]'; });
  text = text.replace(SSN_RE, () => { counts.ssn++; return '[redacted-ssn]'; });
  text = text.replace(CARD_RE, (m) => {
    if (!luhnValid(m)) return m;
    counts.card++;
    return '[redacted-card]';
  });
  text = text.replace(PHONE_RE, () => { counts.phone++; return '[redacted-phone]'; });
  const total = counts.secret + counts.email + counts.ssn + counts.card + counts.phone;
  return { text, redacted: total > 0, counts };
}

export function scrubMessages(messages) {
  if (!Array.isArray(messages)) return { messages: [], redacted: false };
  let redacted = false;
  const cleaned = messages.map((m) => {
    if (!m || typeof m !== 'object' || typeof m.content !== 'string') return m;
    const r = scrubPrompt(m.content);
    if (r.redacted) redacted = true;
    return r.redacted ? { ...m, content: r.text } : m;
  });
  return { messages: cleaned, redacted };
}

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function decodeBase32(secret) {
  const clean = String(secret || '').toUpperCase().replace(/[\s=-]+/g, '');
  if (!clean || /[^A-Z2-7]/.test(clean)) throw new Error('Invalid base32 secret.');
  let bits = 0, val = 0;
  const out = [];
  for (let i = 0; i < clean.length; i++) {
    val = (val << 5) | B32.indexOf(clean[i]);
    bits += 5;
    if (bits >= 8) { out.push((val >>> (bits - 8)) & 0xff); bits -= 8; }
  }
  return new Uint8Array(out);
}

export async function generateTotp(base32Secret, { timeMs = Date.now(), step = 30, digits = 6 } = {}) {
  const keyBytes = decodeBase32(base32Secret);
  const counter = Math.floor(Math.floor(timeMs / 1000) / step);
  const msg = new Uint8Array(8);
  let c = counter;
  for (let i = 7; i >= 0; i--) { msg[i] = c & 0xff; c = Math.floor(c / 256); }
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg));
  const offset = sig[sig.length - 1] & 0x0f;
  const bin = ((sig[offset] & 0x7f) << 24) | ((sig[offset + 1] & 0xff) << 16) | ((sig[offset + 2] & 0xff) << 8) | (sig[offset + 3] & 0xff);
  const mod = 10 ** Math.max(6, Math.min(8, Number(digits) || 6));
  const code = String(bin % mod).padStart(digits, '0');
  const remaining = step - (Math.floor(timeMs / 1000) % step);
  return { code, remaining, step };
}

export async function verifyTotp(base32Secret, code, { timeMs = Date.now(), step = 30, digits = 6, window = 1 } = {}) {
  const target = String(code || '').replace(/\s+/g, '');
  if (!/^\d{6,8}$/.test(target)) return false;
  for (let w = -window; w <= window; w++) {
    const { code: candidate } = await generateTotp(base32Secret, { timeMs: timeMs + w * step * 1000, step, digits });
    if (candidate === target) return true;
  }
  return false;
}

export async function sendVerificationEmail({ to, code, title = 'Your verification code' }, env) {
  const cleanCode = String(code || '').trim();
  if (!/^[A-Za-z0-9-]{4,16}$/.test(cleanCode)) throw new Error('Invalid verification code.');
  const body = 'Your verification code is: ' + cleanCode + '\n\nIf you did not request this code, you can ignore this message.';
  return sendProposal({ to, title, body }, env);
}

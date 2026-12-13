// An email draft the person sends themselves (ask-19600): .eml text and a mailto: link built in the browser from
// the editable draft fields. Verse never sends as anyone: the mail app or the saved file is the person's own.
// Bcc is only ever written into these two outputs, never stored anywhere. Pure: no DOM, no network.
const head = (s) => String(s || '').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();

/** a Subject header value: plain when it is printable ASCII, one RFC 2047 encoded-word (UTF-8, base64) when it is not. Pure. */
export function encodeSubject(subject) {
  const s = head(subject).slice(0, 200);
  if (!s) return '';
  if (/^[\x20-\x7e]*$/.test(s)) return s;
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return '=?UTF-8?B?' + btoa(bin) + '?=';
}

/** the .eml file text: CRLF headers (To/Cc/Bcc/Subject as given), a blank line, then the body with CRLF lines. Pure. */
export function emlText({ to = '', cc = '', bcc = '', subject = '', body = '' } = {}) {
  const lines = [];
  if (head(to)) lines.push('To: ' + head(to));
  if (head(cc)) lines.push('Cc: ' + head(cc));
  if (head(bcc)) lines.push('Bcc: ' + head(bcc));
  if (head(subject)) lines.push('Subject: ' + encodeSubject(subject));
  lines.push('MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', '');
  const text = String(body || '').replace(/\r\n?/g, '\n');
  return lines.join('\r\n') + '\r\n' + text.replace(/\n/g, '\r\n') + (text && !text.endsWith('\n') ? '\r\n' : '');
}

/** the mailto: link that opens the person's own mail app with the draft filled in (Bcc included, body lines CRLF). Pure. */
export function mailtoUrl({ to = '', cc = '', bcc = '', subject = '', body = '' } = {}) {
  const q = [];
  const add = (k, v) => { if (v) q.push(k + '=' + encodeURIComponent(String(v)).replace(/%0A/g, '%0D%0A')); };
  add('cc', head(cc)); add('bcc', head(bcc)); add('subject', head(subject));
  add('body', String(body || '').replace(/\r\n?/g, '\n'));
  return 'mailto:' + head(to) + (q.length ? '?' + q.join('&') : '');
}

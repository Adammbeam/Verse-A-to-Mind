// A card's answer text. Gemma leaves content empty and puts the words in reasoning_content, or wraps them in think tags
// (the same shape functions/api/coder.js saidText reads). A card that would show an empty text box gets a short line instead.
const think = (s) => {
  const inner = [];
  const visible = String(s || '').replace(/<think>([\s\S]*?)<\/think>/gi, (_, g) => { inner.push(g); return ''; }).replace(/^[\s\S]*<\/think>/i, '').trim();
  return { visible, inner: inner.join('\n').trim() };
};
/** the words a model reply actually said. Pure. */
export function replyText(r) {
  if (!r || typeof r !== 'object') return '';
  const msg = r.choices && r.choices[0] && r.choices[0].message;
  let content = '';
  if (typeof r.response === 'string') content = r.response;
  else if (msg && typeof msg.content === 'string') content = msg.content;
  else if (msg && Array.isArray(msg.content)) content = msg.content.map((p) => (p && (typeof p === 'string' ? p : p.text || '')) || '').join('');
  else if (r.result && typeof r.result.response === 'string') content = r.result.response;
  const from = think(content);
  if (from.visible) return from.visible;
  const thought = (msg && (msg.reasoning_content || msg.reasoning)) || r.reasoning || '';
  const more = think(thought);
  return more.visible || from.inner || more.inner || '';
}
/** the words a reader would see in a bit of HTML. Pure. */
export function visibleText(html) {
  return String(html || '').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&(?:#\d+|#x[\da-f]+|[a-z]+);/gi, ' ').replace(/\s+/g, ' ').trim();
}
/** the line a blank answer box shows. A question about Verse itself gets a short true line; any other ask asks to be asked again. Pure. */
export function fallbackFor(ask) {
  if (/\b(?:yourself|myself)\b/i.test(String(ask || '')) || /what i think of myself/i.test(String(ask || ''))) return 'I am a blank stage that answers what you ask, and I am still learning where I fall short.';
  return 'I did not land a clear answer just now. Ask again in a moment.';
}
/** HTML for the answer box. `toHtml` renders the model's words (the page's fixHtml). Never an empty box. Pure given toHtml and esc. */
export function answerCardBody(reply, ask, esc, toHtml) {
  const text = replyText(typeof reply === 'object' && reply ? reply : { response: String(reply == null ? '' : reply) });
  const html = toHtml(text);
  if (visibleText(html)) return html;
  return '<p>' + esc(fallbackFor(ask)) + '</p>';
}

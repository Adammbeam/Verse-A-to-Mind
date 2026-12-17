// POST /api/vision-guess { image: data URL (PNG/JPEG/WebP) } -> { guess }
// The blind agent's eyes: the vision model (lib/models.js path 'vision', the
// site's own Workers AI binding) looks at a signed-out Verse card screenshot
// and guesses the ask that produced it. Nothing is stored or logged.
// 503 with no AI binding, 502 when the model does not answer, 400 for anything
// that is not a small image.
import { models, VISION_FALLBACK } from '../../lib/models.js';
import { imageBytes } from '../../lib/appraise.js';
import { json as jsonPlain } from '../../lib/http.js';

const MAX_IMAGE_CHARS = 1100000; // base64 characters, about 800 KB
const IMAGE = /^data:image\/(?:png|jpeg|jpg|webp);base64,([A-Za-z0-9+/]+=*)$/;
const GUESS_PROMPT = 'This is a screenshot of a Verse card that Verse painted in answer to someone\'s ask. Look at the card\'s title, art and text and guess the original ask in plain words. Answer with only the ask, one short sentence, no explanation.';

const said = (r) => String((r && (r.description || r.response || (r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content) || (r.result && (r.result.description || r.result.response)))) || '').replace(/\s+/g, ' ').trim().slice(0, 300);

export async function describe(env, bytes, dataUrl) {
  let first = null;
  try {
    const r = await env.AI.run(models('vision'), { messages: [{ role: 'user', content: [{ type: 'text', text: GUESS_PROMPT }, { type: 'image_url', image_url: { url: dataUrl } }] }], max_tokens: 120, chat_template_kwargs: { enable_thinking: false } });
    const s = said(r); if (s) return s;
  } catch (e) { first = e; }
  try { return said(await env.AI.run(VISION_FALLBACK, { image: [...bytes], prompt: GUESS_PROMPT, max_tokens: 120 })); }
  catch (e) { const m = (x) => String((x && x.message) || x || 'said nothing').replace(/\s+/g, ' ').slice(0, 80); throw new Error('vision: ' + m(first) + '; fallback: ' + m(e)); }
}

const json = (body, status = 200) => jsonPlain(body, status);

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch (_) { return json({ error: 'send JSON: { image }' }, 400); }
  const bytes = imageBytes(String(body && body.image || ''));
  if (!bytes) return json({ error: 'a PNG, JPEG or WebP photo, under 800 KB' }, 400);
  if (!env || !env.AI) return json({ error: 'Verse cannot see photos from this deploy yet (no vision model bound)' }, 503);
  let seen = '';
  try { seen = await describe(env, bytes, String(body.image).trim()); } catch (e) { return json({ error: 'the vision model did not answer; try again in a moment', reason: String((e && e.message) || e).replace(/\s+/g, ' ').slice(0, 200) }, 502); }
  return json({ guess: seen || 'could not tell from the picture' });
}

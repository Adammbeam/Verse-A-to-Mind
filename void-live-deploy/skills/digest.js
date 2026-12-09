/**
 * digest skill: Verse reads a video's words. "summarize this transcript: …" (paste any transcript, YouTube's included),
 * "summarize https://<peertube>/w/<id>" or an archive.org/details link (their open captions), then "what did this teach?"
 * or "what did it say about X?". Server: /api/digest (lib/digest.js). The transcript stays in this tab's memory only.
 * Contract: { name, examples, nearMisses, match(lower, text), run(text, api) }
 */
import { stepsFromText, routineNameFromText, readRecordingLocally } from '../lib/steps-from-text.js';
import { saveSteps } from '../lib/routines.js';

let last = null; // { text } or { url }: the one video being discussed, this tab only, never saved
const LINK = /(https:\/\/(?:archive\.org\/(?:details|embed)\/[^\s]+|[a-z0-9.-]+\.[a-z]{2,}\/(?:w|videos\/watch)\/[A-Za-z0-9-]{8,40}))/i;
export function digestAsk(text) {
  const t = String(text || '').trim();
  let m = t.match(/^(?:turn\s+(?:this|these|the)\s+(?:(?:recording|video|captions|transcript)\s+)?into\s+steps|steps\s+from\s+(?:this\s+|the\s+)?(?:recording|video|captions|transcript)|learn\s+(?:a\s+task|steps)\s+(?:from|by\s+watching)\s+(?:a\s+|this\s+)?(?:recording|video))\s*[:\-]?\s*([\s\S]*)$/i);
  if (m) return { kind: 'steps', text: m[1].trim() };
  m = t.match(/^(?:summari[sz]e|digest|tl;?dr)\s+(?:this\s+|the\s+)?(?:transcript|captions|video transcript)\s*[:\-]?\s*([\s\S]{80,})$/i)
    || t.match(/^(?:transcript|captions)\s*:\s*([\s\S]{80,})$/i);
  if (m) return { kind: 'text', text: m[1] };
  m = t.match(/^(?:summari[sz]e|digest|tl;?dr|what\s+did|what\s+does)\b[^\n]*?/i) && t.match(LINK);
  if (m && !/youtu/i.test(m[1])) { const ask = /what\s+(?:did|does)/i.test(t) ? t.replace(m[1], 'this video') : ''; return { kind: 'url', url: m[1], ask }; }
  m = t.match(/^what\s+(?:did|does)\s+(?:this|that|the|it)\s*(?:video|transcript|talk|tutorial)?\s*(teach|say|show|explain|cover)\b(?:\s+(?:me\s+)?(?:about\s+)?(.{2,120}))?\??$/i);
  if (m) return { kind: 'ask', ask: t };
  return null;
}
function renderStepsCard(el, initialText, api) {
  el.textContent = '';
  const h = document.createElement('h2'); h.textContent = 'Steps from recording';
  const note = document.createElement('p'); note.className = 'sub'; note.textContent = 'Read in this browser — nothing is uploaded or saved unless you save it as a routine.';
  const fileIn = document.createElement('input'); fileIn.type = 'file'; fileIn.accept = 'video/*,.vtt,.srt,.txt'; fileIn.className = 'dg-file';
  const box = document.createElement('textarea'); box.className = 'dg-cap'; box.rows = 4; box.placeholder = 'Paste captions or transcript here…'; box.value = initialText || '';
  const extractBtn = document.createElement('button'); extractBtn.type = 'button'; extractBtn.className = 'dg-make'; extractBtn.textContent = 'Turn into steps';
  const list = document.createElement('ol'); list.className = 'dg-steps';
  const row = document.createElement('div'); row.className = 'dg-save-row';
  const nameIn = document.createElement('input'); nameIn.type = 'text'; nameIn.className = 'dg-rname'; nameIn.placeholder = 'Routine name (e.g. recording)'; nameIn.value = routineNameFromText(initialText);
  const saveBtn = document.createElement('button'); saveBtn.type = 'button'; saveBtn.className = 'dg-save'; saveBtn.textContent = 'Save as my routine';
  const msg = document.createElement('div'); msg.className = 'src dg-msg';
  row.append(nameIn, saveBtn);
  el.append(h, note, fileIn, box, extractBtn, list, row, msg);

  let current = [];
  const draw = (srcText) => {
    const out = stepsFromText(srcText);
    current = out.steps;
    list.textContent = '';
    for (const s of current) { const li = document.createElement('li'); li.textContent = s; list.appendChild(li); }
    saveBtn.disabled = !current.length;
    msg.textContent = current.length ? current.length + ' steps ready (3 to 12 per recording).' : 'Drop a video/caption file or paste its captions to build steps.';
  };
  draw(initialText);
  extractBtn.addEventListener('click', () => draw(box.value));
  fileIn.addEventListener('change', async () => {
    const f = fileIn.files && fileIn.files[0]; if (!f) return;
    const res = await readRecordingLocally(f);
    if (res.ok) { box.value = res.text; draw(res.text); } else { msg.textContent = res.note; }
  });
  saveBtn.addEventListener('click', () => {
    if (!current.length) return;
    const saved = saveSteps(typeof localStorage !== 'undefined' ? localStorage : null, nameIn.value || 'recording', current, new Date().toISOString().slice(0, 10));
    if (saved) { msg.textContent = 'Saved as my ' + saved.name + '. Say "my ' + saved.name + '" to run it.'; api.say('Saved as my ' + saved.name); }
  });
}
async function run(text, api) {
  const { showPage, esc } = api, d = digestAsk(text);
  if (!d) return 'none';
  if (d.kind === 'steps') {
    const el = showPage((p) => { p.textContent = ''; });
    renderStepsCard(el, d.text, api);
    const out = stepsFromText(d.text);
    api.say(out.steps.length ? 'Turned into ' + out.steps.length + ' steps' : 'Drop a recording or paste its captions');
    return 'digest';
  }
  // no video yet: a card that says how, with a sample to try (issue #766: a whisper alone read as "nothing appeared")
  if (d.kind === 'ask' && !last) {
    const sample = 'summarize https://makertube.net/w/02f54689-5640-4be7-b51c-bcbb6587a07f';
    showPage((p) => { p.innerHTML = '<h2>What this video teaches</h2><p>I haven\'t read a video in this tab yet. Give me one first:</p><ul>'
      + '<li>a PeerTube or Internet Archive link: <i>summarize https://…/w/…</i></li><li>or any transcript (YouTube\'s too): <i>summarize this transcript: …</i></li></ul>'
      + '<p>then ask “what did this video teach?” or “what did it say about …?”</p><button type="button" class="dg-try">Try a sample video</button>';
      const b = p.querySelector('.dg-try'); if (b) b.addEventListener('click', () => { if (api.stage && api.stage.ask) api.stage.ask(sample); }); });
    api.say('give me a video first'); return 'digest';
  }
  if (d.kind === 'text') last = { text: d.text.slice(0, 60000) };
  if (d.kind === 'url') last = { url: d.url };
  const body = Object.assign({}, last, { ask: d.ask || '' });
  const el = showPage((p) => { p.innerHTML = '<h2>What this video teaches</h2><div class="sub">reading it…</div>'; });
  try {
    const r = await fetch('/api/digest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json();
    if (!api._pageStill(el)) return 'digest';
    if (!j.ok) { el.innerHTML = '<h2>What this video teaches</h2><p>' + esc(j.error || 'could not read it') + '</p>'; return 'digest'; }
    const li = (a) => '<ul>' + a.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>';
    const src = j.source.kind === 'pasted' ? 'your pasted transcript (not saved)' : '<a href="' + esc(j.source.url) + '" target="_blank" rel="noopener">its open captions on ' + (j.source.kind === 'archive' ? 'the Internet Archive' : 'PeerTube') + '</a>';
    el.innerHTML = '<h2>What this video teaches</h2>'
      + (j.summary ? '<div style="white-space:pre-wrap">' + esc(j.summary) + '</div>' : '')
      + (j.answer.length ? '<h3>On your question</h3>' + li(j.answer) : '')
      + '<h3>Key lines</h3>' + li(j.points)
      + (j.tricks.length ? '<h3>Editing tricks it mentions</h3>' + li(j.tricks) : '')
      + '<div class="src">Read from ' + src + ' · ' + j.words + ' words' + (j.model ? ' · summary by Gemma' : '') + ' · ask "what did this teach about …?"</div>';
    api.say(j.summary ? j.summary.split('\n')[0].replace(/^[-*•\s]+/, '').slice(0, 200) : (j.answer[0] || j.points[0] || 'read it'));
    return 'digest';
  } catch (_) { if (api._pageStill(el)) el.innerHTML = '<h2>What this video teaches</h2><p>That did not answer just now. Ask again in a moment.</p>'; return 'digest'; }
}
export default {
  name: 'digest',
  examples: ['summarize this transcript: black holes form when massive stars collapse and nothing escapes past the event horizon', 'summarize https://makertube.net/w/02f54689-5640-4be7-b51c-bcbb6587a07f', 'what did this video teach?'],
  nearMisses: ['summarize this article', 'what did you learn today', 'play a video about black holes'],
  match(lower, text) { return !!digestAsk(text); },
  run,
  suite() { const long = 'x '.repeat(150); return { ok: digestAsk('summarize this transcript: ' + long).kind === 'text' && digestAsk('summarize https://tilvids.com/w/c3c07e95-5a0a-4997-9a14-6d8979e03e9f').kind === 'url' && digestAsk('what did this video teach?').kind === 'ask' && digestAsk('what did you learn today') === null && digestAsk('play a video about black holes') === null }; },
};

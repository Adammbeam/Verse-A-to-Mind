// Pure helpers for turning a recording's captions or transcript into ordered single-action steps (ask-19650).
// Nothing is uploaded or stored on a server; saved steps stay only in this browser's routines store when requested.
import { captionText } from './digest.js';

export const MIN_STEPS = 3;
export const MAX_STEPS = 12;

const cleanStep = (s) => String(s || '')
  .replace(/^(?:step\s*\d+[:.)\-]?\s*|\d+[.)\-:]\s+|[-*\u2022]\s+)/i, '')
  .replace(/^(?:first|second|third|fourth|next|then|after\s+that|afterwards|finally|lastly|now|also),?\s+/i, '')
  .replace(/[,;:\s]+$/, '')
  .replace(/\s+/g, ' ')
  .trim()
  .slice(0, 160);

const normalizeLines = (raw) => {
  const s = String(raw || '').replace(/\r/g, '').trim();
  if (!s) return [];
  if (/^WEBVTT/im.test(s) || /-->/.test(s)) {
    const out = [];
    for (let line of s.split('\n')) {
      line = line.trim();
      if (!line || /^WEBVTT/.test(line) || /^\d+$/.test(line) || /-->/.test(line) || /^(NOTE|STYLE|REGION)\b/.test(line) || /^(Kind|Language):/.test(line)) continue;
      line = line.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/\s+/g, ' ').trim();
      if (line && line !== out[out.length - 1]) out.push(line);
    }
    return out.length ? out : (captionText(s) ? [captionText(s)] : []);
  }
  return s.split('\n').map((l) => l.replace(/<[^>]+>/g, '').trim()).filter(Boolean);
};

/**
 * Extract 1..MAX_STEPS (targeting 3..12 when the source describes multiple actions) ordered single-action steps.
 * Pure over text; strips VTT/SRT timestamps and tags, deduplicates case-insensitively.
 */
export function stepsFromText(raw, opts = {}) {
  const max = Math.max(1, Math.min(MAX_STEPS, Number(opts.max) || MAX_STEPS));
  const lines = normalizeLines(raw);
  const candidates = [];
  for (const line of lines) {
    const bySentence = line.split(/(?<=[.!?])\s+/).filter(Boolean);
    for (const part of bySentence) {
      const clauses = part.split(/\s*;\s+|\s*,\s*(?:(?:and\s+)?then|next|after\s+that|finally)\s+|\s+\band\s+then\s+/i);
      for (const c of clauses) candidates.push(c);
    }
  }
  const seen = new Set();
  const unique = [];
  for (const cand of candidates) {
    const step = cleanStep(cand);
    const key = step.toLowerCase().replace(/[.!?]+$/, '');
    if (step.length < 4 || seen.has(key)) continue;
    seen.add(key);
    unique.push(step);
  }
  const steps = unique.slice(0, max);
  return { steps, count: steps.length, capped: unique.length > max };
}

/** Clean a routine name from user text ("save as my morning deploy") or short label input. Pure. */
export function routineNameFromText(raw, fallback = 'recording') {
  const s = String(raw || '').trim().toLowerCase();
  const m = /(?:save|call|name|keep)\s+(?:this|these|steps|it)?\s*(?:as\s+)?my\s+([a-z][a-z0-9' -]{1,30})/i.exec(s);
  if (!m && (!s || s.length > 40 || /[\n.!?]/.test(s))) return fallback;
  const base = (m ? m[1] : s).replace(/\s+routine$/, '').replace(/[^a-z0-9' -]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 30);
  return base || fallback;
}

/**
 * Read a local recording or caption file strictly on-device (no upload).
 * Accepts .vtt/.srt/.txt captions directly, or uses optional local extractTrackText / speechToText hooks for video files.
 */
export async function readRecordingLocally(file, opts = {}) {
  if (!file) return { ok: false, mode: 'none', text: '', note: 'Choose a video or caption file on this device.' };
  const name = String(file.name || '').toLowerCase();
  const type = String(file.type || '').toLowerCase();
  if (/\.(?:vtt|srt|txt)$/i.test(name) || type.startsWith('text/')) {
    const raw = typeof file.text === 'function' ? await file.text() : '';
    const text = captionText(raw).trim() || String(raw || '').trim();
    return text
      ? { ok: true, mode: 'captions', text, note: '' }
      : { ok: false, mode: 'none', text: '', note: 'That file had no readable caption text.' };
  }
  if (type.startsWith('video/') || /\.(?:mp4|webm|mov|m4v|mkv|avi)$/i.test(name)) {
    if (typeof opts.extractTrackText === 'function') {
      const track = String((await opts.extractTrackText(file)) || '').trim();
      if (track) return { ok: true, mode: 'captions', text: captionText(track) || track, note: '' };
    }
    if (typeof opts.speechToText === 'function') {
      const spoken = String((await opts.speechToText(file)) || '').trim();
      if (spoken) return { ok: true, mode: 'speech', text: captionText(spoken) || spoken, note: '' };
    }
    return {
      ok: false,
      mode: 'none',
      text: '',
      note: 'No captions or browser speech-to-text available for this video. Paste the captions or transcript below — nothing is uploaded.',
    };
  }
  return {
    ok: false,
    mode: 'none',
    text: '',
    note: 'Pick a local video file (.mp4/.webm) or caption file (.vtt/.srt/.txt), or paste the captions below.',
  };
}

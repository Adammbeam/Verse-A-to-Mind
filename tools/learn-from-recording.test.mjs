// ask-19650: Learn a task by watching a recording — turn captions/transcripts into 3..12 ordered steps
// and save them as a local routine without uploading video frames. Run: node --test tools/learn-from-recording.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stepsFromText, routineNameFromText, readRecordingLocally, MAX_STEPS } from '../void-live-deploy/lib/steps-from-text.js';
import { saveSteps, load, routineAsk, MAX_ASKS } from '../void-live-deploy/lib/routines.js';
import { digestAsk } from '../void-live-deploy/skills/digest.js';

const mem = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

test('stepsFromText extracts ordered steps from VTT captions without timings, tags or duplicates', () => {
  const vtt = [
    'WEBVTT',
    '',
    '1',
    '00:00:01.000 --> 00:00:03.000',
    '<c>Open the project settings page</c>',
    '',
    '2',
    '00:00:03.000 --> 00:00:05.000',
    'Open the project settings page',
    '',
    '3',
    '00:00:06.000 --> 00:00:08.000',
    'Next, turn on automatic backups',
    '',
    '4',
    '00:00:09.000 --> 00:00:11.000',
    'Finally, click Save changes',
  ].join('\n');
  const out = stepsFromText(vtt);
  assert.deepEqual(out.steps, [
    'Open the project settings page',
    'turn on automatic backups',
    'click Save changes',
  ]);
  assert.equal(out.capped, false);
});

test('stepsFromText splits prose with sequential cues and caps at MAX_STEPS (12)', () => {
  const prose = 'First, open the CSV file. Then map the email column; next verify preview rows, and then click Export contacts.';
  const out = stepsFromText(prose);
  assert.equal(out.count, 4);
  assert.deepEqual(out.steps, [
    'open the CSV file.',
    'map the email column',
    'verify preview rows',
    'click Export contacts.',
  ]);

  const many = Array.from({ length: 16 }, (_, i) => `${i + 1}. Do distinct step number ${i + 1}`).join('\n');
  const capped = stepsFromText(many);
  assert.equal(capped.count, MAX_STEPS);
  assert.equal(capped.capped, true);
  assert.equal(stepsFromText('').count, 0);
});

test('readRecordingLocally reads caption files locally and explains plainly when a video lacks captions or speech-to-text', async () => {
  const captionFile = { name: 'demo.vtt', type: 'text/vtt', text: async () => 'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nOpen the file menu' };
  const capRes = await readRecordingLocally(captionFile);
  assert.equal(capRes.ok, true);
  assert.equal(capRes.mode, 'captions');
  assert.match(capRes.text, /Open the file menu/);

  const rawVideo = { name: 'walkthrough.webm', type: 'video/webm' };
  const vidRes = await readRecordingLocally(rawVideo);
  assert.equal(vidRes.ok, false);
  assert.equal(vidRes.mode, 'none');
  assert.match(vidRes.note, /No captions or browser speech-to-text/i);
  assert.match(vidRes.note, /nothing is uploaded/i);

  const sttRes = await readRecordingLocally(rawVideo, { speechToText: async () => 'Open panel. Click apply.' });
  assert.equal(sttRes.ok, true);
  assert.equal(sttRes.mode, 'speech');
});

test('saveSteps saves up to 12 steps cleanly into routines without breaking legacy MAX_ASKS', () => {
  const ls = mem();
  assert.equal(MAX_ASKS, 4);
  assert.equal(routineNameFromText('save as my morning deploy'), 'morning deploy');
  assert.equal(routineNameFromText('Open the folder. Click run.'), 'recording');

  const steps = Array.from({ length: 8 }, (_, i) => `step ${i + 1}`);
  const saved = saveSteps(ls, 'Morning Deploy', steps, '2026-12-09');
  assert.equal(saved.name, 'morning deploy');
  assert.equal(saved.steps.length, 8);
  const all = load(ls);
  assert.equal(all['morning deploy'].asks.length, 8);
  assert.deepEqual(routineAsk('my morning deploy', all), { kind: 'run', name: 'morning deploy' });
});

test('digestAsk routes recording-to-steps prompts without breaking digest negatives', () => {
  const s1 = digestAsk('turn this into steps: Open folder. Next, run build.');
  assert.equal(s1.kind, 'steps');
  assert.match(s1.text, /Open folder/);
  assert.equal(digestAsk('learn steps from recording').kind, 'steps');
  assert.equal(digestAsk('what did you learn today'), null);
  assert.equal(digestAsk('play a video about black holes'), null);

  const skillSrc = readFileSync(new URL('../void-live-deploy/skills/digest.js', import.meta.url), 'utf8');
  assert.match(skillSrc, /Save as my routine/);
  assert.match(skillSrc, /nothing is uploaded/i);
});

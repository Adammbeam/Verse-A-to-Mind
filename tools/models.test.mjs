// node --test tools/models.test.mjs: the model names live in void-live-deploy/lib/models.js and nowhere else.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import { models, PATHS, PATH_MODELS, FREE_MODEL, PAID_MODEL, EMBED_MODEL } from '../void-live-deploy/lib/models.js';
import * as router from '../void-live-deploy/lib/router.js';
import { MODEL as reviewModel } from '../void-live-deploy/lib/review-api.js';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', 'void-live-deploy');

test('every path resolves to a Workers AI model', () => {
  assert.deepEqual([...PATHS].sort(), ['agent', 'answer', 'art', 'coder', 'digest', 'figurescript', 'imagewords', 'merge', 'review', 'translate', 'vision', 'voice', 'watch', 'hear', 'will', 'unbidden', 'trace'].sort());
  for (const p of PATHS) assert.match(models(p), /^@cf\/[\w.-]+\/[\w.-]+$/, p);
  assert.throws(() => models('nope'));
  // a path may run on the bake-off's winner (PATH_MODELS, tools/model-switch.mjs); FREE_MODEL stays the fallback and a real model id
  for (const p of PATHS) assert.equal(models(p), PATH_MODELS[p], p);
  assert.match(FREE_MODEL, /^@cf\/[\w.-]+\/[\w.-]+$/);
});

test('the router and the review API take their models from models.js', () => {
  assert.equal(router.DEFAULT_MODEL, models('answer'));
  assert.equal(router.PAID_MODEL, PAID_MODEL);
  assert.equal(router.EMBED_MODEL, EMBED_MODEL);
  assert.equal(reviewModel, models('review'));
});

test('no other file names a Workers AI model in a string', () => {
  const hits = [];
  const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) { if (f.name !== 'node_modules') walk(p); continue; }
    if (!/\.(js|mjs|html)$/.test(f.name) || p.endsWith(path.join('lib', 'models.js'))) continue;
    if (/['"`]@cf\/[\w-]+\/[\w.-]+['"`]/.test(fs.readFileSync(p, 'utf8'))) hits.push(path.relative(root, p));
  } };
  walk(root);
  assert.deepEqual(hits, [], 'name models in lib/models.js, not here');
});

import { GEMINI_MODELS, GEMINI_RETIRED, geminiUrl } from '../void-live-deploy/lib/models.js';
test('Gemini models are named in models.js only, none is retired, and a retired name never appears anywhere in the code', () => {
  assert.ok(GEMINI_MODELS.length >= 2 && GEMINI_MODELS.every((m) => /^gemini-[\d.]+-flash-lite$/.test(m) && !GEMINI_RETIRED.test(m)));
  for (const r of ['gemini-2.0-flash', 'gemini-2.0-flash-lite', 'gemini-1.5-pro', 'gemini-2.5-flash', 'gemini-pro']) assert.match(r, GEMINI_RETIRED, r);
  for (const ok of ['gemini-2.5-flash-lite', 'gemini-3.5-flash-lite']) assert.doesNotMatch(ok, GEMINI_RETIRED, ok);
  assert.equal(geminiUrl('m'), 'https://generativelanguage.googleapis.com/v1beta/models/m:generateContent');
  const repo = path.resolve(root, '..'), hits = [], named = [];
  const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) { if (!['node_modules', 'archive', '.git', 'drafts'].includes(f.name)) walk(p); continue; }
    if (!/\.(js|mjs|html)$/.test(f.name)) continue;
    const text = fs.readFileSync(p, 'utf8'), rel = path.relative(repo, p);
    if (GEMINI_RETIRED.test(text) && !/models\.test\.mjs$|lib[\\/]models\.js$/.test(rel)) hits.push(rel);
    if (/['"`]gemini-[\d.]+-[\w.-]+['"`]/.test(text) && !/models\.test\.mjs$|lib[\\/]models\.js$|ai-gateway\.test\.mjs$|answer-judge\.test\.mjs$/.test(rel)) named.push(rel);
  } };
  walk(path.join(repo, 'tools')); walk(root);
  assert.deepEqual(hits, [], 'a retired Gemini model is named in: ' + hits.join(', '));
  assert.deepEqual(named, [], 'name Gemini models in void-live-deploy/lib/models.js only: ' + named.join(', '));
});

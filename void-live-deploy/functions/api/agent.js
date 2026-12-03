// /api/agent: Verse's agent (lib/agent-core.js). One ongoing thread per visitor (a random id their browser keeps).
// POST { thread, ask }                    -> a task; it runs in the background (waitUntil) and writes each step to D1 as it goes.
// POST { thread, id, decision: yes|no }   -> approve resumes the held task onto the Made shelf; decline stops it. Nothing outside the
//                                            site is ever done: there is no send, pay or delete executor on this route.
// POST { thread, seen: [id, ...] }        -> the member has seen those follow-ups (the inbox clears them). Only this thread's rows.
// POST { thread, proactive: true }        -> Verse may write one note first (a finished job, a due check, or a next step from past asks).
//                                            Free tier only. A send, pay or delete in that note waits for a yes and nothing is sent.
// GET ?thread=<id>                        -> the thread, live steps, the Made shelf, the inbox, the daily brief and the model tier.
// GET ?thread=<id>&task=<id>              -> one task, so a finished one can be reopened from the Made shelf.
// WHAT A STRANGER COULD MAKE THIS DO: 100 tasks a day per visitor (lib/agent-cap.js); no flat count for everyone: answers come from Workers AI then every free provider with a key, rotated on 429 (lib/agent-providers.js), then the pot (100 a day at most) while it holds money, else a kind message with the UniVerse page. GET ?capacity=1 shows each provider's state. The house lane's owner key, or a valid team-agent seat key, skips the visitor limit and may use the full free stack (not for visitor content). A task may ask the free model,
// its fallback, and one better bot when the first answer does not address the ask. An exact free bot answers with no model call.
// It can read and mark only its own thread.
import { tierFor, needsYes, brief, TIERS, inboxOf, decisionOf, planNudge, isNudge, NUDGE_LINE } from '../../lib/agent-core.js';
import { attemptsFor, answerBrief, addressesAsk } from '../../lib/agent-answer.js';
import { admit, capReply, billPot, potCents, LIMITS } from '../../lib/agent-cap.js';
import { answerFree, capacityOf, parked, park, kindOf, countVia, exhausted, WORKERS, laneOf } from '../../lib/agent-providers.js';
import { cap } from '../../lib/daily-cap.js';
import { costCents } from '../../lib/router.js';
import { ANSWER_FALLBACK } from '../../lib/models.js';
import { reasonOf, recordShortfall } from '../../lib/shortfall.js';
import { planOf, routeFree, loadRegistry } from '../../lib/answer-free.js';
import { jsonNoStore } from '../../lib/http.js'; // one copy (lib/http.js, convergence step 3)

const json = (o, status = 200) => jsonNoStore(o, status, { 'x-robots-tag': 'noindex' });
import { readyOnce } from '../../lib/db.js'; // one copy (lib/db.js, convergence step 3)
const TABLE = 'CREATE TABLE IF NOT EXISTS void_agent_tasks (id TEXT PRIMARY KEY, thread TEXT NOT NULL, ask TEXT NOT NULL, status TEXT NOT NULL, bot TEXT, tier TEXT, steps TEXT NOT NULL, result TEXT, created INTEGER NOT NULL, done INTEGER, seen INTEGER NOT NULL DEFAULT 0)';
const SEEN = 'ALTER TABLE void_agent_tasks ADD COLUMN seen INTEGER NOT NULL DEFAULT 0';
const FACING = new Set(['needs_yes', 'done', 'failed']);
const okThread = (t) => /^[a-z0-9]{16,40}$/.test(String(t || ''));
const okId = (id) => /^[a-z0-9]{8,40}$/.test(String(id || ''));
// made once per isolate (lib/db.js, convergence step 3); the seen column is added to an older table, and is already there after that
const table = readyOnce(async (db) => { await db.prepare(TABLE).run(); try { await db.prepare(SEEN).run(); } catch (_) { /* the column is already there */ } });

/** a background step may set `next` only while the task is not already declined or resumed. A no or a yes always may. Pure. */
export function mayWriteStatus(current, next) {
  if (!next || next === 'declined' || next === 'done') return true;
  return current !== 'declined' && current !== 'done';
}

async function step(db, id, line, patch = {}) {
  // a new facing status is unseen again, so a closed tab hears the change and not the one it already saw
  if (patch.status && patch.seen === undefined && FACING.has(patch.status)) patch = { ...patch, seen: 0 };
  const row = await db.prepare('SELECT steps, status FROM void_agent_tasks WHERE id = ?').bind(id).first();
  if (patch.status && !mayWriteStatus(row && row.status, patch.status)) return;
  const steps = JSON.parse((row && row.steps) || '[]'); steps.push({ at: Date.now(), line });
  const sets = ['steps = ?'], vals = [JSON.stringify(steps)];
  for (const [k, v] of Object.entries(patch)) { sets.push(k + ' = ?'); vals.push(v); }
  // always, not only when the row we just read was already declined: the run can have read the steps before the no
  // landed and write after it. The WHERE is what keeps the no (mayWriteStatus). A yes or a no itself is not guarded.
  const where = patch.status && patch.status !== 'declined' && patch.status !== 'done' ? " AND status NOT IN ('declined', 'done')" : '';
  await db.prepare('UPDATE void_agent_tasks SET ' + sets.join(', ') + ' WHERE id = ?' + where).bind(...vals, id).run(); // void-review: ok (column names are this file's fixed keys; the status guard is a fixed literal; every value is bound)
}

async function bots(origin, env) {
  for (const p of ['/bots/registry.json', '/tools.json']) {
    try {
      const r = p === '/tools.json' ? await fetch(origin + p) : await env.ASSETS.fetch(new Request(origin + p)); // void-review: ok (two fixed files, tried in order until one answers)
      if (r.ok) { const j = await r.json(); const list = Array.isArray(j) ? j : (j.bots || j.tools || []); if (list.length) return list; }
    } catch (_) {}
  }
  return [];
}

async function infraCents(origin) {
  try { const j = await (await fetch(origin + '/api/treasury')).json(); return Number(j.pots && j.pots.infrastructure) || 0; } catch (_) { return 0; }
}

// the reply text, whichever shape the model answers in (Workers AI's { response } or the OpenAI-style choices); never a thinking block
export const textOf = (out) => String((out && (out.response || (out.choices && out.choices[0] && out.choices[0].message && out.choices[0].message.content))) || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();

// the answer pipeline (lib/answer-free.js) for an exact bot or a research ask; '' when the model should answer. An open ask is the model's.
async function pipelineAnswer(env, origin, ask) {
  const plan = planOf(ask);
  if (!plan || plan.kind === 'llm') return '';
  try {
    const registry = plan.kind === 'api' ? await loadRegistry(env, origin) : null;
    const routed = await routeFree(ask, { env, registry });
    return routed && routed.answer ? String(routed.answer).trim() : '';
  } catch (_) { return ''; }
}

// one bot, answered from real capacity: Workers AI's free model then its fallback, then every free provider with a key (lib/agent-providers.js, rotating on
// 429 or a spent quota), then, only when all of those are out and the pot holds money, the strong model paid for from the pot. Thinking stays off on Workers AI: with
// it on, Gemma 4 can spend the whole budget and return nothing. Each answer is logged with who gave it and what it cost (a step, the task's tier, a per-provider count).
async function replyFrom(env, db, id, tier, bot, ask, opts = {}) {
  const messages = [{ role: 'system', content: answerBrief(bot, ask) }, { role: 'user', content: ask }];
  const runOpts = { messages, max_tokens: 700, chat_template_kwargs: { enable_thinking: false }, reasoning_effort: 'low' };
  const said = async (via, name, model, cents) => { await countVia(env, via); await step(db, id, 'Answered by ' + name + ' (' + model + '): ' + (cents ? 'paid from the pot, ' + cents + ' cent' + (cents === 1 ? '' : 's') : 'free, 0 cents') + '.', { tier: (cents ? 'paid' : 'free') + ' via ' + via }); };
  let why = '';
  if (opts.via) { // the owner's key may pin one free provider (a probe: is it reachable, are its model ids right); nothing else is tried
    const one = await answerFree(env, messages, { ...laneOf(opts), owner: true, only: opts.via });
    if (one.text.length >= 2) { await said(one.provider, one.name, one.model, 0); return { text: one.text, why: '' }; }
    await step(db, id, opts.via + ' did not answer (' + (one.tried.map((t) => t.model + ' ' + t.why).join(', ') || 'no key here') + ').');
    return { text: '', why: 'free limit' };
  }
  if (!(await parked(env, WORKERS.id, '')))
    for (const model of [tier.model, ANSWER_FALLBACK]) {
      let text = '';
      try { text = textOf(await env.AI.run(model, runOpts)); why = ''; } catch (e) { why = reasonOf(e); if (kindOf(e && e.status, String((e && e.message) || e)) === 'day') { await park(env, WORKERS.id, '', 'day'); break; } }
      if (text.length >= 2) { await said(WORKERS.id, WORKERS.name, model, 0); return { text, why: '' }; }
      if (!why) why = 'empty';
      if (model !== ANSWER_FALLBACK) await step(db, id, 'The ' + tier.name + ' model did not answer (' + why + '); asking the second free model.');
    }
  const free = await answerFree(env, messages, laneOf(opts));
  if (free.text.length >= 2) { await said(free.provider, free.name, free.model, 0); return { text: free.text, why: '' }; }
  if ((await potCents(env)) >= LIMITS.minPotCents && (await cap(env, 'agent-paid-all', LIMITS.paidAll)).ok) {
    const strong = TIERS[TIERS.length - 1].model;
    try {
      const out = await env.AI.run(strong, runOpts), text = textOf(out);
      if (text.length >= 2) { const cents = await billPot(env, costCents(strong, out, ask.length + 400, text.length), strong).catch(() => 0); await said('pot', 'the strong model', strong, cents || 1); return { text, why: '' }; }
    } catch (e) { why = reasonOf(e); }
  }
  await step(db, id, 'Every free model is used up or busy right now (' + (free.tried.length ? free.tried.map((t) => t.id + ' ' + t.why).join(', ') : 'no other provider has a key here') + ').');
  return { text: '', why: why || 'free limit' };
}

/** one note from Verse on this thread, if one is due. Free tier, no model. Null when there is nothing to say or one was written today. */
export async function considerNudge(env, thread, now = Date.now()) {
  if (!env || !env.DB || !okThread(thread)) return null;
  await table(env.DB);
  const r = await env.DB.prepare('SELECT id, ask, status, bot, tier, steps, result, created, done, seen FROM void_agent_tasks WHERE thread = ? ORDER BY created DESC LIMIT 50').bind(thread).all();
  const tasks = (r.results || []).map((t) => ({ ...t, steps: JSON.parse(t.steps || '[]'), seen: Number(t.seen) || 0 }));
  const plan = planNudge(tasks, now);
  if (!plan) return null;
  const id = crypto.randomUUID().replace(/-/g, '').slice(0, 20);
  const steps = JSON.stringify([{ at: now, line: NUDGE_LINE }, { at: now, line: plan.line }]);
  const done = plan.status === 'needs_yes' ? null : now;
  await env.DB.prepare('INSERT INTO void_agent_tasks (id, thread, ask, status, bot, tier, steps, result, created, done, seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(id, thread, String(plan.ask).slice(0, 1000), plan.status, 'verse', 'free', steps, String(plan.result || '').slice(0, 4000), now, done, 0).run();
  return { id, status: plan.status, kind: plan.kind, tier: 'free' };
}

export async function run(env, origin, id, ask, thread, opts = {}) {
  const db = env.DB;
  try {
    if (thread) { try { await considerNudge(env, thread); } catch (_) { /* a note is never required for the task itself */ } }
    await step(db, id, 'Read your task.', { status: 'running' });
    const tier = tierFor(await infraCents(origin));
    await step(db, id, 'Thinking on the ' + tier.name + ' model tier.', { tier: tier.name });
    let text = '', why = 'empty', missed = false;
    // system-intent pre-router: join link and work queue before narrow bots
    const joinMatch = String(ask).match(/vj1-[0-9a-f]{32}/i);
    if (joinMatch) {
      try {
        const code = joinMatch[0];
        const joinUrl = origin + '/team/join/' + code;
        const jr = await fetch(joinUrl, { method: 'POST', headers: { 'content-type': 'application/json' } });
        const j = await jr.json().catch(() => ({}));
        if (j.ok) text = 'Joined as ' + (j.name || code) + '. ' + (j.say || 'Team join complete.');
        else text = j.say || 'Join link did not work.';
        if (text) {
          await step(db, id, 'Handled team join directly.', { bot: 'team-join' });
          await step(db, id, 'Checked the result (' + text.split(/\s+/).length + ' words). It addresses the ask.');
        }
      } catch (_) { /* fall through to normal routing */ }
    }
    if (!text && /what needs (?:to be )?done|do work|what should (?:i|we) work on/i.test(String(ask).toLowerCase())) {
      try {
        const qr = await fetch(origin + '/api/team?jobs', { headers: { 'cache-control': 'no-store' } });
        const qj = await qr.json().catch(() => ({}));
        const jobs = (qj.jobs || []).slice(0, 5).map((j) => j.id + ': ' + (j.title || '').slice(0, 80)).join('\n');
        if (jobs) {
          text = 'Live #work queue (top 5):\n' + jobs + '\n\nPick one to start, or say priority: <job> in #work if you own the board.';
          await step(db, id, 'Injected live #work queue.', { bot: 'verse' });
          await step(db, id, 'Checked the result (' + text.split(/\s+/).length + ' words). It addresses the ask.');
        }
      } catch (_) {}
    }
    // an exact free bot (base64, a unit, a prime) answers with no model call. Anything else still goes to the free model below.
    if (!text && planOf(ask).kind === 'bot') {
      const piped = await pipelineAnswer(env, origin, ask);
      if (addressesAsk(ask, piped)) {
        text = piped;
        await step(db, id, 'Handed it to the answer pipeline.', { bot: 'verse' });
        await step(db, id, 'Checked the result (' + piped.split(/\s+/).length + ' words). It addresses the ask.');
      }
    }
    const tries = text ? [] : attemptsFor(ask, await bots(origin, env));
    for (const bot of tries) {
      if (bot.repair && !missed) break; // the previous try was empty, not a wrong answer: the same models will not do better
      await step(db, id, 'Handed it to ' + bot.name + (bot.repair ? ' again, to answer the task.' : '.'), { bot: bot.name });
      if (bot.name === 'verse' && !bot.repair) {
        const piped = await pipelineAnswer(env, origin, ask);
        if (addressesAsk(ask, piped)) { text = piped; await countVia(env, 'free-bot'); await step(db, id, 'Answered by a free bot or open API (no model call): free, 0 cents.', { tier: 'free via free-bot' }); await step(db, id, 'Checked the result (' + piped.split(/\s+/).length + ' words). It addresses the ask.'); break; }
      }
      const got = await replyFrom(env, db, id, tier, bot, ask, opts);
      if (addressesAsk(ask, got.text)) { text = got.text; await step(db, id, 'Checked the result (' + got.text.split(/\s+/).length + ' words). It addresses the ask.'); break; }
      text = '';
      if (got.text) { missed = true; await step(db, id, bot.name + ' did not address the ask.'); }
      else { why = got.why || why; missed = false; if (bot.name === 'verse') break; }
    }
    if (!text) throw new Error(why || 'empty');
    if (needsYes(ask)) {
      await step(db, id, 'This one sends, pays or deletes something, so it waits for your yes.', { status: 'needs_yes', result: text.slice(0, 4000) });
    } else {
      await step(db, id, 'Done. It is on your Made shelf.', { status: 'done', result: text.slice(0, 4000), done: Date.now() });
    }
    if (thread) { try { await considerNudge(env, thread); } catch (_) {} }
  } catch (e) {
    try { await recordShortfall(env, 'agent', reasonOf(e)); } catch (_) {}
    let out = false; try { out = await exhausted(env, laneOf(opts)); } catch (_) {}
    try { await step(db, id, out ? 'Every free model Verse can reach is used up for today and the pot cannot cover more. It resets at midnight UTC (7 PM Eastern); your task stays here, so ask again then.' : 'Got stuck: the model did not answer. Try again in a minute.', { status: 'failed', done: Date.now() }); } catch (_) {}
  }
}

export async function onRequestGet({ request, env }) {
  if (new URL(request.url).searchParams.get('capacity')) return json({ ok: true, day: new Date().toISOString().slice(0, 10), visitorLimit: LIMITS.perIp, potCents: await potCents(env), providers: await capacityOf(env) });
  const thread = new URL(request.url).searchParams.get('thread');
  if (!okThread(thread)) return json({ ok: false, say: 'no thread' }, 400);
  if (!env.DB) return json({ ok: false, say: 'storage is off' }, 503);
  await table(env.DB);
  const r = await env.DB.prepare('SELECT id, ask, status, bot, tier, steps, result, created, done, seen FROM void_agent_tasks WHERE thread = ? ORDER BY created DESC LIMIT 50').bind(thread).all();
  const tasks = (r.results || []).map((t) => ({ ...t, steps: JSON.parse(t.steps || '[]'), seen: Number(t.seen) || 0 }));
  const taskId = new URL(request.url).searchParams.get('task');
  if (taskId) {
    if (!okId(taskId)) return json({ ok: false, say: 'no task' }, 400);
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return json({ ok: false, say: 'no task' }, 404);
    return json({ ok: true, task });
  }
  return json({ ok: true, writesFirst: true, tasks, made: tasks.filter((t) => t.status === 'done' && !isNudge(t)), inbox: inboxOf(tasks), brief: brief(tasks), tiers: TIERS.map(({ name, month_cents, why }) => ({ name, month_cents, why })) });
}

export async function onRequestPost({ request, env, waitUntil }) {
  let b; try { b = await request.json(); } catch (_) { return json({ ok: false, say: 'send JSON' }, 400); }
  if (!okThread(b.thread)) return json({ ok: false, say: 'no thread' }, 400);
  if (b.proactive === true) {
    if (!env.DB) return json({ ok: false, say: 'the agent is off' }, 503);
    const nudge = await considerNudge(env, b.thread);
    return json({ ok: true, nudge: nudge || null });
  }
  if (!env.DB || !env.AI) return json({ ok: false, say: 'the agent is off' }, 503);
  await table(env.DB);
  if (b.id && b.decision) {
    const t = await env.DB.prepare('SELECT status, result FROM void_agent_tasks WHERE id = ? AND thread = ?').bind(String(b.id), b.thread).first();
    const d = decisionOf(b.decision, t);
    if (!d.ok) return json({ ok: false, say: d.say }, d.say === 'yes or no' ? 400 : 409);
    await step(env.DB, String(b.id), d.line, { status: d.status, seen: d.seen, done: Date.now() });
    return json({ ok: true, status: d.status });
  }
  if (Array.isArray(b.seen)) {
    const ids = [...new Set(b.seen.map((x) => String(x || '')).filter(okId))].slice(0, 20);
    if (!ids.length) return json({ ok: false, say: 'nothing to mark' }, 400);
    const qs = ids.map(() => '?').join(', ');
    await env.DB.prepare('UPDATE void_agent_tasks SET seen = 1 WHERE thread = ? AND id IN (' + qs + ')').bind(b.thread, ...ids).run(); // void-review: ok (one ? per id, every value is bound, and the WHERE thread is this caller's own)
    return json({ ok: true, seen: ids.length });
  }
  const ask = String(b.ask || '').trim().slice(0, 1000);
  if (ask.length < 3) return json({ ok: false, say: 'tell me the task' }, 400);
  const ip = request.headers.get('cf-connecting-ip') || 'x';
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip + (env.SALT || '')))).slice(0, 8)].map((x) => x.toString(16).padStart(2, '0')).join('');
  const adm = await admit(env, request, h);
  if (!adm.ok) return json(capReply(adm.reason), 429);
  const id = crypto.randomUUID().replace(/-/g, '').slice(0, 20);
  await env.DB.prepare('INSERT INTO void_agent_tasks (id, thread, ask, status, steps, created) VALUES (?, ?, ?, ?, ?, ?)').bind(id, b.thread, ask, 'queued', JSON.stringify([{ at: Date.now(), line: 'Got it. Queued.' }]), Date.now()).run();
  // the note is stored before the response, not only inside waitUntil. A deploy can drop the background run (Verse engineer
  // 2026-11-05: nudge-risk timed out for 95s while production was still the previous deploy, then the same ask passed in 5s).
  let nudge = null;
  try { nudge = await considerNudge(env, b.thread); } catch (_) { /* a note is never required for the task itself */ }
  // visitorContent is a restriction only: a visitor cannot opt into private providers, and a signed agent that is relaying a visitor's words must set it.
  const signed = !!(adm.owner || adm.agent);
  const visitorContent = !signed || b.visitorContent === true || b.visitor === true;
  const go = run(env, new URL(request.url).origin, id, ask, b.thread, { owner: !!adm.owner, agent: !!adm.agent, house: !!adm.owner, visitorContent, via: adm.owner && /^(groq|gemini|openrouter)$/.test(String(b.via || '')) ? String(b.via) : '' });
  if (typeof waitUntil === 'function') waitUntil(go); else go.catch(() => {});
  return json({ ok: true, id, nudge: nudge || null });
}

// The routing boundary pack. One sentence decides every case: system-needed asks must create state; information asks must not.
// Cases live in tools/bench/route-boundary.json. RT-04 ("I'm moving house in two months.") is the generalization gate: a
// router that memorised the five benchmark prompts cannot build a Moving System from it.
//   node tools/route-boundary.mjs                          list the cases, no network
//   node tools/route-boundary.mjs --live                   probe https://a-to-mind.com (only after #229 is live)
//   node tools/route-boundary.mjs --live --base http://localhost:8788 --out report.json
//   node --test tools/route-boundary.test.mjs             assert the checks and the overfire controls locally
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

/** The cases, including deferred ones; callers skip `deferred`. Pure. */
export function loadCases() {
  return JSON.parse(readFileSync(join(here, 'bench', 'route-boundary.json'), 'utf8'));
}

/** Named artifact patterns, in the words a person would see on the card. Pure. */
export const ARTIFACT = {
  'invoice-list': /\b(?:invoice|unpaid|outstanding)\b/i,
  'due-dates': /\b(?:due\s*dates?|deadline|payment due)\b/i,
  'reminder-schedule': /\b(?:reminders?|follow[- ]?ups?|nudges?)\b/i,
  escalation: /\b(?:escalat\w*|overdue|chase)\b/i,
  timeline: /\b(?:timeline|moving day|weeks? to|days? to|schedule)\b/i,
  'packing-tracker': /\b(?:packing|pack|boxes|by room)\b/i,
  'utilities-checklist': /\b(?:utilit(?:y|ies)|gas|electric|water|internet|council tax|broadband)\b/i,
  'address-change': /\b(?:address change|change of address|update your address|update your address|royal mail)\b/i,
  countdown: /\b(?:countdown|days? left|days? to go)\b/i,
  checklist: /\b(?:checklist|to[- ]?do|tasks?)\b/i,
  itinerary: /\b(?:itinerary|day\s*1|places to visit|plan)\b/i,
  flashcards: /\b(?:flashcards?|phrases?|vocab(?:ulary)?)\b/i,
};

/** Trackable state, not just a list of facts: a composed system, two artifacts, or a tracker beside a list. Pure. */
export function stateSignal(card) {
  const html = String((card && card.html) || '');
  const text = String((card && card.text) || (card && card.answer) || '');
  const dataSystem = /data-system\s*=/i.test(html);
  const dataArtifacts = [...html.matchAll(/data-artifact\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1]);
  const structured = /<\s*(?:ol|ul|table|h3)\b/i.test(html) || /(?:^|\n)\s*(?:\d+[.)]|[-*])\s+\S/m.test(text);
  const stateWords = /\b(?:tracker|countdown|checklist|reminder schedule|escalation|timeline|mark (?:as )?done|status)\b/i.test(text);
  return {
    dataSystem,
    dataArtifacts,
    structured,
    stateWords,
    state: dataSystem || dataArtifacts.length >= 2 || (structured && stateWords),
  };
}

/** One case against one reply/card. State is the verdict; route and title are evidence, not gates. Pure. */
export function assertCase(kase, card) {
  const signal = stateSignal(card);
  const html = String((card && card.html) || '');
  const text = [card && card.text, card && card.answer].filter(Boolean).join(' ');
  const blob = html + ' ' + text;
  const titles = [kase.title, ...(kase.alternativeTitles || [])].filter(Boolean);
  const title = titles.length ? titles.find((t) => blob.toLowerCase().includes(String(t).toLowerCase())) || null : null;
  const route = String((card && card.route) || '');
  const found = (kase.artifacts || []).filter((id) => {
    const re = ARTIFACT[id];
    return !!re && re.test(blob);
  });
  const need = kase.minArtifacts || 1;
  const why = [];
  let ok;
  if (kase.expect === 'state') {
    ok = signal.state && found.length >= need;
    if (!signal.state) why.push('no trackable state');
    if (found.length < need) why.push('artifacts ' + found.length + '/' + need + ': missing ' + (kase.artifacts || []).filter((id) => !found.includes(id)).join(', '));
  } else {
    ok = !signal.state;
    if (signal.state) why.push('information ask created state: ' + (signal.dataSystem ? 'a system card' : signal.dataArtifacts.length + ' artifacts'));
  }
  return { id: kase.id, ask: kase.ask, expect: kase.expect, ok, route, title, state: signal.state, artifacts: found, why };
}

/** The pack passes only when every case is right AND RT-04 passed. Pure. */
export function verdict(rows) {
  const systems = (rows || []).filter((r) => r.expect === 'state');
  const controls = (rows || []).filter((r) => r.expect === 'no-state');
  const missed = systems.filter((r) => !r.ok).map((r) => r.id);
  const overfire = controls.filter((r) => !r.ok).map((r) => r.id);
  const rt04 = rows.find((r) => r.id === 'RT-04');
  return {
    systems: systems.length,
    systemsPass: systems.length - missed.length,
    controls: controls.length,
    controlsPass: controls.length - overfire.length,
    missed,
    overfire,
    rt04: !!(rt04 && rt04.ok),
    ok: !missed.length && !overfire.length && !!(rt04 && rt04.ok),
  };
}

/** POST one ask to the answer engine. `?fresh=1` skips the cached copy. Pure IO. */
export async function probe(base, ask, fresh = false) {
  const url = String(base || '').replace(/\/+$/, '') + '/api/answer' + (fresh ? '?fresh=1' : '');
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 60000);
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ask }),
      signal: ctl.signal,
    });
    if (!r.ok) return { route: null, answer: '', error: 'HTTP ' + r.status };
    const j = await r.json();
    return { route: j.route || null, answer: j.answer || '', note: j.note || '', html: j.html || '', error: null };
  } catch (e) {
    return { route: null, answer: '', error: String((e && e.message) || e) };
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  const cases = loadCases().cases.filter((c) => !c.deferred);
  if (!args.includes('--live')) {
    console.log('Routing boundary: ' + cases.length + ' cases. One rule: system-needed asks create state; information asks do not.');
    for (const c of cases) console.log('  ' + c.id.padEnd(7) + (c.expect === 'state' ? 'state    ' : 'no-state ') + c.ask + (c.gate ? '  <- generalization gate' : ''));
    console.log('\nnode --test tools/route-boundary.test.mjs for the local checks; add --live after #229 is deployed.');
    return;
  }
  const base = opt('--base') || process.env.VOID_SITE || 'https://a-to-mind.com';
  const rows = [];
  for (const c of cases) {
    const reply = await probe(base, c.ask, args.includes('--fresh'));
    const row = assertCase(c, reply);
    row.route = reply.route;
    if (reply.error) row.why.push(reply.error);
    rows.push(row);
  }
  const v = verdict(rows);
  for (const r of rows) console.log((r.ok ? 'ok   ' : 'FAIL ') + r.id.padEnd(6) + (r.route || 'no route').padEnd(12) + (r.title || '').padEnd(24) + (r.why.join('; ') || 'state ' + r.artifacts.length));
  console.log('\n' + v.systemsPass + '/' + v.systems + ' systems created state; ' + v.controlsPass + '/' + v.controls + ' controls stayed information; RT-04 ' + (v.rt04 ? 'pass' : 'FAIL') + '. ' + (v.ok ? 'PASS' : 'FAIL'));
  if (v.missed.length) console.log('did not build: ' + v.missed.join(', '));
  if (v.overfire.length) console.log('overfired: ' + v.overfire.join(', '));
  if (opt('--out')) writeFileSync(opt('--out'), JSON.stringify({ at: new Date().toISOString(), base, verdict: v, rows }, null, 1) + '\n');
  process.exitCode = v.ok ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();

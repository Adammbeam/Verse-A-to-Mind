// cat-classify.js — Verse Cat Translator classifier. Pure, deterministic (no Math.random).
// Works on the fields cat-audio.js really produces. Four meanings, each with real recordings behind it (tools/cat-eval-set.json):
//   purr     a 20-30 Hz pulse train in the low-mid band (cat-audio's purr flag)
//   hiss     hiss, growl or fight noise: broadband and rough, short bursts, not steady machine noise, not periodic speech
//   demand   a meow made while waiting for food       } told apart by a 2-feature logistic model on a meow's length and
//   distress a meow made when alone / unsettled       } punchiness, fitted on CatMeows (see MEOW_MODEL)
// Anything that is none of these returns top: null ("No clear cat sound"): speech, music, TV and household noise must never
// become a cat result. Per-cat labels shift the food-vs-alone call for that cat only.

export const CLASSES = ['demand', 'distress', 'purr', 'hiss'];

// logit(food) = bias + sum w[i] * (x[i] - mu[i]) / sd[i], x = [ln(longest call s + 0.05), mean gap between calls s, loudness variation (RMS CV)].
// All three are scale-free (they do not depend on the microphone gain). Fitted on CatMeows food vs isolation meows, 20 cats;
// 5-fold leave-cats-out accuracy about 75% (tools/cat-eval.mjs prints the live numbers).
export const MEOW_MODEL = { bias: -0.135, w: [-0.797, 0.346, -0.323], mu: [-0.398, 0.014, 0.536], sd: [0.388, 0.073, 0.118] };

const MEANINGS = { demand: 'Wants food', distress: 'Uneasy or alone', purr: 'Content, purring', hiss: 'Warning: back off' };
const WHY = {
  demand: 'Meows like this are typical when a cat is waiting for food.',
  distress: 'Longer, more drawn-out meows are typical when a cat is alone or unsettled.',
  purr: 'A steady low rumble, about 25 purrs a second: contentment, sometimes asking for something.',
  hiss: 'Noisy, rough and sharp: a warning to back off.'
};
const CHECK = {
  demand: 'Food and water, then the usual routine.',
  distress: 'Company, the litter box, hiding, appetite, recent changes. Repeated yowling, hiding, not eating, straining, drooling or a sudden voice change: vet.',
  purr: 'Keep the moment going. Purring can also mean the cat wants something.',
  hiss: 'Give space. Do not approach until calm.'
};

const sigmoid = (x) => 1 / (1 + Math.exp(-x));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function isHiss(f) {
  const pureHiss = f.flatness >= 0.5 && f.hiShare >= 0.2 && f.centroidHz >= 3300 && f.zcr >= 0.15 && f.maxCallS <= 3;
  const growl = f.flatness >= 0.15 && f.flatness <= 0.35 && f.zcr >= 0.075 && f.zcr <= 0.2 && f.periodicShare <= 0.6 &&
    f.rmsCv >= 0.3 && f.voiced >= 1.5 && f.centroidHz <= 3000;
  return pureHiss || growl;
}
export function isMeow(f) {
  if (f.flatness > 0.3 || f.f0Med > 1100) return false;
  // a run of clearly periodic calls in the usual meow range
  if (f.f0Med >= 300 && f.periodicShare >= 0.45 && f.calls <= 5 && f.maxCallS <= 2.5) return true;
  // big or low-voiced cats (200-300 Hz) and noisy single meows pass only as ONE short call, so speech and TV cannot
  return f.f0Med >= 200 && f.periodicShare >= 0.3 && f.calls <= 2 && f.maxCallS <= 1.2;
}
const meowX = (f) => [Math.log(f.maxCallS + 0.05), f.gapS, f.rmsCv];

// per-cat shift in logit(food): label counts plus nearness to this cat's labelled meows. cat = { labels: [{ label, features }] }
function catShift(cat, f) {
  const ex = ((cat && cat.labels) || []).filter((e) => e.features && (e.label === 'demand' || e.label === 'distress'));
  if (ex.length < 3) return 0;
  const nF = ex.filter((e) => e.label === 'demand').length, nI = ex.length - nF, x = meowX(f), m = MEOW_MODEL;
  let wF = 0, wI = 0;
  for (const e of ex) {
    const y = meowX(e.features); let d2 = 0; for (let i = 0; i < 3; i++) d2 += ((x[i] - y[i]) / m.sd[i]) ** 2;
    const w = Math.exp(-d2 / 2);
    if (e.label === 'demand') wF += w; else wI += w;
  }
  return 0.5 * Math.log((nF + 1) / (nI + 1)) + 1.5 * ((wF - wI) / (wF + wI + 1));
}

function context(ctx) {
  let s = 0;
  if (ctx.has('feeding')) s += 1.2;
  if (ctx.has('door')) s += 0.3;
  if (ctx.has('night') || ctx.has('newperson') || ctx.has('litter')) s -= 0.6;
  return s;
}

const NONE = { top: null, meaning: 'No clear cat sound', why: '', check: '', conf: 0, alts: '', probs: {}, showBoth: false };

export function classify(f, ctx = new Set(), cat = null) {
  const c = ctx instanceof Set ? ctx : new Set(ctx || []);
  if (!f || (f.peak || 0) < 0.02 || (f.voiced || 0) < 0.15) return { ...NONE };
  let top, conf, probs, alts = '';
  if (f.purr) {
    top = 'purr'; conf = Math.round(clamp(55 + 3 * (f.purrPeakDb - 14), 55, 92)); probs = { purr: conf / 100 };
  } else if (isHiss(f)) {
    top = 'hiss'; conf = Math.round(clamp(60 + 40 * f.flatness, 60, 85)); probs = { hiss: conf / 100 };
  } else if (isMeow(f)) {
    const m = MEOW_MODEL, x = meowX(f);
    let z = m.bias + context(c) + catShift(cat, f);
    for (let i = 0; i < 3; i++) z += (m.w[i] * (x[i] - m.mu[i])) / m.sd[i];
    const p = sigmoid(z);
    top = p >= 0.5 ? 'demand' : 'distress';
    conf = Math.round(clamp(Math.max(p, 1 - p) * 100, 52, 90));
    probs = { demand: p, distress: 1 - p };
    alts = MEANINGS[top === 'demand' ? 'distress' : 'demand'];
  } else return { ...NONE };
  return { top, meaning: MEANINGS[top], why: WHY[top], check: CHECK[top], conf, alts, probs, showBoth: false };
}

export function resultWording(r) {
  if (!r || !r.top) return 'No clear cat sound';
  return r.meaning + ' · ' + r.conf + '%';
}
export const MEANING_LABELS = MEANINGS;

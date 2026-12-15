// cat-classify.js — rule + weights classifier for Verse Cat Translator. Pure.
// Classes: greeting, demand, attention, distress, chirp, purr, hiss.

export const CLASSES = ['greeting', 'demand', 'attention', 'distress', 'chirp', 'purr', 'hiss'];

export const BASE_WEIGHTS = {
  greeting: { voicedMax: 0.45, callsMax: 2, weight: 3 },
  demand: { voicedMin: 0.9, callsMin: 3, weight: 3 },
  attention: { callsMin: 2, voicedMin: 0.45, voicedMax: 1.4, weight: 3 },
  distress: { pitchMax: 380, voicedMin: 0.7, weight: 3 },
  chirp: { pitchMin: 650, voicedMax: 0.3, weight: 2 },
  purr: { purr: true, weight: 4 },
  hiss: { flatnessMin: 0.5, zcrMin: 0.15, periodicityMax: 0.5, weight: 4 }
};

const MEANINGS = {
  greeting: 'Greeting',
  demand: 'Wants food',
  attention: 'Wants attention',
  distress: 'Uneasy or uncomfortable',
  chirp: 'Friendly chirp',
  purr: 'Content purr',
  hiss: 'Warning: back off'
};

const WHY = {
  greeting: 'Short, light call, the classic hello.',
  demand: 'Longer or repeated calls aimed at a person usually mean food, a door, or a routine that is late.',
  attention: 'Repeated mid-length calls, often at night or from another room.',
  distress: 'Lower, longer vocalizing can mean stress, discomfort, or pain — context matters most here.',
  chirp: 'Short high sound, often at birds, toys, or a favorite person arriving.',
  purr: 'Steady low-frequency rumble; contentment, sometimes solicitation.',
  hiss: 'High, noisy, unvoiced warning — back off.'
};

const CHECK = {
  greeting: 'Say hi back, slow blink, let them come to you.',
  demand: 'Food and water, the door they are facing, then the usual routine.',
  attention: 'Go see what they are near; play or company usually ends it.',
  distress: 'Litter box, hiding, appetite, recent changes. Repeated yowling, hiding, not eating, straining, drooling, or a sudden voice change: vet.',
  chirp: 'Nothing needed — this is a good sound.',
  purr: 'Keep the moment going; purring can also mean solicitation.',
  hiss: 'Give space. Do not approach until calm.'
};

function sigmoid(x) { return 1 / (1 + Math.exp(-x)); }

function featureVector(f) {
  return [f.voiced, f.calls, f.pitch || 0, f.f0RangeSt || 0, f.flatness || 0, f.zcr || 0, f.purrStrength || 0, f.rmsDb || 0];
}

function dist(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; }
  return Math.sqrt(s);
}

function baseScores(f, context) {
  const s = {};
  for (const c of CLASSES) s[c] = 0;
  // greeting
  if (f.voiced < 0.45 && f.calls <= 2) s.greeting += 3;
  // chirp
  if ((f.pitch || 0) > 650) s.chirp += 2;
  if (f.voiced < 0.3) s.chirp += 2;
  // demand
  if (f.voiced > 0.9) s.demand += 3;
  if (f.calls >= 3) s.demand += 2;
  // distress
  if (f.pitch > 0 && f.pitch < 380 && f.voiced > 0.7) s.distress += 3;
  // attention
  if (f.calls >= 2 && f.voiced >= 0.45 && f.voiced <= 1.4) s.attention += 3;
  // purr
  if (f.purr) s.purr += 4;
  // hiss
  if ((f.flatness || 0) > 0.5 && (f.zcr || 0) > 0.15) s.hiss += 4;
  // context priors
  if (context.has('feeding')) s.demand += 3;
  if (context.has('door')) { s.demand += 2; s.attention += 1; }
  if (context.has('night')) { s.attention += 2; s.distress += 1; }
  if (context.has('newperson')) s.distress += 2;
  if (context.has('litter')) s.distress += 3;
  if (context.has('morning')) s.demand += 1;
  return s;
}

function softmax(scores) {
  const vals = CLASSES.map((c) => scores[c]);
  const max = Math.max(...vals);
  const exps = vals.map((v) => Math.exp(v - max));
  const sum = exps.reduce((a, b) => a + b, 0);
  const out = {};
  CLASSES.forEach((c, i) => { out[c] = exps[i] / sum; });
  return out;
}

// per-cat adjustment
function catAdjustment(cat, f, context) {
  const adj = {};
  for (const c of CLASSES) adj[c] = 0;
  if (!cat || !cat.labels || cat.labels.length < 3) return adj;
  const labels = cat.labels;
  // counts
  const counts = {};
  for (const c of CLASSES) counts[c] = 0;
  for (const ex of labels) if (ex.label) counts[ex.label] = (counts[ex.label] || 0) + 1;
  const meanN = labels.length / CLASSES.length;
  const k = Math.min(1.5, 0.3 * labels.length);
  const fv = featureVector(f);
  // normalize features by mean/std of cat's examples
  const sigma = 1.0;
  for (const c of CLASSES) {
    // log count adjustment
    const nC = counts[c] || 0;
    adj[c] += k * (Math.log(1 + nC) - Math.log(1 + meanN));
    // similarity bonus
    let simPos = 0, simNeg = 0, nPos = 0, nNeg = 0;
    for (const ex of labels) {
      if (!ex.features) continue;
      const exFv = ex.features;
      const d = dist(fv, exFv);
      const sim = Math.exp(-(d * d) / (2 * sigma * sigma));
      if (ex.label === c) { simPos += sim; nPos++; }
      else { simNeg += sim; nNeg++; }
    }
    if (nPos > 0) adj[c] += (simPos / nPos) * 1.5;
    if (nNeg > 0) adj[c] -= (simNeg / nNeg) * 0.5;
  }
  return adj;
}

export function classify(f, context = new Set(), cat = null) {
  const ctx = context instanceof Set ? context : new Set(context || []);
  const base = baseScores(f, ctx);
  const adj = catAdjustment(cat, f, ctx);
  const scores = {};
  for (const c of CLASSES) scores[c] = base[c] + (adj[c] || 0);
  const probs = softmax(scores);
  // sort
  const ranked = CLASSES.map((c) => [c, probs[c]]).sort((a, b) => b[1] - a[1]);
  const top = ranked[0][0];
  const topProb = ranked[0][1];
  const secondProb = ranked[1][1];
  const conf = Math.min(95, Math.round(topProb * 100));
  const showBoth = (topProb - secondProb) * 100 < 8;
  // no clear cat sound
  if ((f.voiced || 0) < 0.15 || (f.peak || 0) < 0.02) {
    return { top: null, meaning: 'No clear cat sound', why: '', check: '', conf: 0, alts: '', probs, showBoth: false };
  }
  const alts = (showBoth ? ranked.slice(1, 3) : ranked.slice(1, 2)).map(([k]) => MEANINGS[k]).join(' · ');
  return {
    top,
    meaning: MEANINGS[top],
    why: WHY[top],
    check: CHECK[top],
    conf,
    alts,
    probs,
    showBoth
  };
}

export function resultWording(r) {
  if (!r || !r.top) return 'No clear cat sound';
  return r.meaning + ' · ' + r.conf + '%';
}

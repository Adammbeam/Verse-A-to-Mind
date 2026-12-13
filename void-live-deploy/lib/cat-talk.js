// cat-talk.js — human to cat (spec 5b). Pure and deterministic. A phrase becomes an intent, the intent becomes real feline signals.
// Nothing here ever produces a hiss, growl or yowl: cats are only ever spoken to in friendly or neutral signals.

const INTENTS = [
  { intent: 'goodbye', re: /\b(bye|goodbye|see you|leaving|going out|back soon)\b/ },
  { intent: 'stop', re: /\b(no|stop|down|off|don'?t|leave it|get off)\b/ },
  { intent: 'food', re: /\b(food|dinner|breakfast|hungry|treat|treats|eat|eating|supper|snack|kibble)\b/ },
  { intent: 'play', re: /\b(play|toy|chase|ball|mouse|laser|catch)\b/ },
  { intent: 'calm', re: /\b(good|love|sweet|calm|sleep|okay|ok|easy|quiet|shh|nice|pretty|cuddle|soft)\b/ },
  { intent: 'call', re: /\b(come|here|over here|c'?mere)\b/ },
  { intent: 'ask', re: /\b(who|what|where|why|how|which|do you|are you|did you)\b|\?$/ },
  { intent: 'greeting', re: /\b(hi|hello|hey|hiya|morning|evening|kitty|kitten|puss|pussycat|cat)\b/ }
];

// what Verse plays for each intent: real feline signals (trill = greeting, chirp = contact, meow, purr, slow blink)
const OUTPUT = {
  greeting: { steps: [{ k: 'trill', d: 0.5, a: 520, b: 760 }], line: 'trill', blink: false },
  call: { steps: [{ k: 'chirp', d: 0.18, a: 700, b: 980 }, { k: 'meow', d: 0.55, a: 420, b: 640 }], line: 'chirp + rising meow', blink: false },
  food: { steps: [{ k: 'meow', d: 0.4, a: 520, b: 430 }, { k: 'meow', d: 0.4, a: 540, b: 440 }], line: 'two short meows', blink: false },
  play: { steps: [{ k: 'chirp', d: 0.14, a: 800, b: 1100 }, { k: 'chirp', d: 0.14, a: 820, b: 1120 }, { k: 'chirp', d: 0.14, a: 840, b: 1150 }], line: 'chirrup series', blink: false },
  calm: { steps: [{ k: 'purr', d: 1.4, a: 26, b: 26 }], line: 'purr + slow blink', blink: true },
  stop: { steps: [{ k: 'mrrp', d: 0.25, a: 260, b: 200 }], line: 'short low mrrp', blink: false },
  goodbye: { steps: [{ k: 'meow', d: 0.6, a: 480, b: 360 }], line: 'soft meow', blink: false },
  ask: { steps: [{ k: 'meow', d: 0.55, a: 400, b: 720 }], line: 'rising meow', blink: false }
};

export function intentOf(text, pitchSlope = 0) {
  const t = String(text || '').toLowerCase().trim();
  for (const { intent, re } of INTENTS) if (re.test(t)) return intent;
  return pitchSlope > 2 ? 'ask' : 'greeting';
}

// pitchSlope: semitones per second of the speaker's voice (from cat-audio's slopeStPerSec): rising lifts the meow, falling lowers it
export function humanToCat(text, pitchSlope = 0) {
  const intent = intentOf(text, pitchSlope), o = OUTPUT[intent];
  const lift = pitchSlope > 2 ? 1.12 : pitchSlope < -2 ? 0.9 : 1;
  const steps = o.steps.map((s) => (s.k === 'purr' ? { ...s } : { ...s, a: Math.round(s.a * lift), b: Math.round(s.b * lift) }));
  return { intent, steps, line: 'Said: ' + String(text || '').trim() + ' → ' + o.line, slowBlink: o.blink };
}

export const INTENT_NAMES = Object.keys(OUTPUT);
export const stepsAreFriendly = (steps) => steps.every((s) => ['trill', 'chirp', 'meow', 'purr', 'mrrp'].includes(s.k));

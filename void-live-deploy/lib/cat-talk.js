// cat-talk.js — human-to-cat translation. Maps human phrases to cat sounds.
// Pure. No Math.random. Deterministic.

const PHRASES = [
  { keys: ['come here', 'come', 'here'], sound: 'greeting', contour: 'rising', slowBlink: true },
  { keys: ['food', 'eat', 'hungry', 'dinner', 'breakfast'], sound: 'demand', contour: 'arch', slowBlink: false },
  { keys: ['good', 'good kitty', 'good cat', 'nice'], sound: 'purr', contour: 'flat', slowBlink: true },
  { keys: ['no', 'stop', 'don\'t'], sound: 'attention', contour: 'falling', slowBlink: false },
  { keys: ['hello', 'hi', 'hey'], sound: 'greeting', contour: 'rising', slowBlink: true },
  { keys: ['play', 'toy', 'chase'], sound: 'chirp', contour: 'rising', slowBlink: false },
  { keys: ['calm', 'quiet', 'shh'], sound: 'purr', contour: 'flat', slowBlink: true }
];

export function humanToCat(text) {
  const t = String(text || '').toLowerCase();
  for (const p of PHRASES) {
    if (p.keys.some((k) => t.includes(k))) {
      return { sound: p.sound, contour: p.contour, slowBlink: p.slowBlink, phrase: t };
    }
  }
  // default: greeting
  return { sound: 'greeting', contour: 'rising', slowBlink: true, phrase: t };
}

export const CAT_SOUND_LABELS = {
  greeting: 'Greeting meow',
  demand: 'Demand meow',
  attention: 'Attention meow',
  distress: 'Distress meow',
  chirp: 'Chirp',
  purr: 'Purr',
  hiss: 'Hiss'
};

// Talk-back: never produce a hiss at the cat.
export function safeSound(sound) {
  if (sound === 'hiss' || sound === 'distress') return 'greeting';
  return sound;
}

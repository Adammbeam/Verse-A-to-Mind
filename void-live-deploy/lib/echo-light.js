// lib/echo-light.js: the light of a room follows the hour it was recorded (the recording device's own clock; no location is stored). Pure.
// Four keyed palettes (night 0, dawn 6, day 12, dusk 18, back to night 24) blended with a cosine ease.
const KEYS = [
  { h: 0, sky: [10, 14, 36], glow: [27, 42, 90] },
  { h: 6, sky: [58, 42, 82], glow: [242, 166, 90] },
  { h: 12, sky: [127, 183, 255], glow: [255, 255, 255] },
  { h: 18, sky: [64, 42, 92], glow: [255, 122, 89] },
  { h: 24, sky: [10, 14, 36], glow: [27, 42, 90] },
];
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const hex = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
/** hour 0..23.99 -> { sky, glow } as '#rrggbb', and luminance 0..1 of the sky */
export function lightOf(hour) {
  const h = ((hour % 24) + 24) % 24; let i = 0; while (i < KEYS.length - 2 && h >= KEYS[i + 1].h) i++;
  const a = KEYS[i], b = KEYS[i + 1], t = (1 - Math.cos(Math.PI * (h - a.h) / (b.h - a.h))) / 2;
  const sky = mix(a.sky, b.sky, t), glow = mix(a.glow, b.glow, t);
  return { sky: hex(sky), glow: hex(glow), lum: (0.2126 * sky[0] + 0.7152 * sky[1] + 0.0722 * sky[2]) / 255 };
}

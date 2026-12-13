// cat-intent.js — routing hook for Verse Cat Translator. Pure.

export function catIntentOf(text) {
  const t = String(text || '').toLowerCase();
  if (!t.trim()) return false;
  // guards: do not match
  if (/\b(in|to)\s+(german|spanish|french|italian|japanese|chinese|korean|russian|arabic|portuguese|hindi)\b/.test(t)) return false;
  if (/\btranslate\b.*\bto\b/.test(t) && !/\bcat|meow|purr|hiss|kitten|kitty\b/.test(t)) return false;
  if (/\bdraw\b|\bpaint\b|\bpicture of\b|\bvideo\b/.test(t)) return false;
  if (/\bbuy\b|\bcheapest\b|\bprice\b/.test(t)) return false;
  if (/\btip calculation\b|\bjoin avengers\b/.test(t)) return false;
  if (/\banimal hospital\b/.test(t)) return false;
  if (/\bthe cat came back\b|\bcat stevens\b|\bcat in the hat\b/.test(t)) return false;
  if (/\broom\b/.test(t)) return false;

  // match: cat/kitten/kitty + translator/translate/saying/mean/talk/understand/language
  if (/\b(cat|kitten|kitty)\b/.test(t) && /\b(translator|translate|saying|mean|talk|understand|language)\b/.test(t)) return true;
  // meow/meowing/purr/purring/hiss/hissing/trill/chirp/yowl as subject
  if (/\b(meow|meowing|purr|purring|hiss|hissing|trill|chirp|yowl)\b/.test(t)) {
    // ensure it's about a cat sound, not translation of word
    if (/\bwhat is\b.*\bin\b/.test(t)) return false;
    return true;
  }
  if (/\bcat meow translator\b/.test(t)) return true;
  if (/\btalk to my cat\b/.test(t)) return true;
  if (/\bunderstand my cat\b/.test(t)) return true;
  return false;
}

/**
 * echo-rooms skill - made with tools/new-skill.mjs (docs/UPGRADING.md): "echo rooms", "record how my kitchen sounds", "make a sound room" answer with a card that opens /echo-rooms/,
 * where a few seconds of a place become a room that sounds like it. A look-alike about voices, songs or calls stays with the skills that own those.
 * Contract: { name, examples, nearMisses, match(lower, text), run(text, api) }
 */
const PLACE = '(?:kitchen|porch|room|place|house|garage|arcade|office|bedroom|yard|garden|shop|street)';
const WHEN = new RegExp('^(?:(?:an? |the |my |open |make |build |start |new )*(?:echo rooms?|sound rooms?)|record (?:how )?(?:my |the |a |this )?' + PLACE + ' sounds?|record the sound of (?:my |the |this |a )?' + PLACE + ')$', 'i');
const ANSWER = 'Record a few seconds of a place and Verse builds a room that sounds like it: a bed that never loops, and the sounds that stood out, named, so you can tap them and walk the room.';

function run(text, api) {
  const { showPage, esc } = api;
  showPage((el) => {
    el.dataset.page = '/echo-rooms/';
    el.innerHTML = '<h2>' + esc('Echo Rooms') + '</h2><p>' + esc(ANSWER) + '</p><p><a href="/echo-rooms/" style="font-weight:600">' + esc('Open Echo Rooms →') + '</a></p><div class="src">Made by Verse · the listening runs on your device · as of 2026-12</div>'; // void-review: ok: fixed text and escaped
  });
  return 'echo-rooms';
}

export default {
  name: 'echo-rooms',
  examples: ['echo rooms', 'record how my kitchen sounds', 'record the sound of this place', 'make a sound room', 'open echo rooms', 'record my porch sounds'],
  nearMisses: ['record a song', 'record my voice', 'play a sound', 'record a call'],
  match(lower) { return WHEN.test(lower.trim().replace(/[?!.]+$/, '')); },
  run,
};
